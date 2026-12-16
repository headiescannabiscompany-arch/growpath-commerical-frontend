import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Linking, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { Picker } from "@react-native-picker/picker";
import { ScreenBoundary } from "@/components/ScreenBoundary";
import CalendarDateField from "@/components/forms/CalendarDateField";
import { useAppTheme } from "@/theme/appTheme";
import { listPersonalGrows, type PersonalGrow } from "@/api/grows";
import { listPersonalPlants, type PersonalPlant } from "@/api/plants";
import {
  getGeneticsRecord,
  listGeneticsCatalog,
  saveGeneticsRecord
} from "@/api/geneticsCatalog";
import GeneticsCrossFlow from "./GeneticsCrossFlow";
import {
  ENTRY_KIND,
  displayCatalogDate,
  isFuturePlan,
  parentLabel,
  newEntry,
  libraryEntryLabel,
  recordLabel,
  searchLibrary,
  unknown,
  type GeneticsCatalog,
  type GeneticsDraft,
  type GeneticsEntryType,
  type GeneticsParent,
  type GeneticsPayload,
  type GeneticsRecord
} from "./catalogContract";

export type GeneticsCatalogScreenProps = {
  catalog: GeneticsCatalog;
  title: string;
  defaultEntryType?: GeneticsEntryType;
  showSpecies?: boolean;
  traitExamples?: string;
};

function Action({
  children,
  onPress,
  disabled = false,
  selected
}: {
  children: string;
  onPress: () => void;
  disabled?: boolean;
  selected?: boolean;
}) {
  const { palette } = useAppTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={children}
      aria-pressed={selected}
      accessibilityState={{ disabled, ...(selected === undefined ? {} : { selected }) }}
      disabled={disabled}
      onPress={onPress}
      style={{
        borderWidth: selected ? 2 : 1,
        borderColor: palette.accent,
        backgroundColor: palette.surface,
        borderRadius: 9,
        padding: selected ? 11 : 12,
        opacity: disabled ? 0.5 : 1,
        minHeight: 44
      }}
    >
      <Text style={{ color: palette.accent, fontWeight: "700" }}>{children}</Text>
    </Pressable>
  );
}
function Field({
  label,
  value = "",
  onChange,
  multiline = false,
  maxLength = 4000
}: {
  label: string;
  value?: string;
  onChange: (value: string) => void;
  multiline?: boolean;
  maxLength?: number;
}) {
  const { palette } = useAppTheme();
  return (
    <View style={{ gap: 5 }}>
      <Text style={{ color: palette.text, fontWeight: "600" }}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChange}
        multiline={multiline}
        maxLength={maxLength}
        style={{
          borderWidth: 1,
          borderColor: palette.border,
          backgroundColor: palette.surface,
          color: palette.text,
          borderRadius: 8,
          padding: 12,
          minHeight: multiline ? 80 : 44
        }}
      />
    </View>
  );
}
function Choice({
  label,
  value = "",
  items,
  onChange
}: {
  label: string;
  value?: string;
  items: Array<{ value: string; label: string }>;
  onChange: (value: string) => void;
}) {
  const { palette } = useAppTheme();
  return (
    <View>
      <Text style={{ color: palette.text, fontWeight: "600" }}>{label}</Text>
      <Picker
        accessibilityLabel={label}
        selectedValue={value}
        onValueChange={(next) => onChange(String(next))}
        style={{ color: palette.text, backgroundColor: palette.surface }}
      >
        {items.map((item) => (
          <Picker.Item key={item.value} value={item.value} label={item.label} />
        ))}
      </Picker>
    </View>
  );
}
function SourceLink({ url }: { url?: string }) {
  const { palette } = useAppTheme();
  const [error, setError] = useState("");
  if (!url || !/^https?:\/\//i.test(url)) return null;
  return (
    <View>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={`Open source ${url}`}
        onPress={() => {
          void Linking.openURL(url).catch(() =>
            setError("The source link could not open.")
          );
        }}
      >
        <Text style={{ color: palette.link, paddingVertical: 8 }}>{url}</Text>
      </Pressable>
      {error ? (
        <Text accessibilityRole="alert" style={{ color: palette.danger }}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}
function EntryFacts({ entry }: { entry: GeneticsRecord }) {
  const { palette } = useAppTheme();
  return (
    <View style={{ gap: 5 }}>
      <Text style={{ color: palette.text, fontWeight: "700" }}>{entry.title}</Text>
      {(
        [
          ["Species", entry.payload.species],
          ["Breeder", entry.payload.breeder],
          ["Cultivar", entry.payload.cultivar],
          ["Parentage", entry.payload.parentage],
          ["Source", entry.payload.sourceName]
        ] as const
      ).map(([label, value]) => (
        <Text key={label} style={{ color: palette.textSoft }}>
          {label}: {unknown(value)}
        </Text>
      ))}
      <Text style={{ color: palette.textMuted }}>
        User-entered provenance. A label does not verify genetic identity.
      </Text>
      <SourceLink url={entry.payload.sourceUrl} />
      {entry.payload.provenanceNotes ? (
        <Text style={{ color: palette.textSoft }}>{entry.payload.provenanceNotes}</Text>
      ) : null}
    </View>
  );
}
function LibraryChoice({
  label,
  records,
  selectedId,
  onSelect,
  exclude = []
}: {
  label: string;
  records: GeneticsRecord[];
  selectedId?: string;
  onSelect: (id: string) => void;
  exclude?: string[];
}) {
  const [query, setQuery] = useState("");
  const [visibleCount, setVisibleCount] = useState(8);
  const { palette } = useAppTheme();
  const matches = searchLibrary(records, query).filter(
    (row) => !exclude.includes(row.id)
  );
  return (
    <View style={{ gap: 8 }}>
      <Field
        label={`Search ${label.toLowerCase()}`}
        value={query}
        onChange={(value) => {
          setQuery(value);
          setVisibleCount(8);
        }}
        maxLength={240}
      />
      <Text style={{ color: palette.text }}>
        {label}: {selectedId ? recordLabel(records, selectedId) : "Choose a saved record"}
      </Text>
      {matches.slice(0, visibleCount).map((row) => (
        <Action
          key={row.id}
          onPress={() => onSelect(row.id)}
        >{`Select ${label.toLowerCase()}: ${libraryEntryLabel(row, records)}`}</Action>
      ))}
      {matches.length > visibleCount ? (
        <Action onPress={() => setVisibleCount((count) => count + 8)}>
          {`Show more ${label.toLowerCase()} matches`}
        </Action>
      ) : null}
      <Text style={{ color: palette.textMuted }}>
        {matches.length
          ? `Showing ${Math.min(visibleCount, matches.length)} of ${matches.length} matching records.`
          : "No saved records match. Try a different label, breeder or cultivar."}
      </Text>
    </View>
  );
}

function PlanParentField({
  parent,
  label,
  records,
  onChange
}: {
  parent: GeneticsParent;
  label: string;
  records: GeneticsRecord[];
  onChange: (parent: GeneticsParent) => void;
}) {
  return (
    <View style={{ gap: 8 }}>
      <Choice
        label={`${label} source`}
        value={parent.referenceKind || "library"}
        items={[
          { value: "library", label: "Choose an existing seed record" },
          { value: "missing", label: "Not in seed library" },
          { value: "ambiguous", label: "Identity unconfirmed" },
          { value: "future", label: "Future cross — not yet recorded" }
        ]}
        onChange={(value) =>
          onChange(
            value === "library"
              ? { role: parent.role, recordId: "" }
              : {
                  role: parent.role,
                  referenceKind: value as GeneticsParent["referenceKind"],
                  referenceLabel: parent.referenceLabel || ""
                }
          )
        }
      />
      {parent.referenceKind ? (
        <Field
          label={`${label} reference label`}
          value={parent.referenceLabel}
          maxLength={240}
          onChange={(referenceLabel) => onChange({ ...parent, referenceLabel })}
        />
      ) : (
        <LibraryChoice
          label={label}
          records={records}
          selectedId={parent.recordId}
          onSelect={(recordId) => onChange({ role: parent.role, recordId })}
        />
      )}
    </View>
  );
}

export default function GeneticsCatalogScreen({
  catalog,
  title,
  defaultEntryType = "pack",
  showSpecies = catalog === "plant",
  traitExamples = "Growth, aroma, flavor, profile or reported effects"
}: GeneticsCatalogScreenProps) {
  const { palette } = useAppTheme();
  const [records, setRecords] = useState<GeneticsRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [mode, setMode] = useState<"library" | "compare" | "crosses">("library");
  const [search, setSearch] = useState("");
  const [crossSearch, setCrossSearch] = useState("");
  const [crossView, setCrossView] = useState<"list" | "flowcharts">("list");
  const [selected, setSelected] = useState<GeneticsRecord | null>(null);
  const [draft, setDraft] = useState<GeneticsDraft | null>(null);
  const [editing, setEditing] = useState<GeneticsRecord | null>(null);
  const [editablePlanParents, setEditablePlanParents] = useState<boolean[]>([]);
  const [details, setDetails] = useState(false);
  const [seedParent, setSeedParent] = useState("");
  const [pollenParent, setPollenParent] = useState("");
  const [grows, setGrows] = useState<PersonalGrow[]>([]);
  const [plants, setPlants] = useState<PersonalPlant[]>([]);
  const [linkError, setLinkError] = useState("");
  const [linkRetry, setLinkRetry] = useState(0);
  const alive = useRef(true);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const detailRef = useRef<React.ComponentRef<typeof View>>(null);
  const detailTop = useRef(0);
  const revealSelected = useCallback(() => {
    // Web may scroll the page as well as the inner ScrollView.
    const element = detailRef.current as
      | (View & {
          scrollIntoView?: (options: { block: "start"; behavior: "smooth" }) => void;
        })
      | null;
    if (element?.scrollIntoView) {
      element.scrollIntoView({ block: "start", behavior: "smooth" });
    } else {
      scrollRef.current?.scrollTo({ y: detailTop.current, animated: true });
    }
  }, []);
  useEffect(() => {
    if (!selected || draft) return;
    const frame = requestAnimationFrame(revealSelected);
    return () => cancelAnimationFrame(frame);
  }, [selected, draft, revealSelected]);
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await listGeneticsCatalog(catalog);
      if (alive.current) {
        setRecords(rows);
        setLoadFailed(false);
        setError("");
      }
    } catch (_) {
      if (alive.current) {
        setLoadFailed(true);
        setError("The library could not load. Your draft is still here. Retry loading.");
      }
    } finally {
      if (alive.current) setLoading(false);
    }
  }, [catalog]);
  useEffect(() => {
    alive.current = true;
    void load();
    return () => {
      alive.current = false;
    };
  }, [load]);
  const needsLinks = Boolean(
    draft && (details || draft.payload.kind === "genetics_catalog_observation")
  );
  useEffect(() => {
    if (!needsLinks) return;
    let active = true;
    setLinkError("");
    Promise.all([
      listPersonalGrows({ throwOnError: true }),
      listPersonalPlants({ growId: draft?.growId || undefined, throwOnError: true })
    ])
      .then(([growRows, plantRows]) => {
        if (active) {
          setGrows(growRows);
          setPlants(plantRows);
        }
      })
      .catch(() => {
        if (active) {
          setPlants([]);
          setLinkError(
            "Grow and plant choices could not load. Retry, or use an actual plant tag / sample reference."
          );
        }
      });
    return () => {
      active = false;
    };
  }, [needsLinks, draft?.growId, linkRetry]);
  const library = useMemo(() => searchLibrary(records, search), [records, search]);
  const libraryTotal = records.filter((row) => row.payload.kind === ENTRY_KIND).length;
  const crossRecords = records.filter((row) =>
    ["genetics_cross_plan", "genetics_cross_event"].includes(row.payload.kind)
  );
  const crossTerms = crossSearch.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  const matchingCrosses = crossRecords.filter((cross) => {
    if (!crossTerms.length) return true;
    const text = [
      cross.title,
      ...(cross.payload.parents || []).map((parent) => parentLabel(records, parent))
    ]
      .join(" ")
      .toLocaleLowerCase();
    return crossTerms.every((term) => text.includes(term));
  });
  const countsReady = !loading && !loadFailed;
  const card = {
    padding: 16,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 12,
    backgroundColor: palette.surface,
    gap: 10
  } as const;
  const row = { flexDirection: "row", flexWrap: "wrap", gap: 8 } as const;
  const body = { color: palette.textSoft, lineHeight: 21 };
  const heading = { color: palette.text, fontSize: 20, fontWeight: "700" } as const;
  function start(next: GeneticsDraft, prior: GeneticsRecord | null = null) {
    setEditablePlanParents(
      catalog === "cannabis" && next.payload.kind === "genetics_cross_plan"
        ? (next.payload.parents || []).map((parent) => !parent.recordId)
        : []
    );
    setDraft(JSON.parse(JSON.stringify(next)));
    setEditing(prior);
    setSelected(null);
    setError("");
    setNotice("");
    setDetails(Boolean(prior));
  }
  function patch(values: Partial<GeneticsPayload>) {
    setDraft((current) =>
      current ? { ...current, payload: { ...current.payload, ...values } } : current
    );
  }
  async function open(id: string) {
    setPending(true);
    setError("");
    setNotice("");
    try {
      const saved = await getGeneticsRecord(catalog, id);
      if (alive.current) {
        setSelected(saved);
        setDraft(null);
        setEditing(null);
      }
    } catch (_) {
      if (alive.current)
        setError("This record could not be reopened. Retry from the library.");
    } finally {
      if (alive.current) setPending(false);
    }
  }
  async function save() {
    if (!draft || pending) return;
    if (draft.payload.kind === ENTRY_KIND && !draft.payload.label?.trim()) {
      setError("Enter the pack, seed lot or cultivar label.");
      return;
    }
    setPending(true);
    setError("");
    setNotice("");
    try {
      const saved = await saveGeneticsRecord(catalog, draft, editing);
      if (!alive.current) return;
      setRecords((current) => [saved, ...current.filter((item) => item.id !== saved.id)]);
      setSelected(saved);
      setDraft(null);
      setEditing(null);
      setNotice(
        isFuturePlan(saved) ? "Saved to Future plans." : "Saved to your library."
      );
    } catch (failure: any) {
      if (alive.current)
        setError(
          `${failure?.message || "Save could not be confirmed."} Your draft is kept. ${editing ? "If this record changed elsewhere, discard this draft and reopen it before saving." : "If the connection failed, refresh the library and check for the record before saving again."}`
        );
    } finally {
      if (alive.current) setPending(false);
    }
  }
  function childDraft(kind: "genetics_catalog_claim" | "genetics_catalog_observation") {
    if (!selected) return;
    start({
      title: `${kind === "genetics_catalog_claim" ? "Source claim" : "Observation"}: ${selected.title}`,
      growId: selected.growId,
      plantId: selected.plantId,
      payload: {
        kind,
        schemaVersion: 1,
        catalog,
        subjectRecordId: selected.id,
        ...(kind === "genetics_catalog_claim" ? { sourceKind: "breeder" as const } : {})
      }
    });
  }
  function planDraft() {
    const parentTitle = (id: string) => {
      const label = recordLabel(records, id);
      return label.length > 100 ? `${label.slice(0, 99)}…` : label;
    };
    start({
      title: `${parentTitle(seedParent)} × ${parentTitle(pollenParent)}`,
      payload: {
        kind: "genetics_cross_plan",
        catalog,
        schemaVersion: 1,
        state: "proposed",
        parents: [
          { recordId: seedParent, role: "seed_parent" },
          { recordId: pollenParent, role: "pollen_parent" }
        ],
        traitGoals: ""
      }
    });
  }
  function futurePlanDraft() {
    start({
      title: "",
      payload: {
        kind: "genetics_cross_plan",
        catalog,
        schemaVersion: 1,
        state: "proposed",
        parents: [
          { role: "seed_parent", referenceLabel: "", referenceKind: "missing" },
          { role: "pollen_parent", referenceLabel: "", referenceKind: "missing" }
        ],
        traitGoals: ""
      }
    });
  }
  function recordCross(plan: GeneticsRecord) {
    if (isFuturePlan(plan)) return;
    start({
      title: plan.title,
      payload: {
        kind: "genetics_cross_event",
        catalog,
        schemaVersion: 1,
        state: "recorded",
        parents: (plan.payload.parents || []).map((parent) => ({ ...parent })),
        planId: plan.id,
        occurredAt: "",
        offspringRecordIds: []
      }
    });
  }
  const p = draft?.payload;
  const selectedKind = selected?.payload.kind;
  return (
    <ScreenBoundary title={title} showBack backFallbackHref="/home/personal/tools">
      <ScrollView
        ref={scrollRef}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          padding: 16,
          gap: 16,
          maxWidth: 900,
          width: "100%",
          alignSelf: "center",
          paddingBottom: 48
        }}
      >
        <Text accessibilityRole="header" style={[heading, { fontSize: 26 }]}>
          {title}
        </Text>
        <Text style={body}>
          Save the label now. Add provenance and observations as you learn more, then
          compare saved parents and keep track of pairings and offspring.
        </Text>
        <View style={row}>
          {(
            [
              ["library", "Seed library"],
              ["compare", "Compare parents"],
              ["crosses", "Crosses and flowcharts"]
            ] as const
          ).map(([value, label]) => (
            <Action
              key={value}
              selected={mode === value}
              disabled={pending || Boolean(draft)}
              onPress={() => {
                setMode(value);
                setSelected(null);
                setNotice("");
              }}
            >
              {label}
            </Action>
          ))}
        </View>
        {error ? (
          <Text accessibilityRole="alert" style={{ color: palette.danger }}>
            {error}
          </Text>
        ) : null}
        {notice ? (
          <Text accessibilityLiveRegion="polite" style={{ color: palette.success }}>
            {notice}
          </Text>
        ) : null}
        {loading ? <Text style={body}>Loading saved records…</Text> : null}
        {loadFailed && !loading && records.length > 0 ? (
          <Text style={body}>
            Showing previously loaded records. Refresh library to retry.
          </Text>
        ) : null}
        <Action
          disabled={loading || pending}
          onPress={() => {
            void load();
          }}
        >
          Refresh library
        </Action>

        {draft && p ? (
          <View style={card}>
            <Text accessibilityRole="header" style={heading}>
              {editing
                ? "Edit saved record"
                : p.kind === ENTRY_KIND
                  ? "Add to your seed library"
                  : p.kind === "genetics_cross_plan"
                    ? "Propose a pairing"
                    : p.kind === "genetics_cross_event"
                      ? "Record a completed cross"
                      : p.kind === "genetics_catalog_claim"
                        ? "Add a sourced claim"
                        : "Record a direct observation"}
            </Text>
            <Text style={body}>Unsaved draft</Text>
            {p.kind === ENTRY_KIND ? (
              <>
                <Field
                  label="Pack, seed lot or cultivar label"
                  value={p.label}
                  maxLength={240}
                  onChange={(label) => {
                    patch({ label });
                    setDraft((current) =>
                      current ? { ...current, title: label } : current
                    );
                  }}
                />
                <Text style={body}>
                  Only the label is required. Missing details remain unknown.
                </Text>
                <Action onPress={() => setDetails(!details)}>
                  {details ? "Hide optional details" : "Add optional details"}
                </Action>
                {details ? (
                  <>
                    <Choice
                      label="Record type"
                      value={p.entryType}
                      onChange={(entryType) =>
                        patch({ entryType: entryType as GeneticsEntryType })
                      }
                      items={[
                        { value: "pack", label: "Purchased pack" },
                        { value: "seed_lot", label: "Seed lot" },
                        { value: "cultivar", label: "Cultivar" }
                      ]}
                    />
                    {showSpecies ? (
                      <Field
                        label="Species (optional)"
                        value={p.species}
                        maxLength={240}
                        onChange={(species) => patch({ species })}
                      />
                    ) : null}
                    <Field
                      label="Breeder (optional)"
                      value={p.breeder}
                      maxLength={240}
                      onChange={(breeder) => patch({ breeder })}
                    />
                    <Field
                      label="Cultivar (optional)"
                      value={p.cultivar}
                      maxLength={240}
                      onChange={(cultivar) => patch({ cultivar })}
                    />
                    <Field
                      label="Source name (optional)"
                      value={p.sourceName}
                      maxLength={240}
                      onChange={(sourceName) => patch({ sourceName })}
                    />
                    <Field
                      label="Source link (optional)"
                      value={p.sourceUrl}
                      maxLength={2000}
                      onChange={(sourceUrl) => patch({ sourceUrl })}
                    />
                    <Field
                      label="Reported parentage (optional)"
                      value={p.parentage}
                      maxLength={2000}
                      onChange={(parentage) => patch({ parentage })}
                      multiline
                    />
                    <Field
                      label="Provenance notes (optional)"
                      value={p.provenanceNotes}
                      onChange={(provenanceNotes) => patch({ provenanceNotes })}
                      multiline
                    />
                    <Text style={body}>
                      These are user-entered claims. Add separate sourced claims for
                      breeder or published descriptions and direct observations for an
                      actual plant or sample.
                    </Text>
                  </>
                ) : null}
              </>
            ) : (
              <>
                <Field
                  label="Record title"
                  value={draft.title}
                  maxLength={240}
                  onChange={(next) =>
                    setDraft((current) =>
                      current ? { ...current, title: next } : current
                    )
                  }
                />
                {p.kind === "genetics_catalog_claim" ||
                p.kind === "genetics_catalog_observation" ? (
                  <>
                    <Text style={body}>
                      Catalog entry: {recordLabel(records, p.subjectRecordId)}
                    </Text>
                    <Field
                      label="Trait or topic"
                      value={p.trait}
                      maxLength={240}
                      onChange={(trait) => patch({ trait })}
                    />
                    <Text style={body}>
                      {traitExamples}. Keep units and context with any measurement.
                    </Text>
                    <Field
                      label={
                        p.kind === "genetics_catalog_claim"
                          ? "Claim as reported"
                          : "What you directly observed"
                      }
                      value={p.value}
                      onChange={(value) => patch({ value })}
                      multiline
                    />
                    {p.kind === "genetics_catalog_claim" ? (
                      <>
                        <Choice
                          label="Source type"
                          value={p.sourceKind}
                          onChange={(sourceKind) =>
                            patch({
                              sourceKind: sourceKind as GeneticsPayload["sourceKind"]
                            })
                          }
                          items={[
                            { value: "breeder", label: "Breeder description" },
                            { value: "published", label: "Published claim" },
                            { value: "package_label", label: "Package label" },
                            { value: "user_claim", label: "User claim" }
                          ]}
                        />
                        <Field
                          label="Source / publisher"
                          value={p.sourceTitle}
                          maxLength={240}
                          onChange={(sourceTitle) => patch({ sourceTitle })}
                        />
                        <Field
                          label="Source link"
                          value={p.sourceUrl}
                          maxLength={2000}
                          onChange={(sourceUrl) => patch({ sourceUrl })}
                        />
                        <Text style={body}>
                          Breeder and published claims require a link. Claims are not
                          measured outcomes for your seeds.
                        </Text>
                        <Field
                          label="Release or study scope (optional)"
                          value={p.scope}
                          maxLength={500}
                          onChange={(scope) => patch({ scope })}
                        />
                      </>
                    ) : (
                      <>
                        <CalendarDateField
                          label="Observation date"
                          accessibilityLabel="Observation date"
                          value={p.observedAt || ""}
                          onChange={(observedAt) => patch({ observedAt })}
                        />
                        <Field
                          label="Actual plant tag or sample reference"
                          value={p.sampleRef}
                          maxLength={240}
                          onChange={(sampleRef) => patch({ sampleRef })}
                        />
                        <Text style={body}>
                          Identify the actual plant or sample, or select an existing plant
                          below. Observations apply to that subject only.
                        </Text>
                      </>
                    )}
                  </>
                ) : (
                  <>
                    {(p.parents || []).map((parent, index) => (
                      <View key={index} style={{ gap: 8 }}>
                        <Text style={body}>
                          {index === 0 ? "Seed" : "Pollen"} parent:{" "}
                          {parentLabel(records, parent)}
                        </Text>
                        {editablePlanParents[index] &&
                        p.kind === "genetics_cross_plan" ? (
                          <PlanParentField
                            parent={parent}
                            label={`${index === 0 ? "Seed" : "Pollen"} parent`}
                            records={records}
                            onChange={(next) =>
                              patch({
                                parents: p.parents?.map((value, i) =>
                                  i === index ? next : value
                                )
                              })
                            }
                          />
                        ) : null}
                        {p.kind === "genetics_cross_event" ? (
                          <Field
                            label={`${index === 0 ? "Seed" : "Pollen"} parent actual plant tag or sample`}
                            value={parent.sampleRef}
                            maxLength={240}
                            onChange={(sampleRef) =>
                              patch({
                                parents: p.parents?.map((value, i) =>
                                  i === index ? { ...value, sampleRef } : value
                                )
                              })
                            }
                          />
                        ) : null}
                      </View>
                    ))}
                    {p.kind === "genetics_cross_plan" ? (
                      <>
                        <Field
                          label="Trait goals"
                          value={p.traitGoals}
                          onChange={(traitGoals) => patch({ traitGoals })}
                          multiline
                        />
                        <Text style={body}>
                          This saves a proposal. Goals are intentions; offspring outcomes
                          are not guaranteed.
                        </Text>
                        {catalog === "cannabis" ? (
                          <Text style={body}>
                            Missing or future parents stay on this plan only. They do not
                            add seeds to your library or record a completed cross.
                          </Text>
                        ) : null}
                      </>
                    ) : (
                      <>
                        <CalendarDateField
                          label="Completed cross date"
                          accessibilityLabel="Completed cross date"
                          value={p.occurredAt || ""}
                          onChange={(occurredAt) => patch({ occurredAt })}
                        />
                        <Text style={body}>
                          Save only a cross you actually recorded. The original proposal
                          remains a separate record.
                        </Text>
                        <LibraryChoice
                          label="Offspring"
                          records={records}
                          exclude={[
                            ...(p.parents || []).flatMap((parent) =>
                              parent.recordId ? [parent.recordId] : []
                            ),
                            ...(p.offspringRecordIds || [])
                          ]}
                          onSelect={(id) =>
                            patch({
                              offspringRecordIds: [...(p.offspringRecordIds || []), id]
                            })
                          }
                        />
                        {(p.offspringRecordIds || []).map((id) => (
                          <Action
                            key={id}
                            onPress={() =>
                              patch({
                                offspringRecordIds: p.offspringRecordIds?.filter(
                                  (value) => value !== id
                                )
                              })
                            }
                          >{`Remove offspring link: ${recordLabel(records, id)}`}</Action>
                        ))}
                        <Text style={body}>
                          Offspring links are optional. Save a new seed lot in the library
                          first, then edit this cross to link it.
                        </Text>
                      </>
                    )}
                  </>
                )}
                <Field
                  label="Context and limitations (optional)"
                  value={p.notes}
                  onChange={(notes) => patch({ notes })}
                  multiline
                />
              </>
            )}
            {needsLinks &&
            [ENTRY_KIND, "genetics_catalog_observation"].includes(p.kind) ? (
              <View style={{ gap: 8 }}>
                <Choice
                  label="Grow (optional)"
                  value={draft.growId || ""}
                  onChange={(growId) =>
                    setDraft((current) =>
                      current
                        ? { ...current, growId: growId || null, plantId: null }
                        : current
                    )
                  }
                  items={[
                    { value: "", label: "No grow link" },
                    ...grows.map((grow) => ({
                      value: String(grow.id || (grow as any)._id),
                      label: grow.name || "Unnamed grow"
                    }))
                  ]}
                />
                <Choice
                  label="Plant (optional)"
                  value={draft.plantId || ""}
                  onChange={(plantId) =>
                    setDraft((current) =>
                      current ? { ...current, plantId: plantId || null } : current
                    )
                  }
                  items={[
                    { value: "", label: "No plant link" },
                    ...plants.map((plant) => ({
                      value: String(plant.id || (plant as any)._id),
                      label: plant.name || "Unnamed plant"
                    }))
                  ]}
                />
                {linkError ? (
                  <>
                    <Text accessibilityRole="alert" style={{ color: palette.danger }}>
                      {linkError}
                    </Text>
                    <Action onPress={() => setLinkRetry((value) => value + 1)}>
                      Retry grow and plant choices
                    </Action>
                  </>
                ) : null}
              </View>
            ) : null}
            <View style={row}>
              <Action
                disabled={pending}
                onPress={() => {
                  void save();
                }}
              >
                {pending
                  ? "Saving…"
                  : p.kind === "genetics_cross_event"
                    ? "Save recorded cross"
                    : p.kind === "genetics_cross_plan"
                      ? "Save proposed pairing"
                      : "Save record"}
              </Action>
              <Action
                disabled={pending}
                onPress={() => {
                  setDraft(null);
                  setSelected(editing);
                  setEditing(null);
                  setError("");
                }}
              >
                Discard draft
              </Action>
            </View>
            {editing && error ? (
              <Action
                disabled={pending}
                onPress={() => {
                  void open(editing.id);
                }}
              >
                Discard draft and reopen saved record
              </Action>
            ) : null}
          </View>
        ) : null}

        {!draft && selected ? (
          <View
            key={selected.id}
            ref={detailRef}
            style={card}
            onLayout={({ nativeEvent }) => {
              detailTop.current = Math.max(0, nativeEvent.layout.y - 12);
            }}
          >
            <Text
              accessibilityRole="header"
              accessibilityLiveRegion="polite"
              style={heading}
            >
              Saved record
            </Text>
            {selectedKind === ENTRY_KIND ? (
              <EntryFacts entry={selected} />
            ) : (
              <>
                <Text style={heading}>{selected.title}</Text>
                {["genetics_cross_plan", "genetics_cross_event"].includes(
                  selectedKind || ""
                ) ? (
                  <GeneticsCrossFlow record={selected} records={records} />
                ) : (
                  <>
                    <Text style={body}>
                      {selectedKind === "genetics_catalog_claim"
                        ? "Sourced claim"
                        : "Direct observation"}
                      : {selected.payload.trait}
                    </Text>
                    <Text style={body}>{selected.payload.value}</Text>
                    {selectedKind === "genetics_catalog_claim" ? (
                      <>
                        <Text style={body}>
                          Source: {selected.payload.sourceTitle}. Scope:{" "}
                          {unknown(selected.payload.scope)}
                        </Text>
                        <SourceLink url={selected.payload.sourceUrl} />
                      </>
                    ) : (
                      <Text style={body}>
                        Subject:{" "}
                        {selected.payload.sampleRef ||
                          (selected.plantId
                            ? `Linked plant ${selected.plantId}`
                            : "Unknown")}
                        . Date: {displayCatalogDate(selected.payload.observedAt)}
                      </Text>
                    )}
                    <Action
                      disabled={pending}
                      onPress={() => {
                        if (selected.payload.subjectRecordId)
                          void open(selected.payload.subjectRecordId);
                      }}
                    >
                      Open catalog entry
                    </Action>
                  </>
                )}
                {selected.payload.notes ? (
                  <Text style={body}>{selected.payload.notes}</Text>
                ) : null}
              </>
            )}
            <View style={row}>
              <Action disabled={pending} onPress={() => start(selected, selected)}>
                Edit this record
              </Action>
              <Action
                disabled={pending}
                onPress={() => {
                  setSelected(null);
                  setNotice("");
                }}
              >
                Close record
              </Action>
            </View>
            {selectedKind === ENTRY_KIND ? (
              <>
                <View style={row}>
                  <Action onPress={() => childDraft("genetics_catalog_claim")}>
                    Add sourced claim
                  </Action>
                  <Action onPress={() => childDraft("genetics_catalog_observation")}>
                    Add direct observation
                  </Action>
                </View>
                {(
                  [
                    ["genetics_catalog_claim", "Sourced claims"],
                    ["genetics_catalog_observation", "Direct observations"]
                  ] as const
                ).map(([kind, label]) => (
                  <View key={kind} style={{ gap: 8 }}>
                    <Text style={heading}>{label}</Text>
                    {records.filter(
                      (item) =>
                        item.payload.kind === kind &&
                        item.payload.subjectRecordId === selected.id
                    ).length ? (
                      records
                        .filter(
                          (item) =>
                            item.payload.kind === kind &&
                            item.payload.subjectRecordId === selected.id
                        )
                        .map((item) => (
                          <View key={item.id}>
                            <Text style={body}>
                              {item.payload.trait}: {item.payload.value}
                            </Text>
                            <Action
                              disabled={pending}
                              onPress={() => {
                                void open(item.id);
                              }}
                            >{`Open ${label.toLowerCase()}: ${item.payload.trait}`}</Action>
                          </View>
                        ))
                    ) : (
                      <Text style={body}>None recorded. Unknown.</Text>
                    )}
                  </View>
                ))}
                {crossRecords
                  .filter((item) =>
                    item.payload.offspringRecordIds?.includes(selected.id)
                  )
                  .map((item) => (
                    <Action
                      key={item.id}
                      onPress={() => {
                        void open(item.id);
                      }}
                    >{`Open recorded parent cross: ${item.title}`}</Action>
                  ))}
              </>
            ) : null}
            {selectedKind === "genetics_cross_plan" ? (
              <>
                {isFuturePlan(selected) ? (
                  <Text style={body}>
                    Edit this plan to link both parents to existing seed records before
                    recording a completed cross.
                  </Text>
                ) : null}
                <Action
                  disabled={isFuturePlan(selected)}
                  onPress={() => recordCross(selected)}
                >
                  Record a completed cross from this proposal
                </Action>
                {crossRecords
                  .filter((item) => item.payload.planId === selected.id)
                  .map((item) => (
                    <Action
                      key={item.id}
                      onPress={() => {
                        void open(item.id);
                      }}
                    >{`Open completed cross: ${item.title}`}</Action>
                  ))}
              </>
            ) : null}
            {selectedKind === "genetics_cross_event" && selected.payload.planId ? (
              <Action
                onPress={() => {
                  if (selected.payload.planId) void open(selected.payload.planId);
                }}
              >
                Open original proposal
              </Action>
            ) : null}
          </View>
        ) : null}

        {mode === "library" ? (
          <View style={{ gap: 10 }}>
            <Text style={heading}>Your saved seed library</Text>
            <Action
              disabled={pending || Boolean(draft)}
              onPress={() => start(newEntry(catalog, defaultEntryType))}
            >
              {defaultEntryType === "pack"
                ? "Add purchased pack"
                : "Add seed lot or cultivar"}
            </Action>
            <Field
              label="Search your seed library"
              value={search}
              onChange={setSearch}
              maxLength={240}
            />
            {search ? (
              <Action onPress={() => setSearch("")}>Clear seed search</Action>
            ) : null}
            {countsReady ? (
              <Text accessibilityLiveRegion="polite" style={body}>
                {search.trim()
                  ? `${library.length} of ${libraryTotal} seed library entries`
                  : `${libraryTotal} seed library ${libraryTotal === 1 ? "entry" : "entries"}`}
              </Text>
            ) : null}
            {countsReady && !library.length ? (
              <Text style={body}>
                {search.trim()
                  ? "No matching records. Try another label, breeder or cultivar."
                  : "No entries yet. Start with the label on one pack or seed lot."}
              </Text>
            ) : null}
            {library.map((entry) => (
              <View key={entry.id} style={card}>
                <Text style={heading}>{libraryEntryLabel(entry, records)}</Text>
                <Text style={body}>
                  Breeder: {unknown(entry.payload.breeder)} · Parentage:{" "}
                  {unknown(entry.payload.parentage)}
                </Text>
                <Action
                  disabled={pending || Boolean(draft)}
                  onPress={() => {
                    void open(entry.id);
                  }}
                >{`Open ${libraryEntryLabel(entry, records)}`}</Action>
              </View>
            ))}
          </View>
        ) : null}
        {mode === "compare" && !draft ? (
          <View style={{ gap: 16 }}>
            <Text style={heading}>Choose parents from your library</Text>
            <LibraryChoice
              label="Seed parent"
              records={records}
              selectedId={seedParent}
              onSelect={setSeedParent}
            />
            <LibraryChoice
              label="Pollen parent"
              records={records}
              selectedId={pollenParent}
              onSelect={setPollenParent}
            />
            {[seedParent, pollenParent].map((id, index) => {
              const entry = records.find((item) => item.id === id);
              return entry ? (
                <View key={`${index}-${id}`} style={card}>
                  <Text style={heading}>
                    {index === 0 ? "Seed parent candidate" : "Pollen parent candidate"}
                  </Text>
                  <EntryFacts entry={entry} />
                  {records
                    .filter((item) => item.payload.subjectRecordId === id)
                    .map((item) => (
                      <View key={item.id}>
                        <Text style={body}>
                          {item.payload.kind === "genetics_catalog_claim"
                            ? "Claim"
                            : "Observation"}
                          : {item.payload.trait} — {item.payload.value}
                        </Text>
                        <Text style={body}>
                          {item.payload.sourceTitle ||
                            item.payload.sampleRef ||
                            (item.plantId ? "Linked plant" : "Unknown source / subject")}
                        </Text>
                        <SourceLink url={item.payload.sourceUrl} />
                      </View>
                    ))}
                  {!records.some((item) => item.payload.subjectRecordId === id) ? (
                    <Text style={body}>Traits and direct observations: Unknown.</Text>
                  ) : null}
                </View>
              ) : null;
            })}
            <Text style={body}>
              Compare recorded evidence and unknowns. Shared names and appearance do not
              establish genetic identity or guarantee outcomes.
            </Text>
            <Action
              disabled={!seedParent || !pollenParent || pending}
              onPress={planDraft}
            >
              Create proposed pairing
            </Action>
          </View>
        ) : null}
        {mode === "crosses" ? (
          <View style={{ gap: 16 }}>
            <Text style={heading}>Saved proposals and recorded crosses</Text>
            {catalog === "cannabis" ? (
              <Action disabled={pending || Boolean(draft)} onPress={futurePlanDraft}>
                Plan a future pairing
              </Action>
            ) : null}
            <Field
              label="Search crosses by title or parent"
              value={crossSearch}
              onChange={setCrossSearch}
              maxLength={240}
            />
            {crossSearch ? (
              <Action onPress={() => setCrossSearch("")}>Clear cross search</Action>
            ) : null}
            <View style={row}>
              <Action
                selected={crossView === "list"}
                onPress={() => setCrossView("list")}
              >
                List view
              </Action>
              <Action
                selected={crossView === "flowcharts"}
                onPress={() => setCrossView("flowcharts")}
              >
                Flowchart view
              </Action>
            </View>
            <Text style={body}>
              Open a pairing for its full flowchart and details, or choose Flowchart view
              to see parents → pairing → linked offspring for all matches.
            </Text>
            {countsReady ? (
              <Text accessibilityLiveRegion="polite" style={body}>
                {crossTerms.length
                  ? `${matchingCrosses.length} of ${crossRecords.length} pairings`
                  : `${crossRecords.length} saved ${crossRecords.length === 1 ? "pairing" : "pairings"}`}
              </Text>
            ) : null}
            {countsReady && !matchingCrosses.length ? (
              <Text style={body}>
                {crossTerms.length
                  ? "No matching pairings. Try another title or parent, or clear the search."
                  : "No pairings yet. Search your library under Compare parents to create a proposal."}
              </Text>
            ) : null}
            {[
              { title: "Future plans", rows: crossRecords.filter(isFuturePlan) },
              {
                title: "Linked proposals",
                rows: crossRecords.filter(
                  (cross) =>
                    cross.payload.kind === "genetics_cross_plan" && !isFuturePlan(cross)
                )
              },
              {
                title: "Recorded crosses",
                rows: crossRecords.filter(
                  (cross) => cross.payload.kind === "genetics_cross_event"
                )
              }
            ]
              .filter(
                (group) =>
                  group.rows.length ||
                  (countsReady &&
                    (catalog === "cannabis" || group.title !== "Future plans"))
              )
              .map((group) => (
                <View key={group.title} style={{ gap: 16 }}>
                  <Text accessibilityRole="header" style={heading}>
                    {group.title}
                    {countsReady
                      ? ` (${crossTerms.length ? `${group.rows.filter((cross) => matchingCrosses.includes(cross)).length} of ` : ""}${group.rows.length})`
                      : ""}
                  </Text>
                  {group.rows
                    .filter((cross) => matchingCrosses.includes(cross))
                    .map((cross) => (
                      <View key={cross.id} style={card}>
                        {crossView === "flowcharts" ? (
                          <GeneticsCrossFlow record={cross} records={records} />
                        ) : (
                          <View style={{ gap: 5 }}>
                            <Text style={heading}>{cross.title}</Text>
                            <Text style={body}>
                              {isFuturePlan(cross)
                                ? "Future plan · Proposed, parents unresolved"
                                : cross.payload.kind === "genetics_cross_plan"
                                  ? "Proposed pairing · Parents linked"
                                  : `Recorded cross · ${displayCatalogDate(cross.payload.occurredAt)}`}
                            </Text>
                            <Text style={body}>
                              Seed parent:{" "}
                              {parentLabel(records, cross.payload.parents?.[0])}
                            </Text>
                            <Text style={body}>
                              Pollen parent:{" "}
                              {parentLabel(records, cross.payload.parents?.[1])}
                            </Text>
                          </View>
                        )}
                        <Action
                          disabled={pending || Boolean(draft)}
                          onPress={() => {
                            void open(cross.id);
                          }}
                        >{`Open ${isFuturePlan(cross) ? "future plan" : cross.payload.state === "proposed" ? "proposal" : "recorded cross"}: ${cross.title}`}</Action>
                      </View>
                    ))}
                </View>
              ))}
          </View>
        ) : null}
      </ScrollView>
    </ScreenBoundary>
  );
}
