import React, { useCallback, useMemo, useRef, useState } from "react";
import { useFocusEffect } from "expo-router/react-navigation";
import { useLocalSearchParams } from "expo-router";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View
} from "react-native";

import {
  createCommercialAutomationPolicy,
  createPersonalAutomationPolicy,
  deleteCommercialAutomationPolicy,
  deletePersonalAutomationPolicy,
  listCommercialAutomationEvents,
  listCommercialAutomationPolicies,
  listPersonalAutomationEvents,
  listPersonalAutomationPolicies,
  testCommercialAutomationPolicy,
  testPersonalAutomationPolicy,
  updateCommercialAutomationPolicy,
  updatePersonalAutomationPolicy
} from "@/api/automation";
import type {
  AutomationEvent,
  AutomationPolicy,
  AutomationPolicyPayload
} from "@/types/automation";
import { useAuth } from "@/auth/AuthContext";
import GrowWorkspaceNav from "@/components/personal/GrowWorkspaceNav";
import { coerceParam, fmtDate } from "@/features/grows/routeUtils";
import PersonalFeedPlacement from "@/components/feed/PersonalFeedPlacement";
import { useAppTheme, type ThemePalette } from "@/theme/appTheme";
import { radius } from "@/theme/theme";

export const createGrowAutomationStyles = (palette: ThemePalette) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: palette.page },
    content: { padding: 20, paddingBottom: 32 },
    title: { fontSize: 24, fontWeight: "800", color: palette.text },
    subtitle: { marginTop: 6, color: palette.textMuted, lineHeight: 20 },
    topActions: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 },
    card: {
      marginTop: 12,
      padding: 14,
      borderWidth: 1,
      borderColor: palette.border,
      borderRadius: radius.card,
      backgroundColor: palette.surfaceMuted
    },
    cardTitle: { fontSize: 15, fontWeight: "800", color: palette.text },
    sectionTitle: {
      marginTop: 22,
      fontSize: 18,
      fontWeight: "800",
      color: palette.text
    },
    description: { marginTop: 6, color: palette.textSoft, lineHeight: 19 },
    meta: { marginTop: 7, color: palette.textMuted, fontSize: 12, lineHeight: 17 },
    actions: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 },
    button: {
      borderWidth: 1,
      borderColor: palette.accent,
      borderRadius: radius.card,
      paddingVertical: 9,
      paddingHorizontal: 11,
      backgroundColor: palette.surface
    },
    primaryButton: {
      backgroundColor: palette.accent,
      borderColor: palette.accent
    },
    dangerButton: { borderColor: palette.danger },
    disabledButton: { opacity: 0.45 },
    retry: {
      alignSelf: "flex-start",
      minHeight: 44,
      justifyContent: "center",
      marginTop: 8
    },
    buttonText: { color: palette.link, fontWeight: "800" },
    primaryButtonText: { color: palette.accentText },
    dangerText: { color: palette.danger },
    status: { marginTop: 12, color: palette.success, fontWeight: "700" },
    error: { marginTop: 12, color: palette.danger },
    empty: {
      marginTop: 12,
      padding: 14,
      borderWidth: 1,
      borderColor: palette.border,
      borderRadius: radius.card,
      color: palette.textMuted,
      backgroundColor: palette.surfaceMuted
    }
  });

function dewPointPolicy(growId: string): AutomationPolicyPayload {
  return {
    growId,
    name: "Dew Point High Risk Alert",
    description:
      "Create a canopy inspection task when Dew Point Guard reports high risk.",
    enabled: true,
    trigger: { source: "tool_run", eventType: "dew_point_high_risk" },
    conditions: [{ field: "risk", operator: "equals", value: "high" }],
    actions: [
      {
        type: "create_task",
        payload: {
          title: "Inspect canopy for condensation risk",
          priority: "high",
          dueInHours: 1
        }
      },
      {
        type: "create_notification",
        payload: {
          title: "Dew Point Risk",
          body: "Dew Point Guard detected high condensation risk."
        }
      }
    ],
    cooldownMinutes: 180,
    maxTriggersPerDay: 4
  };
}

function diagnosisPolicy(growId: string): AutomationPolicyPayload {
  return {
    growId,
    name: "AI Diagnosis Follow-Up",
    description:
      "Create a follow-up task when AI diagnosis reports a non-good health state.",
    enabled: true,
    trigger: { source: "ai_diagnosis", eventType: "ai_issue_detected" },
    conditions: [{ field: "overallHealth", operator: "not_equals", value: "good" }],
    actions: [
      {
        type: "create_task",
        payload: {
          title: "Follow up on AI diagnosis",
          priority: "medium",
          dueInHours: 24
        }
      },
      {
        type: "create_grow_log",
        payload: {
          title: "AI Diagnosis Follow-Up Created",
          tags: ["ai_diagnosis", "follow_up"]
        }
      }
    ],
    cooldownMinutes: 360,
    maxTriggersPerDay: 4
  };
}

function triggerLabel(policy: AutomationPolicy) {
  return [policy.trigger?.source, policy.trigger?.eventType]
    .filter(Boolean)
    .join(":")
    .replace(/_/g, " ");
}

function actionLabel(policy: AutomationPolicy) {
  if (!Array.isArray(policy.actions) || !policy.actions.length) {
    return "No actions configured";
  }
  return policy.actions
    .map((action) => String(action?.type || "action").replace(/_/g, " "))
    .join(", ");
}

function samplePayload(policy: AutomationPolicy) {
  if (policy.trigger?.eventType === "dew_point_high_risk") {
    return { risk: "high", dewPointSpreadC: 1.2 };
  }
  if (policy.trigger?.eventType === "ai_issue_detected") {
    return { overallHealth: "watch", likelyIssues: ["environment review"] };
  }
  return {};
}

function eventTitle(event: AutomationEvent) {
  return [event.source, event.eventType].filter(Boolean).join(":").replace(/_/g, " ");
}

function eventSummary(event: AutomationEvent) {
  const matches = event.matchedPolicyIds?.length || 0;
  const errorCount = event.errors?.length || 0;
  if (errorCount) return `${errorCount} error(s): ${event.errors.join(", ")}`;
  return `${event.processed ? "Processed" : "Pending"} | matched ${matches} policy(s)`;
}

type AutomationRead<T> =
  | { status: "loading" | "failed" }
  | { status: "ready"; rows: T[] };

function GrowAutomationContent({
  workspace,
  growId
}: {
  workspace: "personal" | "commercial";
  growId: string;
}) {
  const { palette } = useAppTheme();
  const styles = useMemo(() => createGrowAutomationStyles(palette), [palette]);
  const [policyRead, setPolicyRead] = useState<AutomationRead<AutomationPolicy>>({
    status: "loading"
  });
  const [eventRead, setEventRead] = useState<AutomationRead<AutomationEvent>>({
    status: "loading"
  });
  const activeRead = useRef<symbol | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const policies = policyRead.status === "ready" ? policyRead.rows : [];
  const events = eventRead.status === "ready" ? eventRead.rows : [];
  const loading =
    Boolean(growId) &&
    (policyRead.status === "loading" || eventRead.status === "loading");
  const policyUnavailable = policyRead.status === "failed";
  const eventUnavailable = eventRead.status === "failed";
  const policyActionsDisabled = busy || policyRead.status !== "ready";

  const load = useCallback(() => {
    const request = Symbol();
    activeRead.current = request;
    setPolicyRead({ status: "loading" });
    setEventRead({ status: "loading" });

    const filters = { growId, strict: true };
    const policiesRequest =
      workspace === "commercial"
        ? listCommercialAutomationPolicies(filters)
        : listPersonalAutomationPolicies(filters);
    const eventsRequest =
      workspace === "commercial"
        ? listCommercialAutomationEvents(filters)
        : listPersonalAutomationEvents(filters);

    const policiesLoaded = policiesRequest.then(
      (rows) => {
        if (activeRead.current === request) setPolicyRead({ status: "ready", rows });
      },
      () => {
        if (activeRead.current === request) setPolicyRead({ status: "failed" });
      }
    );
    const eventsLoaded = eventsRequest.then(
      (rows) => {
        if (activeRead.current === request) setEventRead({ status: "ready", rows });
      },
      () => {
        if (activeRead.current === request) setEventRead({ status: "failed" });
      }
    );
    return Promise.all([policiesLoaded, eventsLoaded]);
  }, [growId, workspace]);

  useFocusEffect(
    useCallback(() => {
      if (!growId) return;
      void load();
      return () => {
        activeRead.current = null;
      };
    }, [growId, load])
  );

  async function runAction(action: () => Promise<unknown>, message: string) {
    if (!activeRead.current || policyActionsDisabled) return;
    setBusy(true);
    setError("");
    setStatus("");
    try {
      await action();
      if (activeRead.current) {
        setStatus(message);
        await load();
      }
    } catch (err: any) {
      setError(err?.message || "Automation action failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Grow Automation</Text>
      <Text style={styles.subtitle}>
        Create grow-scoped rules that turn tool and AI events into tasks, alerts, and grow
        logs.
      </Text>
      <PersonalFeedPlacement
        placement="top"
        routeKey={`${workspace}_grows_growid_automation`}
        longContent
      />
      <GrowWorkspaceNav growId={growId} active="automation" />

      {!growId ? <Text style={styles.error}>Missing grow id.</Text> : null}
      {policyUnavailable || eventUnavailable ? (
        <View>
          {policyUnavailable ? (
            <Text accessibilityRole="alert" style={styles.error}>
              Couldn’t load automation policies.
            </Text>
          ) : null}
          {eventUnavailable ? (
            <Text accessibilityRole="alert" style={styles.error}>
              Couldn’t load recent automation events.
            </Text>
          ) : null}
          <Pressable
            accessibilityRole="button"
            disabled={loading || busy}
            onPress={() => void load()}
            style={[
              styles.button,
              styles.retry,
              (loading || busy) && styles.disabledButton
            ]}
          >
            <Text style={styles.buttonText}>Retry</Text>
          </Pressable>
        </View>
      ) : null}

      <View style={styles.topActions}>
        <Pressable
          accessibilityRole="button"
          disabled={policyActionsDisabled}
          onPress={() =>
            runAction(
              () =>
                workspace === "commercial"
                  ? createCommercialAutomationPolicy({
                      ...dewPointPolicy(growId),
                      scope: "grow"
                    })
                  : createPersonalAutomationPolicy(dewPointPolicy(growId)),
              "Dew Point automation added."
            )
          }
          style={[
            styles.button,
            styles.primaryButton,
            policyActionsDisabled && styles.disabledButton
          ]}
        >
          <Text style={[styles.buttonText, styles.primaryButtonText]}>
            Add Dew Point Alert
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          disabled={policyActionsDisabled}
          onPress={() =>
            runAction(
              () =>
                workspace === "commercial"
                  ? createCommercialAutomationPolicy({
                      ...diagnosisPolicy(growId),
                      scope: "grow"
                    })
                  : createPersonalAutomationPolicy(diagnosisPolicy(growId)),
              "AI diagnosis automation added."
            )
          }
          style={[styles.button, policyActionsDisabled && styles.disabledButton]}
        >
          <Text style={styles.buttonText}>Add AI Follow-Up</Text>
        </Pressable>
      </View>

      {loading ? <ActivityIndicator color={palette.accent} /> : null}
      {status ? <Text style={styles.status}>{status}</Text> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}

      {policyRead.status === "ready" && !policies.length ? (
        <Text style={styles.empty}>
          No automation policies are attached to this grow yet. Add a starter policy
          above, then run Dew Point Guard or AI diagnosis from this grow.
        </Text>
      ) : null}

      <PersonalFeedPlacement
        placement="middle"
        routeKey={`${workspace}_grows_growid_automation`}
        longContent
      />

      {policies.map((policy) => (
        <View key={policy.id} style={styles.card}>
          <Text style={styles.cardTitle}>{policy.name}</Text>
          {policy.description ? (
            <Text style={styles.description}>{policy.description}</Text>
          ) : null}
          <Text style={styles.meta}>
            Status: {policy.enabled ? "Enabled" : "Disabled"}
          </Text>
          <Text style={styles.meta}>Trigger: {triggerLabel(policy) || "Not set"}</Text>
          <Text style={styles.meta}>Actions: {actionLabel(policy)}</Text>
          <Text style={styles.meta}>
            Triggered: {policy.triggerCount || 0}
            {policy.lastTriggeredAt ? ` | Last: ${fmtDate(policy.lastTriggeredAt)}` : ""}
          </Text>

          <View style={styles.actions}>
            <Pressable
              accessibilityRole="button"
              disabled={busy}
              onPress={() =>
                runAction(
                  () =>
                    workspace === "commercial"
                      ? updateCommercialAutomationPolicy(policy.id, {
                          enabled: !policy.enabled
                        })
                      : updatePersonalAutomationPolicy(policy.id, {
                          enabled: !policy.enabled
                        }),
                  policy.enabled ? "Automation disabled." : "Automation enabled."
                )
              }
              style={[
                styles.button,
                policy.enabled && styles.primaryButton,
                busy && styles.disabledButton
              ]}
            >
              <Text
                style={[styles.buttonText, policy.enabled && styles.primaryButtonText]}
              >
                {policy.enabled ? "Disable" : "Enable"}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              disabled={busy}
              onPress={() =>
                runAction(
                  () =>
                    workspace === "commercial"
                      ? testCommercialAutomationPolicy(policy.id, {
                          growId,
                          payload: samplePayload(policy)
                        })
                      : testPersonalAutomationPolicy(policy.id, samplePayload(policy)),
                  "Dry-run completed."
                )
              }
              style={[styles.button, busy && styles.disabledButton]}
            >
              <Text style={styles.buttonText}>Test</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              disabled={busy}
              onPress={() =>
                runAction(
                  () =>
                    workspace === "commercial"
                      ? deleteCommercialAutomationPolicy(policy.id)
                      : deletePersonalAutomationPolicy(policy.id),
                  "Automation deleted."
                )
              }
              style={[styles.button, styles.dangerButton, busy && styles.disabledButton]}
            >
              <Text style={[styles.buttonText, styles.dangerText]}>Delete</Text>
            </Pressable>
          </View>
        </View>
      ))}

      <Text style={styles.sectionTitle}>Recent Automation Events</Text>
      {eventRead.status === "ready" && !events.length ? (
        <Text style={styles.empty}>
          No automation events have fired for this grow yet.
        </Text>
      ) : null}
      {events.slice(0, 8).map((event) => (
        <View key={event.id} style={styles.card}>
          <Text style={styles.cardTitle}>{eventTitle(event) || "Automation event"}</Text>
          <Text style={styles.meta}>{fmtDate(event.createdAt || "")}</Text>
          <Text style={styles.description}>{eventSummary(event)}</Text>
          {event.payload?.risk ? (
            <Text style={styles.meta}>
              Risk: {String(event.payload.risk).replace(/_/g, " ")}
            </Text>
          ) : null}
          {event.payload?.overallHealth ? (
            <Text style={styles.meta}>
              Health: {String(event.payload.overallHealth).replace(/_/g, " ")}
            </Text>
          ) : null}
        </View>
      ))}

      <PersonalFeedPlacement
        placement="bottom"
        routeKey={`${workspace}_grows_growid_automation`}
        longContent
      />
    </ScrollView>
  );
}

export default function GrowAutomationScreen({
  workspace = "personal"
}: {
  workspace?: "personal" | "commercial";
} = {}) {
  const { user } = useAuth();
  const { growId: rawGrowId } = useLocalSearchParams<{ growId?: string | string[] }>();
  const growId = coerceParam(rawGrowId);
  return (
    <GrowAutomationContent
      key={JSON.stringify([user?.id, workspace, growId])}
      workspace={workspace}
      growId={growId}
    />
  );
}
