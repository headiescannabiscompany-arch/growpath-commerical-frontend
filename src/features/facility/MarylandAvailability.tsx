import React, { useLayoutEffect, useMemo, useState } from "react";
import { Platform, Pressable, Text, View } from "react-native";
import { API_URL, apiRequest } from "@/api/apiRequest";
import { useAuth } from "@/auth/AuthContext";
import { useEntitlements } from "@/entitlements";
import { approvedTask, type MarylandTaskMenuProps } from "./MarylandSandboxTaskMenu";
import { useAppTheme } from "@/theme/appTheme";

type RecordRef = { id: string; revision: number };
type Selection = { facilityId: string; plant?: RecordRef; waste?: RecordRef };
type Available = { success?: boolean; data?: { revision?: unknown } };
type Result = { scope: object; menu?: MarylandTaskMenuProps };

export default function MarylandAvailability({ facilityId, plant, waste }: Selection) {
  const { palette } = useAppTheme();
  const auth = useAuth();
  const { facilityRole } = useEntitlements();
  const user = auth.user as { id?: string; _id?: string } | null;
  const actorId = user?.id || user?._id;
  const record = plant ?? waste;
  const tasks = process.env.EXPO_PUBLIC_MARYLAND_TASK_REVIEW === "enabled";
  const status = process.env.EXPO_PUBLIC_MARYLAND_STATUS_REVIEW === "enabled";
  const phase = process.env.EXPO_PUBLIC_MARYLAND_SANDBOX_REVIEW;
  // MarylandSandboxReview additionally requires the focused, eligible selected Facility.
  const enabled = Platform.OS === "web" && API_URL === "https://growpath-api-staging.onrender.com" &&
    (phase === "facility" || phase === "plant") && !!auth.token &&
    ["OWNER", "MANAGER"].includes(facilityRole ?? "") &&
    typeof actorId === "string" && /^[A-Za-z0-9_-]+$/.test(actorId) &&
    typeof facilityId === "string" && /^[A-Za-z0-9_-]+$/.test(facilityId) &&
    process.env.EXPO_PUBLIC_MARYLAND_EDIT_REVIEW === "enabled" && !(plant && waste) &&
    (!record || (/^[a-f0-9]{24}$/.test(record.id) && Number.isSafeInteger(record.revision) && record.revision > 0)) &&
    (plant ? phase === "plant" && process.env.EXPO_PUBLIC_MARYLAND_PLANT_ACTIONS === "enabled"
      : waste ? process.env.EXPO_PUBLIC_MARYLAND_WASTE_REVIEW === "enabled" : tasks || status);
  const prefix = plant ? "/plants/" : waste ? "/waste/" : "";
  const path = "/api/maryland-sandbox/facilities/" + encodeURIComponent(facilityId) +
    (record ? prefix + encodeURIComponent(record.id) + "/actions/" + record.revision : "") + "/available";
  const [refresh, setRefresh] = useState(0);
  // No token in a React key, URL, request body or rendered text. Hide old state on this render.
  const scope = useMemo(() => ({}), [actorId, auth.token, facilityRole, enabled, path, refresh, tasks, status]);
  const [result, setResult] = useState<Result | null>(null);
  useLayoutEffect(() => {
    if (!enabled || !actorId) return;
    const controller = new AbortController();
    async function read(operator: string) {
      let next: Result = { scope };
      try {
        const reply = await apiRequest<Available>(path, {
          headers: { "X-Metrc-State": "MD" },
          method: "POST", auth: true, retries: 0, timeoutMs: 30000, cache: "no-store",
          signal: controller.signal, redirect: "error", expectedStatus: 200, responseType: "json",
          notifyTransport: false, notifyTokenBalance: false
        });
        const revision = reply?.data?.revision;
        if (reply?.success === true && typeof revision === "string") {
          const menu = { workspaceType: "facility", workspaceId: facilityId, actorId: operator,
            revision, menu: reply.data };
          const row = approvedTask(menu);
          if (row === null || (row && (prefix === "/plants/" ? row.surface === "plants"
            : prefix === "/waste/" ? row.surface === "waste"
            : (tasks && row.surface === "tasks") || (status && row.surface === "status")))) {
            next = { scope, menu };
          }
        }
      } catch {
        // Never display transport details or fall back to the full action list.
      }
      if (!controller.signal.aborted) setResult(next);
    }
    void read(actorId);
    return () => controller.abort();
  }, [enabled, actorId, facilityId, path, prefix, scope, tasks, status]);

  if (!enabled) return null;
  if (result?.scope !== scope) return (
    <Text accessibilityLiveRegion="polite" style={{ color: palette.textMuted }}>Checking approved sandbox actions…</Text>
  );
  if (result.menu) {
    const task = approvedTask(result.menu);
    return (
      <View style={{ gap: 8 }}>
        <Text style={{ color: palette.text }}>
          {task ? task.group + " · " + task.title : "No action is approved for this account and record."}
        </Text>
        <Text style={{ color: palette.textMuted }}>Review only. Sending changes is disabled.</Text>
        <Pressable accessibilityRole="button" onPress={() => setRefresh(value => value + 1)} style={{ padding: 12 }}>
          <Text style={{ color: palette.text }}>Refresh sandbox access</Text>
        </Pressable>
      </View>
    );
  }
  return (
    <View style={{ gap: 8 }}>
      <Text accessibilityLiveRegion="polite" style={{ color: palette.textMuted }}>
        Could not verify sandbox access for this record.
      </Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Refresh sandbox access"
        onPress={() => setRefresh(value => value + 1)} style={{ padding: 12 }}>
        <Text style={{ color: palette.text }}>Refresh sandbox access</Text>
      </Pressable>
    </View>
  );
}
