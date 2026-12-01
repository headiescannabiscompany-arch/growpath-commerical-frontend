import React, { useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { checkJournalSave } from "@/api/logs";
import { useAppTheme } from "@/theme/appTheme";

// Same recovery contract as the released Personal logs/new composer: retain the
// request key, accept a validated conflict logId, or read save-status before retry.
export function useJournalSaveRecovery(growId: string) {
  const router = useRouter();
  const reading = useRef(false);
  const [checking, setChecking] = useState(false);
  const [state, setState] = useState<{
    key: string;
    logId: string;
    removed: boolean;
    notice: string;
  } | null>(null);
  function failed(key: string, failure: any) {
    const logId =
      failure?.code === "PERSONAL_LOG_SAVE_CONFLICT" &&
      /^[0-9a-f]{24}$/i.test(String(failure?.data?.logId || ""))
        ? String(failure.data.logId)
        : "";
    setState({
      key,
      logId,
      removed: false,
      notice: logId
        ? "An earlier version is saved. Your current edits are still here. Open the saved entry to review or edit it."
        : "This save is unconfirmed. Your draft and save reference are retained. Check the earlier save before trying again."
    });
  }
  async function check() {
    if (!state || reading.current) return null;
    reading.current = true;
    setChecking(true);
    try {
      const result = await checkJournalSave(growId, state.key);
      setState({
        ...state,
        logId: result.status === "saved" ? result.logId : "",
        removed: result.status === "removed",
        notice:
          result.status === "saved"
            ? "An earlier version is saved. Your current edits are still here. Open the saved entry to review or edit it."
            : result.status === "removed"
              ? "The earlier entry was removed. You can start a separate entry with this draft."
              : "No saved entry is confirmed yet. You can retry this draft using the same save reference."
      });
      return result;
    } catch {
      setState({
        ...state,
        notice:
          "The earlier save could not be checked. Your draft and save reference are retained. Try checking again."
      });
      return null;
    } finally {
      reading.current = false;
      setChecking(false);
    }
  }
  function open() {
    if (!state?.logId || reading.current) return;
    try {
      router.push(`/home/personal/logs/${encodeURIComponent(state.logId)}` as any);
    } catch {
      setState({
        ...state,
        notice:
          "Your entry is saved. Try opening it again. Your current draft edits remain here."
      });
    }
  }
  return { state, checking, failed, check, open, clear: () => setState(null) };
}

export default function JournalSaveRecovery({
  recovery,
  busy,
  onStartSeparate
}: {
  recovery: ReturnType<typeof useJournalSaveRecovery>;
  busy: boolean;
  onStartSeparate: () => void;
}) {
  const { palette } = useAppTheme();
  if (!recovery.state) return null;
  return (
    <View style={{ gap: 8 }}>
      <Text accessibilityLiveRegion="polite" style={{ color: palette.text }}>
        {recovery.state.notice}
      </Text>
      {recovery.state.logId ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open saved entry"
          disabled={busy || recovery.checking}
          onPress={recovery.open}
        >
          <Text style={{ color: palette.link }}>Open saved entry</Text>
        </Pressable>
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Check earlier save"
          disabled={busy || recovery.checking}
          onPress={recovery.check}
        >
          <Text style={{ color: palette.link }}>
            {recovery.checking ? "Checking..." : "Check earlier save"}
          </Text>
        </Pressable>
      )}
      {recovery.state.removed ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Start a separate journal entry"
          disabled={busy || recovery.checking}
          onPress={onStartSeparate}
        >
          <Text style={{ color: palette.link }}>Start a separate journal entry</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
