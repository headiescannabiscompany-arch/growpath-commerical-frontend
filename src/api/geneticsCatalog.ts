import { apiRequest } from "./apiRequest";
import {
  GENETICS_KINDS,
  type GeneticsCatalog,
  type GeneticsDraft,
  type GeneticsRecord
} from "@/features/genetics/catalogContract";

function record(raw: any, catalog: GeneticsCatalog): GeneticsRecord {
  const id = String(raw?.id || raw?._id || "");
  if (
    !id ||
    raw?.payload?.catalog !== catalog ||
    raw?.payload?.schemaVersion !== 1 ||
    !GENETICS_KINDS.includes(raw?.payload?.kind)
  ) {
    throw new Error("The catalog response could not be verified. Reload and try again.");
  }
  return {
    id,
    title: raw.title,
    payload: raw.payload,
    growId: raw.growId || null,
    plantId: raw.plantId || null,
    updatedAt: raw.updatedAt
  };
}
export async function listGeneticsCatalog(
  catalog: GeneticsCatalog
): Promise<GeneticsRecord[]> {
  const rows: GeneticsRecord[] = [];
  const cursors = new Set<string>();
  let before: string | undefined;
  do {
    const response: any = await apiRequest("/api/growpath-modules", {
      method: "GET",
      cache: "no-store",
      timeoutMs: 20000,
      notifyTokenBalance: false,
      params: { catalog, limit: 100, ...(before ? { before } : {}) }
    });
    if (!Array.isArray(response?.items))
      throw new Error("The catalog could not be loaded. Try again.");
    rows.push(...response.items.map((row: any) => record(row, catalog)));
    before = response.nextCursor || undefined;
    if (before && cursors.has(before))
      throw new Error("The catalog could not finish loading. Try again.");
    if (before) cursors.add(before);
  } while (before);
  return rows;
}
export async function getGeneticsRecord(catalog: GeneticsCatalog, id: string) {
  const response: any = await apiRequest(
    `/api/growpath-modules/${encodeURIComponent(id)}`,
    {
      method: "GET",
      cache: "no-store",
      timeoutMs: 20000,
      notifyTokenBalance: false,
      params: { catalog }
    }
  );
  return record(response?.item, catalog);
}
export async function saveGeneticsRecord(
  catalog: GeneticsCatalog,
  draft: GeneticsDraft,
  existing?: GeneticsRecord | null
) {
  let response: any;
  try {
    response = await apiRequest(
      existing
        ? `/api/growpath-modules/${encodeURIComponent(existing.id)}`
        : "/api/growpath-modules",
      {
        method: existing ? "PATCH" : "POST",
        retries: 0,
        timeoutMs: 20000,
        notifyTokenBalance: false,
        body: {
          recordType: "genetics_note",
          ...draft,
          payload: { ...draft.payload, catalog, schemaVersion: 1 },
          ...(existing ? { expectedRevision: existing.payload.revision } : {})
        }
      }
    );
  } catch (error: any) {
    throw new Error(
      error?.data?.message ||
        (error?.name === "ApiError"
          ? "The save could not be confirmed. Check your connection and try again."
          : error?.message) ||
        "The save could not be confirmed."
    );
  }
  return record(response?.item, catalog);
}
