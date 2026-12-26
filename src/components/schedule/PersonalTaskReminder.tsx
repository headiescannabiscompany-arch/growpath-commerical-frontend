import React, { useRef, useState } from "react";
import { Platform, Pressable, Text, View } from "react-native";
import type { PersonalTask } from "@/api/tasks";
import { useOptionalAuth } from "@/auth/AuthContext";
import CalendarDateField from "@/components/forms/CalendarDateField";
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

// The picker supplies wall time. Round-trip rejects normalized dates and DST gaps.
export function futureReminder(value: string, now = Date.now()): string | undefined {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return;
  const date = new Date(value);
  if (date.getTime() > now && localMinute(date) === value) return date.toISOString();
}

export const invalidReminder = "Choose a valid future date and time in your local time zone.";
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
  editing = false
}: {
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
  editing?: boolean;
}) {
  const { palette } = useAppTheme();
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
      {value && !futureReminder(value) ? (
        <Text accessibilityRole="alert" style={{ color: palette.danger }}>
          {invalidReminder}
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
  const [draft, setDraft] = useState<string | null>(null);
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

  const time = draft && !expired ? futureReminder(draft) : undefined;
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
        ? action(task.remindAt ? "Edit reminder" : "Add reminder", () =>
            setDraft(valid ? localMinute(valid) : "")
          )
        : null}
      {canEdit && draft !== null ? (
        <>
          <ReminderTimeField
            editing
            value={draft}
            onChange={(next) => {
              setExpired(false);
              setDraft(next);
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
