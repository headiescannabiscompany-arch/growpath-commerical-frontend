import React, { useCallback, useMemo, useRef, useState } from "react";
import { useFocusEffect } from "expo-router/react-navigation";
import { Link, useLocalSearchParams } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import {
  createTaskFromToolRun,
  getToolRun,
  listToolRuns,
  saveToolRunToLog,
  type ToolRun
} from "@/api/toolRuns";
import type { PersonalGrow } from "@/api/grows";
import { useAuth } from "@/auth/AuthContext";
import GrowWorkspaceNav from "@/components/personal/GrowWorkspaceNav";
import {
  coerceParam,
  findGrowById,
  getRowId,
  isCannabisGrow
} from "@/features/grows/routeUtils";
import { radius } from "@/theme/theme";
import ToolResultSurface, {
  type ToolResultAction,
  type ToolResultMetric,
  type ToolResultNotice
} from "@/features/personal/tools/ToolResultSurface";
import PersonalFeedPlacement from "@/components/feed/PersonalFeedPlacement";
import { useAppTheme, type ThemePalette } from "@/theme/appTheme";
import {
  createWorkspaceLog,
  createWorkspaceTask,
  growWorkspaceBasePath,
  listWorkspaceGrows,
  type GrowWorkspace
} from "@/features/grows/workspaceData";

export const createGrowToolsStyles = (palette: ThemePalette) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: palette.page },
    content: { padding: 20, gap: 10 },
    title: {
      color: palette.text,
      fontSize: 22,
      fontWeight: "700",
      marginBottom: 8
    },
    subtitle: { color: palette.textMuted, marginBottom: 12 },
    card: {
      borderWidth: 1,
      borderColor: palette.border,
      borderRadius: radius.card,
      backgroundColor: palette.surfaceMuted,
      padding: 12,
      marginTop: 10
    },
    cardTitle: { color: palette.text, fontWeight: "700" },
    cardText: { color: palette.textSoft, marginTop: 4 },
    action: {
      marginTop: 10,
      alignSelf: "flex-start",
      borderWidth: 1,
      borderColor: palette.border,
      borderRadius: radius.card,
      backgroundColor: palette.surface,
      paddingVertical: 7,
      paddingHorizontal: 10
    },
    actionText: { fontWeight: "700", color: palette.link },
    inlineAction: {
      marginTop: 8,
      alignSelf: "flex-start",
      borderWidth: 1,
      borderColor: palette.border,
      borderRadius: radius.card,
      backgroundColor: palette.surface,
      paddingVertical: 7,
      paddingHorizontal: 10
    },
    retry: { minHeight: 44, minWidth: 44, justifyContent: "center" },
    disabledAction: { opacity: 0.5 },
    recentTitle: { marginTop: 12, fontWeight: "700", color: palette.text },
    recentRow: { marginTop: 6, fontSize: 12, color: palette.textMuted },
    recentContext: {
      marginTop: 2,
      fontSize: 12,
      color: palette.link,
      fontWeight: "700"
    }
  });

function withGrow(path: string, growId: string) {
  return `${path}?growId=${encodeURIComponent(growId)}`;
}

export function workspaceGrowToolHref(
  path: string,
  growId: string,
  workspace: GrowWorkspace
) {
  const basePath = growWorkspaceBasePath(workspace);
  if (!path.startsWith("/")) {
    return `${basePath}/grows/${encodeURIComponent(growId)}/${path}`;
  }
  if (workspace === "personal") return withGrow(path, growId);

  const personalKey = path.split("/").filter(Boolean).at(-1) || "";
  const directCommercialKey: Record<string, string> = {
    "auto-grow-calendar": "auto-grow-calendar",
    "recipe-builder": "recipe-builder",
    "environment-analysis": "environment",
    integrations: "integrations",
    "pdf-export": "report",
    "saved-runs": "saved-runs",
    ai: "ask-ai",
    diagnose: "diagnose",
    "ipm-scout": "ipm-scout",
    "harvest-readiness": "harvest-readiness"
  };
  const commercialKey = directCommercialKey[personalKey];
  if (commercialKey) {
    return withGrow(`${basePath}/tools/${commercialKey}`, growId);
  }
  const query = new URLSearchParams({ growId, recommendedTool: personalKey });
  return `${basePath}/tools?${query.toString()}`;
}

type GrowWorkspaceItem = readonly [
  label: string,
  path: string,
  options?: { cannabisOnly?: boolean }
];

type GrowWorkspaceGroup = {
  title: string;
  items: readonly GrowWorkspaceItem[];
};

const GROW_WORKSPACE_GROUPS = [
  {
    title: "Plan & schedule",
    items: [
      ["Grow lifecycle plan", "/home/personal/tools/auto-grow-calendar"],
      ["Tasks", "tasks"]
    ]
  },
  {
    title: "Water, feed & environment",
    items: [
      ["Watering plan", "/home/personal/tools/watering"],
      ["Feeding schedule", "/home/personal/tools/feeding-schedule"],
      ["Soil & nutrient mix builders", "/home/personal/tools/recipe-builder"],
      ["Environment review", "/home/personal/tools/environment-analysis"],
      ["Crop steering", "/home/personal/tools/crop-steering-project"],
      ["Stress / recovery", "/home/personal/tools/stress-test"]
    ]
  },
  {
    title: "Grow data & reports",
    items: [
      ["Data integrations", "/home/personal/tools/integrations"],
      ["Export grow report", "/home/personal/tools/pdf-export"],
      ["Saved results", "/home/personal/tools/saved-runs"]
    ]
  },
  {
    title: "Plant health & propagation",
    items: [
      ["Ask AI", "/home/personal/ai"],
      ["Plant Diagnose", "/home/personal/diagnose"],
      ["IPM Scout", "/home/personal/tools/ipm-scout"],
      ["Clone rooting", "/home/personal/tools/clone-rooting"]
    ]
  },
  {
    title: "Genetics & selection",
    items: [
      ["Genetics records", "/home/personal/tools/genetics-inventory"],
      ["Pheno hunt", "/home/personal/tools/pheno-hunt"],
      ["Pheno matrix", "/home/personal/tools/pheno-matrix"],
      ["Tissue culture", "/home/personal/tools/tissue-culture"]
    ]
  },
  {
    title: "Harvest & post-harvest",
    items: [
      [
        "Harvest readiness calculator",
        "/home/personal/tools/harvest-readiness",
        { cannabisOnly: true }
      ],
      ["Dry / cure", "/home/personal/tools/dry-cure-guard", { cannabisOnly: true }],
      ["Compare runs", "compare"]
    ]
  }
] as const satisfies readonly GrowWorkspaceGroup[];

function toolRunContextLabel(run: any) {
  const context = run?.selectedPlantContext || run?.cropIdentity || {};
  const parts = [
    context?.name || (run?.plantId ? `Plant ${run.plantId}` : ""),
    context?.cropCommonName || context?.scientificName || "",
    context?.cultivarOrStrain || ""
  ].filter(Boolean);
  return parts.length ? parts.join(" | ") : "Whole grow";
}

function labelize(value: string) {
  return value.replace(/([a-z])([A-Z])/g, "$1 $2").replaceAll("_", " ");
}

function formatValue(value: any) {
  if (value == null || value === "") return "-";
  if (typeof value === "number")
    return Number.isInteger(value) ? String(value) : value.toFixed(2);
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (Array.isArray(value)) return `${value.length} item${value.length === 1 ? "" : "s"}`;
  if (typeof value === "object") return "{...}";
  return String(value);
}

function toolRunMetrics(run: ToolRun | null): ToolResultMetric[] {
  const outputs = run?.outputs || run?.result || {};
  const entries = Object.entries(outputs)
    .filter(([, value]) => value != null && typeof value !== "object")
    .slice(0, 4);
  return entries.length
    ? entries.map(([key, value]) => ({
        key,
        label: labelize(key),
        value: formatValue(value)
      }))
    : [{ key: "status", label: "Status", value: run?.status || "completed" }];
}

function toolRunNotices(run: ToolRun | null): ToolResultNotice[] {
  return (run?.warnings || []).map((message, index) => ({
    key: `warning-${index}`,
    severity: "medium",
    message
  }));
}

function toolRunDisplayName(run: ToolRun | null) {
  const name = String(run?.toolType || run?.toolName || "AI tool").trim();
  return labelize(name || "AI tool");
}

function toolRunSummary(run: ToolRun | null) {
  const recommendations = Array.isArray(run?.recommendations)
    ? run.recommendations.filter(Boolean)
    : [];
  if (run?.summary) return String(run.summary);
  if (recommendations.length) return recommendations.join("\n");
  const output = run?.outputs || run?.result || {};
  return Object.keys(output).length
    ? JSON.stringify(output, null, 2)
    : "Review this saved grow intelligence result.";
}

type FocusedGrowTools = {
  loadingRuns: boolean;
  detailRequest: symbol | null;
};

export default function GrowToolsScreen({
  workspace = "personal"
}: {
  workspace?: GrowWorkspace;
} = {}) {
  const { user, token, isHydrating } = useAuth();
  const { growId: rawGrowId } = useLocalSearchParams<{ growId?: string | string[] }>();
  const growId = coerceParam(rawGrowId).trim();
  // A replacement session must not inherit the previous session's cached history.
  const [session, setSession] = useState({ token, generation: 0 });
  if (session.token !== token) {
    setSession({ token, generation: session.generation + 1 });
  }

  if (isHydrating || !token || !user?.id) return null;
  if (!growId) return <Text>Select a grow to view its tools.</Text>;

  return (
    <GrowToolsContent
      key={JSON.stringify([user.id, session.generation, workspace, growId])}
      growId={growId}
      workspace={workspace}
    />
  );
}

function GrowToolsContent({
  growId,
  workspace
}: {
  growId: string;
  workspace: GrowWorkspace;
}) {
  const { palette } = useAppTheme();
  const styles = useMemo(() => createGrowToolsStyles(palette), [palette]);
  const basePath = growWorkspaceBasePath(workspace);
  const [recent, setRecent] = useState<ToolRun[]>([]);
  const [recentState, setRecentState] = useState<"loading" | "ready" | "error">(
    "loading"
  );
  const [selectedRun, setSelectedRun] = useState<ToolRun | null>(null);
  const [loadingRunId, setLoadingRunId] = useState("");
  const [feedback, setFeedback] = useState("");
  const [grow, setGrow] = useState<PersonalGrow | null>(null);
  const focusedTools = useRef<FocusedGrowTools | null>(null);
  const cannabisGrow = isCannabisGrow(grow, recentState === "ready" ? recent : []);

  const loadRecent = useCallback(async () => {
    const focus = focusedTools.current;
    if (!focus || focus.loadingRuns) return;

    focus.loadingRuns = true;
    setRecentState("loading");
    try {
      const rows = await listToolRuns({ growId, workspaceType: workspace });
      if (focusedTools.current !== focus) return;
      if (
        !Array.isArray(rows) ||
        rows.some((run) => run?.growId !== growId || !getRowId(run))
      ) {
        setRecentState("error");
        return;
      }
      setRecent(rows);
      setRecentState("ready");
    } catch {
      if (focusedTools.current === focus) setRecentState("error");
    } finally {
      focus.loadingRuns = false;
    }
  }, [growId, workspace]);

  useFocusEffect(
    useCallback(() => {
      const focus: FocusedGrowTools = { loadingRuns: false, detailRequest: null };
      focusedTools.current = focus;
      setGrow(null);
      setSelectedRun(null);
      setLoadingRunId("");
      setFeedback("");
      void loadRecent();
      void (async () => {
        try {
          const grows = await listWorkspaceGrows(workspace);
          if (focusedTools.current === focus) setGrow(findGrowById(grows, growId));
        } catch {
          // Run history can load even when grow metadata is unavailable.
        }
      })();
      return () => {
        if (focusedTools.current === focus) focusedTools.current = null;
      };
    }, [growId, loadRecent, workspace])
  );

  const selectedRunId = getRowId(selectedRun);
  const selectedActions: ToolResultAction[] = selectedRunId
    ? [
        {
          key: "save-log",
          label: "Save to Grow Log",
          pendingLabel: "Saving...",
          successMessage: "Saved to grow log.",
          onPress: async () => {
            if (workspace === "commercial") {
              const created = await createWorkspaceLog(workspace, {
                growId,
                linkedGrowId: growId,
                plantId: selectedRun?.plantId || undefined,
                linkedPlantId: selectedRun?.plantId || undefined,
                toolRunId: selectedRunId,
                linkedToolRunId: selectedRunId,
                type: "tool_run",
                title: `Saved ${toolRunDisplayName(selectedRun)} result`,
                notes: toolRunSummary(selectedRun),
                tags: [
                  String(selectedRun?.toolType || selectedRun?.toolName || "ai-tool"),
                  "tool-result"
                ]
              });
              if (!created)
                throw new Error("Unable to save this result to the grow log.");
              return;
            }
            await saveToolRunToLog(
              selectedRunId,
              { growId, linkedGrowId: growId },
              { workspaceType: workspace }
            );
          }
        },
        {
          key: "create-task",
          label: "Create Task",
          variant: "secondary",
          pendingLabel: "Creating...",
          successMessage: "Task created.",
          onPress: async () => {
            if (workspace === "commercial") {
              const created = await createWorkspaceTask(workspace, {
                growId,
                linkedGrowId: growId,
                plantId: selectedRun?.plantId || undefined,
                linkedPlantId: selectedRun?.plantId || undefined,
                title: `Review ${toolRunDisplayName(selectedRun)} result`,
                description: toolRunSummary(selectedRun),
                priority: "medium",
                sourceType: "tool_run",
                sourceObjectId: selectedRunId,
                sourceToolRunId: selectedRunId,
                linkedToolRunId: selectedRunId
              });
              if (!created) throw new Error("Unable to create a grow task.");
              return;
            }
            await createTaskFromToolRun(
              selectedRunId,
              { growId, linkedGrowId: growId },
              { workspaceType: workspace }
            );
          }
        }
      ]
    : [];

  async function viewRun(run: ToolRun) {
    const id = getRowId(run);
    const focus = focusedTools.current;
    if (!id || !focus || focus.loadingRuns || recentState !== "ready") return;
    const request = Symbol();
    focus.detailRequest = request;
    setLoadingRunId(id);
    setFeedback("");
    const fullRun = await getToolRun(id, { workspaceType: workspace });
    if (focusedTools.current !== focus || focus.detailRequest !== request) return;
    const matches = fullRun?.growId === growId && getRowId(fullRun) === id;
    setSelectedRun(matches ? fullRun : run);
    setFeedback(matches ? "" : "Unable to reload this run. Showing saved list details.");
    setLoadingRunId("");
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Grow Intelligence</Text>
      <Text style={styles.subtitle}>
        Plan and operate this grow with its plants, history, evidence, tasks, and saved
        results already attached.
      </Text>
      <PersonalFeedPlacement
        placement="top"
        routeKey="personal_grows_growid_tools"
        longContent
      />
      <GrowWorkspaceNav growId={growId} active="tools" />

      <View style={styles.card}>
        <Text style={styles.cardTitle}>AI tool library</Text>
        <Text style={styles.cardText}>
          Open Ask AI, plant diagnosis, PPFD/DLI analysis, and the soil and nutrient mix
          builders with this grow selected.
        </Text>
        <Link href={withGrow(`${basePath}/tools`, growId)} asChild>
          <Pressable style={styles.action}>
            <Text style={styles.actionText}>Open AI tools</Text>
          </Pressable>
        </Link>
        <Link href={withGrow(`${basePath}/tools/saved-runs`, growId)} asChild>
          <Pressable style={styles.action}>
            <Text style={styles.actionText}>Saved runs</Text>
          </Pressable>
        </Link>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Grow workflows</Text>
        {GROW_WORKSPACE_GROUPS.map((group) => {
          const visibleItems = group.items.filter(
            ([, , options]) => !options?.cannabisOnly || cannabisGrow
          );
          if (!visibleItems.length) return null;
          return (
            <View key={group.title} style={{ marginTop: 12 }}>
              <Text style={styles.cardTitle}>{group.title}</Text>
              <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
                {visibleItems.map(([label, path]) => {
                  const href = workspaceGrowToolHref(path, growId, workspace);
                  return (
                    <Link key={label} href={href as any} asChild>
                      <Pressable style={styles.action}>
                        <Text style={styles.actionText}>{label}</Text>
                      </Pressable>
                    </Link>
                  );
                })}
              </View>
            </View>
          );
        })}
        <Text style={styles.recentTitle}>Recent tool runs</Text>
        {recentState === "loading" ? (
          <Text style={styles.recentRow}>Loading recent tool runs...</Text>
        ) : null}
        {recentState === "error" ? (
          <>
            <Text style={styles.recentRow} accessibilityRole="alert">
              Recent tool runs are unavailable.
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Retry recent tool runs"
              onPress={loadRecent}
              style={[styles.inlineAction, styles.retry]}
            >
              <Text style={styles.actionText}>Retry</Text>
            </Pressable>
          </>
        ) : null}
        {recentState !== "ready" && recent.length > 0 ? (
          <Text style={styles.recentRow}>Showing previously loaded results.</Text>
        ) : null}
        {recentState === "ready" && recent.length === 0 ? (
          <Text style={styles.recentRow}>No saved runs yet.</Text>
        ) : null}
        {recent.slice(0, 4).map((run) => (
          <View key={getRowId(run)}>
            <Text style={styles.recentRow}>
              {run?.toolType || run?.toolName || "tool"} |{" "}
              {String(run?.createdAt || "").slice(0, 10)}
            </Text>
            <Text style={styles.recentContext}>{toolRunContextLabel(run)}</Text>
            <Pressable
              accessibilityRole="button"
              disabled={recentState !== "ready"}
              onPress={() => viewRun(run)}
              style={[
                styles.inlineAction,
                recentState !== "ready" && styles.disabledAction
              ]}
            >
              <Text style={styles.actionText}>
                {loadingRunId === getRowId(run) ? "Loading..." : "View result"}
              </Text>
            </Pressable>
          </View>
        ))}
      </View>

      <PersonalFeedPlacement
        placement="middle"
        routeKey="personal_grows_growid_tools"
        longContent
      />

      {selectedRun ? (
        <ToolResultSurface
          title={`${selectedRun.toolType || selectedRun.toolName || "Tool"} result`}
          status={selectedRun.status || "completed"}
          summary={selectedRun.summary || toolRunContextLabel(selectedRun)}
          metrics={toolRunMetrics(selectedRun)}
          inputs={selectedRun.inputs || selectedRun.input || selectedRun.params || {}}
          outputs={selectedRun.outputs || selectedRun.output || selectedRun.result || {}}
          notices={toolRunNotices(selectedRun)}
          recommendations={selectedRun.recommendations || []}
          formulas={selectedRun.formulas || []}
          uncertainty={selectedRun.uncertainty || null}
          confidence={selectedRun.confidence || null}
          actions={selectedActions}
          feedback={feedback}
          copyPayload={selectedRun}
        />
      ) : null}

      <PersonalFeedPlacement
        placement="bottom"
        routeKey="personal_grows_growid_tools"
        longContent
      />
    </ScrollView>
  );
}
