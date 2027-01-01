import { Platform } from "react-native";

type FileSystem = typeof import("expo-file-system/legacy");
export const PDF_RECEIVER_GRACE_MS = 60_000;
const directory = (cache: string) => cache + "growpath-timeline-pdf-v1/";
const active = new Set<string>();
let sequence = 0;

// The caller bounds the preparation time and rechecks scope before writing.
export async function prepareTimelinePdf(fs: FileSystem, cache: string) {
  const root = directory(cache);
  try {
    await fs.makeDirectoryAsync(root, { intermediates: true });
  } catch (error) {
    const existing = await fs.getInfoAsync(root);
    if (!existing.exists || !existing.isDirectory) throw error;
  }
  const uri = root + `gp-${Date.now()}-${++sequence}-growpath-timeline.pdf`;
  if ((await fs.getInfoAsync(uri)).exists) throw new Error("PDF name already in use");
  return uri;
}

export function trackTimelinePdf(fs: FileSystem, uri: string) {
  active.add(uri);
  return async () => {
    try {
      await fs.deleteAsync(uri, { idempotent: true });
    } finally {
      active.delete(uri);
    }
  };
}

async function recoverTimelinePdfs(started: number) {
  const fs: FileSystem = require("expo-file-system/legacy");
  if (!fs.cacheDirectory) return;
  const root = directory(fs.cacheDirectory);
  for (const name of await fs.readDirectoryAsync(root)) {
    // Leave other files, including the older flat cache, completely alone.
    const match = /^gp-([1-9]\d{12})-[1-9]\d{0,15}-growpath-timeline\.pdf$/.exec(name);
    if (!match || match[0] !== name || Number(match[1]) >= started) continue;
    const uri = root + name;
    try {
      const info = await fs.getInfoAsync(uri);
      if (
        info.exists &&
        info.isDirectory === false &&
        Number.isFinite(info.modificationTime) &&
        info.modificationTime > 0 &&
        info.modificationTime * 1000 < started &&
        !active.has(uri)
      ) {
        await fs.deleteAsync(uri, { idempotent: true });
      }
    } catch {
      // An evicted or locked file must not prevent the next one being checked.
    }
  }
}

export function scheduleTimelinePdfRecovery() {
  if (Platform.OS !== "android" && Platform.OS !== "ios") return;
  const started = Date.now();
  setTimeout(() => {
    // A missing folder is normal. A failed read can be retried next launch.
    void recoverTimelinePdfs(started).catch(() => {});
  }, PDF_RECEIVER_GRACE_MS);
}
