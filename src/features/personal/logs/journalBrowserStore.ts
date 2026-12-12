const databaseName = "growpath-journal-text";
const storeName = "scoped-records";

function openBrowserJournal() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("Journal storage is unavailable in this browser."));
      return;
    }
    const request = indexedDB.open(databaseName, 1);
    let blocked = false;
    request.onupgradeneeded = () => request.result.createObjectStore(storeName);
    request.onsuccess = () => {
      if (blocked) request.result.close();
      else resolve(request.result);
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => {
      blocked = true;
      reject(new Error("Journal storage is busy."));
    };
  });
}

async function accessBrowserJournalRecord<T>(
  scope: string,
  mode: IDBTransactionMode,
  access: (raw: string | null, store: IDBObjectStore) => T
) {
  const db = await openBrowserJournal();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(storeName, mode);
      const store = transaction.objectStore(storeName);
      let outcome: T;
      let failure: unknown;
      transaction.oncomplete = () => resolve(outcome);
      transaction.onabort = () =>
        reject(
          failure ?? transaction.error ?? new Error("Journal storage did not complete.")
        );
      const request = store.get(scope);
      request.onsuccess = () => {
        try {
          const stored: unknown = request.result;
          if (stored !== undefined && typeof stored !== "string") {
            throw new Error("The stored journal record could not be read.");
          }
          outcome = access(stored ?? null, store);
        } catch (error) {
          failure = error;
          transaction.abort();
        }
      };
    });
  } finally {
    db.close();
  }
}

export function readBrowserJournalRecord(scope: string) {
  return accessBrowserJournalRecord(scope, "readonly", (raw) => raw);
}

export function updateBrowserJournalRecord<T>(
  scope: string,
  change: (raw: string | null) => { next: string | null; result: T }
) {
  // The read and any mutation run in a single transaction across all tabs.
  return accessBrowserJournalRecord(scope, "readwrite", (raw, store) => {
    const { next, result } = change(raw);
    if (next !== raw) {
      if (next === null) store.delete(scope);
      else store.put(next, scope);
    }
    return result;
  });
}
