import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import { ApiError } from "@/api/apiRequest";
import {
  GREEN_WASTE_DISPOSAL_METHODS,
  GREEN_WASTE_TYPES,
  getFacilityWasteDetail,
  getFacilityWasteRecords,
  saveFacilityWasteRecord,
  type FacilityWasteDetail,
  type FacilityWasteInput,
  type FacilityWasteSummary,
  type GreenWasteDisposalMethod,
  type GreenWasteItem,
  type GreenWasteType
} from "@/api/greenWaste";
import { useAppTheme, type ThemePalette } from "@/theme/appTheme";
import { radius } from "@/theme/theme";

const wasteLabels: Record<GreenWasteType, string> = {
  trim: "Trim",
  stems: "Stems",
  leaves: "Leaves",
  roots: "Roots",
  whole_plant: "Whole plant",
  soil: "Soil",
  other: "Other"
};

const disposalLabels: Record<GreenWasteDisposalMethod, string> = {
  rendering: "Rendering",
  composting: "Composting",
  municipal_waste: "Municipal waste",
  incineration: "Incineration",
  mixed_material: "Mixed material",
  other: "Other"
};

type ItemDraft = {
  key: number;
  original?: GreenWasteItem;
  wasteType: GreenWasteType | null;
  wet: string;
  dry: string;
};

type Draft = {
  id: string | null;
  items: ItemDraft[];
  method: GreenWasteDisposalMethod | null;
  description: string;
  notes: string;
  savedTotals?: Pick<FacilityWasteDetail, "totalWetWeight" | "totalDryWeight">;
};

const emptyDraft: Draft = {
  id: null,
  items: [],
  method: null,
  description: "",
  notes: ""
};

function editDraft(record: FacilityWasteDetail): Draft {
  return {
    id: record.id,
    items: record.items.map((item, key) => ({
      key,
      original: item,
      wasteType: item.wasteType,
      wet: String(item.wetWeight ?? ""),
      dry: String(item.dryWeight ?? "")
    })),
    method: record.disposalMethod ?? null,
    description: record.disposalDetails ?? "",
    notes: record.notes ?? "",
    savedTotals: {
      totalWetWeight: record.totalWetWeight,
      totalDryWeight: record.totalDryWeight
    }
  };
}

function parseGrams(text: string, original: number | null | undefined) {
  const input = text.trim();
  if (input === String(original ?? "")) return original;
  if (!input) return null;
  if (!/^(?:\d+(?:[.,]\d*)?|[.,]\d+)$/.test(input)) return NaN;
  const weight = Number(input.replace(",", "."));
  return Number.isFinite(weight) ? weight : NaN;
}

function toInput(draft: Draft): FacilityWasteInput {
  if (!draft.method) throw new Error("Choose a disposal method.");
  const items = draft.items.map(({ wasteType, wet, dry, original }, index) => {
    if (!wasteType) throw new Error(`Choose a type for item ${index + 1}.`);
    const wetWeight = parseGrams(wet, original?.wetWeight);
    const dryWeight = parseGrams(dry, original?.dryWeight);
    if (Number.isNaN(wetWeight) || Number.isNaN(dryWeight)) {
      throw new Error(`Enter a nonnegative weight in grams for item ${index + 1}.`);
    }
    return { ...original, wasteType, wetWeight, dryWeight };
  });
  return {
    items,
    disposalMethod: draft.method,
    disposalDetails: draft.description,
    notes: draft.notes
  };
}

type Action = "list" | "detail" | "save";

export function FacilityWasteRecords({
  facilityId,
  canWrite
}: {
  facilityId: string;
  canWrite: boolean;
}) {
  const { palette } = useAppTheme();
  const styles = useMemo(() => createStyles(palette), [palette]);
  const [rows, setRows] = useState<FacilityWasteSummary[] | null>(null);
  const [listFailure, setListFailure] = useState<"records" | "plan" | null>(null);
  const listFailed = listFailure !== null;
  const [draft, setDraft] = useState<Draft | null>(null);
  const [action, setAction] = useState<Action | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [saveUnconfirmed, setSaveUnconfirmed] = useState(false);
  const active = useRef<AbortController | null>(null);
  const nextKey = useRef(0);

  const begin = useCallback((kind: Action) => {
    if (active.current) return null;
    const request = new AbortController();
    active.current = request;
    setAction(kind);
    setError("");
    return request;
  }, []);

  const finish = useCallback((request: AbortController) => {
    if (active.current !== request) return;
    active.current = null;
    setAction(null);
  }, []);

  const clearDeniedAccess = useCallback((issue: unknown) => {
    if (
      !(issue instanceof ApiError) ||
      (issue.status !== 401 && issue.status !== 402 && issue.status !== 403)
    ) {
      return false;
    }
    setRows(null);
    setDraft(null);
    setNotice("");
    setError("");
    setSaveUnconfirmed(false);
    setListFailure(issue.status === 402 ? "plan" : "records");
    return true;
  }, []);

  const readList = useCallback(
    async (signal: AbortSignal) => {
      try {
        const records = await getFacilityWasteRecords(facilityId, signal);
        if (signal.aborted) return;
        setRows(records);
        setListFailure(null);
      } catch (issue) {
        if (signal.aborted || clearDeniedAccess(issue)) return;
        setListFailure("records");
      }
    },
    [clearDeniedAccess, facilityId]
  );

  const load = useCallback(async () => {
    const request = begin("list");
    if (!request) return;
    await readList(request.signal);
    finish(request);
  }, [begin, finish, readList]);

  useEffect(() => {
    void load();
    return () => {
      const request = active.current;
      active.current = null;
      request?.abort();
    };
  }, [load]);

  const canEdit = canWrite && rows !== null && !listFailed && !action;
  const locked = Boolean(action) || !canWrite;

  async function openRecord(id: string) {
    if (!canEdit) return;
    const request = begin("detail");
    if (!request) return;
    setNotice("");
    try {
      const record = await getFacilityWasteDetail(facilityId, id, request.signal);
      if (request.signal.aborted) return;
      nextKey.current = record.items.length;
      setDraft(editDraft(record));
    } catch (issue) {
      if (request.signal.aborted || clearDeniedAccess(issue)) return;
      setError("Could not open this waste record.");
    } finally {
      finish(request);
    }
  }

  function startRecord() {
    if (!canEdit || active.current) return;
    nextKey.current = 0;
    setNotice("");
    setError("");
    setDraft(emptyDraft);
  }

  function changeDraft(changes: Partial<Draft>) {
    if (locked || active.current) return;
    setDraft((current) => current && { ...current, ...changes });
  }

  function changeItem(key: number, changes: Partial<ItemDraft>) {
    if (locked || active.current) return;
    setDraft(
      (current) =>
        current && {
          ...current,
          items: current.items.map((item) =>
            item.key === key ? { ...item, ...changes } : item
          )
        }
    );
  }

  function addItem() {
    if (locked || active.current) return;
    const item = { key: nextKey.current++, wasteType: null, wet: "", dry: "" };
    setDraft((current) => current && { ...current, items: [...current.items, item] });
  }

  async function save() {
    if (locked || !draft || active.current || saveUnconfirmed) return;
    let input: FacilityWasteInput;
    try {
      input = toInput(draft);
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : "Review this waste record.");
      return;
    }
    const request = begin("save");
    if (!request) return;
    try {
      await saveFacilityWasteRecord(facilityId, draft.id, input, request.signal);
      if (request.signal.aborted) return;
      setDraft(null);
      setNotice("Waste record saved.");
      await readList(request.signal);
    } catch (issue) {
      if (request.signal.aborted || clearDeniedAccess(issue)) return;
      const declined =
        issue instanceof ApiError &&
        issue.status !== null &&
        [400, 404, 409, 422].includes(issue.status);
      setSaveUnconfirmed(!declined);
      setError(
        declined
          ? "Could not save this waste record."
          : "Could not confirm the save. Check the list before saving again."
      );
    } finally {
      finish(request);
    }
  }

  function closeDraft() {
    setDraft(null);
    setError("");
    if (saveUnconfirmed) {
      setSaveUnconfirmed(false);
      void load();
    }
  }

  function button(
    label: string,
    onPress: () => void,
    disabled = false,
    selected?: boolean,
    name = label
  ) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={name}
        accessibilityState={{ disabled, selected }}
        disabled={disabled}
        onPress={onPress}
        style={[styles.button, selected && styles.selected, disabled && styles.disabled]}
      >
        <Text style={styles.buttonText}>{label}</Text>
      </Pressable>
    );
  }

  function field(
    label: string,
    value: string,
    onChangeText: (value: string) => void,
    numeric = false
  ) {
    return (
      <View style={styles.field}>
        <Text style={styles.muted}>{label}</Text>
        <TextInput
          accessibilityLabel={label}
          editable={!locked}
          keyboardType={numeric ? "decimal-pad" : "default"}
          multiline={!numeric}
          onChangeText={onChangeText}
          style={styles.input}
          value={value}
        />
      </View>
    );
  }

  return (
    <View style={styles.card}>
      <Text accessibilityRole="header" aria-level={2} style={styles.header}>
        Waste records
      </Text>
      <Text style={styles.muted}>Record tracking for this facility.</Text>
      {notice ? (
        <Text accessibilityLiveRegion="polite" style={styles.label}>
          {notice}
        </Text>
      ) : null}
      {error ? (
        <Text accessibilityRole="alert" style={styles.alert}>
          {error}
        </Text>
      ) : null}

      {draft && canWrite ? (
        <>
          <Text accessibilityRole="header" aria-level={3} style={styles.label}>
            {draft.id ? "Edit waste record" : "New waste record"}
          </Text>
          {draft.savedTotals ? (
            <Text style={styles.muted}>
              Saved weights. Wet {formatWeight(draft.savedTotals.totalWetWeight)} · Dry{" "}
              {formatWeight(draft.savedTotals.totalDryWeight)}
            </Text>
          ) : null}
          {draft.items.map((item, index) => (
            <View key={item.key} style={styles.row}>
              <Text style={styles.label}>Item {index + 1}</Text>
              {item.original?.plantIdentifier || item.original?.strain ? (
                <Text style={styles.muted}>
                  {[item.original.plantIdentifier, item.original.strain]
                    .filter(Boolean)
                    .join(" · ")}
                </Text>
              ) : null}
              <View style={styles.actions}>
                {GREEN_WASTE_TYPES.map((type) => (
                  <React.Fragment key={type}>
                    {button(
                      wasteLabels[type],
                      () => changeItem(item.key, { wasteType: type }),
                      locked,
                      item.wasteType === type,
                      `Item ${index + 1} type: ${wasteLabels[type]}`
                    )}
                  </React.Fragment>
                ))}
              </View>
              {field(
                `Item ${index + 1} wet weight (g)`,
                item.wet,
                (wet) => changeItem(item.key, { wet }),
                true
              )}
              {field(
                `Item ${index + 1} dry weight (g)`,
                item.dry,
                (dry) => changeItem(item.key, { dry }),
                true
              )}
              {button(
                "Remove item",
                () =>
                  changeDraft({
                    items: draft.items.filter((entry) => entry.key !== item.key)
                  }),
                locked,
                undefined,
                `Remove item ${index + 1}`
              )}
            </View>
          ))}
          {button("Add item", addItem, locked)}
          <Text style={styles.label}>Disposal method</Text>
          <View style={styles.actions}>
            {GREEN_WASTE_DISPOSAL_METHODS.map((method) => (
              <React.Fragment key={method}>
                {button(
                  disposalLabels[method],
                  () => changeDraft({ method }),
                  locked,
                  draft.method === method,
                  `Disposal method: ${disposalLabels[method]}`
                )}
              </React.Fragment>
            ))}
          </View>
          {field("Disposal details", draft.description, (description) =>
            changeDraft({ description })
          )}
          {field("Record notes", draft.notes, (notes) => changeDraft({ notes }))}
          <View style={styles.actions}>
            {button(
              action === "save" ? "Saving waste record…" : "Save waste record",
              () => void save(),
              locked || saveUnconfirmed
            )}
            {button(
              saveUnconfirmed ? "Check waste records" : "Cancel waste edit",
              closeDraft,
              Boolean(action)
            )}
          </View>
        </>
      ) : (
        <>
          {listFailed ? (
            <Text accessibilityRole="alert" style={styles.alert}>
              {listFailure === "plan"
                ? "An active or trialing Facility plan is required to view waste records."
                : rows
                  ? "Could not refresh waste records. Showing previously loaded records."
                  : "Could not load waste records."}
            </Text>
          ) : null}
          {action === "list" || (rows === null && !listFailed) ? (
            <Text accessibilityLiveRegion="polite" style={styles.muted}>
              Loading waste records…
            </Text>
          ) : null}
          {action === "detail" ? (
            <Text accessibilityLiveRegion="polite" style={styles.muted}>
              Opening waste record…
            </Text>
          ) : null}
          <View style={styles.actions}>
            {button(
              listFailed ? "Retry waste records" : "Refresh waste records",
              () => void load(),
              Boolean(action)
            )}
            {canWrite ? button("New waste record", startRecord, !canEdit) : null}
          </View>
          {rows?.length === 0 && !listFailed && action !== "list" ? (
            <Text style={styles.muted}>No waste records yet.</Text>
          ) : null}
          {rows?.map((record) => {
            const title = record.wasteNumber || record.materialType || "Waste record";
            const method = record.disposalMethod && disposalLabels[record.disposalMethod];
            return (
              <View key={record.id} style={styles.row}>
                <Text style={styles.label}>{title}</Text>
                <Text style={styles.muted}>
                  {[record.date?.slice(0, 10), method].filter(Boolean).join(" · ")}
                </Text>
                <Text style={styles.muted}>
                  Recorded weight {formatWeight(record.weight)}
                </Text>
                {canWrite
                  ? button(
                      "Edit record",
                      () => void openRecord(record.id),
                      !canEdit,
                      undefined,
                      `Edit ${title}`
                    )
                  : null}
              </View>
            );
          })}
        </>
      )}
    </View>
  );
}

function formatWeight(weight: number | null | undefined) {
  return typeof weight === "number" && Number.isFinite(weight)
    ? `${weight} g`
    : "unknown";
}

const createStyles = (palette: ThemePalette) =>
  StyleSheet.create({
    card: {
      borderWidth: 1,
      borderColor: palette.border,
      borderRadius: radius.card,
      padding: 14,
      backgroundColor: palette.surface,
      gap: 10
    },
    header: { color: palette.text, fontSize: 17, fontWeight: "800" },
    label: { color: palette.text, fontWeight: "700" },
    muted: { color: palette.textMuted, lineHeight: 19 },
    alert: { color: palette.danger, lineHeight: 19 },
    row: { borderTopWidth: 1, borderColor: palette.border, paddingTop: 10, gap: 8 },
    actions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    field: { gap: 4 },
    input: {
      minHeight: 44,
      padding: 8,
      borderWidth: 1,
      borderColor: palette.border,
      borderRadius: 8,
      color: palette.text,
      backgroundColor: palette.page
    },
    button: {
      alignSelf: "flex-start",
      minHeight: 44,
      justifyContent: "center",
      paddingHorizontal: 10,
      borderWidth: 1,
      borderRadius: 8,
      borderColor: palette.border,
      backgroundColor: palette.surface
    },
    selected: { borderColor: palette.accent, backgroundColor: palette.accentSoft },
    disabled: { opacity: 0.55 },
    buttonText: { color: palette.text, fontWeight: "700" }
  });
