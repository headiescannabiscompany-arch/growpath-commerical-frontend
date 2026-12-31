import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";
import { API_URL } from "@/api/apiRequest";
import {
  readBrowserJournalRecord,
  updateBrowserJournalRecord
} from "./journalBrowserStore";
import { journalLogTypes, type JournalDraftText } from "./journalDeviceDraft";

type QueueStatus = "pending" | "failed" | "synced";
type Failure = "retry" | "removed" | "refused" | "auth";
export type JournalTextQueueRow = JournalDraftText & {
  saveKey: string;
  attempted: boolean;
  status: QueueStatus;
  failure?: Failure;
  logId?: string;
};

type QueueTransport = {
  canContinue(): boolean;
  check(
    saveKey: string
  ): Promise<{ status: "saved"; logId: string } | { status: "unconfirmed" | "removed" }>;
  verify(row: JournalTextQueueRow, logId: string): Promise<boolean>;
  create(row: JournalTextQueueRow): Promise<string>;
};

const saveKeyPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const logIdPattern = /^[0-9a-f]{24}$/i;
const writes = new Map<string, Promise<JournalTextQueueRow[]>>();
const drains = new Map<string, Promise<void>>();

export function journalTextQueueScope(accountId: string | undefined, growId: string) {
  return API_URL && accountId && growId
    ? "personal-journal-text-queue-v2:" + JSON.stringify([API_URL, accountId, growId])
    : null;
}

function validRow(row: JournalTextQueueRow) {
  return (
    row &&
    typeof row.title === "string" &&
    typeof row.notes === "string" &&
    typeof row.date === "string" &&
    journalLogTypes.includes(row.logType) &&
    typeof row.saveKey === "string" &&
    saveKeyPattern.test(row.saveKey) &&
    typeof row.attempted === "boolean" &&
    (row.logId === undefined ||
      (row.attempted && typeof row.logId === "string" && logIdPattern.test(row.logId))) &&
    (row.status === "pending" ||
      (row.status === "failed" &&
        ((row.failure === "auth" && row.attempted) ||
          ["retry", "removed", "refused"].includes(row.failure ?? ""))) ||
      (row.status === "synced" &&
        typeof row.logId === "string" &&
        logIdPattern.test(row.logId)))
  );
}

function parseQueue(raw: string | null): JournalTextQueueRow[] {
  if (!raw) return [];
  const rows = JSON.parse(raw) as JournalTextQueueRow[];
  if (!Array.isArray(rows) || !rows.every(validRow)) {
    throw new Error("Saved queue data could not be read.");
  }
  return rows;
}

export async function readJournalTextQueue(scope: string) {
  if (Platform.OS === "web") return parseQueue(await readBrowserJournalRecord(scope));
  await writes.get(scope)?.catch(() => undefined);
  return parseQueue(await AsyncStorage.getItem(scope));
}

function changeQueue(
  scope: string,
  update: (current: JournalTextQueueRow[]) => JournalTextQueueRow[]
) {
  if (Platform.OS === "web") {
    return updateBrowserJournalRecord(scope, (raw) => {
      const current = parseQueue(raw);
      const next = update(current);
      return { next: next === current ? raw : JSON.stringify(next), result: next };
    });
  }
  const pending = (writes.get(scope) ?? Promise.resolve())
    .catch(() => undefined)
    .then(async () => {
      const current = parseQueue(await AsyncStorage.getItem(scope));
      const next = update(current);
      if (current !== next) await AsyncStorage.setItem(scope, JSON.stringify(next));
      return next;
    });
  writes.set(scope, pending);
  const release = () => {
    if (writes.get(scope) === pending) writes.delete(scope);
  };
  void pending.then(release, release);
  return pending;
}

export function enqueueJournalText(
  scope: string,
  text: JournalDraftText,
  saveKey: string
) {
  const row: JournalTextQueueRow = {
    ...text,
    saveKey,
    attempted: false,
    status: "pending"
  };
  if (!validRow(row) || !row.title.trim() || !row.date.trim()) {
    return Promise.reject(new Error("A title and date are required."));
  }
  return changeQueue(scope, (current) => {
    const prior = current.find((entry) => entry.saveKey === saveKey);
    if (!prior) return [...current, row];
    if (
      prior.title === row.title &&
      prior.date === row.date &&
      prior.notes === row.notes &&
      prior.logType === row.logType &&
      prior.status !== "synced"
    )
      return current;
    throw new Error("This save reference already belongs to a queued entry.");
  });
}

export function journalTextCanRetry(row: JournalTextQueueRow) {
  return row.status === "pending" || (row.status === "failed" && row.failure === "retry");
}

// Pause the entire scoped queue on a 401, including later pending entries.
// Only a deliberate retry can wake it. Reopening or reconnecting is insufficient.
export function journalTextCanSync(rows: JournalTextQueueRow[], resume = false) {
  if (rows.some((row) => row.status === "failed" && row.failure === "auth"))
    return resume;
  return rows.some(journalTextCanRetry);
}

async function settleRow(
  scope: string,
  expected: JournalTextQueueRow,
  patch: Partial<JournalTextQueueRow>
) {
  // Another tab can finish the same row while this tab awaits a response.
  let updated: JournalTextQueueRow | undefined;
  await changeQueue(scope, (rows) =>
    rows.map((row) => {
      if (
        row.saveKey !== expected.saveKey ||
        row.status !== expected.status ||
        row.failure !== expected.failure ||
        (!journalTextCanRetry(row) && !(row.status === "failed" && row.failure === "auth")) ||
        row.attempted !== expected.attempted ||
        row.logId !== expected.logId ||
        row.title !== expected.title ||
        row.notes !== expected.notes ||
        row.date !== expected.date ||
        row.logType !== expected.logType
      )
        return row;
      updated = { ...row, ...patch };
      return updated;
    })
  );
  return updated;
}

async function drain(scope: string, transport: QueueTransport, resume: boolean) {
  const rows = await readJournalTextQueue(scope);
  if (!journalTextCanSync(rows, resume)) return;
  for (const row of rows) {
    if (!journalTextCanRetry(row) && !(resume && row.status === "failed" && row.failure === "auth")) continue;
    if (!transport.canContinue()) return;
    let current = row;
    try {
      let logId = row.logId;
      if (row.attempted) {
        const receipt = await transport.check(row.saveKey);
        if (!transport.canContinue()) return;
        if (receipt.status === "removed") {
          await settleRow(scope, current, { status: "failed", failure: "removed" });
          continue;
        }
        if (receipt.status === "saved") {
          if (!logIdPattern.test(receipt.logId) || (logId && logId !== receipt.logId))
            throw new Error("Journal receipt could not be confirmed.");
          // Persist the receipt before reading the entry. Even a lost read must not
          // turn this key back into a create request on a later retry.
          logId = receipt.logId;
          const locked = await settleRow(scope, current, { logId });
          if (!locked) continue;
          current = locked;
          if (!transport.canContinue()) return;
          const confirmed = await transport.verify(current, logId);
          if (!transport.canContinue()) return;
          if (confirmed !== true) {
            await settleRow(scope, current, { status: "failed", failure: "refused" });
            continue;
          }
        } else if (logId) {
          throw new Error("The earlier journal receipt could not be checked.");
        }
      }
      if (!logId) {
        // Persist the uncertain-attempt marker before the request can leave the device.
        const attempted = await settleRow(scope, current, {
          attempted: true,
          status: "pending",
          failure: undefined
        });
        if (!attempted) continue;
        current = attempted;
        if (!transport.canContinue()) return;
        logId = await transport.create(row);
      }
      if (!transport.canContinue()) return;
      if (!logIdPattern.test(logId))
        throw new Error("Journal response could not be confirmed.");
      await settleRow(scope, current, {
        status: "synced",
        logId,
        notes: "",
        failure: undefined
      });
    } catch (error) {
      if (!transport.canContinue()) return;
      const status = (error as { status?: number } | null)?.status;
      if (status === 401) {
        // Preserve the attempt marker, text and any locked receipt for reconciliation.
        await settleRow(scope, current, { status: "failed", failure: "auth" });
        return;
      }
      // An unexpected 2xx is inconclusive. Check the same key before another write.
      const retry =
        !status ||
        (status >= 200 && status < 300) ||
        status === 408 ||
        status === 429 ||
        status >= 500;
      await settleRow(scope, current, {
        status: "failed",
        failure: retry ? "retry" : "refused"
      });
      if (retry) return;
    }
  }
}

export function syncJournalTextQueue(scope: string, transport: QueueTransport, resume = false) {
  const running = drains.get(scope);
  if (running) return running;
  const pending = drain(scope, transport, resume);
  drains.set(scope, pending);
  const release = () => {
    if (drains.get(scope) === pending) drains.delete(scope);
  };
  void pending.then(release, release);
  return pending;
}
