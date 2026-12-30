import React, { useMemo } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import CalendarDateField from "@/components/forms/CalendarDateField";
import { radius } from "@/theme/theme";
import { useAppTheme, type ThemePalette } from "@/theme/appTheme";

type SchedulePickerProps = {
  dueDate: string;
  reminder: string;
  onClearReminderTime?: () => void;
  recurrence: string;
  allDay?: boolean;
  dateTime?: boolean;
  localDateTimeQuickDates?: boolean;
  localDateToday?: string;
  timezone?: string;
  calendarTimeZoneLabel?: string;
  lightsOnTime?: string;
  lightsOffTime?: string;
  onDueDateChange: (value: string) => void;
  onReminderChange: (value: string) => void;
  onRecurrenceChange: (value: string) => void;
  onAllDayChange?: (value: boolean) => void;
  accessibilityPrefix?: string;
  dueDateAccessibilityLabel?: string;
  reminderAccessibilityLabel?: string;
  recurrenceAccessibilityLabel?: string;
  dueDatePlaceholder?: string;
  reminderPlaceholder?: string;
  recurrencePlaceholder?: string;
};

function calendarKey(date: Date, localCalendar: boolean) {
  if (!localCalendar) return date.toISOString().slice(0, 10);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate()
  ).padStart(2, "0")}`;
}

function dateKey(daysFromToday = 0, localCalendar = false) {
  const date = new Date();
  date.setDate(date.getDate() + daysFromToday);
  return calendarKey(date, localCalendar);
}

function eveningKey(localCalendar = false) {
  return `${dateKey(0, localCalendar)}T18:00`;
}

function nextTimeKey(time: string, localCalendar = false) {
  const normalized = String(time || "").trim();
  if (!/^\d{2}:\d{2}$/.test(normalized)) return "";
  const now = new Date();
  const candidate = new Date();
  const [hours, minutes] = normalized.split(":").map(Number);
  candidate.setHours(hours, minutes, 0, 0);
  if (candidate <= now) candidate.setDate(candidate.getDate() + 1);
  return `${calendarKey(candidate, localCalendar)}T${normalized}`;
}

function nextWeekKey(localCalendar = false, date = new Date()) {
  const day = date.getDay();
  const daysUntilNextMonday = (8 - day) % 7 || 7;
  date.setDate(date.getDate() + daysUntilNextMonday);
  return calendarKey(date, localCalendar);
}

export default function SchedulePicker({
  dueDate,
  reminder,
  onClearReminderTime,
  recurrence,
  allDay = false,
  dateTime = false,
  localDateTimeQuickDates = false,
  localDateToday,
  timezone,
  calendarTimeZoneLabel,
  lightsOnTime,
  lightsOffTime,
  onDueDateChange,
  onReminderChange,
  onRecurrenceChange,
  onAllDayChange,
  accessibilityPrefix = "Schedule",
  dueDateAccessibilityLabel,
  reminderAccessibilityLabel,
  recurrenceAccessibilityLabel,
  dueDatePlaceholder = "Choose date",
  reminderPlaceholder = "Reminder, e.g. 24 hours before",
  recurrencePlaceholder = "Recurrence, e.g. every 7 days"
}: SchedulePickerProps) {
  const { palette } = useAppTheme();
  const styles = useMemo(() => createStyles(palette), [palette]);
  const resolvedTimezone =
    timezone || Intl.DateTimeFormat?.().resolvedOptions?.().timeZone || "local time";
  const localQuickDates = localDateTimeQuickDates && dateTime && !allDay;
  // Only opted-in date-only forms use the same local day as their task queue.
  const localDay = !dateTime && localDateToday;
  function quickDay(days: number) {
    if (!localDay) return dateKey(days, localQuickDates);
    const day = new Date(localDay + "T12:00");
    day.setDate(day.getDate() + days);
    return calendarKey(day, true);
  }
  const quickDates = [
    ["Today", quickDay(0)],
    ["This evening", localDay ? localDay + "T18:00" : eveningKey(localQuickDates)],
    ["Tomorrow", quickDay(1)],
    lightsOnTime ? ["Next lights on", nextTimeKey(lightsOnTime, localQuickDates)] : null,
    lightsOffTime
      ? ["Next lights off", nextTimeKey(lightsOffTime, localQuickDates)]
      : null,
    ["In 3 days", quickDay(3)],
    ["In 7 days", quickDay(7)],
    ["In 14 days", quickDay(14)],
    ["In 21 days", quickDay(21)],
    [
      "Next week",
      localDay
        ? nextWeekKey(true, new Date(localDay + "T12:00"))
        : nextWeekKey(localQuickDates)
    ]
  ]
    .filter((row): row is string[] => Array.isArray(row) && Boolean(row[1]))
    .map(([label, value]) => [
      label,
      localQuickDates && /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00` : value
    ]);
  const reminderPresets = [
    "no reminder",
    "at due time",
    "15 minutes before",
    "1 hour before",
    "24 hours before",
    "custom"
  ];
  const recurrencePresets = [
    "does not repeat",
    "daily",
    "every 2 days",
    "weekly",
    "every 14 days",
    "every 21 days",
    "monthly",
    "custom"
  ];
  const scheduleSummary = [
    dueDate ? `Due ${dueDate}` : "No due date selected",
    allDay ? "All day" : "Timed",
    onClearReminderTime
      ? reminder ? `Note: ${reminder}` : "No reminder note"
      : reminder ? `Reminder: ${reminder}` : "No reminder",
    recurrence ? `Repeats: ${recurrence}` : "Does not repeat",
    `Timezone: ${resolvedTimezone}`
  ].join(" | ");
  function clearSchedule() {
    onDueDateChange("");
    onReminderChange("");
    onClearReminderTime?.();
    onRecurrenceChange("");
    onAllDayChange?.(false);
  }

  return (
    <View style={styles.wrap}>
      <View style={styles.summaryRow}>
        <Text style={styles.summary}>{scheduleSummary}</Text>
        <Pressable
          style={styles.clearButton}
          accessibilityRole="button"
          accessibilityLabel={`${accessibilityPrefix} clear schedule`}
          onPress={clearSchedule}
        >
          <Text style={styles.clearText}>Clear</Text>
        </Pressable>
      </View>
      <View style={styles.row}>
        <View style={styles.dateField}>
          <CalendarDateField
            value={dueDate}
            timeZoneLabel={calendarTimeZoneLabel}
            onChange={onDueDateChange}
            mode={dateTime && !allDay ? "datetime" : "date"}
            placeholder={dueDatePlaceholder}
            accessibilityLabel={
              dueDateAccessibilityLabel || `${accessibilityPrefix} due date`
            }
          />
        </View>
        <TextInput
          style={styles.flexInput}
          placeholder={reminderPlaceholder}
          placeholderTextColor={palette.textMuted}
          value={reminder}
          onChangeText={onReminderChange}
          accessibilityLabel={
            reminderAccessibilityLabel || `${accessibilityPrefix} reminder`
          }
        />
      </View>
      {onAllDayChange ? (
        <View style={styles.chipRow}>
          <Pressable
            style={[styles.chip, allDay && styles.chipSelected]}
            accessibilityRole="switch"
            accessibilityLabel={`${accessibilityPrefix} all day toggle`}
            accessibilityState={{ checked: allDay }}
            onPress={() => onAllDayChange(!allDay)}
          >
            <Text style={[styles.chipText, allDay && styles.chipTextOn]}>All day</Text>
          </Pressable>
        </View>
      ) : null}

      <Text style={styles.label}>Quick schedule</Text>
      <View style={styles.chipRow}>
        {quickDates.map(([label, value]) => (
          <Pressable
            key={label}
            style={[styles.chip, dueDate === value && styles.chipSelected]}
            accessibilityRole="button"
            accessibilityLabel={`${accessibilityPrefix} quick date ${label}`}
            accessibilityState={{ selected: dueDate === value }}
            onPress={() => onDueDateChange(value)}
          >
            <Text style={[styles.chipText, dueDate === value && styles.chipTextOn]}>
              {label}
            </Text>
          </Pressable>
        ))}
      </View>

      {onClearReminderTime ? (
        <Text style={styles.label}>Reminder notes only. Choose an inbox time separately.</Text>
      ) : null}
      <View style={styles.chipRow}>
        {reminderPresets.map((label) => (
          <Pressable
            key={label}
            style={[
              styles.chip,
              (label === "no reminder" ? !reminder : reminder === label) &&
                styles.chipSelected
            ]}
            accessibilityRole="radio"
            accessibilityLabel={`${accessibilityPrefix} reminder preset ${label}`}
            accessibilityState={{
              checked: label === "no reminder" ? !reminder : reminder === label
            }}
            onPress={() => onReminderChange(label === "no reminder" ? "" : label)}
          >
            <Text
              style={[
                styles.chipText,
                (label === "no reminder" ? !reminder : reminder === label) &&
                  styles.chipTextOn
              ]}
            >
              {onClearReminderTime && label === "no reminder" ? "no note" : label}
            </Text>
          </Pressable>
        ))}
      </View>

      <View style={styles.row}>
        <TextInput
          style={styles.flexInput}
          placeholder={recurrencePlaceholder}
          placeholderTextColor={palette.textMuted}
          value={recurrence}
          onChangeText={onRecurrenceChange}
          accessibilityLabel={
            recurrenceAccessibilityLabel || `${accessibilityPrefix} recurrence`
          }
        />
      </View>
      <View style={styles.chipRow}>
        {recurrencePresets.map((label) => {
          const active = label === "does not repeat" ? !recurrence : recurrence === label;
          return (
            <Pressable
              key={label}
              style={[styles.chip, active && styles.chipSelected]}
              accessibilityRole="radio"
              accessibilityLabel={`${accessibilityPrefix} recurrence preset ${label}`}
              accessibilityState={{ checked: active }}
              onPress={() => onRecurrenceChange(label === "does not repeat" ? "" : label)}
            >
              <Text style={[styles.chipText, active && styles.chipTextOn]}>{label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const createStyles = (palette: ThemePalette) =>
  StyleSheet.create({
    wrap: { gap: 10 },
    summaryRow: {
      alignItems: "flex-start",
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 10,
      justifyContent: "space-between"
    },
    summary: {
      color: palette.textMuted,
      flex: 1,
      fontSize: 12,
      fontWeight: "700",
      minWidth: 220
    },
    clearButton: {
      alignItems: "center",
      backgroundColor: palette.surface,
      borderColor: palette.border,
      borderRadius: radius.card,
      borderWidth: 1,
      justifyContent: "center",
      minHeight: 44,
      paddingHorizontal: 10,
      paddingVertical: 6
    },
    clearText: { color: palette.textMuted, fontSize: 12, fontWeight: "900" },
    row: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
    dateField: { flex: 1, minWidth: 220 },
    flexInput: {
      backgroundColor: palette.surface,
      borderColor: palette.border,
      borderRadius: radius.card,
      borderWidth: 1,
      color: palette.text,
      flex: 1,
      minWidth: 180,
      paddingHorizontal: 12,
      paddingVertical: 10
    },
    label: { color: palette.text, fontSize: 13, fontWeight: "900" },
    chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    chip: {
      alignItems: "center",
      backgroundColor: palette.surface,
      borderColor: palette.border,
      borderRadius: 999,
      borderWidth: 1,
      justifyContent: "center",
      minHeight: 44,
      paddingHorizontal: 10,
      paddingVertical: 7
    },
    chipSelected: { backgroundColor: palette.accentSoft, borderColor: palette.accent },
    chipText: { color: palette.textMuted, fontSize: 12, fontWeight: "800" },
    chipTextOn: { color: palette.link }
  });
