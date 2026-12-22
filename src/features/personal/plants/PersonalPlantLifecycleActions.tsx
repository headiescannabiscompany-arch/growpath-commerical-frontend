import React, { useEffect, useMemo, useRef, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import { ApiError } from "@/api/apiRequest";
import {
  hasSavedPersonalPlantLifecycle,
  hasVerifiedPersonalPlantLifecycleState,
  listPersonalPlants,
  personalPlantRecordId,
  savePersonalPlantLifecycle,
  type PersonalPlant,
  type PersonalPlantLifecycleEvent,
  type PersonalPlantLifecycleInput,
  type PersonalPlantLifecycleKind,
  type PersonalPlantLifecycleWeight
} from "@/api/plants";
import CalendarDateField from "@/components/forms/CalendarDateField";
import { localCalendarDate } from "@/features/grows/routeUtils";
import { journalSaveKey } from "@/features/personal/logs/journalSaveReceipt";
import { useAppTheme, type ThemePalette } from "@/theme/appTheme";
import { radius } from "@/theme/theme";

const actions = {
  manicure: {
    label: "Manicure / partial harvest",
    explanation: "Record material removed while this plant continues growing."
  },
  harvest: {
    label: "Whole-plant harvest",
    explanation: "Finish this plant's active growing lifecycle and retain its history."
  },
  destruction: {
    label: "Plant destruction",
    explanation: "Record that this plant is destroyed and retain its history."
  }
} satisfies Record<PersonalPlantLifecycleKind, { label: string; explanation: string }>;

const units = ["g", "kg", "oz", "lb"] as const;
const statuses = {
  active: "Active",
  harvested: "Whole-plant harvested",
  destroyed: "Destroyed",
  inactive: "Inactive"
} as const;

type Pending = { input: PersonalPlantLifecycleInput; conflict: boolean };

function localDateTime(value = new Date()) {
  return localCalendarDate(value) + "T" +
    String(value.getHours()).padStart(2, "0") + ":" +
    String(value.getMinutes()).padStart(2, "0");
}

function lifecycleTime(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && localDateTime(date) === value && date.getTime() <= Date.now()
    ? date.toISOString()
    : null;
}

function receiptKey(accountId: string, growId: string, plantId: string) {
  return "personal-plant-lifecycle-v1:" + JSON.stringify([accountId, growId, plantId]);
}

function recoverPending(key: string, growId: string): Pending | null {
  if (Platform.OS !== "web" || typeof window === "undefined") return null;
  try {
    const saved = JSON.parse(window.sessionStorage.getItem(key) || "null") as Pending | null;
    const input = saved?.input;
    if (!input || input.growId !== growId || !Object.hasOwn(actions, input.kind) ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(input.operationId) ||
        !Number.isFinite(Date.parse(input.occurredAt)) || typeof saved?.conflict !== "boolean") return null;
    return saved;
  } catch {
    return null;
  }
}

function persistPending(key: string, next: Pending | null, previous: Pending | null): boolean {
  if (Platform.OS !== "web") return true;
  try {
    const storage = window.sessionStorage;
    const current = storage.getItem(key);
    // Another mounted view may already have an unconfirmed save for this plant.
    if (current !== null && (!previous || current !== JSON.stringify(previous))) return false;
    if (!next) {
      storage.removeItem(key);
      return storage.getItem(key) === null;
    }
    const serialized = JSON.stringify(next);
    storage.setItem(key, serialized);
    return storage.getItem(key) === serialized;
  } catch {
    return false;
  }
}

function PlantHistory({
  events,
  name,
  styles
}: {
  events: PersonalPlantLifecycleEvent[];
  name: string;
  styles: ReturnType<typeof createStyles>;
}) {
  const [page, setPage] = useState<number | null>(null);
  const size = 5;
  const current = Math.min(page ?? 0, Math.floor((events.length - 1) / size));
  const end = events.length - current * size;
  const start = Math.max(0, end - size);
  const expanded = page !== null;
  const toggle = expanded ? "Hide history" : "View history";
  return (
    <View style={styles.form}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={toggle + " for " + name}
        accessibilityState={{ expanded }}
        aria-expanded={expanded}
        style={styles.button}
        onPress={() => setPage(expanded ? null : 0)}
      >
        <Text style={styles.buttonText}>{toggle} ({events.length})</Text>
      </Pressable>
      {expanded ? (
        <>
          <Text accessibilityLiveRegion="polite" style={styles.helper}>
            {events.length - end + 1}–{events.length - start} of {events.length} · Most recently saved first
          </Text>
          {events.slice(start, end).reverse().map((event, index) => {
            const position = end - index;
            if (!event || !Object.hasOwn(actions, event.kind) ||
                typeof event.occurredAt !== "string" || !Number.isFinite(Date.parse(event.occurredAt))) {
              return <Text key={position} style={styles.helper}>Activity details unavailable</Text>;
            }
            const { weight, reason, notes } = event;
            return (
              <View key={position} style={styles.historyRow}>
                <Text style={styles.label}>{actions[event.kind].label}</Text>
                <Text style={styles.helper}>{new Date(event.occurredAt).toLocaleString()}</Text>
                {weight && Number.isFinite(weight.value) && weight.value > 0 && units.includes(weight.unit) ? (
                  <Text style={styles.detail}>Weight: {weight.value} {weight.unit}</Text>
                ) : null}
                {typeof reason === "string" && reason.trim() ? <Text style={styles.detail}>Reason: {reason}</Text> : null}
                {typeof notes === "string" && notes.trim() ? <Text style={styles.detail}>Notes: {notes}</Text> : null}
              </View>
            );
          })}
          {events.length > size ? (
            <View style={styles.row}>
              {current > 0 ? (
                <Pressable accessibilityRole="button" style={styles.button} onPress={() => setPage(current - 1)}>
                  <Text style={styles.buttonText}>Newer activities</Text>
                </Pressable>
              ) : null}
              {start > 0 ? (
                <Pressable accessibilityRole="button" style={styles.button} onPress={() => setPage(current + 1)}>
                  <Text style={styles.buttonText}>Older activities</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}
        </>
      ) : null}
    </View>
  );
}

type Props = {
  accountId: string;
  growId: string;
  plant: PersonalPlant;
  onVerifiedPlant: (plant: PersonalPlant) => void;
};

export default function PersonalPlantLifecycleActions({ accountId, growId, plant, onVerifiedPlant }: Props) {
  const { palette } = useAppTheme();
  const styles = useMemo(() => createStyles(palette), [palette]);
  const plantId = personalPlantRecordId(plant);
  const key = receiptKey(accountId, growId, plantId);
  const [pending, setPending] = useState(() => recoverPending(key, growId));
  const [kind, setKind] = useState<PersonalPlantLifecycleKind | null>(pending?.input.kind || null);
  const [open, setOpen] = useState(Boolean(pending));
  const [date, setDate] = useState(() => localDateTime(pending ? new Date(pending.input.occurredAt) : undefined));
  const [reason, setReason] = useState(pending?.input.reason || "");
  const [notes, setNotes] = useState(pending?.input.notes || "");
  const [weight, setWeight] = useState(pending?.input.weight ? String(pending.input.weight.value) : "");
  const [unit, setUnit] = useState<PersonalPlantLifecycleWeight["unit"] | undefined>(pending?.input.weight?.unit);
  const [confirmed, setConfirmed] = useState(pending?.input.confirmTerminal === true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(pending ? "Check this earlier activity before saving again." : "");
  const [isError, setIsError] = useState(Boolean(pending));
  const [conflictChecked, setConflictChecked] = useState(false);
  const lock = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const status = hasVerifiedPersonalPlantLifecycleState(plant) ? plant.lifecycleStatus : undefined;
  const scoped = Boolean(accountId && growId && plantId && plant.growId === growId);
  const active = scoped && status === "active" && plant.isActive === true;
  const terminal = Boolean(kind && kind !== "manicure");
  const dateIso = lifecycleTime(date);
  const weightValue = Number(weight);
  const validWeight = !weight.trim() || (/^\d+(?:\.\d+)?$/.test(weight.trim()) && Number.isFinite(weightValue) && weightValue > 0 && unit);
  const canSave = Boolean(active && kind && dateIso && validWeight && (!terminal || confirmed));
  const locked = Boolean(pending || busy);

  function reset() {
    setKind(null);
    setDate(localDateTime());
    setReason("");
    setNotes("");
    setWeight("");
    setUnit(undefined);
    setConfirmed(false);
    setOpen(false);
  }

  function complete(saved: PersonalPlant, request: Pending) {
    const { input } = request;
    persistPending(key, null, request);
    setPending(null);
    onVerifiedPlant(saved);
    setConflictChecked(false);
    setIsError(false);
    setNotice(actions[input.kind].label + " saved to this plant.");
    reset();
  }

  async function submit(retry = false) {
    if (lock.current || !active) return;
    if (retry ? !pending || pending.conflict : pending || !canSave) return;
    const input: PersonalPlantLifecycleInput = retry && pending ? pending.input : {
      growId, operationId: journalSaveKey(), kind: kind!, occurredAt: dateIso!,
      ...(terminal ? { confirmTerminal: true as const } : {}),
      ...(reason.trim() ? { reason: reason.trim() } : {}),
      ...(notes.trim() ? { notes: notes.trim() } : {}),
      ...(weight.trim() && unit ? { weight: { value: weightValue, unit } } : {})
    };
    lock.current = true;
    setBusy(true);
    setNotice("");
    setConflictChecked(false);
    const request = { input, conflict: false };
    if (!persistPending(key, request, pending)) {
      lock.current = false;
      setBusy(false);
      setIsError(true);
      setNotice("No activity was sent. This tab couldn’t keep the retry details. Check browser storage or reopen this plant to review an earlier save.");
      return;
    }
    setPending(request);
    try {
      const saved = await savePersonalPlantLifecycle(plantId, input);
      if (mounted.current) complete(saved, request);
    } catch (error) {
      if (!mounted.current) return;
      const conflict = error instanceof ApiError && [400, 401, 403, 404, 409, 422].includes(error.status || 0);
      if (conflict) {
        const rejected = { input, conflict: true };
        persistPending(key, rejected, request);
        setPending(rejected);
      }
      setIsError(true);
      setNotice(conflict
        ? "This activity could not be saved. Check the current plant record before making another attempt."
        : "Save not confirmed. Check the saved activity or retry this exact request.");
    } finally {
      lock.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  async function check() {
    if (!pending || lock.current || !scoped) return;
    const request = pending;
    lock.current = true;
    setBusy(true);
    try {
      const rows = await listPersonalPlants({ growId, verifyRecords: true });
      if (!mounted.current) return;
      const fresh = rows.find(row => row.growId === growId && personalPlantRecordId(row) === plantId);
      if (!fresh || !hasVerifiedPersonalPlantLifecycleState(fresh)) throw new Error("Plant record not verified");
      if (hasSavedPersonalPlantLifecycle(fresh, plantId, request.input)) {
        complete(fresh, request);
        return;
      }
      onVerifiedPlant(fresh);
      setIsError(true);
      if (request.conflict || fresh.lifecycleStatus !== "active" || fresh.isActive !== true) {
        const rejected = { ...request, conflict: true };
        persistPending(key, rejected, request);
        setPending(rejected);
        setConflictChecked(true);
        setNotice("No matching saved activity was found. Review the current plant status before closing this request.");
      } else {
        setNotice("This activity has not been confirmed. You can retry the same request without adding a duplicate.");
      }
    } catch {
      if (mounted.current) {
        setIsError(true);
        setNotice("Could not check the plant. Your original request is retained.");
      }
    } finally {
      lock.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  function closeChecked() {
    if (lock.current || !conflictChecked) return;
    persistPending(key, null, pending);
    setPending(null);
    setConflictChecked(false);
    setNotice("");
    setIsError(false);
    reset();
  }

  if (!scoped) return null;
  const events = status && Array.isArray(plant.lifecycleEvents) ? plant.lifecycleEvents : [];
  const last = events[events.length - 1];
  return (
    <View style={styles.card}>
      <Text style={styles.title}>Plant lifecycle · {plant.name || plantId}</Text>
      <Text style={styles.label}>Status: {status ? statuses[status] : "Unavailable"}</Text>
      {last && Object.hasOwn(actions, last.kind) && Number.isFinite(Date.parse(last.occurredAt)) ? (
        <Text style={styles.helper}>Last saved activity: {actions[last.kind].label} · {new Date(last.occurredAt).toLocaleString()}</Text>
      ) : null}
      {events.length ? (
        <PlantHistory
          key={JSON.stringify([accountId, growId, plantId, events.length])}
          events={events}
          name={plant.name || plantId}
          styles={styles}
        />
      ) : null}
      {!status ? <Text style={styles.helper}>Refresh this grow to verify the plant's lifecycle status.</Text> : null}
      {notice ? <Text accessibilityRole={isError ? "alert" : undefined} accessibilityLiveRegion="polite" style={isError ? styles.error : styles.helper}>{notice}</Text> : null}
      {active && !open ? (
        <Pressable accessibilityRole="button" accessibilityLabel={"Manage lifecycle for " + (plant.name || plantId)} style={styles.button} onPress={() => { setNotice(""); setOpen(true); }}>
          <Text style={styles.buttonText}>Manage lifecycle</Text>
        </Pressable>
      ) : null}
      {open && !pending && active ? (
        <View style={styles.form}>
          <Text style={styles.helper}>Choose a saved plant lifecycle action. Your ordinary journal entries remain separate.</Text>
          <View style={styles.row}>
            {(Object.keys(actions) as PersonalPlantLifecycleKind[]).map(value => (
              <Pressable key={value} accessibilityRole="button" accessibilityState={{ selected: kind === value }} style={[styles.button, kind === value && styles.selected]} onPress={() => { setKind(value); setConfirmed(false); }}>
                <Text style={styles.buttonText}>{actions[value].label}</Text>
              </Pressable>
            ))}
          </View>
          {kind ? (
            <>
              <Text style={styles.helper}>{actions[kind].explanation}</Text>
              <CalendarDateField label="Occurred at" accessibilityLabel="Plant activity date and time" mode="datetime" value={date} onChange={setDate} maximumDate={localCalendarDate()} />
              {!dateIso ? <Text accessibilityRole="alert" style={styles.error}>Choose a valid local date and time at or before now.</Text> : null}
              <Text style={styles.label}>Reason (optional)</Text>
              <TextInput accessibilityLabel="Plant activity reason" value={reason} onChangeText={setReason} maxLength={240} style={styles.input} />
              <Text style={styles.label}>Notes (optional)</Text>
              <TextInput accessibilityLabel="Plant activity notes" value={notes} onChangeText={setNotes} maxLength={2000} multiline style={styles.input} />
              <Text style={styles.label}>Recorded weight (optional)</Text>
              <TextInput accessibilityLabel="Plant activity weight" value={weight} onChangeText={setWeight} keyboardType="decimal-pad" style={styles.input} />
              <View style={styles.row}>{units.map(value => (
                <Pressable key={value} accessibilityRole="button" accessibilityState={{ selected: unit === value }} style={[styles.button, unit === value && styles.selected]} onPress={() => setUnit(value)}>
                  <Text style={styles.buttonText}>{value}</Text>
                </Pressable>
              ))}</View>
              {!validWeight ? <Text accessibilityRole="alert" style={styles.error}>Enter a positive weight and select a unit, or clear the weight.</Text> : null}
              {terminal ? (
                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityLabel="I confirm this plant will leave the active lifecycle."
                  accessibilityState={{ checked: confirmed }}
                  aria-checked={confirmed}
                  style={[styles.button, confirmed && styles.selected]}
                  onPress={() => setConfirmed(value => !value)}
                >
                  <Text style={styles.buttonText}>
                    {confirmed ? "\u2611 " : "\u2610 "}I confirm this plant will leave the active lifecycle.
                  </Text>
                </Pressable>
              ) : null}
              <Pressable accessibilityRole="button" accessibilityState={{ disabled: !canSave || locked }} disabled={!canSave || locked} style={[styles.button, (!canSave || locked) && styles.disabled]} onPress={() => void submit()}>
                <Text style={styles.buttonText}>Save {actions[kind].label}</Text>
              </Pressable>
            </>
          ) : null}
          <Pressable accessibilityRole="button" style={styles.button} onPress={reset}><Text style={styles.buttonText}>Cancel lifecycle action</Text></Pressable>
        </View>
      ) : null}
      {pending ? (
        <View style={styles.form}>
          <Text style={styles.helper}>{busy ? "Working…" : "Pending: " + actions[pending.input.kind].label}</Text>
          <Pressable accessibilityRole="button" accessibilityState={{ disabled: busy }} disabled={busy} style={[styles.button, busy && styles.disabled]} onPress={() => void check()}>
            <Text style={styles.buttonText}>Check saved plant activity</Text>
          </Pressable>
          {!pending.conflict && active ? (
            <Pressable accessibilityRole="button" accessibilityState={{ disabled: busy }} disabled={busy} style={[styles.button, busy && styles.disabled]} onPress={() => void submit(true)}>
              <Text style={styles.buttonText}>Retry same plant activity</Text>
            </Pressable>
          ) : null}
          {conflictChecked ? (
            <Pressable accessibilityRole="button" style={styles.button} disabled={busy} onPress={closeChecked}><Text style={styles.buttonText}>Close reviewed request</Text></Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const createStyles = (palette: ThemePalette) => StyleSheet.create({
  card: { marginTop: 10, padding: 10, gap: 8, borderWidth: 1, borderColor: palette.border, borderRadius: radius.card },
  title: { color: palette.text, fontWeight: "800" },
  label: { color: palette.text, fontWeight: "700" },
  helper: { color: palette.textMuted, lineHeight: 19 },
  error: { color: palette.danger, lineHeight: 19 },
  form: { gap: 8 },
  historyRow: { gap: 4, paddingTop: 8, borderTopWidth: 1, borderTopColor: palette.border },
  detail: { color: palette.text, lineHeight: 20 },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  input: { borderWidth: 1, borderColor: palette.border, borderRadius: radius.card, backgroundColor: palette.surface, color: palette.text, minHeight: 44, padding: 10 },
  button: { borderWidth: 1, borderColor: palette.accent, borderRadius: radius.card, minHeight: 44, paddingHorizontal: 10, paddingVertical: 7, justifyContent: "center", alignSelf: "flex-start" },
  buttonText: { color: palette.link, fontWeight: "700" },
  selected: { backgroundColor: palette.accentSoft, borderWidth: 2 },
  disabled: { opacity: 0.55 }
});
