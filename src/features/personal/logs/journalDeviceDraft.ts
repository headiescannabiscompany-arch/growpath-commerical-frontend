import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";
import { API_URL } from "@/api/apiRequest";
import {
  readBrowserJournalRecord,
  updateBrowserJournalRecord
} from "./journalBrowserStore";

export const journalLogTypes = [
  "watering",
  "feed",
  "training",
  "environment",
  "issues",
  "harvest",
  "other"
] as const;

export type JournalDraftText = {
  title: string;
  date: string;
  notes: string;
  logType: (typeof journalLogTypes)[number];
};

export type JournalDeviceDraft = JournalDraftText & {
  // null is Whole grow. Older text drafts have no plant field.
  plantId?: string | null;
  revision: string;
  saveKey: string;
  attempted: boolean;
};

const validKey = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const updates = new Map<string, Promise<unknown>>();

export function journalDeviceDraftScope(accountId: string | undefined, growId: string) {
  return API_URL && accountId && growId
    ? "personal-journal-device-v2:" + JSON.stringify([API_URL, accountId, growId])
    : null;
}

function parseStoredDraft(raw: string | null): JournalDeviceDraft | null {
  if (!raw) return null;
  try {
    const draft = JSON.parse(raw) as JournalDeviceDraft | null;
    if (
      !draft ||
      (draft.plantId != null &&
        (typeof draft.plantId !== "string" || !draft.plantId.trim() ||
          draft.plantId !== draft.plantId.trim())) ||
      typeof draft.title !== "string" ||
      typeof draft.date !== "string" ||
      typeof draft.notes !== "string" ||
      !journalLogTypes.includes(draft.logType) ||
      typeof draft.revision !== "string" ||
      !validKey.test(draft.revision) ||
      typeof draft.saveKey !== "string" ||
      !validKey.test(draft.saveKey) ||
      typeof draft.attempted !== "boolean"
    ) {
      return null;
    }
    return draft;
  } catch {
    return null;
  }
}

function updateDraft<T>(scope: string, update: () => Promise<T>) {
  const previous = updates.get(scope);
  const pending = previous ? previous.catch(() => undefined).then(update) : update();
  updates.set(scope, pending);
  const release = () => {
    if (updates.get(scope) === pending) updates.delete(scope);
  };
  void pending.then(release, release);
  return pending;
}

export async function readJournalDeviceDraft(scope: string) {
  if (Platform.OS === "web")
    return parseStoredDraft(await readBrowserJournalRecord(scope));
  await updates.get(scope)?.catch(() => undefined);
  return parseStoredDraft(await AsyncStorage.getItem(scope));
}

// Compare inside the same per-scope operation as the write. A form can stay
// mounted while another editor saves, discards or begins submitting this draft.
export function writeJournalDeviceDraft(
  scope: string,
  draft: JournalDeviceDraft,
  expected: JournalDeviceDraft | null
) {
  return updateStoredDraft(scope, (raw) => {
    const current = parseStoredDraft(raw);
    if (raw !== null && !current) throw new Error("Unreadable journal draft.");
    if (
      current?.revision !== expected?.revision ||
      current?.saveKey !== expected?.saveKey ||
      current?.attempted !== expected?.attempted
    ) {
      return { next: raw, result: { saved: false, current } };
    }
    return { next: JSON.stringify(draft), result: { saved: true, current: draft } };
  });
}

function updateStoredDraft<T>(
  scope: string,
  update: (raw: string | null) => { next: string | null; result: T }
) {
  if (Platform.OS === "web") return updateBrowserJournalRecord(scope, update);
  return updateDraft(scope, async () => {
    const raw = await AsyncStorage.getItem(scope);
    const { next, result } = update(raw);
    if (next !== raw) {
      if (next === null) await AsyncStorage.removeItem(scope);
      else await AsyncStorage.setItem(scope, next);
    }
    return result;
  });
}

function changeMatchingDraft(
  scope: string,
  draft: JournalDeviceDraft,
  change: (current: JournalDeviceDraft, raw: string | null) => string | null,
  requireSameAttempt = false
) {
  const update = (raw: string | null) => {
    const current = parseStoredDraft(raw);
    if (
      current?.revision !== draft.revision ||
      current.saveKey !== draft.saveKey ||
      (requireSameAttempt && current.attempted !== draft.attempted)
    ) {
      return { next: raw, result: false };
    }
    return { next: change(current, raw), result: true };
  };
  return updateStoredDraft(scope, update);
}

export function markJournalDeviceDraftAttempt(scope: string, draft: JournalDeviceDraft) {
  return changeMatchingDraft(scope, draft, (current, raw) =>
    current.attempted ? raw : JSON.stringify({ ...current, attempted: true })
  );
}

export function clearJournalDeviceDraft(scope: string, draft: JournalDeviceDraft) {
  return changeMatchingDraft(scope, draft, () => null);
}

// A different tab may have started submitting this exact revision since the
// confirmation opened. Only automatic cleanup of a confirmed save can ignore that.
export function discardJournalDeviceDraft(scope: string, draft: JournalDeviceDraft) {
  return changeMatchingDraft(scope, draft, () => null, true);
}
