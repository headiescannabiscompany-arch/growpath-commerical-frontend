import AsyncStorage from "@react-native-async-storage/async-storage";
import { sha256 } from "@noble/hashes/sha256";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils";

export type NativeJournalPhotoScope = {
  environment: string;
  accountId: string;
  growId: string;
};

export class NativePhotoDraftChanged extends Error {
  constructor(readonly currentRevision: string | null) {
    super("The saved photo draft changed.");
  }
}

export type NativePhotoAttachment = {
  uri: string;
  nativePickerFile?: boolean;
  width?: number | null;
  height?: number | null;
  mimeType?: string | null;
};

type FileInfo =
  | { exists: false }
  | { exists: true; isDirectory: boolean; size: number; md5?: string };

type FileSystem = {
  documentDirectory: string | null;
  getInfoAsync(uri: string, options?: { md5?: boolean }): Promise<FileInfo>;
  makeDirectoryAsync(uri: string, options?: { intermediates?: boolean }): Promise<void>;
  copyAsync(input: { from: string; to: string }): Promise<void>;
  deleteAsync(uri: string, options?: { idempotent?: boolean }): Promise<void>;
};

type IPhoneDraftProtection = {
  prepare(): Promise<boolean>;
  protectCopy(uri: string): Promise<boolean>;
};

type MetadataStorage = Pick<typeof AsyncStorage, "getItem" | "setItem">;
type PhotoRef = {
  name: string;
  mimeType: string;
  sizeBytes: number;
  md5: string;
  width?: number | null;
  height?: number | null;
};
type Draft = { revision: string; photos: PhotoRef[] };
type Index = { current: Draft | null; retiring: string[] };

const revisionPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const digestPattern = /^[a-f0-9]{32}$/i;
const mediaTypes: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  heic: "image/heic",
  heif: "image/heif",
  avif: "image/avif",
  bmp: "image/bmp",
  tif: "image/tiff",
  tiff: "image/tiff"
};
const pending = new Map<string, Promise<unknown>>();
const dimension = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null;

function fileType(attachment: NativePhotoAttachment) {
  const extension = attachment.uri
    .split(/[?#]/)[0]
    .match(/\.([a-z0-9]+)$/i)?.[1]
    .toLowerCase();
  const mimeType = attachment.mimeType?.toLowerCase();
  if (
    extension &&
    Object.hasOwn(mediaTypes, extension) &&
    (!mimeType || mimeType === mediaTypes[extension])
  ) {
    return { extension, mimeType: mediaTypes[extension] };
  }
  const match = Object.entries(mediaTypes).find(([, type]) => mimeType === type);
  return match ? { extension: match[0], mimeType: match[1] } : null;
}

export function isNativeJournalDraftPhoto(attachment: NativePhotoAttachment) {
  return (
    attachment.nativePickerFile === true &&
    attachment.uri.startsWith("file:///") &&
    Boolean(fileType(attachment))
  );
}

function validRevision(value: unknown): value is string {
  return typeof value === "string" && revisionPattern.test(value);
}

function validFileInfo(
  info: FileInfo
): info is Extract<FileInfo, { exists: true }> & { md5: string } {
  return (
    info.exists &&
    !info.isDirectory &&
    Number.isSafeInteger(info.size) &&
    info.size > 0 &&
    typeof info.md5 === "string" &&
    digestPattern.test(info.md5)
  );
}

function validateIndex(value: unknown): value is Index {
  const index = value as Index | null;
  if (!index || !Array.isArray(index.retiring) || !index.retiring.every(validRevision))
    return false;
  if (index.current === null) return true;
  const draft = index.current;
  return Boolean(
    draft &&
    validRevision(draft.revision) &&
    !index.retiring.includes(draft.revision) &&
    Array.isArray(draft.photos) &&
    draft.photos.length &&
    draft.photos.every((photo, position) => {
      if (!photo || typeof photo.name !== "string") return false;
      const ext = photo.name.split(".").at(-1) ?? "";
      return (
        photo.name === `photo-${position}.${ext}` &&
        Object.hasOwn(mediaTypes, ext) &&
        photo.mimeType === mediaTypes[ext] &&
        Number.isSafeInteger(photo.sizeBytes) &&
        photo.sizeBytes > 0 &&
        typeof photo.md5 === "string" &&
        digestPattern.test(photo.md5)
      );
    })
  );
}

function serialize<T>(key: string, work: () => Promise<T>) {
  const job = (pending.get(key) ?? Promise.resolve()).catch(() => undefined).then(work);
  pending.set(key, job);
  const release = () => {
    if (pending.get(key) === job) pending.delete(key);
  };
  void job.then(release, release);
  return job;
}

export function createNativeJournalPhotoStore(
  fs: FileSystem,
  scope: NativeJournalPhotoScope,
  metadata: MetadataStorage = AsyncStorage,
  protection?: IPhoneDraftProtection
) {
  if (
    !fs.documentDirectory?.startsWith("file:///") ||
    !scope.environment ||
    !scope.accountId ||
    !scope.growId
  ) {
    throw new Error("Private device photo storage is unavailable.");
  }
  const digest = (input: string) => bytesToHex(sha256(utf8ToBytes(input)));
  const components = [scope.environment, scope.accountId, scope.growId].map(digest);
  const key = "personal-journal-native-photos-v1:" + components.join(":");
  const root =
    fs.documentDirectory.replace(/\/+$/, "") +
    "/journal-photo-drafts/v1/" +
    components.join("/") +
    "/";
  const directory = (revision: string) => root + revision + "/";

  async function verifyProtection() {
    if (protection && (await protection.prepare()) !== true) {
      throw new Error("Could not verify photo draft backup exclusion.");
    }
  }

  async function readIndex(): Promise<Index> {
    const raw = await metadata.getItem(key);
    // First access initializes AsyncStorage and its iOS backup policy.
    await verifyProtection();
    if (!raw) return { current: null, retiring: [] };
    const index: unknown = JSON.parse(raw);
    if (!validateIndex(index))
      throw new Error("Stored photo references could not be verified.");
    return index;
  }

  const publish = (index: Index) => metadata.setItem(key, JSON.stringify(index));

  async function cleanRetired(index: Index) {
    const retiring = [];
    for (const revision of index.retiring) {
      try {
        await fs.deleteAsync(directory(revision), { idempotent: true });
        if ((await fs.getInfoAsync(directory(revision))).exists) retiring.push(revision);
      } catch {
        retiring.push(revision);
      }
    }
    if (retiring.length === index.retiring.length) return index;
    const updated = { ...index, retiring };
    try {
      await publish(updated);
      return updated;
    } catch {
      return index; // A later action safely repeats exact idempotent cleanup.
    }
  }

  async function stageFile(
    attachment: NativePhotoAttachment,
    revision: string,
    position: number
  ) {
    const type = fileType(attachment);
    if (!type || !isNativeJournalDraftPhoto(attachment)) {
      throw new Error("Choose the photo again from this device.");
    }
    const name = `photo-${position}.${type.extension}`;
    const target = directory(revision) + name;
    const source = await fs.getInfoAsync(attachment.uri, { md5: true });
    if (!validFileInfo(source))
      throw new Error("The selected photo bytes are unavailable.");
    await fs.copyAsync({ from: attachment.uri, to: target });
    if (protection && (await protection.protectCopy(target)) !== true) {
      throw new Error("Could not verify photo draft backup exclusion.");
    }
    const copied = await fs.getInfoAsync(target, { md5: true });
    if (
      !validFileInfo(copied) ||
      copied.size !== source.size ||
      copied.md5.toLowerCase() !== source.md5.toLowerCase()
    ) {
      throw new Error("The copied photo bytes could not be verified.");
    }
    return {
      name,
      mimeType: type.mimeType,
      sizeBytes: copied.size,
      md5: copied.md5.toLowerCase(),
      width: dimension(attachment.width),
      height: dimension(attachment.height)
    };
  }

  function snapshot(draft: Draft) {
    return {
      revision: draft.revision,
      attachments: draft.photos.map((photo) => ({
        uri: directory(draft.revision) + photo.name,
        nativePickerFile: true,
        width: dimension(photo.width),
        height: dimension(photo.height),
        mimeType: photo.mimeType,
        sizeBytes: photo.sizeBytes
      }))
    };
  }

  return {
    read(verifyFiles = false) {
      return serialize(key, async () => {
        const index = await cleanRetired(await readIndex());
        const draft = index.current;
        if (!draft)
          return { draft: null, cleanupPending: Boolean(index.retiring.length) };
        if (verifyFiles) {
          for (const photo of draft.photos) {
            const found = await fs.getInfoAsync(directory(draft.revision) + photo.name, {
              md5: true
            });
            if (
              !validFileInfo(found) ||
              found.size !== photo.sizeBytes ||
              found.md5.toLowerCase() !== photo.md5.toLowerCase()
            ) {
              throw new Error("The saved photo bytes could not be verified.");
            }
          }
        }
        return { draft: snapshot(draft), cleanupPending: Boolean(index.retiring.length) };
      });
    },
    write(
      revision: string,
      attachments: NativePhotoAttachment[],
      expectedRevision: string | null = null
    ) {
      return serialize(key, async () => {
        if (
          !validRevision(revision) ||
          !attachments.length ||
          !attachments.every(isNativeJournalDraftPhoto)
        )
          throw new Error("Choose a valid photo draft.");
        // Compare inside this grow's serialized write, before any copy or retirement.
        // An editor opened without photos can only create while the slot is empty.
        const stored = await readIndex();
        const currentRevision = stored.current?.revision ?? null;
        if (expectedRevision !== currentRevision) throw new NativePhotoDraftChanged(currentRevision);
        const index = await cleanRetired(stored);
        if (
          revision === index.current?.revision ||
          index.retiring.includes(revision) ||
          (await fs.getInfoAsync(directory(revision))).exists
        ) {
          throw new Error("This photo draft revision already exists.");
        }
        // An interrupted copy is an owned retirement and never a readable draft.
        await publish({
          current: index.current,
          retiring: [...index.retiring, revision]
        });
        try {
          await fs.makeDirectoryAsync(directory(revision), { intermediates: true });
          const photos = [];
          for (const [position, attachment] of attachments.entries()) {
            photos.push(await stageFile(attachment, revision, position));
          }
          const updated = {
            current: { revision, photos },
            retiring: index.current
              ? [...index.retiring, index.current.revision]
              : index.retiring
          };
          await verifyProtection();
          await publish(updated);
          const cleaned = await cleanRetired(updated);
          return {
            draft: snapshot(updated.current),
            cleanupPending: Boolean(cleaned.retiring.length)
          };
        } catch (error) {
          try {
            const current = await cleanRetired(await readIndex());
            if (current.current?.revision === revision) {
              return {
                draft: snapshot(current.current),
                cleanupPending: Boolean(current.retiring.length)
              };
            }
          } catch {
            /* The scoped retirement index remains the recovery source. */
          }
          throw error;
        }
      });
    },
    clear(revision: string) {
      return serialize(key, async () => {
        const index = await readIndex();
        if (!validRevision(revision) || index.current?.revision !== revision) {
          return { removed: false, cleanupPending: Boolean(index.retiring.length) };
        }
        const retired = { current: null, retiring: [...index.retiring, revision] };
        await publish(retired);
        const cleaned = await cleanRetired(retired);
        return { removed: true, cleanupPending: Boolean(cleaned.retiring.length) };
      });
    }
  };
}

export async function openNativeJournalPhotoStore(scope: NativeJournalPhotoScope) {
  const fs = await import("expo-file-system/legacy");
  const { Platform } = await import("react-native");
  if (Platform.OS === "ios") {
    const { requireNativeModule } = await import("expo");
    // An older native binary must never silently fall back to an unprotected copy.
    const protection = requireNativeModule<IPhoneDraftProtection>("JournalDraftProtection");
    if (!protection) throw new Error("Private iPhone photo storage is unavailable.");
    return createNativeJournalPhotoStore(fs, scope, AsyncStorage, protection);
  }
  return createNativeJournalPhotoStore(fs, scope);
}
