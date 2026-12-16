const databaseName = "growpath-journal-photo-drafts";
const storeName = "personal-grow-photos";

export function browserJournalPhotoScope(
  environment: string,
  accountId: string | undefined,
  growId: string
) {
  if (!environment || !accountId || !growId) return null;
  try {
    const target = new URL(environment);
    if (
      !["http:", "https:"].includes(target.protocol) ||
      target.username ||
      target.password ||
      target.search ||
      target.hash
    )
      return null;
    const apiTarget = target.origin + target.pathname.replace(/\/+$/, "");
    return (
      "personal-journal-browser-photos-v2:" +
      JSON.stringify([apiTarget, accountId, growId])
    );
  } catch {
    return null;
  }
}

export type JournalDraftPhoto = {
  bytes: Blob;
  width?: number | null;
  height?: number | null;
};

export type JournalPhotoDraft = {
  revision: string;
  photos: JournalDraftPhoto[];
};

export function canStoreJournalPhotoDraft() {
  return (
    typeof indexedDB !== "undefined" &&
    typeof URL !== "undefined" &&
    typeof URL.createObjectURL === "function"
  );
}

export function isJournalDraftPhotoBytes(value: unknown): value is Blob {
  return (
    typeof Blob !== "undefined" &&
    value instanceof Blob &&
    value.size > 0 &&
    /^image\/[a-z0-9.+-]+$/i.test(value.type)
  );
}

function validPhotoDraft(value: unknown): value is JournalPhotoDraft {
  const draft = value as JournalPhotoDraft | null;
  return Boolean(
    draft &&
    typeof draft.revision === "string" &&
    draft.revision &&
    Array.isArray(draft.photos) &&
    draft.photos.length &&
    draft.photos.every((photo) => photo && isJournalDraftPhotoBytes(photo.bytes))
  );
}

function openPhotoDraftDb() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1);
    let blocked = false;
    request.onupgradeneeded = () => {
      request.result.createObjectStore(storeName);
    };
    request.onsuccess = () => {
      if (blocked) request.result.close();
      else resolve(request.result);
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => {
      blocked = true;
      reject(new Error("Photo draft storage is busy."));
    };
  });
}

async function withPhotoStore<T>(
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore, result: (value: T) => void) => void
) {
  const db = await openPhotoDraftDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(storeName, mode);
      let value: T;
      transaction.oncomplete = () => resolve(value);
      transaction.onabort = transaction.onerror = () =>
        reject(transaction.error ?? new Error("Photo draft storage did not complete."));
      operation(transaction.objectStore(storeName), (result) => {
        value = result;
      });
    });
  } finally {
    db.close();
  }
}

export function readJournalPhotoDraft(scope: string) {
  return withPhotoStore<JournalPhotoDraft | null>("readonly", (store, result) => {
    const request = store.get(scope);
    request.onsuccess = () => {
      const value: unknown = request.result;
      result(validPhotoDraft(value) ? value : null);
    };
  });
}

export function writeJournalPhotoDraft(scope: string, draft: JournalPhotoDraft) {
  if (!validPhotoDraft(draft))
    return Promise.reject(new Error("Photo bytes are unavailable."));
  return withPhotoStore<void>("readwrite", (store) => {
    store.put(draft, scope);
  });
}

export function clearJournalPhotoDraft(scope: string, revision: string) {
  return withPhotoStore<boolean>("readwrite", (store, result) => {
    const request = store.get(scope);
    request.onsuccess = () => {
      if (!validPhotoDraft(request.result) || request.result.revision !== revision) {
        result(false);
        return;
      }
      store.delete(scope);
      result(true);
    };
  });
}

export function makeJournalPhotoPreviews(draft: JournalPhotoDraft) {
  const urls: string[] = [];
  try {
    return draft.photos.map((photo) => {
      const uri = URL.createObjectURL(photo.bytes);
      urls.push(uri);
      return {
        uri,
        localBytes: photo.bytes,
        width: photo.width,
        height: photo.height,
        mimeType: photo.bytes.type,
        sizeBytes: photo.bytes.size
      };
    });
  } catch (error) {
    urls.forEach((uri) => URL.revokeObjectURL(uri));
    throw error;
  }
}
