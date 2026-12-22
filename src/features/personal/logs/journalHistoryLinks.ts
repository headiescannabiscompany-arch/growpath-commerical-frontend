import { withFreshnessParam } from "@/api/freshRequest";
import { requestForJournalSession, type JournalRequestSession } from "@/api/journalSession";
import type { PersonalLog } from "@/api/logs";
import { strictRecordCollection } from "@/api/strictRecordCollection";

type HistoryRecord = {
  id?: unknown;
  _id?: unknown;
  userId?: unknown;
  user?: unknown;
  growId?: unknown;
  name?: unknown;
  title?: unknown;
};

export type JournalHistoryNames = { growName: string; plantName: string };

function exactRecordId(row: HistoryRecord) {
  const id = row.id ?? row._id;
  return typeof id === "string" && id.trim() === id && id &&
    (row.id == null || row.id === id) && (row._id == null || row._id === id)
    ? id
    : "";
}

export function isOwnedJournalHistoryRecord(
  row: unknown,
  accountId: string,
  recordId: string
) {
  if (!row || typeof row !== "object" || !accountId || !recordId) return false;
  const record = row as HistoryRecord;
  const owners = [record.userId, record.user].filter((value) => value != null && value !== "");
  return exactRecordId(record) === recordId && owners.length > 0 &&
    owners.every((owner) => owner === accountId);
}

function displayName(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

/** Resolve labels only from current Personal records returned to the exact signed-in session. */
export async function readJournalHistoryNames(
  log: PersonalLog,
  accountId: string,
  session: JournalRequestSession
): Promise<JournalHistoryNames> {
  const names = { growName: "", plantName: "" };
  if (!log.growId || !isOwnedJournalHistoryRecord(log, accountId, log.id)) return names;

  async function readGrows(archived = false) {
    const response = await requestForJournalSession("/api/personal/grows", {
      cache: "no-store",
      notifyTransport: false,
      timeoutMs: 12000,
      params: withFreshnessParam(archived ? { archived: "true" } : {})
    }, session);
    return strictRecordCollection<HistoryRecord>(response, [["grows"], ["data", "grows"]], "Grow list", {
      stringFields: ["name", "title"]
    });
  }

  try {
    let grow = (await readGrows()).find((row) => exactRecordId(row) === log.growId);
    if (!grow && !session.signal.aborted) {
      grow = (await readGrows(true)).find((row) => exactRecordId(row) === log.growId);
    }
    if (!grow || !isOwnedJournalHistoryRecord(grow, accountId, log.growId)) return names;
    names.growName = displayName(grow.name) || displayName(grow.title);
  } catch {
    return names;
  }

  if (!log.plantId || session.signal.aborted) return names;
  try {
    const response = await requestForJournalSession("/api/personal/plants", {
      method: "GET",
      cache: "no-store",
      notifyTransport: false,
      timeoutMs: 12000,
      params: withFreshnessParam({ growId: log.growId })
    }, session);
    const plants = strictRecordCollection<HistoryRecord>(response,
      [["plants"], ["items"], ["data", "plants"], ["data", "items"]], "Plant records", {
        stringFields: ["name", "growId"]
      });
    const plant = plants.find((row) => exactRecordId(row) === log.plantId);
    if (plant && plant.growId === log.growId && isOwnedJournalHistoryRecord(plant, accountId, log.plantId)) {
      names.plantName = displayName(plant.name);
    }
  } catch {
    // The verified grow label remains available when the plant cannot be read.
  }
  return names;
}
