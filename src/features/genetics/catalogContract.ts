export type GeneticsCatalog = "plant" | "cannabis";
export type GeneticsEntryType = "pack" | "seed_lot" | "cultivar";
export type GeneticsKind =
  | "genetics_catalog_entry"
  | "genetics_catalog_claim"
  | "genetics_catalog_observation"
  | "genetics_cross_plan"
  | "genetics_cross_event";
export type GeneticsParent = {
  recordId?: string;
  referenceLabel?: string;
  referenceKind?: "missing" | "ambiguous" | "future";
  role: "seed_parent" | "pollen_parent";
  sampleRef?: string;
  growId?: string | null;
  plantId?: string | null;
};
export type GeneticsPayload = {
  kind: GeneticsKind;
  schemaVersion: 1;
  catalog: GeneticsCatalog;
  revision?: number;
  entryType?: GeneticsEntryType;
  label?: string;
  species?: string;
  breeder?: string;
  cultivar?: string;
  sourceName?: string;
  sourceUrl?: string;
  parentage?: string;
  provenanceNotes?: string;
  subjectRecordId?: string;
  trait?: string;
  value?: string;
  notes?: string;
  sourceKind?: "package_label" | "breeder" | "published" | "user_claim";
  sourceTitle?: string;
  scope?: string;
  sampleRef?: string;
  observedAt?: string;
  parents?: GeneticsParent[];
  state?: "proposed" | "recorded";
  traitGoals?: string;
  planId?: string;
  occurredAt?: string;
  offspringRecordIds?: string[];
};
export type GeneticsRecord = {
  id: string;
  title: string;
  payload: GeneticsPayload;
  growId?: string | null;
  plantId?: string | null;
  updatedAt?: string;
};
export type GeneticsDraft = {
  title: string;
  payload: GeneticsPayload;
  growId?: string | null;
  plantId?: string | null;
};
export const GENETICS_KINDS: GeneticsKind[] = [
  "genetics_catalog_entry",
  "genetics_catalog_claim",
  "genetics_catalog_observation",
  "genetics_cross_plan",
  "genetics_cross_event"
];
export const ENTRY_KIND: GeneticsKind = "genetics_catalog_entry";
export function unknown(value?: string | null) {
  return value?.trim() || "Unknown";
}
export function displayCatalogDate(value?: string) {
  const parts = value?.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!parts) return "Unknown";
  return new Date(
    Number(parts[1]),
    Number(parts[2]) - 1,
    Number(parts[3])
  ).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}
export function searchLibrary(records: GeneticsRecord[], search: string) {
  const terms = search.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  return records.filter((row) => {
    const words = [
      row.title,
      row.payload.label,
      row.payload.breeder,
      row.payload.cultivar,
      row.payload.species,
      row.payload.sourceName
    ]
      .filter(Boolean)
      .join(" ")
      .toLocaleLowerCase()
      .split(/\s+/);
    return (
      row.payload.kind === ENTRY_KIND &&
      terms.every((term) => words.some((word) => word.startsWith(term)))
    );
  });
}
export function recordLabel(records: GeneticsRecord[], id?: string) {
  const record = records.find((row) => row.id === id);
  return record ? libraryEntryLabel(record, records) : "Unavailable record";
}
export function parentReferenceStatus(parent: GeneticsParent) {
  if (parent.referenceKind === "missing") return "Not in seed library";
  if (parent.referenceKind === "ambiguous") return "Identity unconfirmed";
  if (parent.referenceKind === "future") return "Future cross — not yet recorded";
  return "Unresolved parent";
}
export function parentLabel(records: GeneticsRecord[], parent?: GeneticsParent) {
  if (!parent) return "Unknown parent";
  return parent.recordId
    ? recordLabel(records, parent.recordId)
    : `${parent.referenceLabel?.trim() || "Unnamed parent"} (${parentReferenceStatus(parent)})`;
}
export function isFuturePlan(record: GeneticsDraft | GeneticsRecord) {
  return (
    record.payload.catalog === "cannabis" &&
    record.payload.kind === "genetics_cross_plan" &&
    (record.payload.parents || []).some((parent) => !parent.recordId)
  );
}
export function libraryEntryLabel(record: GeneticsRecord, records: GeneticsRecord[]) {
  const duplicates = records.filter(
    (row) =>
      row.payload.kind === ENTRY_KIND &&
      row.title.trim().toLocaleLowerCase() === record.title.trim().toLocaleLowerCase()
  );
  if (duplicates.length < 2) return record.title;
  const context = (row: GeneticsRecord) =>
    [
      ...new Set(
        [
          row.payload.breeder,
          row.payload.sourceName,
          row.payload.species,
          row.payload.cultivar
        ].filter(Boolean)
      )
    ].join(" · ");
  const detail = context(record);
  const needsId =
    !detail || duplicates.some((row) => row.id !== record.id && context(row) === detail);
  return [record.title, detail, needsId ? `ID ${record.id.slice(-8)}` : ""]
    .filter(Boolean)
    .join(" — ");
}
export function newEntry(
  catalog: GeneticsCatalog,
  entryType: GeneticsEntryType
): GeneticsDraft {
  return {
    title: "",
    growId: null,
    plantId: null,
    payload: { kind: ENTRY_KIND, schemaVersion: 1, catalog, entryType, label: "" }
  };
}
export function crossFlowText(record: GeneticsRecord, records: GeneticsRecord[]) {
  const parents = record.payload.parents || [];
  const label = isFuturePlan(record)
    ? "Future plan"
    : record.payload.kind === "genetics_cross_plan"
      ? "Proposed pairing"
      : "Recorded cross";
  const children =
    record.payload.kind === "genetics_cross_event"
      ? (record.payload.offspringRecordIds || []).map((id) => recordLabel(records, id))
      : [];
  return `Seed parent: ${parentLabel(records, parents[0])}. Pollen parent: ${parentLabel(records, parents[1])}. ${label}: ${record.title}. ${children.length ? `Linked offspring: ${children.join(", ")}.` : "No offspring linked."}`;
}
