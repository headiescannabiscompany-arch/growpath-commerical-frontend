import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import { checkMarylandLocationFile, planLocationCheck } from "@/utils/checkMarylandLocationFile";
import CalendarDateField from "@/components/forms/CalendarDateField";
import { useAppTheme, type ThemePalette } from "@/theme/appTheme";
import { type PlantReview } from "@/features/facility/marylandPlantReviews";
import { radius } from "@/theme/theme";
import {
  buildMarylandCsv,
  marylandActions,
  marylandColumns,
  marylandFormats,
  validateMarylandCsv,
  type MarylandAction,
  type MarylandCsvIssue,
  type MarylandCsvValues
} from "@/utils/metrcMarylandCsv";

const taskNames: Record<MarylandAction, string> = {
  move: "Move tagged plants",
  tagged: "Change a tagged plant’s growth phase",
  immature: "Change an immature batch’s growth phase",
  manicure: "Record a manicure",
  harvest: "Record a harvest"
};

type DraftRow = { id: number; values: MarylandCsvValues };

// React Native Web handles Enter on Pressable, but only buttons get Space.
function checkboxEvents(toggle: () => void) {
  return {
    onPress: toggle,
    onKeyDown(event: React.KeyboardEvent<HTMLElement>) {
      if (event.defaultPrevented || (event.key !== " " && event.key !== "Spacebar")) return;
      event.preventDefault();
      if (!event.repeat) toggle();
    }
  };
}

function newRow(id: number): DraftRow {
  return { id, values: {} };
}

// This opt-in check never hands a file or its rows to the editable CSV form.
function LocationFileCheck({ styles }: { styles: ReturnType<typeof createStyles> }) {
  const [result, setResult] = useState("");
  const selection = useRef(0);
  React.useLayoutEffect(() => {
    selection.current = 0;
    return () => { selection.current = -1; };
  }, []);

  function chooseFile() {
    if (selection.current < 0) return;
    const ticket = ++selection.current;
    setResult("");
    try {
      const picker = document.createElement("input");
      picker.type = "file";
      picker.accept = ".csv";
      picker.onchange = async () => {
        if (ticket !== selection.current) return;
        const file = picker.files?.[0];
        picker.value = "";
        if (!file) return;
        setResult("Checking file…");
        const message = await checkMarylandLocationFile(file);
        if (ticket === selection.current) setResult(message);
      };
      picker.click();
    } catch {
      setResult("Couldn’t open the file picker. Try again in your browser.");
    }
  }

  return (
    <View style={styles.row}>
      <Text style={styles.label}>In testing · Plants Location file check</Text>
      <Text style={styles.note}>
        Check an existing Maryland CSV for missing fields, duplicate labels and invalid dates.
        Choose a UTF-8 file up to 256 KB with up to 1,000 data rows.
      </Text>
      <Text style={styles.note}>
        This check runs in your browser. It does not upload the file, change your draft or
        contact Metrc. Only Metrc can confirm acceptance.
      </Text>
      <Pressable accessibilityRole="button" style={styles.button} onPress={chooseFile}>
        <Text style={styles.buttonText}>Check a Plants Location CSV</Text>
      </Pressable>
      {result ? <Text accessibilityLiveRegion="polite" style={styles.note}>{result}</Text> : null}
    </View>
  );
}

export default function FacilityMarylandPlantLocationCsv({
  facilityName,
  showTasks = false,
  onDraftChange,
  plantReview,
  onPlantReviewOpened
}: {
  facilityName: string;
  showTasks?: boolean;
  onDraftChange?: (populated: boolean) => void;
  plantReview?: PlantReview;
  onPlantReviewOpened?: () => void;
}) {
  const { palette } = useAppTheme();
  const styles = useMemo(() => createStyles(palette), [palette]);
  const [expanded, setExpanded] = useState(false);
  const [action, setAction] = useState<MarylandAction>("move");
  const [pending, setPending] = useState<MarylandAction | null>(null);
  // Selection is local to the current preview. GrowPath cannot read import results.
  const [rejected, setRejected] = useState<number[] | null>(null);
  const format = marylandFormats[action];
  const columns = marylandColumns(action);
  const [rows, setRows] = useState(() => [newRow(0)]);
  const populated = rows.some((row) => Object.values(row.values).some(Boolean));
  // Report only the presence of edits. Keep every value inside this Facility's form.
  React.useLayoutEffect(() => {
    onDraftChange?.(populated);
    return () => { onDraftChange?.(false); };
  }, [onDraftChange, populated]);
  useEffect(() => {
    if (!populated || typeof window === "undefined" || !window.addEventListener) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [populated]);

  const [issues, setIssues] = useState<MarylandCsvIssue[]>([]);
  const [preview, setPreview] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [requestedParts, setRequestedParts] = useState<number[]>([]);
  const locationPlan = useMemo(() => (
    preview && action === "move" ? planLocationCheck(rows.map((row) => row.values)) : null
  ), [action, preview, rows]);
  const partRows = useMemo(() => {
    const ranges = locationPlan?.parts;
    if (!ranges || ranges.length < 2) return [];
    return ranges.flatMap(({ start, end }, partIndex) =>
      Array.from({ length: end - start }, (_, offset) =>
        `Part ${partIndex + 1} of ${ranges.length}, data row ${offset + 1}`
      )
    );
  }, [locationPlan]);
  function rejectionLabel(index: number) {
    const row = `Row ${index + 1} was rejected`;
    return partRows[index] ? `${row} (${partRows[index]})` : row;
  }
  const parts = locationPlan?.parts ?? [];
  const largeLocationFile = Boolean(locationPlan?.oversizedRow) || parts.length > 1;
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(null);
  const nextId = useRef(1);
  const downloadUrl = useRef<string | null>(null);
  const handledReview = useRef<PlantReview | undefined>(undefined);
  const toggleRef = useRef<React.ElementRef<typeof Pressable>>(null);
  const revealReview = useRef(false);

  const releaseDownload = useCallback(() => {
    if (downloadUrl.current) {
      URL.revokeObjectURL(downloadUrl.current);
      downloadUrl.current = null;
    }
  }, []);
  useEffect(() => releaseDownload, [releaseDownload]);

  const editRows = useCallback(() => {
    setRejected(null);
    setPreview(false);
    setRequestedParts([]);
    setConfirmed(false);
    setFeedback(null);
  }, []);

  const startAction = useCallback((next: MarylandAction) => {
    releaseDownload();
    setAction(next);
    setPending(null);
    setRows([newRow(nextId.current++)]);
    setIssues([]);
    editRows();
  }, [editRows, releaseDownload]);

  const selectAction = useCallback((next: MarylandAction) => {
    if (next === action) return;
    if (populated) {
      setPending(next);
    } else {
      startAction(next);
    }
  }, [action, populated, startAction]);

  useEffect(() => {
    if (!plantReview) {
      handledReview.current = undefined;
      return;
    }
    if (handledReview.current === plantReview) return;
    handledReview.current = plantReview;
    revealReview.current = true;
    if (plantReview === action) setPending(null);
    else selectAction(plantReview);
    setExpanded(true);
    onPlantReviewOpened?.();
  }, [action, plantReview, onPlantReviewOpened, selectAction]);

  // Only a plant shortcut requests focus. Wait for the expanded form to mount.
  useEffect(() => {
    if (!expanded || !revealReview.current) return;
    revealReview.current = false;
    const toggle = toggleRef.current as unknown as HTMLElement | null;
    toggle?.focus?.({ preventScroll: true });
    toggle?.scrollIntoView?.({ block: "start", inline: "nearest" });
  }, [expanded, plantReview, action, pending]);

  function changeRow(id: number, field: string, value: string) {
    setIssues([]);
    setRows((current) =>
      current.map((row) => (row.id === id ? { ...row, values: { ...row.values, [field]: value } } : row))
    );
  }

  function addRow() {
    const row = newRow(nextId.current++);
    setIssues([]);
    setRows((current) => [...current, row]);
  }

  function removeRow(id: number) {
    setIssues([]);
    setRows((current) =>
      current.length > 1 ? current.filter((row) => row.id !== id) : current
    );
  }

  function reviewRows() {
    const nextIssues = validateMarylandCsv(action, rows.map((row) => row.values));
    setIssues(nextIssues);
    if (nextIssues.length === 0) setPreview(true);
  }

  function correctSelectedRows() {
    if (!expanded || !preview || pending || !rejected?.length) return;
    const selected = rows.filter((row) => rejected.includes(row.id));
    if (!selected.length || selected.length !== rejected.length) return;
    releaseDownload();
    setRows(selected);
    setIssues([]);
    editRows();
  }

  function downloadCsv(partIndex?: number) {
    if (!expanded || !preview || pending || rejected || !confirmed) return;
    const part = partIndex === undefined ? undefined : parts[partIndex];
    if (partIndex !== undefined && (!part || parts.length < 2)) return;
    releaseDownload();
    try {
      const selected = part ? rows.slice(part.start, part.end) : rows;
      const csv = buildMarylandCsv(action, selected.map((row) => row.values));
      if (typeof document === "undefined") throw new Error("Browser unavailable");
      const url = URL.createObjectURL(
        new Blob([csv], { type: "text/csv;charset=utf-8" })
      );
      downloadUrl.current = url;
      const link = document.createElement("a");
      try {
        link.href = url;
        link.download = partIndex === undefined
          ? format.filename
          : `maryland-plants-location-part-${partIndex + 1}-of-${parts.length}.csv`;
        document.body.appendChild(link);
        link.click();
      } finally {
        link.remove();
      }
      if (partIndex !== undefined) {
        setRequestedParts((current) => current.includes(partIndex) ? current : [...current, partIndex]);
      }
      setFeedback({
        ok: true,
        message: partIndex === undefined
          ? "Download requested. Check your browser’s downloads."
          : `Part ${partIndex + 1} requested. Check your browser’s downloads.`
      });
    } catch {
      releaseDownload();
      setFeedback({
        ok: false,
        message: "Couldn’t request the CSV download. Try again."
      });
    }
  }

  return (
    <View style={styles.card}>
      <Pressable
        accessibilityRole="button"
        ref={toggleRef}
        accessibilityLabel="Prepare a manual CSV"
        accessibilityState={{ expanded }}
        aria-expanded={expanded}
        style={styles.toggle}
        onPress={() => setExpanded((current) => !current)}
      >
        <Text style={styles.title}>Prepare a manual CSV</Text>
        <Text style={styles.toggleMarker} aria-hidden>
          {expanded ? "−" : "+"}
        </Text>
      </Pressable>
      {showTasks && !expanded && !pending && !rejected ? (
        <View style={styles.content}>
          <LocationFileCheck styles={styles} />
          <Text style={styles.note}>
            Choose a plant task to prepare a Maryland CSV. Review the file and upload it
            yourself in Metrc. GrowPath does not submit these records.
          </Text>
          <View style={styles.actions}>
            {marylandActions.map((key) => (
              <Pressable
                key={key}
                accessibilityRole="button"
                style={styles.button}
                onPress={() => {
                  selectAction(key);
                  setExpanded(true);
                }}
              >
                <Text style={styles.buttonText}>{taskNames[key]}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}
      {expanded ? (
        <View style={styles.content}>
          <Text accessibilityRole="header" aria-level={2} style={styles.title}>
            {`Maryland Metrc ${format.name}`}
          </Text>
          <Text style={styles.note}>Workspace: {facilityName}</Text>
          {!preview && !pending ? (
            <View style={styles.actions}>
              {marylandActions.map((key) => (
                <Pressable
                  key={key}
                  accessibilityRole="button"
                  accessibilityLabel={marylandFormats[key].name}
                  accessibilityState={{ selected: action === key }}
                  aria-pressed={action === key}
                  style={action === key ? styles.primaryButton : styles.button}
                  onPress={() => selectAction(key)}
                >
                  <Text style={action === key ? styles.primaryText : styles.buttonText}>
                    {marylandFormats[key].name}
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : null}
          <Text style={styles.note}>
            {format.guidance} Before submitting in Metrc, check the intended license and the current Maryland template.
            You upload the file separately in Metrc’s Data Import Queue.
          </Text>
          {columns.some(({ heading }) => heading === "PatientLicenseNumber") ? (
            <Text style={styles.note}>
              Only enter a patient license number if your license requires it.
              The CSV includes anything you enter. Keep the file private.
            </Text>
          ) : null}

          {pending ? (
            <View style={styles.row}>
              <Text accessibilityRole="alert" style={styles.label}>
                Discard the current rows and switch to {marylandFormats[pending].name}?
              </Text>
              <View style={styles.actions}>
                <Pressable accessibilityRole="button" style={styles.button} onPress={() => setPending(null)}>
                  <Text style={styles.buttonText}>Keep editing</Text>
                </Pressable>
                <Pressable accessibilityRole="button" style={styles.primaryButton} onPress={() => startAction(pending)}>
                  <Text style={styles.primaryText}>Discard and switch</Text>
                </Pressable>
              </View>
            </View>
          ) : preview ? (
            <>
              <Text accessibilityRole="header" aria-level={3} style={styles.label}>
                {rejected ? "Select rejected rows" : "Preview " + rows.length + (rows.length === 1 ? " row" : " rows")}
              </Text>
              {rejected ? (
                <Text style={styles.note}>
                  Check the import results in Metrc first. Match each row by its details.
                  Select only rows marked rejected. Leave accepted, pending and unknown
                  rows out. Editing this CSV cannot undo a filing.
                  {parts.length > 1
                    ? " For numbered files, match the part and plant label. Data rows start at 1 after each header."
                    : null}
                </Text>
              ) : null}
              {rows.map((row, index) => (
                <View key={row.id} style={styles.row}>
                  <Text style={styles.label}>{partRows[index] ? "Draft row " : "Row "}{index + 1}</Text>
                  {partRows[index] ? <Text style={styles.note}>{partRows[index]}</Text> : null}
                  {columns.map(({ heading, label }) => (
                    <Text key={heading} style={styles.note}>
                      {label === "Actual move date" ? "Actual date" : label}: {row.values[heading] || "Blank"}
                    </Text>
                  ))}
                  {rejected ? (
                    <Pressable
                      accessibilityRole="checkbox"
                      accessibilityLabel={rejectionLabel(index)}
                      accessibilityState={{ checked: rejected.includes(row.id) }}
                      aria-checked={rejected.includes(row.id)}
                      style={styles.confirmation}
                      {...checkboxEvents(() =>
                        setRejected((current) =>
                          !current ? null : current.includes(row.id)
                            ? current.filter((id) => id !== row.id)
                            : [...current, row.id]
                        )
                      )}
                    >
                      <View style={[styles.checkbox, rejected.includes(row.id) && styles.checkboxChecked]}>
                        <Text style={styles.checkboxMark} aria-hidden>
                          {rejected.includes(row.id) ? "✓" : ""}
                        </Text>
                      </View>
                      <Text style={styles.confirmationText}>{rejectionLabel(index)}</Text>
                    </Pressable>
                  ) : null}
                </View>
              ))}
              {rejected ? (
                <>
                  <Text accessibilityLiveRegion="polite" style={styles.note}>
                    {rejected.length} of {rows.length} selected. Continuing removes all
                    unselected rows from this form. Your original file stays unchanged.
                  </Text>
                  <View style={styles.actions}>
                    <Pressable
                      accessibilityRole="button"
                      style={styles.button}
                      onPress={() => setRejected(null)}
                    >
                      <Text style={styles.buttonText}>Cancel and keep all rows</Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{ disabled: !rejected.length }}
                      disabled={!rejected.length}
                      style={[styles.primaryButton, !rejected.length && styles.disabled]}
                      onPress={correctSelectedRows}
                    >
                      <Text style={styles.primaryText}>Edit only selected rows</Text>
                    </Pressable>
                  </View>
                </>
              ) : (
                <>
                  {largeLocationFile ? (
                    <Text accessibilityLiveRegion="polite" style={styles.note}>
                      The full CSV exceeds GrowPath’s file check limit of 1,000 rows or 256 KB.{" "}
                      {locationPlan?.oversizedRow
                        ? `Row ${locationPlan.oversizedRow} and the header alone exceed 256 KB. Edit that row to use the checker. The full download keeps all rows.`
                        : "Download the numbered parts to check each file separately. Each includes the header. Avoid submitting the same rows twice."}
                    </Text>
                  ) : null}
                  <Pressable
                    accessibilityRole="checkbox"
                    accessibilityLabel="I reviewed the Facility, Maryland template and rows in this file."
                    accessibilityState={{ checked: confirmed }}
                    aria-checked={confirmed}
                    style={styles.confirmation}
                    {...checkboxEvents(() => setConfirmed((current) => !current))}
                  >
                    <View style={[styles.checkbox, confirmed && styles.checkboxChecked]}>
                      <Text style={styles.checkboxMark} aria-hidden>
                        {confirmed ? "✓" : ""}
                      </Text>
                    </View>
                    <Text style={styles.confirmationText}>
                      I reviewed the Facility, Maryland template and rows in this file.
                    </Text>
                  </Pressable>
                  <View style={styles.actions}>
                    <Pressable
                      accessibilityRole="button"
                      style={styles.button}
                      onPress={() => {
                        if (action === "move") releaseDownload();
                        editRows();
                      }}
                    >
                      <Text style={styles.buttonText}>Edit rows</Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{ disabled: !confirmed }}
                      disabled={!confirmed}
                      style={[styles.primaryButton, !confirmed && styles.disabled]}
                      onPress={() => downloadCsv()}
                    >
                      <Text style={styles.primaryText}>
                        {largeLocationFile ? "Download full CSV" : "Download CSV"}
                      </Text>
                    </Pressable>
                  </View>
                  {parts.length > 1 ? parts.map((part, index) => (
                    <View key={part.start} style={styles.actions}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityState={{ disabled: !confirmed }}
                        disabled={!confirmed}
                        style={[styles.button, !confirmed && styles.disabled]}
                        onPress={() => downloadCsv(index)}
                      >
                        <Text style={styles.buttonText}>
                          {`Download part ${index + 1} of ${parts.length} `}
                          {part.end === part.start + 1
                            ? `(row ${part.end})`
                            : `(rows ${part.start + 1}–${part.end})`}
                        </Text>
                      </Pressable>
                      {requestedParts.includes(index) ? (
                        <Text style={styles.note}>Download requested</Text>
                      ) : null}
                    </View>
                  )) : null}
                  {feedback ? (
                    <Text
                      accessibilityRole={feedback.ok ? undefined : "alert"}
                      accessibilityLiveRegion="polite"
                      style={feedback.ok ? styles.note : styles.error}
                    >
                      {feedback.message}
                    </Text>
                  ) : null}
                  <Pressable
                    accessibilityRole="button"
                    style={styles.button}
                    onPress={() => {
                      setConfirmed(false);
                      setFeedback(null);
                      setRejected([]);
                    }}
                  >
                    <Text style={styles.buttonText}>Correct rejected rows</Text>
                  </Pressable>
                </>
              )}
            </>
          ) : (
            <>
              {rows.map((row, index) => {
                const rowLabel = `Row ${index + 1}`;
                return (
                  <View key={row.id} style={styles.row}>
                    <View style={styles.rowHeading}>
                      <Text
                        accessibilityRole="header"
                        aria-level={3}
                        style={styles.label}
                      >
                        {rowLabel}
                      </Text>
                      {rows.length > 1 ? (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Remove row ${index + 1}`}
                          style={styles.button}
                          onPress={() => removeRow(row.id)}
                        >
                          <Text style={styles.buttonText}>Remove</Text>
                        </Pressable>
                      ) : null}
                    </View>
                    {columns.map(({ heading, label, kind, optional }) => {
                      const value = row.values[heading] ?? "";
                      const update = (next: string) => changeRow(row.id, heading, next);
                      const title = optional
                        ? `${label} (${action === "move" ? "optional" : "if applicable"})`
                        : label;
                      if (kind === "date") {
                        return (
                          <CalendarDateField
                            key={heading}
                            accessibilityLabel={`${rowLabel} ${label}`}
                            label={label}
                            optional={false}
                            value={value}
                            onChange={update}
                          />
                        );
                      }
                      return (
                        <View key={heading} style={styles.field}>
                          <Text style={styles.label}>{title}</Text>
                          <TextInput
                            accessibilityLabel={`${rowLabel} ${title}`}
                            autoCapitalize="none"
                            autoComplete="off"
                            autoCorrect={false}
                            multiline
                            numberOfLines={1}
                            spellCheck={false}
                            style={styles.input}
                            value={value}
                            onChangeText={update}
                          />
                        </View>
                      );
                    })}
                  </View>
                );
              })}
              {issues.length ? (
                <View accessibilityLiveRegion="polite" style={styles.field}>
                  {issues.map((issue) => (
                    <Text
                      key={`${issue.rowNumber}-${issue.field}`}
                      accessibilityRole="alert"
                      style={styles.error}
                    >
                      {issue.message}
                    </Text>
                  ))}
                </View>
              ) : null}
              <View style={styles.actions}>
                <Pressable
                  accessibilityRole="button"
                  style={styles.button}
                  onPress={addRow}
                >
                  <Text style={styles.buttonText}>Add row</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  style={styles.primaryButton}
                  onPress={reviewRows}
                >
                  <Text style={styles.primaryText}>Preview CSV</Text>
                </Pressable>
              </View>
            </>
          )}
        </View>
      ) : null}
    </View>
  );
}

const createStyles = (palette: ThemePalette) =>
  StyleSheet.create({
    card: {
      backgroundColor: palette.surface,
      borderColor: palette.border,
      borderRadius: radius.card,
      borderWidth: 1,
      marginTop: 12
    },
    toggle: {
      alignItems: "center",
      flexDirection: "row",
      justifyContent: "space-between",
      minHeight: 44,
      paddingHorizontal: 14
    },
    toggleMarker: { color: palette.textMuted, fontSize: 18 },
    content: { gap: 10, padding: 14, paddingTop: 4 },
    title: { color: palette.text, fontSize: 16, fontWeight: "800" },
    label: { color: palette.text, fontWeight: "700" },
    note: { color: palette.textMuted, lineHeight: 20 },
    row: {
      borderColor: palette.border,
      borderRadius: radius.card,
      borderWidth: 1,
      gap: 8,
      padding: 12
    },
    rowHeading: {
      alignItems: "center",
      flexDirection: "row",
      justifyContent: "space-between"
    },
    field: { gap: 4 },
    input: {
      borderColor: palette.border,
      borderRadius: radius.card,
      borderWidth: 1,
      color: palette.text,
      minHeight: 44,
      paddingHorizontal: 10,
      paddingVertical: 8
    },
    actions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    button: {
      borderColor: palette.border,
      borderRadius: radius.card,
      borderWidth: 1,
      justifyContent: "center",
      maxWidth: "100%",
      minHeight: 44,
      paddingHorizontal: 12
    },
    buttonText: { color: palette.text, fontWeight: "800" },
    primaryButton: {
      backgroundColor: palette.accent,
      borderRadius: radius.card,
      justifyContent: "center",
      maxWidth: "100%",
      minHeight: 44,
      paddingHorizontal: 12
    },
    primaryText: { color: palette.accentText, fontWeight: "800" },
    disabled: { opacity: 0.55 },
    confirmation: { alignItems: "center", flexDirection: "row", gap: 8, minHeight: 44 },
    confirmationText: { color: palette.text, flex: 1, lineHeight: 20 },
    checkbox: {
      alignItems: "center",
      borderColor: palette.border,
      borderRadius: 4,
      borderWidth: 1,
      height: 22,
      justifyContent: "center",
      width: 22
    },
    checkboxChecked: { backgroundColor: palette.accent, borderColor: palette.accent },
    checkboxMark: { color: palette.accentText, fontWeight: "800" },
    error: { color: palette.danger }
  });
