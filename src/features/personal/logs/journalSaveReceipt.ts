import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";
import { uuid } from "expo-modules-core";

const validKey = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type JournalSaveReceipt = {
  key: string;
  submittedDeviceDraftRevision?: string;
};

const pendingUpdates = new Map<string, Promise<unknown>>();

export function journalSaveKey() {
  return globalThis.crypto?.randomUUID?.() || uuid.v4();
}

export function journalReceiptScope(accountId: string | undefined, growId: string) {
  return accountId && growId
    ? `personal-journal-save-v1:${JSON.stringify([accountId, growId])}`
    : null;
}

function nativeReceiptStorage() {
  return Platform.OS !== "web" || typeof window === "undefined";
}

function submittedRevisionScope(scope: string) {
  return scope + ":submitted-device-draft-revision";
}

async function readValue(scope: string) {
  return nativeReceiptStorage()
    ? await AsyncStorage.getItem(scope)
    : window.sessionStorage.getItem(scope);
}

async function writeValue(scope: string, value: string) {
  if (nativeReceiptStorage()) await AsyncStorage.setItem(scope, value);
  else window.sessionStorage.setItem(scope, value);
}

async function removeValue(scope: string) {
  if (nativeReceiptStorage()) await AsyncStorage.removeItem(scope);
  else window.sessionStorage.removeItem(scope);
}

async function readStoredReceipt(scope: string): Promise<JournalSaveReceipt | null> {
  const key = await readValue(scope);
  if (!key || !validKey.test(key)) return null;
  try {
    const binding = await readValue(submittedRevisionScope(scope));
    if (binding) {
      const parsed = JSON.parse(binding) as Partial<JournalSaveReceipt> | null;
      const revision = parsed?.submittedDeviceDraftRevision;
      if (parsed?.key === key && typeof revision === "string" && validKey.test(revision))
        return { key, submittedDeviceDraftRevision: revision };
    }
  } catch {
    // The old operation key remains usable without cleanup authority.
  }
  return { key };
}

function updateReceipt<T>(scope: string, update: () => Promise<T>) {
  const previous = pendingUpdates.get(scope);
  const pending = previous ? previous.catch(() => undefined).then(update) : update();
  pendingUpdates.set(scope, pending);
  const release = () => {
    if (pendingUpdates.get(scope) === pending) pendingUpdates.delete(scope);
  };
  void pending.then(release, release);
  return pending;
}

// Only opaque identifiers are stored. Web still scopes recovery to the current tab.
export async function readJournalReceipt(
  scope: string | null
): Promise<JournalSaveReceipt | null> {
  if (!scope) return null;
  try {
    await pendingUpdates.get(scope)?.catch(() => undefined);
    return await readStoredReceipt(scope);
  } catch {
    return null;
  }
}

export async function writeJournalReceipt(
  scope: string | null,
  key: string,
  submittedDeviceDraftRevision?: string
): Promise<JournalSaveReceipt> {
  if (!scope) return { key };
  return updateReceipt(scope, async () => {
    try {
      const existing = await readStoredReceipt(scope);
      // A previously written key owns its original binding, even when it has no revision.
      if (existing?.key === key) return existing;
      const bindingScope = submittedRevisionScope(scope);
      await removeValue(bindingScope);
      await writeValue(scope, key);
      if (!submittedDeviceDraftRevision || !validKey.test(submittedDeviceDraftRevision))
        return { key };
      const receipt = { key, submittedDeviceDraftRevision };
      await writeValue(bindingScope, JSON.stringify(receipt));
      return receipt;
    } catch {
      // Keep the operation reference without using an unverified revision for cleanup.
      return { key };
    }
  });
}

export async function clearJournalReceipt(scope: string | null, key: string) {
  if (!scope) return;
  return updateReceipt(scope, async () => {
    try {
      if ((await readStoredReceipt(scope))?.key !== key) return;
      await removeValue(submittedRevisionScope(scope));
      await removeValue(scope);
    } catch {
      // Reopening safely checks the same reference.
    }
  });
}
