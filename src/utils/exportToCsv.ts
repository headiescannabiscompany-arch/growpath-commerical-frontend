import { Platform, Share } from "react-native";
import * as Sharing from "expo-sharing";

declare const require: ((id: string) => any) | undefined;

type CsvColumn = { key: string; label: string };

export type CsvExportResult = {
  ok: boolean;
  filename: string;
  rowCount: number;
  method: "empty" | "web-download" | "native-share-file" | "native-share-text";
};

type CsvExportDeps = {
  platformOS?: string;
  isCurrentScope?: () => boolean;
  document?: Document;
  url?: typeof URL;
  blob?: typeof Blob;
  sharing?: Pick<typeof Sharing, "isAvailableAsync" | "shareAsync">;
  share?: Pick<typeof Share, "share">;
  fileSystem?: {
    cacheDirectory?: string | null;
    EncodingType?: { UTF8?: string };
    makeDirectoryAsync: (uri: string, options: { intermediates: true }) => Promise<void>;
    getInfoAsync: (uri: string) => Promise<{
      exists: boolean;
      isDirectory?: boolean;
      modificationTime?: number;
    }>;
    readDirectoryAsync: (uri: string) => Promise<string[]>;
    deleteAsync: (uri: string, options: { idempotent: boolean }) => Promise<void>;
    writeAsStringAsync: (
      uri: string,
      contents: string,
      options?: { encoding?: string }
    ) => Promise<void>;
  } | null;
};

function optionalExpoFileSystem(): CsvExportDeps["fileSystem"] {
  try {
    // Expo 54 keeps the imperative cache/write APIs in its supported legacy entrypoint.
    // Keep the optional require so web builds and unit tests do not need a native module.
    return typeof require === "function" ? require("expo-file-system/legacy") : null;
  } catch {
    return null;
  }
}

function sanitizeFilename(filename: string) {
  const raw = String(filename || "export").trim() || "export";
  return raw.replace(/\.csv$/i, "").replace(/[^a-zA-Z0-9._-]+/g, "-");
}

function csvEscape(value: unknown) {
  if (value === undefined || value === null) return '""';
  let text = String(value);
  // Spreadsheet apps can execute formula-like string cells. Prefix only strings (not
  // typed numbers) whose first non-space character is a formula trigger.
  if (typeof value === "string" && /^\s*[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

const MAX_NATIVE_TEXT_SHARE_CHARACTERS = 64 * 1024;

export function buildCsvContent(rows: any[], columns: CsvColumn[]) {
  const csvRows = [];
  csvRows.push(columns.map((col) => csvEscape(col.label)).join(","));
  for (const row of rows) {
    csvRows.push(columns.map((col) => csvEscape(row?.[col.key])).join(","));
  }
  return csvRows.join("\r\n");
}

let csvSequence = 0;
const CSV_RECEIVER_GRACE_MS = 60_000;
const activeCsvShares = new Set<string>();
const csvDirectory = (cache: string) => cache + "growpath-csv-handoffs-v1/";

// Only this writer owns the versioned cache directory. Never scan the general
// cache, documents or downloads. Old flat names lack an ownership marker.
function isPreviousCsv(name: string, started: number) {
  const match = /^gp-([0-9a-z]{8,11})-([1-9a-z][0-9a-z]*)-[a-zA-Z0-9._-]+\.csv$/.exec(name);
  if (!match || match[0] !== name) return false;
  const time = parseInt(match[1], 36);
  return Number.isSafeInteger(time) && time.toString(36) === match[1] && time < started;
}

async function cleanInterruptedCsv(
  fs: NonNullable<CsvExportDeps["fileSystem"]>,
  started: number
) {
  if (!fs.cacheDirectory) return;
  const root = csvDirectory(fs.cacheDirectory);
  const names = await fs.readDirectoryAsync(root);
  for (const name of names) {
    if (typeof name !== "string" || !isPreviousCsv(name, started)) continue;
    const uri = root + name;
    try {
      const file = await fs.getInfoAsync(uri);
      const modified = file.modificationTime;
      if (
        file.exists && file.isDirectory === false && typeof modified === "number" &&
        Number.isFinite(modified) && modified > 0 && modified * 1000 < started &&
        !activeCsvShares.has(uri)
      ) {
        await fs.deleteAsync(uri, { idempotent: true });
      }
    } catch {
      // A single locked or evicted file must not stop recovery of the others.
    }
  }
}

export function scheduleCsvRecovery(deps: CsvExportDeps = {}) {
  const os = deps.platformOS ?? Platform.OS;
  if (os !== "ios" && os !== "android") return;
  const started = Date.now();
  // A chooser may just have handed off a content URI when the process exited.
  // Give receivers a fresh grace period even if the file itself is older.
  setTimeout(() => {
    const fs = deps.fileSystem === undefined ? optionalExpoFileSystem() : deps.fileSystem;
    // A missing directory is normal. Retry a failed read on the next launch.
    if (fs) void cleanInterruptedCsv(fs, started).catch(() => {});
  }, CSV_RECEIVER_GRACE_MS);
}

async function shareNativeCsv(
  filename: string,
  csvContent: string,
  rowCount: number,
  deps: CsvExportDeps
): Promise<CsvExportResult> {
  const sharing = deps.sharing ?? Sharing;
  const share = deps.share ?? Share;
  const fileSystem =
    deps.fileSystem === undefined ? optionalExpoFileSystem() : deps.fileSystem;

  function checkScope() {
    if (deps.isCurrentScope && !deps.isCurrentScope()) {
      throw new Error("The export selection changed.");
    }
  }

  checkScope();
  if (fileSystem?.cacheDirectory && (await sharing.isAvailableAsync())) {
    checkScope();
    if (typeof fileSystem.deleteAsync !== "function") {
      throw new Error("Temporary CSV cleanup is unavailable.");
    }
    // Never overwrite a pending export, including another account's audit.
    const id = Date.now().toString(36) + "-" + (++csvSequence).toString(36);
    const root = csvDirectory(fileSystem.cacheDirectory);
    const uri = root + "gp-" + id + "-" + (filename || "export") + ".csv";
    try {
      await fileSystem.makeDirectoryAsync(root, { intermediates: true });
    } catch {
      // Two simultaneous Android exports can race to create this directory.
      const info = await fileSystem.getInfoAsync(root);
      if (!info.exists || !info.isDirectory) {
        throw new Error("Temporary CSV storage is unavailable.");
      }
    }
    if ((await fileSystem.getInfoAsync(uri)).exists) {
      throw new Error("The temporary CSV name is already in use.");
    }
    checkScope();
    activeCsvShares.add(uri);
    const remove = async () => {
      try {
        await fileSystem.deleteAsync(uri, { idempotent: true });
      } catch {
        throw new Error("The temporary CSV could not be removed.");
      } finally {
        activeCsvShares.delete(uri);
      }
    };
    let handedOff = false;
    try {
      await fileSystem.writeAsStringAsync(uri, csvContent, {
        encoding: fileSystem.EncodingType?.UTF8
      });
      checkScope();
      await sharing.shareAsync(uri, {
        mimeType: "text/csv",
        dialogTitle: filename,
        UTI: "public.comma-separated-values-text"
      });
      handedOff = true;
    } finally {
      if (handedOff && (deps.platformOS ?? Platform.OS) === "android") {
        // The chooser can return before the target opens the content URI.
        // If removal fails, the next launch rechecks this private cache.
        setTimeout(() => void remove().catch(() => {}), CSV_RECEIVER_GRACE_MS);
      } else {
        await remove();
      }
    }
    checkScope();
    return { ok: true, filename, rowCount, method: "native-share-file" };
  }

  checkScope();
  if (csvContent.length > MAX_NATIVE_TEXT_SHARE_CHARACTERS) {
    throw new Error(
      "File sharing is unavailable on this device, and this CSV is too large to share safely as message text. Try again after enabling the system share service or export from the web app."
    );
  }

  await share.share({
    title: filename,
    message: csvContent
  });
  checkScope();
  return { ok: true, filename, rowCount, method: "native-share-text" };
}

export async function exportToCsv(
  filename: string,
  rows: any[],
  columns: CsvColumn[],
  deps: CsvExportDeps = {}
): Promise<CsvExportResult> {
  const safeFilename = sanitizeFilename(filename);
  if (!rows || !Array.isArray(rows) || rows.length === 0) {
    return { ok: false, filename: safeFilename, rowCount: 0, method: "empty" };
  }

  const csvContent = buildCsvContent(rows, columns);
  const platformOS = deps.platformOS ?? Platform.OS;
  const documentRef =
    deps.document ?? (typeof document !== "undefined" ? document : undefined);
  const urlRef = deps.url ?? (typeof URL !== "undefined" ? URL : undefined);
  const blobRef = deps.blob ?? (typeof Blob !== "undefined" ? Blob : undefined);

  if (platformOS === "web" && documentRef && urlRef && blobRef) {
    const blob = new blobRef([csvContent], { type: "text/csv;charset=utf-8" });
    const url = urlRef.createObjectURL(blob);
    const a = documentRef.createElement("a");
    a.href = url;
    a.download = `${safeFilename}.csv`;
    documentRef.body?.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => urlRef.revokeObjectURL(url), 1000);
    return {
      ok: true,
      filename: safeFilename,
      rowCount: rows.length,
      method: "web-download"
    };
  }

  return shareNativeCsv(safeFilename, csvContent, rows.length, deps);
}

export async function exportCsvContent(
  filename: string,
  csvContent: string,
  deps: CsvExportDeps = {}
): Promise<CsvExportResult> {
  const safeFilename = sanitizeFilename(filename);
  if (!String(csvContent || "").trim()) {
    return { ok: false, filename: safeFilename, rowCount: 0, method: "empty" };
  }

  const platformOS = deps.platformOS ?? Platform.OS;
  const documentRef =
    deps.document ?? (typeof document !== "undefined" ? document : undefined);
  const urlRef = deps.url ?? (typeof URL !== "undefined" ? URL : undefined);
  const blobRef = deps.blob ?? (typeof Blob !== "undefined" ? Blob : undefined);

  if (platformOS === "web" && documentRef && urlRef && blobRef) {
    const blob = new blobRef([csvContent], { type: "text/csv;charset=utf-8" });
    const url = urlRef.createObjectURL(blob);
    const a = documentRef.createElement("a");
    a.href = url;
    a.download = `${safeFilename}.csv`;
    documentRef.body?.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => urlRef.revokeObjectURL(url), 1000);
    return {
      ok: true,
      filename: safeFilename,
      rowCount: 0,
      method: "web-download"
    };
  }

  return shareNativeCsv(safeFilename, csvContent, 0, deps);
}
