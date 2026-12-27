import React, { useRef, useState } from "react";
import { Platform, Pressable, Text, View } from "react-native";
import type { PersonalTask } from "@/api/tasks";
import { useOptionalAuth } from "@/auth/AuthContext";
import CalendarDateField from "@/components/forms/CalendarDateField";
import { ZonedDateTimeError, zonedLocalDateTimeToIsoStrict } from "@/features/businessDesk/zonedDateTime";
import { getRowId } from "@/features/grows/routeUtils";
import { useAppTheme } from "@/theme/appTheme";

// A session change must discard the draft and detach pending reads. Only the
// revision is used as a component key. Never put a token in a key or a label.
export function useTaskReminderSession(personal = true) {
  const auth = useOptionalAuth();
  const web = personal && Platform.OS === "web";
  const token = web ? auth?.token : null;
  const user = web ? auth?.user?.id : null;
  const ready = !!(user && token && auth?.isAuthed && !auth.isHydrating && auth.meStatus === "ready");
  const scope = useRef({ token, user, ready, revision: 0 });
  const prior = scope.current;
  if (prior.user !== user || prior.token !== token || prior.ready !== ready)
    scope.current = { token, user, ready, revision: prior.revision + 1 };
  const revision = scope.current.revision;
  return { ready, revision, current: () => scope.current.revision === revision };
}

const pad = (n: number) => String(n).padStart(2, "0");

function localMinute(date: Date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export const invalidReminder = "Choose a valid future date and time in your local time zone.";

type OriginalReminder = { minute: string; instant: string };

function reminderChoice(
  value: string,
  now: number,
  original?: OriginalReminder
): { time?: string; problem?: string } {
  const invalid = { problem: invalidReminder };
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return invalid;
  // The minute picker cannot express a UTC offset or seconds. Keep the instant
  // captured when editing began, including the second occurrence of a minute.
  if (original?.minute === value) {
    return Date.parse(original.instant) > now ? { time: original.instant } : invalid;
  }
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const time = zonedLocalDateTimeToIsoStrict(value, zone);
    return time && Date.parse(time) > now ? { time } : invalid;
  } catch (error) {
    if (error instanceof ZonedDateTimeError) {
      if (error.code === "AMBIGUOUS_LOCAL_DATE_TIME")
        return { problem: "This time occurs twice when clocks go back. Choose a time outside the repeated period." };
      if (error.code === "NONEXISTENT_LOCAL_DATE_TIME")
        return { problem: "Clocks skip this time. Choose another local time." };
      if (error.code === "INVALID_LOCAL_DATE_TIME") return invalid;
    }
    return { problem: "Check your device time zone and choose the reminder time again." };
  }
}

export function futureReminder(value: string, now = Date.now()): string | undefined {
  return reminderChoice(value, now).time;
}

export const unconfirmedReminder =
  "Couldn’t confirm the reminder change. Refresh your tasks before trying again.";

export function reminderResult(
  rows: PersonalTask[] | undefined,
  id: string,
  growId: string,
  requested: string | null
) {
  const matches = rows?.filter((row) => getRowId(row) === id && row.growId === growId);
  if (!id || !growId || matches?.length !== 1 || matches[0].remindAt !== requested)
    return unconfirmedReminder;
  return requested === null
    ? "In-app reminder canceled."
    : `In-app reminder saved for ${new Date(requested).toLocaleString()} local time.`;
}

export function ReminderTimeField({
  value,
  onChange,
  disabled,
  original,
  editing = false
}: {
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
  original?: OriginalReminder;
  editing?: boolean;
}) {
  const { palette } = useAppTheme();
  const problem = value ? reminderChoice(value, Date.now(), original).problem : undefined;
  return (
    <View style={{ gap: 5 }}>
      <CalendarDateField
        mode="datetime"
        label={editing ? "In-app reminder" : "In-app reminder (optional)"}
        accessibilityLabel={editing ? "Change in-app reminder time" : "In-app reminder time"}
        value={value}
        onChange={onChange}
        disabled={disabled}
        optional={!editing}
        placeholder="Choose local date and time"
        minYear={new Date().getFullYear()}
      />
      <Text style={{ color: palette.textMuted }}>
        One reminder in your inbox, in local time. Your task reminder settings apply.
      </Text>
      {problem ? (
        <Text accessibilityRole="alert" style={{ color: palette.danger }}>
          {problem}
        </Text>
      ) : null}
    </View>
  );
}

export function SavedTaskReminder({
  task,
  editable,
  save
}: {
  task: PersonalTask;
  editable: boolean;
  save: (time: string | null) => Promise<void>;
}) {
  const { palette } = useAppTheme();
  const [draft, setDraft] = useState<{ value: string; original?: OriginalReminder } | null>(null);
  const [busy, setBusy] = useState(false);
  const [expired, setExpired] = useState(false);
  const saving = useRef(false);
  const saved = task.remindAt ? new Date(task.remindAt) : null;
  const valid = saved && Number.isFinite(saved.getTime()) ? saved : null;
  const active = !task.completed && ["OPEN", "IN_PROGRESS"].includes(
    String(task.status || "OPEN").toUpperCase()
  );
  const canEdit = active && editable && Boolean(getRowId(task) && task.growId);
  if (!active || (!canEdit && !task.remindAt)) return null;

  async function submit(time: string | null) {
    if (saving.current || !canEdit) return;
    if (time && Date.parse(time) <= Date.now()) {
      setExpired(true);
      return;
    }
    saving.current = true;
    setBusy(true);
    try {
      await save(time);
    } finally {
      saving.current = false;
      setBusy(false);
      setDraft(null);
    }
  }

  function action(label: string, run: () => void, disabled = false) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label} for ${task.title}`}
        disabled={busy || disabled}
        onPress={run}
        style={{ paddingVertical: 10, opacity: busy || disabled ? 0.5 : 1 }}
      >
        <Text style={{ color: palette.accent, fontWeight: "700" }}>{label}</Text>
      </Pressable>
    );
  }

  const time = draft && !expired
    ? reminderChoice(draft.value, Date.now(), draft.original).time
    : undefined;
  return (
    <View style={{ gap: 4 }}>
      {valid ? (
        <Text style={{ color: palette.text }}>
          In-app reminder · {valid.toLocaleString()} local time
        </Text>
      ) : task.remindAt ? (
        <Text accessibilityRole="alert" style={{ color: palette.danger }}>
          Couldn’t read the saved reminder time.
        </Text>
      ) : null}
      {canEdit && draft === null
        ? action(task.remindAt ? "Edit reminder" : "Add reminder", () => {
            const value = valid ? localMinute(valid) : "";
            setExpired(false);
            setDraft(valid ? { value, original: { minute: value, instant: valid.toISOString() } } : { value });
          })
        : null}
      {canEdit && draft !== null ? (
        <>
          <ReminderTimeField
            editing
            value={draft.value}
            original={draft.original}
            onChange={(next) => {
              setExpired(false);
              setDraft({ ...draft, value: next });
            }}
            disabled={busy}
          />
          <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 18 }}>
            {action("Save reminder", () => time && void submit(time), !time)}
            {task.remindAt ? action("Cancel reminder", () => void submit(null)) : null}
            {action("Discard changes", () => setDraft(null))}
          </View>
        </>
      ) : null}
    </View>
  );
}
