import React, { useRef, useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import CalendarDateField from "@/components/forms/CalendarDateField";
import type { AssistantProposedWrite } from "@/api/personalAssistant";
import { useAppTheme } from "@/theme/appTheme";
import { ToolPlantContextPicker, useToolPlantContext } from "./ToolPlantContextPicker";
import { calendarDay } from "./feedingScheduleDraft";
import { journalSaveKey } from "@/features/personal/logs/journalSaveReceipt";
import JournalSaveRecovery, {
  useJournalSaveRecovery
} from "@/features/personal/logs/JournalSaveRecovery";

export default function AssistantWriteReview({
  write,
  growName,
  personal,
  onChange,
  onConfirm
}: {
  write: AssistantProposedWrite;
  growName?: string;
  personal: boolean;
  onChange: (write: AssistantProposedWrite) => void;
  onConfirm: (write: AssistantProposedWrite) => Promise<void>;
}) {
  const { palette } = useAppTheme();
  const payload = write.payload || {};
  const isLog = write.type === "draft_log";
  const dateKey = isLog ? "date" : "dueDate";
  const bodyKey = isLog ? "notes" : "description";
  const plants = useToolPlantContext(
    String(payload.growId || ""),
    String(payload.plantId || ""),
    personal
  );
  const busy = useRef(false);
  const logKey = useRef<string | undefined>(undefined);
  const recovery = useJournalSaveRecovery(String(payload.growId || ""));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const edit = (patch: Record<string, any>) =>
    onChange({ ...write, payload: { ...payload, ...patch } });
  const inputStyle = {
    color: palette.text,
    borderColor: palette.border,
    borderWidth: 1,
    padding: 10
  };
  async function confirm() {
    if (
      busy.current ||
      recovery.checking ||
      recovery.state?.logId ||
      recovery.state?.removed
    )
      return;
    setError("");
    if (!String(payload.title || "").trim()) {
      setError("Add a title before saving.");
      return;
    }
    if (isLog && !calendarDay(payload.date)) {
      setError("Choose the journal entry date before saving.");
      return;
    }
    if (personal && !payload.growId) {
      setError("Select a grow in the Assistant, then review this draft again.");
      return;
    }
    if (personal && plants.plantId && !plants.selectedPlant) {
      setError(
        "Choose an available plant by name, retry the list, or select Whole grow."
      );
      return;
    }
    busy.current = true;
    setSaving(true);
    try {
      if (isLog && personal && recovery.state) {
        const earlier = await recovery.check();
        if (!earlier || earlier.status === "saved" || earlier.status === "removed")
          return;
      }
      if (isLog && personal && !logKey.current) logKey.current = journalSaveKey();
      await onConfirm({
        ...write,
        payload: {
          ...payload,
          ...(isLog
            ? { date: calendarDay(payload.date), clientSaveKey: logKey.current }
            : {}),
          ...(personal ? { plantId: plants.plantId || undefined } : {})
        }
      });
    } catch (cause: any) {
      if (isLog && personal && logKey.current) recovery.failed(logKey.current, cause);
      setError(cause?.message || "Save failed. Your reviewed draft is still here.");
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }
  return (
    <View style={{ gap: 8, marginTop: 12 }}>
      <Text style={{ color: palette.text }}>
        Unsaved {isLog ? "journal entry" : "task"} —{" "}
        {growName || payload.growId || "Select a grow"}
      </Text>
      <TextInput
        accessibilityLabel="AI draft title"
        editable={!saving}
        style={inputStyle}
        value={String(payload.title || "")}
        onChangeText={(title) => edit({ title })}
      />
      <TextInput
        accessibilityLabel="AI draft details"
        editable={!saving}
        multiline
        style={inputStyle}
        value={String(payload[bodyKey] || "")}
        onChangeText={(value) => edit({ [bodyKey]: value })}
      />
      <Text style={{ color: palette.textMuted }}>
        Assistant dates are suggestions until checked against your records. Correct the
        details and date before confirming.
      </Text>
      <CalendarDateField
        accessibilityLabel={isLog ? "AI journal entry date" : "AI task due date"}
        label={isLog ? "Journal entry date" : "Task due date (optional)"}
        mode={!isLog && payload.allDay === false ? "datetime" : "date"}
        value={
          !isLog && payload.allDay === false
            ? String(payload[dateKey] || "")
            : calendarDay(payload[dateKey])
        }
        disabled={saving}
        optional={!isLog}
        onChange={(value) => edit({ [dateKey]: value })}
      />
      {personal ? (
        <ToolPlantContextPicker
          showWhenEmpty
          plants={plants.plants}
          plantId={plants.plantId}
          selectedPlant={plants.selectedPlant}
          loading={plants.loading}
          error={plants.error}
          onRetry={plants.retry}
          onSelect={(plantId) => {
            if (!saving) {
              plants.setPlantId(plantId);
              edit({ plantId });
            }
          }}
          description="These journal entries and tasks support Whole grow. A plant link is optional; select an existing plant by name when this record concerns it."
        />
      ) : null}
      {error ? (
        <Text accessibilityRole="alert" style={{ color: palette.text }}>
          {error}
        </Text>
      ) : null}
      {isLog && personal ? (
        <JournalSaveRecovery
          recovery={recovery}
          busy={saving}
          onStartSeparate={() => {
            logKey.current = undefined;
            recovery.clear();
            setError("");
          }}
        />
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Confirm ${write.type}`}
        disabled={
          saving ||
          recovery.checking ||
          Boolean(recovery.state?.logId || recovery.state?.removed)
        }
        onPress={confirm}
        style={{ padding: 12, backgroundColor: palette.accent }}
      >
        <Text style={{ color: palette.accentText }}>
          {saving ? "Saving..." : "Confirm save"}
        </Text>
      </Pressable>
    </View>
  );
}
