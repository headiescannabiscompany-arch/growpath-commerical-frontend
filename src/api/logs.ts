// src/api/logs.ts
import { apiRequest, type ApiRequestOptions } from "./apiRequest";
import { requestForJournalSession, type JournalRequestSession } from "./journalSession";
import { withFreshnessParam } from "./freshRequest";
import { strictRecordCollection } from "./strictRecordCollection";

export interface PersonalLog {
  id: string;
  growId: string;
  plantId?: string;
  linkedPlantId?: string;
  diagnosisId?: string;
  toolRunId?: string;
  linkedToolRunId?: string;
  linkedGrowId?: string;
  type?: string;
  date: string;
  title: string;
  notes: string;
  photos?: string[];
  photoMetadata?: PersonalLogPhotoMetadata[];
  tags?: string[];
  rejectedTags?: string[];
  aiInsight?: {
    summary?: string;
    missingData?: string[];
    suggestedTask?: string;
    source?: string;
    acceptedTags?: string[];
    rejectedTags?: string[];
  };
  createdAt: string;
  updatedAt: string;
}

export interface PersonalLogPhotoMetadata {
  userId?: string;
  growId?: string;
  plantId?: string | null;
  logId?: string | null;
  url: string;
  storageKey?: string | null;
  mimeType?: string | null;
  sizeBytes?: number | null;
  width?: number | null;
  height?: number | null;
  stage?: string | null;
  consentForAI?: boolean;
  consentForTraining?: boolean;
  createdAt?: string;
}

function normalizePersonalLog(response: any): PersonalLog | null {
  const log =
    response?.data?.log ??
    response?.data?.item ??
    response?.log ??
    response?.item ??
    response;
  if (!log || typeof log !== "object") return null;
  return log as PersonalLog;
}

export async function listPersonalLogs(options?: {
  growId?: string;
  throwOnError?: boolean;
  verifyRecords?: boolean;
}): Promise<PersonalLog[]> {
  try {
    const res: any = await apiRequest(`/api/personal/logs`, {
      cache: "no-store",
      params: withFreshnessParam(options?.growId ? { growId: options.growId } : {})
    });
    if (options?.verifyRecords) {
      return strictRecordCollection<PersonalLog>(
        res,
        [["data", "logs"], ["logs"], ["items"]],
        "Journal records",
        {
          stringFields: ["title", "notes", "date", "createdAt", "updatedAt", "growId"]
        }
      );
    }
    const logs = res?.data?.logs ?? res?.logs ?? res?.items;
    return Array.isArray(logs) ? (logs as PersonalLog[]) : [];
  } catch (_err) {
    if (options?.throwOnError || options?.verifyRecords) throw _err;
    return [];
  }
}

export type JournalQueueSession = JournalRequestSession;

function scopedJournalRequest(
  path: string,
  options: ApiRequestOptions,
  session?: JournalRequestSession
) {
  return session
    ? requestForJournalSession(
        path,
        session.foreground
          ? options
          : { ...options, timeoutMs: 12000, notifyTransport: false },
        session
      )
    : apiRequest(path, options);
}

export async function createPersonalLog(
  data: {
    clientSaveKey?: string;
    growId: string;
    plantId?: string;
    linkedPlantId?: string;
    diagnosisId?: string;
    toolRunId?: string;
    linkedToolRunId?: string;
    linkedGrowId?: string;
    type?: string;
    date?: string;
    title: string;
    notes?: string;
    photos?: string[];
    photoMetadata?: PersonalLogPhotoMetadata[];
    tags?: string[];
    rejectedTags?: string[];
    aiInsight?: PersonalLog["aiInsight"];
  },
  session?: JournalQueueSession
): Promise<PersonalLog | null> {
  const { clientSaveKey, ...body } = data;
  try {
    const response: any = await scopedJournalRequest(
      "/api/personal/logs",
      {
        method: "POST",
        body,
        ...(clientSaveKey
          ? {
              expectedStatus: [200, 201],
              redirect: "error" as const,
              headers: { "Idempotency-Key": clientSaveKey }
            }
          : {})
      },
      session
    );
    if (clientSaveKey) {
      // A queued save releases its local text only after the API confirms this grow.
      const log = response?.log;
      const matches = (record: any) =>
        record?.growId === body.growId &&
        record.id === log.id &&
        (record._id === undefined || record._id === log.id);
      if (
        response?.success !== true ||
        typeof log?.id !== "string" ||
        !/^[0-9a-f]{24}$/i.test(log.id) ||
        !matches(log) ||
        (response.data !== undefined && !matches(response.data?.log)) ||
        (response.created !== undefined && !matches(response.created))
      )
        throw new Error("We could not confirm this journal save. You can safely retry.");
      return log as PersonalLog;
    }
    return (response?.created ??
      response?.log ??
      response?.data?.log ??
      response) as PersonalLog;
  } catch (error) {
    if (clientSaveKey) throw error;
    return null;
  }
}

export async function checkJournalSave(
  growId: string,
  key: string,
  session?: JournalQueueSession
): Promise<{ status: "saved"; logId: string } | { status: "unconfirmed" | "removed" }> {
  const result: any = await scopedJournalRequest(
    `/api/personal/logs/save-status/${encodeURIComponent(key)}`,
    { cache: "no-store", redirect: "error", expectedStatus: 200, params: { growId } },
    session
  );
  if (
    result?.status === "saved" &&
    Object.keys(result).length === 2 &&
    typeof result.logId === "string" &&
    /^[0-9a-f]{24}$/i.test(result.logId)
  )
    return { status: "saved", logId: result.logId };
  if (
    (result?.status === "unconfirmed" || result?.status === "removed") &&
    Object.keys(result).length === 1
  )
    return { status: result.status };
  throw new Error("The previous save could not be checked. Try again.");
}

export async function getPersonalLog(
  id: string,
  session?: JournalRequestSession
): Promise<PersonalLog | null> {
  try {
    const path = `/api/personal/logs/${encodeURIComponent(id)}`;
    const response: any = session
      ? await scopedJournalRequest(
          path,
          { cache: "no-store", params: withFreshnessParam() },
          session
        )
      : await apiRequest(path);
    return normalizePersonalLog(response);
  } catch (_error) {
    return null;
  }
}

export async function updatePersonalLog(
  id: string,
  patch: Partial<
    Pick<
      PersonalLog,
      | "title"
      | "date"
      | "notes"
      | "photos"
      | "photoMetadata"
      | "type"
      | "plantId"
      | "linkedPlantId"
      | "diagnosisId"
      | "toolRunId"
      | "linkedToolRunId"
      | "linkedGrowId"
      | "tags"
      | "rejectedTags"
      | "aiInsight"
    >
  >
): Promise<PersonalLog | null> {
  try {
    const response: any = await apiRequest(
      `/api/personal/logs/${encodeURIComponent(id)}`,
      {
        method: "PATCH",
        body: patch
      }
    );
    return normalizePersonalLog(response);
  } catch (_error) {
    return null;
  }
}

export async function deletePersonalLog(id: string): Promise<boolean> {
  try {
    await apiRequest(`/api/personal/logs/${encodeURIComponent(id)}`, {
      method: "DELETE"
    });
    return true;
  } catch (_error) {
    return false;
  }
}
