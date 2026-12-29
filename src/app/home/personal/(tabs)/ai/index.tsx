import React, { useMemo, useState, useEffect } from "react";
import { Platform, View, Text, StyleSheet, TextInput, Pressable, ScrollView } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useIsFocused } from "@react-navigation/native";
import { runTool } from "@/ai/toolRegistry";
import { listPersonalGrows } from "@/api/grows";
import { createPersonalLog, listPersonalLogs } from "@/api/logs";
import { listPersonalPlants } from "@/api/plants";
import { createPersonalTask, listPersonalTasks } from "@/api/tasks";
import { getDiagnosisHistory } from "@/api/diagnose";
import { listToolRuns } from "@/api/toolRuns";
import { listNutrientRecipes } from "@/api/nutrientRecipes";
import { getTelemetryPoints, listTelemetrySources } from "@/api/telemetry";
import {
  getFacilityComplianceExport,
  type FacilityComplianceExport
} from "@/api/complianceExport";
import { apiRequest } from "@/api/apiRequest";
import { endpoints } from "@/api/endpoints";
import { getFacilityTasks } from "@/api/facilityTasks";
import { createFacilityTask } from "@/api/facilityTasks";
import { fetchCommercialGrows } from "@/api/commercialWorkflows";
import { providerEvidencePayload } from "@/api/evidence";
import MediaEvidencePicker from "@/components/media/MediaEvidencePicker";
import BackButton from "@/components/nav/BackButton";
import type { EvidenceAsset } from "@/types/evidence";
import {
  askPersonalAssistant,
  type AssistantProposedWrite,
  type AssistantReference,
  type AssistantSopRecommendation
} from "@/api/personalAssistant";
import PersonalFeedPlacement from "@/components/feed/PersonalFeedPlacement";
import {
  STANDARD_SOP_LIBRARY,
  type StandardSopTemplate
} from "@/features/sops/standardSopLibrary";
import { radius } from "@/theme/theme";
import { useAppTheme, type ThemePalette } from "@/theme/appTheme";
import { assistantPlantScope } from "@/features/personal/tools/assistantPlantScope";

export const createAiWorkspaceThemeStyles = (palette: ThemePalette) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: palette.page },
    body: { flex: 1, padding: 16 },
    contextCard: {
      padding: 12,
      borderWidth: 1,
      borderColor: palette.border,
      borderRadius: radius.card,
      marginBottom: 10,
      backgroundColor: palette.surface
    },
    actionCard: {
      padding: 12,
      borderWidth: 1,
      borderColor: palette.border,
      borderRadius: radius.card,
      marginBottom: 10,
      backgroundColor: palette.surfaceMuted
    },
    referenceCard: {
      padding: 12,
      borderWidth: 1,
      borderColor: palette.border,
      borderRadius: radius.card,
      marginBottom: 10,
      backgroundColor: palette.surfaceMuted
    },
    draftCard: {
      padding: 12,
      borderWidth: 1,
      borderColor: palette.border,
      borderRadius: radius.card,
      marginBottom: 10,
      backgroundColor: palette.surfaceStrong
    },
    sopCard: {
      padding: 12,
      borderWidth: 1,
      borderColor: palette.border,
      borderRadius: radius.card,
      marginBottom: 10,
      backgroundColor: palette.surfaceStrong
    },
    sopChoice: {
      borderWidth: 1,
      borderColor: palette.accent,
      borderRadius: radius.card,
      paddingHorizontal: 10,
      paddingVertical: 8,
      backgroundColor: palette.surface
    },
    sopChoiceText: { color: palette.link, fontWeight: "700", fontSize: 12 },
    workspaceCard: {
      padding: 12,
      borderWidth: 1,
      borderColor: palette.border,
      borderRadius: radius.card,
      marginBottom: 10,
      backgroundColor: palette.surfaceMuted
    },
    workspaceRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 },
    workspaceChip: {
      borderWidth: 1,
      backgroundColor: palette.surface,
      borderColor: palette.accent,
      borderRadius: radius.card,
      paddingHorizontal: 10,
      paddingVertical: 8
    },
    workspaceChipOn: {
      backgroundColor: palette.accent,
      borderColor: palette.accent
    },
    workspaceChipText: { color: palette.link, fontWeight: "800", fontSize: 12 },
    workspaceChipTextOn: { color: palette.accentText },
    actionButton: {
      alignSelf: "flex-start",
      backgroundColor: palette.accent,
      borderRadius: radius.card,
      marginTop: 6,
      paddingHorizontal: 12,
      paddingVertical: 8
    },
    actionButtonText: { color: palette.accentText, fontWeight: "800" },
    contextText: { fontSize: 12, color: palette.textMuted, marginBottom: 4 },
    contextTitle: { fontWeight: "700", color: palette.text },
    growPicker: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 },
    growChip: {
      borderWidth: 1,
      backgroundColor: palette.surface,
      borderColor: palette.border,
      borderRadius: radius.card,
      paddingHorizontal: 10,
      paddingVertical: 7
    },
    growChipOn: {
      backgroundColor: palette.accent,
      borderColor: palette.accent
    },
    growChipText: { color: palette.textMuted, fontWeight: "700", fontSize: 12 },
    growChipTextOn: { color: palette.accentText },
    msg: {
      padding: 12,
      borderWidth: 1,
      borderColor: palette.border,
      borderRadius: radius.card,
      marginBottom: 10,
      backgroundColor: palette.surface
    },
    msgRole: {
      fontSize: 12,
      color: palette.textMuted,
      marginBottom: 4,
      fontWeight: "700"
    },
    msgText: { fontSize: 14, color: palette.text },
    composer: {
      padding: 12,
      borderTopWidth: 1,
      borderTopColor: palette.border,
      backgroundColor: palette.page
    },
    input: {
      borderWidth: 1,
      borderColor: palette.border,
      borderRadius: radius.card,
      padding: 12,
      backgroundColor: palette.surface,
      color: palette.text
    },
    send: {
      marginTop: 10,
      backgroundColor: palette.accent,
      paddingVertical: 12,
      borderRadius: radius.card,
      alignItems: "center"
    },
    sendText: { color: palette.accentText, fontWeight: "800" },
    hint: { marginTop: 8, fontSize: 12, color: palette.textMuted },
    creditNotice: {
      color: palette.textMuted,
      fontSize: 12,
      lineHeight: 18,
      marginBottom: 8
    },
    quickQuestionSection: {
      gap: 8,
      marginBottom: 10
    },
    quickQuestionTitle: {
      color: palette.text,
      fontSize: 13,
      fontWeight: "800"
    },
    quickQuestionHint: {
      color: palette.textMuted,
      fontSize: 12,
      lineHeight: 18
    },
    quickQuestionRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8
    },
    quickQuestion: {
      backgroundColor: palette.surfaceMuted,
      borderColor: palette.border,
      borderRadius: radius.card,
      borderWidth: 1,
      paddingHorizontal: 10,
      paddingVertical: 8
    },
    quickQuestionText: {
      color: palette.link,
      fontSize: 12,
      fontWeight: "700"
    }
  });

type Msg = { role: "user" | "assistant"; text: string };
type AssistantAction = { label: string; href: string };

const GENERIC_SOP_PROMPT =
  "Recommend up to three review-only SOP or checklist drafts that fit my selected grow and recorded work. Explain why each is relevant, separate recorded facts from missing information, and do not invent setpoints, chemical rates, legal requirements, or completed actions.";

function sopPrompt(template: StandardSopTemplate) {
  return `Recommend a review-only SOP/checklist draft based on the "${template.title}" starter (source key ${template.key}, version ${template.version}) and my selected records. Explain why it fits, preserve missing information as unknown, and do not invent setpoints, chemical rates, legal requirements, or completed actions.`;
}

interface ContextData {
  growCount: number;
  logCount: number;
  taskCount: number;
  loadedAt: string;
  plantsRefreshedAt?: string;
  grows: any[];
  plants: any[];
  logs: any[];
  tasks: any[];
  toolRuns: any[];
  diagnoses: any[];
  photosMetadata: any[];
  recipes: any[];
  environmentHistory: any[];
  facilityCompliance: FacilityComplianceExport | null;
  inventoryItems: any[];
  failedSources: string[];
}

type FacilityAiPreset = {
  key: "dew-point" | "compliance" | "inventory" | "harvest";
  title: string;
  intro: string;
  prompt: string;
  composerHint: string;
};

const FACILITY_AI_PRESETS: Record<FacilityAiPreset["key"], FacilityAiPreset> = {
  "dew-point": {
    key: "dew-point",
    title: "Dew Point Alert",
    intro:
      "Dew point review is loaded. Confirm the room, time window, and sensor readings in the prefilled request before sending.",
    prompt:
      "Review this Facility's recorded environment history for condensation and mold risk. Use only measured temperature, relative humidity, dew point, room, and timestamp evidence. Identify missing sensor coverage, risky time windows, and owner-review actions. Do not invent readings or claim a diagnosis.",
    composerHint: "Review the prefilled dew point request before sending."
  },
  compliance: {
    key: "compliance",
    title: "Inspection Readiness",
    intro:
      "Inspection-readiness evidence is loaded. Review the prefilled request, add any inspection scope or jurisdiction notes, then send it when ready.",
    prompt:
      "Review this Facility's current inspection readiness using only the loaded Facility records. Summarize verified evidence for audit logs, deviations, verifications, SOP templates and completed SOP runs, tasks, inventory, and integrations. Separate recorded facts from missing evidence. Identify the three highest-priority gaps and propose owner-review actions. Do not claim legal compliance or invent jurisdiction rules.",
    composerHint: "Review the prefilled inspection-readiness request before sending."
  },
  inventory: {
    key: "inventory",
    title: "Inventory Risk",
    intro:
      "Inventory-risk review is loaded. Confirm the relevant rooms, time horizon, and reorder assumptions before sending.",
    prompt:
      "Review this Facility's recorded inventory for low-stock, missing-count, expiry, and reorder risks. Distinguish recorded quantities from missing par levels or use rates. Prioritize owner-review actions without inventing counts, costs, or supplier timing.",
    composerHint: "Review the prefilled inventory-risk request before sending."
  },
  harvest: {
    key: "harvest",
    title: "Harvest Window",
    intro:
      "Harvest-window review is loaded. Select the relevant grow and confirm the available stage, photo, and observation evidence before sending.",
    prompt:
      "Assess the selected Facility grow's harvest window using only recorded stage, flower age, trichome observations, environment, and photo evidence. State what is missing, give a confidence range, and require owner confirmation before scheduling or changing tasks. Do not invent maturity observations.",
    composerHint: "Review the prefilled harvest-window request before sending."
  }
};

export function facilityAiPresetFor(value: unknown): FacilityAiPreset | null {
  const key = String(value || "").trim() as FacilityAiPreset["key"];
  return FACILITY_AI_PRESETS[key] || null;
}

function parseVpdCommand(
  text: string
): { temp: number; unit: "F" | "C"; rh: number } | null {
  // Accept: "vpd 78f 60" or "vpd 25c 60"
  const t = text.trim().toLowerCase();
  if (!t.startsWith("vpd ")) return null;

  const parts = t.split(/\s+/).slice(1); // after "vpd"
  if (parts.length < 2) return null;

  const tempPart = parts[0]; // "78f"
  const rhPart = parts[1]; // "60"

  const unit = tempPart.endsWith("f") ? "F" : tempPart.endsWith("c") ? "C" : null;
  if (!unit) return null;

  const tempNum = Number(tempPart.slice(0, -1));
  const rhNum = Number(rhPart);

  if (!Number.isFinite(tempNum) || !Number.isFinite(rhNum)) return null;
  return { temp: tempNum, unit, rh: rhNum };
}

function buildGrowDraftAction(text: string): AssistantAction | null {
  const lower = text.toLowerCase();
  const wantsGrowDraft =
    /(build|create|start|plan|set up|setup).*(grow|garden|bed|orchard)/i.test(text) ||
    /(grow|garden|bed|orchard).*(build|create|start|plan|set up|setup)/i.test(text);
  if (!wantsGrowDraft) return null;

  const tags = new Set<string>();
  if (/cannabis|weed|marijuana/.test(lower)) tags.add("Cannabis");
  if (/fruit tree|orchard|berry|berries|bush/.test(lower)) {
    tags.add("Fruit Trees & Bushes");
  }
  if (/vegetable|veggie|food bed/.test(lower)) tags.add("Vegetables");
  if (/flower bed|ornamental|flowers/.test(lower)) tags.add("Flowers / Ornamentals");
  if (/herb/.test(lower)) tags.add("Herbs");
  if (/houseplant/.test(lower)) tags.add("Houseplants");
  if (/indoor|tent|grow room/.test(lower)) tags.add("Indoor");
  if (/outdoor|outside|yard|orchard|garden bed/.test(lower)) tags.add("Outdoor");
  if (/greenhouse/.test(lower)) tags.add("Greenhouse");
  if (/raised bed/.test(lower)) tags.add("Raised Beds");
  if (/hydro/.test(lower)) tags.add("Hydroponics");
  if (/coco/.test(lower)) tags.add("Coco Coir");
  if (/living soil|no[- ]till/.test(lower)) tags.add("Living Soil / No-Till");

  const systemPreset = /hydro/.test(lower)
    ? "hydro"
    : /coco/.test(lower)
      ? "coco"
      : "soil";
  const query = new URLSearchParams({
    source: "ai",
    systemPreset,
    notes: text
  });
  if (tags.size) query.set("growTags", Array.from(tags).join(","));
  return {
    label: "Review Build a Grow draft",
    href: `/home/personal/grows/new?${query.toString()}`
  };
}

function mergeAction(actions: AssistantAction[], action: AssistantAction | null) {
  if (!action || actions.some((item) => item.href === action.href)) return actions;
  return [action, ...actions];
}

function rowTime(row: any, keys: string[]) {
  for (const key of keys) {
    const value = row?.[key];
    const time = value ? new Date(value).getTime() : 0;
    if (Number.isFinite(time) && time > 0) return time;
  }
  return 0;
}

function formatDate(value: any) {
  const time = value ? new Date(value).getTime() : 0;
  if (!Number.isFinite(time) || time <= 0) return "no date";
  return new Date(time).toLocaleDateString();
}

function formatReferenceDate(reference: AssistantReference) {
  const value = reference.timestamp;
  // Journal dates may be stored as UTC midnight but still represent a calendar day.
  if (
    reference.type !== "log" ||
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}(?:T00:00:00(?:\.0{1,3})?Z)?$/.test(value)
  ) {
    return formatDate(value);
  }
  const date = new Date(value);
  if (
    !Number.isFinite(date.getTime()) ||
    date.getTime() <= 0 ||
    date.toISOString().slice(0, 10) !== value.slice(0, 10)
  ) {
    return "no date";
  }
  return date.toLocaleDateString(undefined, { timeZone: "UTC" });
}

function firstQueryValue(value: string | string[] | undefined) {
  return String(Array.isArray(value) ? value[0] || "" : value || "").trim();
}

function activeGrows(grows: any[]) {
  return grows.filter((grow) => String(grow?.status || "").toLowerCase() !== "harvested");
}

function latestLog(logs: any[]) {
  return [...logs].sort(
    (left, right) =>
      rowTime(right, ["date", "createdAt", "updatedAt"]) -
      rowTime(left, ["date", "createdAt", "updatedAt"])
  )[0];
}

function nextOpenTask(tasks: any[]) {
  return [...tasks]
    .filter((task) => !task?.completed)
    .sort(
      (left, right) =>
        rowTime(left, ["dueDate", "dueAt", "createdAt"]) -
        rowTime(right, ["dueDate", "dueAt", "createdAt"])
    )[0];
}

function buildContextReply(text: string, context: ContextData | null) {
  const lower = text.toLowerCase();
  if (!context) {
    return "I am still loading your grows, journal entries, and tasks. Try again in a moment, or use: vpd 78f 60.";
  }

  if (lower.includes("task") || lower.includes("todo") || lower.includes("next")) {
    const task = nextOpenTask(context.tasks);
    if (!task) {
      return `You have no open personal grow tasks. Across this account I see ${context.growCount} grows and ${context.logCount} journal entries.`;
    }
    return `Next open task: ${task.title || "Untitled task"} due ${formatDate(task.dueDate || task.dueAt)}. ${task.description || "Open the grow task list to update or complete it."}`;
  }

  if (lower.includes("log") || lower.includes("journal") || lower.includes("recent")) {
    const log = latestLog(context.logs);
    if (!log) {
      return "No journal entries are recorded yet. Start with one observation: date, stage, watering/feed, environment, and plant response.";
    }
    return `Latest journal entry: ${log.title || log.type || "Untitled entry"} on ${formatDate(log.date || log.createdAt)}. ${log.notes || "Open the journal to review details."}`;
  }

  if (lower.includes("grow") || lower.includes("garden") || lower.includes("plant")) {
    const active = activeGrows(context.grows);
    const newest = [...active].sort(
      (left, right) =>
        rowTime(right, ["updatedAt", "createdAt", "startDate"]) -
        rowTime(left, ["updatedAt", "createdAt", "startDate"])
    )[0];
    if (!context.growCount) {
      return "No grows are set up yet. Create a grow first so logs, tools, tasks, and AI context have a place to attach.";
    }
    return `You have ${active.length} active grow${active.length === 1 ? "" : "s"} out of ${context.growCount}. Current focus: ${newest?.name || newest?.title || "active grow"}.`;
  }

  if (
    lower.includes("diagnose") ||
    lower.includes("sick") ||
    lower.includes("deficiency") ||
    lower.includes("pest")
  ) {
    return "For diagnosis, include plant type, stage, symptom location, spread speed, watering/feed, pH/EC if known, temperature, RH, light level, and a clear photo when available. Save the result to the grow journal so follow-up tasks stay attached.";
  }

  if (
    lower.includes("dew") ||
    lower.includes("humidity") ||
    lower.includes("environment") ||
    lower.includes("mold") ||
    lower.includes("rot")
  ) {
    return "For environment risk, use Dew Point Guard with current or sensor readings. Watch night-cycle RH, cold surfaces, dense canopy zones, and dew point spread under 2C.";
  }

  if (lower.includes("feed") || lower.includes("water") || lower.includes("nutrient")) {
    return "For feeding or watering, use the feeding schedule, NPK, and watering tools with grow stage, medium, container size, recent runoff, and plant response.";
  }

  return `I have context for ${context.growCount} grows, ${context.logCount} journal entries, and ${context.taskCount} tasks. Ask about next task, recent journal, grow status, diagnosis, dew point risk, feeding, watering, or use: vpd 78f 60.`;
}

function plantLabel(plant: any) {
  return [
    plant?.name,
    plant?.cropCommonName,
    plant?.scientificName,
    plant?.cultivar || plant?.strain
  ]
    .map((item) => String(item || "").trim())
    .filter(Boolean)
    .join(" / ");
}

function cropContextSummary(plants: any[]) {
  if (!plants.length) return "No plant crop context loaded for the selected grow.";
  const confirmed = plants.filter((plant) =>
    ["user_confirmed", "reviewed", "verified"].includes(
      String(plant?.growthProfile?.confirmationStatus || "").toLowerCase()
    )
  );
  const first = confirmed[0] || plants[0];
  const status = confirmed.length ? "confirmed" : "needs confirmation";
  return `${plantLabel(first) || "Plant context"} (${status})`;
}

function cannabisContextLabel(value: unknown): boolean {
  if (!value) return false;
  if (Array.isArray(value)) return value.some(cannabisContextLabel);
  if (typeof value === "object") {
    return Object.values(value as Record<string, unknown>).some(cannabisContextLabel);
  }
  if (typeof value !== "string") return false;
  const label = value.trim();
  if (
    /\b(?:not|non[-_ ]?|without|exclude(?:d)?|no)\s*(?:a\s+)?(?:cannabis|hemp|marijuana)\b/i.test(
      label
    )
  ) {
    return false;
  }
  return /\b(?:cannabis|hemp|marijuana)\b/i.test(label);
}

export function textIncludesCannabisContext(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const record = value as Record<string, any>;
  if (record.isCannabis === true || record.cannabisContextConfirmed === true) {
    return true;
  }

  const structuredLabels = [
    record.cropType,
    record.cropTypes,
    record.cropTags,
    record.growTags,
    record.tags,
    record.growInterests
  ];
  if (structuredLabels.some(cannabisContextLabel)) return true;

  const confirmationStatus = String(
    record.growthProfile?.confirmationStatus ||
      record.cropIdentity?.confirmationStatus ||
      record.confirmationStatus ||
      ""
  )
    .trim()
    .toLowerCase();
  if (!["user_confirmed", "reviewed", "verified"].includes(confirmationStatus)) {
    return false;
  }

  return [
    record.cropCommonName,
    record.scientificName,
    record.cropIdentity?.cropCommonName,
    record.cropIdentity?.scientificName
  ].some(cannabisContextLabel);
}

export function assistantQuickQuestions({
  workspaceType,
  cannabisContext
}: {
  workspaceType: "personal" | "commercial" | "facility";
  cannabisContext: boolean;
}) {
  return [
    cannabisContext
      ? "Male, female, intersex, or too early to tell? Explain exactly what is visible and what photo would confirm it."
      : "Is this plant male, female, intersex, or too early to tell? Explain exactly what the photos support and what photo would confirm it.",
    "What do these photos show, and what evidence is missing before you are confident?",
    "What should I photograph next for a stronger answer?",
    workspaceType === "facility"
      ? "What recorded Facility evidence should I review before taking action?"
      : "What should I check next in this grow before taking action?"
  ];
}

function aiTaskMetadata(payload: Record<string, any>) {
  return {
    dueDate: payload.dueDate || undefined,
    allDay: payload.allDay === false ? false : true,
    calendarType: payload.calendarType || "ai_assistant_followup",
    sourceStage: payload.sourceStage || "ai_suggested_action",
    reminderPlan: payload.reminderPlan || undefined
  };
}

type AiScreenProps = {
  workspaceType?: "personal" | "commercial" | "facility";
  facilityId?: string;
};

function envelopeRows(value: any, keys: string[] = []) {
  if (Array.isArray(value)) return value;
  for (const key of [...keys, "items", "data", "results"]) {
    if (Array.isArray(value?.[key])) return value[key];
  }
  return [];
}

export default function AiScreen({
  workspaceType = "personal",
  facilityId = ""
}: AiScreenProps = {}) {
  const router = useRouter();
  const { palette } = useAppTheme();
  const styles = useMemo(() => createAiWorkspaceThemeStyles(palette), [palette]);
  const params = useLocalSearchParams<{
    prompt?: string | string[];
    growId?: string | string[];
    facilityId?: string | string[];
    preset?: string | string[];
  }>();
  const initialPrompt = firstQueryValue(params.prompt);
  const initialGrowId = firstQueryValue(params.growId);
  const activeFacilityId = facilityId || firstQueryValue(params.facilityId);
  const facilityPreset =
    workspaceType === "facility"
      ? facilityAiPresetFor(firstQueryValue(params.preset))
      : null;
  const defaultAssistantMessage =
    "Ask about your next task, recent journal, diagnosis, dew point risk, feeding, watering, or try: vpd 78f 60";
  const [draft, setDraft] = useState(initialPrompt || facilityPreset?.prompt || "");
  const [messages, setMessages] = useState<Msg[]>([
    {
      role: "assistant",
      text: facilityPreset?.intro || defaultAssistantMessage
    }
  ]);
  const [context, setContext] = useState<ContextData | null>(null);
  const [actions, setActions] = useState<AssistantAction[]>([]);
  const [references, setReferences] = useState<AssistantReference[]>([]);
  const [proposedWrites, setProposedWrites] = useState<AssistantProposedWrite[]>([]);
  const [sopRecommendations, setSopRecommendations] = useState<
    AssistantSopRecommendation[]
  >([]);
  const [selectedGrowId, setSelectedGrowId] = useState(initialGrowId);
  const [sending, setSending] = useState(false);
  const [writeFeedback, setWriteFeedback] = useState("");
  const [conversationId, setConversationId] = useState("");
  const [evidenceAssets, setEvidenceAssets] = useState<EvidenceAsset[]>([]);
  const [providerLabel, setProviderLabel] = useState("");

  const [pendingGrow, setPendingGrow] = useState("");
  useEffect(() => { setPendingGrow(""); }, [workspaceType, initialGrowId]);

  function changeGrow(id: string) {
    if (sending || !id || id === selectedGrowId) return;
    setPendingGrow("");
    if (workspaceType === "personal") {
      setContext(null);
      setConversationId("");
      setReferences([]);
      setProposedWrites([]);
      setSopRecommendations([]);
      setActions([]);
      setWriteFeedback("");
      setProviderLabel("");
      setEvidenceAssets([]);
      setMessages([{ role: "assistant", text: defaultAssistantMessage }]);
    }
    setSelectedGrowId(id);
  }
  const multilineComposer = Platform.OS === "web" && workspaceType === "personal";
  const preparingGrow = workspaceType === "personal" && !context;
  const plantsUnavailable =
    workspaceType === "personal" && context?.failedSources.includes("plants");
  const focused = useIsFocused();
  const [plantRetry, setPlantRetry] = useState<"idle" | "busy" | "failed">("idle");
  const retryView = React.useRef<{
    context: ContextData;
    growId: string;
    busy: boolean;
  } | null>(null);
  const sendingNow = React.useRef(false);
  const plantButton = plantsUnavailable ? "Retry plants" : "Refresh plants";
  const canRetryPlants = Boolean(
    focused && workspaceType === "personal" && context && selectedGrowId && !pendingGrow && !sending
  );
  const canSend = draft.trim().length > 0 && !sending && !preparingGrow &&
    !pendingGrow && plantRetry !== "busy";

  // A response belongs to the current plant list on this visit, even if a later visit
  // selects the same grow again. Never restart a request on focus.
  React.useLayoutEffect(() => {
    setPlantRetry("idle");
    if (!canRetryPlants || !context) return;
    retryView.current = { context, growId: selectedGrowId, busy: false };
    return () => { retryView.current = null; };
  }, [canRetryPlants, context, selectedGrowId, initialGrowId]);

  async function retryPlants() {
    const view = retryView.current;
    if (sendingNow.current || !view || view.busy || view.context !== context || view.growId !== selectedGrowId) return;
    view.busy = true;
    setPlantRetry("busy");
    try {
      const plants = await listPersonalPlants({ growId: view.growId, requireCompleteList: true });
      if (retryView.current !== view) return;
      const plantsRefreshedAt = new Date().toLocaleTimeString();
      setContext((current) => current === view.context ? {
        ...current,
        plants,
        plantsRefreshedAt,
        failedSources: current.failedSources.filter((name) => name !== "plants")
      } : current);
    } catch {
      if (retryView.current !== view) return;
      if (view.context.failedSources.includes("plants")) {
        view.busy = false;
        setPlantRetry("failed");
        return;
      }
      // Don't send the old list after an attempted refresh failed.
      setContext((current) => current === view.context ? {
        ...current, plants: [], plantsRefreshedAt: undefined,
        failedSources: [...current.failedSources, "plants"]
      } : current);
    }
  }

  useEffect(() => {
    setDraft(initialPrompt || facilityPreset?.prompt || "");
    setMessages([
      {
        role: "assistant",
        text: facilityPreset?.intro || defaultAssistantMessage
      }
    ]);
    setActions([]);
    setReferences([]);
    setProposedWrites([]);
    setSopRecommendations([]);
    setWriteFeedback("");
    setConversationId("");
    setProviderLabel("");
  }, [facilityPreset?.intro, facilityPreset?.key, facilityPreset?.prompt, initialPrompt]);

  // Fetch context (grows, logs, tasks) on mount
  useEffect(() => {
    let current = true;
    async function loadContext() {
      try {
        const facilityScoped = workspaceType === "facility" && activeFacilityId;
        const sourceLabels = [
          "grows",
          "plants",
          "logs",
          "tasks",
          "tool runs",
          "diagnoses",
          "recipes",
          "inventory"
        ];
        const contextRequests: Array<Promise<any[]>> = facilityScoped
          ? [
              apiRequest(endpoints.grows(activeFacilityId)).then((value) =>
                envelopeRows(value, ["grows"])
              ),
              apiRequest(
                `${endpoints.plants(activeFacilityId)}${
                  selectedGrowId ? `?growId=${encodeURIComponent(selectedGrowId)}` : ""
                }`
              ).then((value) => envelopeRows(value, ["plants"])),
              apiRequest(endpoints.growlogs(activeFacilityId)).then((value) =>
                envelopeRows(value, ["logs", "growlogs"])
              ),
              getFacilityTasks(activeFacilityId),
              listToolRuns({
                workspaceType: "facility",
                facilityId: activeFacilityId,
                ...(selectedGrowId ? { growId: selectedGrowId } : {})
              }),
              Promise.resolve([]),
              Promise.resolve([]),
              facilityPreset?.key === "inventory"
                ? apiRequest(endpoints.inventory(activeFacilityId)).then((value) =>
                    envelopeRows(value, ["items"])
                  )
                : Promise.resolve([])
            ]
          : workspaceType === "commercial"
            ? [
                fetchCommercialGrows(),
                Promise.resolve([]),
                Promise.resolve([]),
                Promise.resolve([]),
                Promise.resolve([]),
                Promise.resolve([]),
                Promise.resolve([]),
                Promise.resolve([])
              ]
            : [
                listPersonalGrows(),
                listPersonalPlants({
                  ...(selectedGrowId ? { growId: selectedGrowId } : {}),
                  requireCompleteList: true
                }),
                listPersonalLogs(),
                listPersonalTasks(),
                listToolRuns(),
                getDiagnosisHistory(),
                listNutrientRecipes(selectedGrowId || undefined),
                Promise.resolve([])
              ];
        const settledContext = await Promise.allSettled(contextRequests);
        const failedSources = settledContext.flatMap((result, index) =>
          result.status === "rejected" ? [sourceLabels[index]] : []
        );
        const [grows, plants, logs, tasks, toolRuns, diagnoses, recipes, inventoryItems] =
          settledContext.map((result) =>
            result.status === "fulfilled" && Array.isArray(result.value)
              ? result.value
              : []
          );
        if (!current) return;
        const activeGrowId =
          selectedGrowId ||
          String(
            grows.find((grow) => grow.status !== "harvested")?.id || grows[0]?.id || ""
          );
        // An account-wide response is not the selected grow's plant list.
        if (workspaceType === "personal" && !selectedGrowId && activeGrowId) {
          setSelectedGrowId(activeGrowId);
          return;
        }
        const photosMetadata = logs.flatMap((log: any) =>
          Array.isArray(log.photoMetadata) ? log.photoMetadata : []
        );
        let facilityCompliance: FacilityComplianceExport | null = null;
        if (facilityScoped && facilityPreset?.key === "compliance") {
          try {
            facilityCompliance = await getFacilityComplianceExport(activeFacilityId);
          } catch (error) {
            console.warn("[AI] Facility compliance context unavailable:", error);
          }
        }
        let environmentHistory: any[] = [];
        if (activeGrowId && workspaceType !== "commercial") {
          try {
            const sources = await listTelemetrySources(activeGrowId);
            const endIso = new Date().toISOString();
            const startIso = new Date(
              Date.now() - 14 * 24 * 60 * 60 * 1000
            ).toISOString();
            const windows = await Promise.all(
              sources.slice(0, 5).map((source) =>
                getTelemetryPoints({
                  sourceId: source.id,
                  startIso,
                  endIso,
                  limit: 100
                })
              )
            );
            environmentHistory = windows.flatMap((window) => window.points).slice(-200);
          } catch (error) {
            console.warn("[AI] Telemetry context unavailable:", error);
          }
        }

        if (!current) return;
        setContext({
          growCount: grows.length,
          logCount: logs.length,
          taskCount: tasks.length,
          loadedAt: new Date().toLocaleTimeString(),
          grows,
          plants,
          logs,
          tasks,
          toolRuns,
          diagnoses,
          photosMetadata,
          recipes,
          environmentHistory,
          facilityCompliance,
          inventoryItems,
          failedSources
        });
        if (!selectedGrowId && activeGrowId) setSelectedGrowId(activeGrowId);
      } catch (err) {
        console.error("[AI] Failed to load context:", err);
        if (!current) return;
        setContext({
          growCount: 0,
          logCount: 0,
          taskCount: 0,
          loadedAt: "error",
          grows: [],
          plants: [],
          logs: [],
          tasks: [],
          toolRuns: [],
          diagnoses: [],
          photosMetadata: [],
          recipes: [],
          environmentHistory: [],
          facilityCompliance: null,
          inventoryItems: [],
          failedSources: [
            "grows",
            "plants",
            "logs",
            "tasks",
            "tool runs",
            "diagnoses",
            "recipes",
            "inventory"
          ]
        });
      }
    }

    loadContext();
    return () => { current = false; };
  }, [activeFacilityId, facilityPreset?.key, selectedGrowId, workspaceType]);

  const selectedGrow = useMemo(
    () => context?.grows.find((grow) => String(grow.id || grow._id) === selectedGrowId),
    [context?.grows, selectedGrowId]
  );
  const quickQuestions = useMemo(
    () =>
      assistantQuickQuestions({
        workspaceType,
        cannabisContext:
          textIncludesCannabisContext(selectedGrow) ||
          (context?.plants || []).some((plant) =>
            !selectedGrowId || !plant?.growId || String(plant.growId) === selectedGrowId
              ? textIncludesCannabisContext(plant)
              : false
          )
      }),
    [context?.plants, selectedGrow, selectedGrowId, workspaceType]
  );

  function assistantContext(question: string, hasEvidence: boolean) {
    const growId = selectedGrowId;
    const scoped = (rows: any[]) =>
      growId ? rows.filter((row) => !row?.growId || String(row.growId) === growId) : rows;
    return {
      selectedGrowId: growId || null,
      selectedGrow: selectedGrow || null,
      grows: context?.grows || [],
      plants: workspaceType === "personal" && context?.failedSources?.includes("plants")
        ? undefined
        : assistantPlantScope(
            scoped(context?.plants || []),
            growId,
            question,
            workspaceType === "personal" && !hasEvidence
          ),
      logs: scoped(context?.logs || []).slice(0, 20),
      tasks: scoped(context?.tasks || []).slice(0, 20),
      toolRuns: scoped(context?.toolRuns || []).slice(0, 12),
      diagnoses: scoped(context?.diagnoses || []).slice(0, 12),
      photosMetadata: scoped(context?.photosMetadata || []).slice(0, 20),
      environmentHistory: (context?.environmentHistory || []).slice(-100),
      recipes: scoped(context?.recipes || []).slice(0, 20),
      phenoScores: [],
      sopStarterLibrary:
        workspaceType === "facility"
          ? []
          : STANDARD_SOP_LIBRARY.map((template) => ({
              key: template.key,
              sourceVersion: template.version
            })),
      facilityPreset: facilityPreset?.key || null,
      facilityCompliance: context?.facilityCompliance
        ? {
            generatedAt: context.facilityCompliance.generatedAt,
            counts: context.facilityCompliance.counts,
            evidenceSummary: context.facilityCompliance.evidenceSummary || null
          }
        : null,
      inventoryItems: (context?.inventoryItems || []).slice(0, 100).map((item) => ({
        id: item.id || item._id || null,
        sku: item.sku || "",
        name: item.name || "",
        unit: item.unit || "",
        quantityOnHand: Number(item.quantityOnHand ?? item.quantity ?? 0),
        reorderPoint: Number(item.reorderPoint ?? 0),
        status: item.status || item.itemStatus || "active",
        category: item.category || "",
        locationId: item.locationId || item.location || "",
        sourceFreshnessAt: item.sourceFreshnessAt || null,
        updatedAt: item.updatedAt || null,
        alerts: item.alerts && typeof item.alerts === "object" ? item.alerts : null
      }))
    };
  }

  async function askBackend(text: string) {
    const evidence = providerEvidencePayload(evidenceAssets);
    if (evidence.videos.length > 0 && evidence.imageEvidenceAssetIds.length === 0) {
      throw new Error(
        "The video is saved, but no reviewable still frames are ready yet. Wait for frame extraction or add a clear photo before sending so an AI credit is not used without visual evidence."
      );
    }
    const res = await askPersonalAssistant({
      message: text,
      growId: selectedGrowId || undefined,
      facilityId: activeFacilityId || undefined,
      workspaceType,
      conversationId: conversationId || undefined,
      evidenceAssetIds: evidence.evidenceAssetIds,
      context: context ? assistantContext(text, evidence.evidenceAssetIds.length > 0) : { grows: [], logs: [], tasks: [] }
    });

    if (!res?.success || !res.reply) {
      throw new Error("Personal assistant did not return a reply.");
    }

    setActions(Array.isArray(res.actions) ? res.actions : []);
    setReferences(Array.isArray(res.referencedData) ? res.referencedData : []);
    setProposedWrites(Array.isArray(res.proposedWrites) ? res.proposedWrites : []);
    setSopRecommendations(
      Array.isArray(res.sopRecommendations) ? res.sopRecommendations : []
    );
    setConversationId(res.conversationId || conversationId);
    setProviderLabel(res.providerLabel || "Limited context answer");
    setEvidenceAssets([]);
    return res.reply;
  }

  function reviewSopAsTask(recommendation: AssistantSopRecommendation) {
    const task: AssistantProposedWrite = {
      type: "create_task",
      payload: {
        growId: selectedGrowId || null,
        title: `Review: ${recommendation.title}`,
        description: [
          "Review-only SOP/checklist draft. Adapt and approve it before use.",
          recommendation.whyRecommended
            ? `Why recommended: ${recommendation.whyRecommended}`
            : "",
          recommendation.safetyNotes
            ? `Safety boundary: ${recommendation.safetyNotes}`
            : "",
          "",
          "Checklist:",
          ...recommendation.checklist.map((step, index) => `${index + 1}. ${step}`),
          "",
          "Missing information to resolve:",
          ...recommendation.missingInformation.map((item) => `- ${item}`)
        ]
          .filter((line) => line !== "")
          .join("\n"),
        priority: "medium",
        sourceType: "ai_assistant",
        sourceObjectId: `sop-starter:${recommendation.key}:v${recommendation.sourceVersion}`
      }
    };
    setProposedWrites((current) => [
      task,
      ...current.filter(
        (item) => item.payload?.sourceObjectId !== task.payload.sourceObjectId
      )
    ]);
    setWriteFeedback(
      "Review the drafted task below. Nothing is saved until you confirm it."
    );
  }

  async function confirmWrite(write: AssistantProposedWrite) {
    setWriteFeedback("");
    const payload = { ...(write.payload || {}) };
    const growId = payload.growId || selectedGrowId;
    if (write.type === "create_task") {
      if (workspaceType === "commercial") {
        setWriteFeedback(
          "This Commercial task is still a review-only draft. It was not written to a Personal workspace."
        );
        return;
      }
      if (workspaceType === "personal" && !growId) {
        setWriteFeedback("Select a grow before confirming an AI draft.");
        return;
      }
      if (workspaceType === "facility" && !activeFacilityId) {
        setWriteFeedback("Select a Facility before confirming an AI draft.");
        return;
      }
      const taskMetadata = aiTaskMetadata(payload);
      const created =
        workspaceType === "facility" && activeFacilityId
          ? await createFacilityTask(activeFacilityId, {
              title: String(payload.title || "AI suggested task"),
              description: String(payload.description || ""),
              priority:
                payload.priority === "medium" ? "normal" : payload.priority || "normal",
              dueAt: taskMetadata.dueDate
                ? new Date(`${taskMetadata.dueDate}T12:00:00.000Z`).toISOString()
                : undefined,
              sourceType: "ai_assistant",
              sourceObjectId: payload.sourceObjectId || undefined,
              reminderPlan: taskMetadata.reminderPlan
            })
          : await createPersonalTask({
              growId: String(growId),
              linkedGrowId: String(growId),
              title: String(payload.title || "AI suggested task"),
              description: String(payload.description || ""),
              priority: payload.priority || "medium",
              sourceType: "ai_assistant",
              sourceObjectId: payload.sourceObjectId || undefined,
              ...taskMetadata
            });
      if (!created) throw new Error("Unable to create AI suggested task.");
      setWriteFeedback("AI suggested task created.");
    } else if (write.type === "draft_log") {
      if (workspaceType !== "personal") {
        setWriteFeedback(
          `This ${workspaceType} log is still a review-only draft. It was not written to a Personal workspace.`
        );
        return;
      }
      if (!growId) {
        setWriteFeedback("Select a grow before confirming an AI draft.");
        return;
      }
      const created = await createPersonalLog({
        growId,
        title: String(payload.title || "AI grow summary"),
        notes: String(payload.notes || ""),
        type: String(payload.type || "ai_summary"),
        date: new Date().toISOString(),
        tags: ["ai_assistant"]
      });
      if (!created) throw new Error("Unable to create AI drafted log.");
      setWriteFeedback("AI drafted log saved.");
    } else {
      setWriteFeedback(`Unsupported AI draft: ${write.type}`);
      return;
    }
    setProposedWrites((current) => current.filter((item) => item !== write));
  }

  async function send() {
    const text = draft.trim();
    if (!canSend || sendingNow.current || retryView.current?.busy) return;
    if (workspaceType === "personal" && selectedGrowId && retryView.current?.context !== context) return;

    setDraft("");
    setSending(true);
    setMessages((m) => [...m, { role: "user", text }]);

    const cmd = parseVpdCommand(text);
    if (cmd) {
      const res = runTool({ name: "calc_vpd", args: cmd });
      if (res.ok) {
        const v = res.data.vpdKpa;
        setMessages((m) => [
          ...m,
          {
            role: "assistant",
            text: `VPD approx ${v.toFixed(2)} kPa (tempC=${res.data.tempC.toFixed(1)} C)`
          }
        ]);
      } else {
        setMessages((m) => [
          ...m,
          { role: "assistant", text: `Error: ${res.error.message}` }
        ]);
      }
      setSending(false);
      return;
    }

    sendingNow.current = true;
    try {
      setReferences([]);
      setProposedWrites([]);
      setSopRecommendations([]);
      const reply = await askBackend(text);
      setActions((current) => mergeAction(current, buildGrowDraftAction(text)));
      setMessages((m) => [...m, { role: "assistant", text: reply }]);
    } catch (err: any) {
      setActions((current) => mergeAction(current, buildGrowDraftAction(text)));
      setProviderLabel("Limited context answer - API unavailable");
      setMessages((m) => [
        ...m,
        {
          role: "assistant",
          text: `${buildContextReply(text, context)}\n\nAPI fallback: ${
            err?.message || "Unable to reach assistant endpoint."
          }`
        }
      ]);
    } finally {
      sendingNow.current = false;
      setSending(false);
    }
  }

  return (
    <View style={styles.container}>
      <ScrollView style={styles.body} contentContainerStyle={{ paddingBottom: 24 }}>
        <BackButton
          fallbackHref={
            workspaceType === "facility"
              ? "/home/facility/ai-tools"
              : workspaceType === "commercial"
                ? "/home/commercial/tools"
                : "/home/personal/tools"
          }
        />
        <View style={styles.workspaceCard}>
          <Text
            accessibilityRole="header"
            aria-level={2}
            style={[styles.contextText, styles.contextTitle]}
          >
            AI workspace options
          </Text>
          <Text style={styles.contextText}>
            Show the same AI workflow in the right workspace: Single user, Commercial or
            Facility.
          </Text>
          <View style={styles.workspaceRow}>
            {[
              {
                label: "Single user",
                href: "/home/personal/ai",
                active: workspaceType === "personal"
              },
              {
                label: "Commercial",
                href: "/home/commercial/tools/ask-ai",
                active: workspaceType === "commercial"
              },
              {
                label: "Facility",
                href: "/home/facility/ai-ask",
                active: workspaceType === "facility"
              }
            ].map((item) => (
              <Pressable
                key={item.label}
                accessibilityRole="link"
                accessibilityLabel={`Open ${item.label} AI`}
                accessibilityState={{ selected: item.active }}
                onPress={() => router.push(item.href as any)}
                style={[styles.workspaceChip, item.active && styles.workspaceChipOn]}
              >
                <Text
                  style={[
                    styles.workspaceChipText,
                    item.active && styles.workspaceChipTextOn
                  ]}
                >
                  {item.label}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
        {workspaceType !== "facility" ? (
          <PersonalFeedPlacement placement="top" routeKey="personal_ai" longContent />
        ) : null}
        {preparingGrow && (
          <Text accessibilityLiveRegion="polite" style={styles.contextText}>
            Loading the selected grow...
          </Text>
        )}
        {pendingGrow && workspaceType === "personal" ? (
          <View style={styles.contextCard}>
            <Text style={styles.contextText}>
              Switch to {context?.grows.find(g => String(g.id || g._id) === pendingGrow)?.name || "the selected grow"}?
              This clears the chat and detaches its evidence. Your typed question stays.
            </Text>
            <Pressable accessibilityRole="button" style={styles.actionButton}
              onPress={() => setPendingGrow("")}>
              <Text style={styles.actionButtonText}>Keep this chat</Text>
            </Pressable>
            <Pressable accessibilityRole="button" style={styles.actionButton}
              onPress={() => changeGrow(pendingGrow)}>
              <Text style={styles.actionButtonText}>Switch grow</Text>
            </Pressable>
          </View>
        ) : null}
        {context && (
          <View style={styles.contextCard}>
            <Text
              accessibilityRole="header"
              aria-level={2}
              style={[styles.contextText, styles.contextTitle]}
            >
              {facilityPreset ? `${facilityPreset.title} Context` : "Context Loaded"}
            </Text>
            {facilityPreset?.key === "compliance" ? (
              context.facilityCompliance ? (
                <>
                  <Text style={styles.contextText}>
                    Audit logs: {context.facilityCompliance.counts.auditLogs ?? 0}
                  </Text>
                  <Text style={styles.contextText}>
                    Deviations: {context.facilityCompliance.counts.deviations ?? 0}
                  </Text>
                  <Text style={styles.contextText}>
                    Verifications: {context.facilityCompliance.counts.verifications ?? 0}
                  </Text>
                  <Text style={styles.contextText}>
                    SOP templates: {context.facilityCompliance.counts.sopTemplates ?? 0}
                  </Text>
                  <Text style={styles.contextText}>
                    SOP runs: {context.facilityCompliance.counts.sopRuns ?? 0}
                  </Text>
                  <Text style={styles.contextText}>Tasks: {context.taskCount}</Text>
                  <Text style={styles.contextText}>
                    Evidence generated:{" "}
                    {formatDate(context.facilityCompliance.generatedAt)}
                  </Text>
                  <Text style={styles.contextText}>
                    Missing records remain missing evidence; AI cannot certify legal
                    compliance.
                  </Text>
                </>
              ) : (
                <Text style={styles.contextText}>
                  Compliance evidence could not be loaded. Refresh or return to Compliance
                  before requesting a readiness review.
                </Text>
              )
            ) : facilityPreset?.key === "inventory" ? (
              <>
                <Text style={styles.contextText}>
                  Inventory items: {context.inventoryItems.length}
                </Text>
                <Text style={styles.contextText}>
                  Out of stock:{" "}
                  {
                    context.inventoryItems.filter(
                      (item) => Number(item.quantityOnHand ?? item.quantity ?? 0) <= 0
                    ).length
                  }
                </Text>
                <Text style={styles.contextText}>
                  At or below reorder point:{" "}
                  {
                    context.inventoryItems.filter((item) => {
                      const quantity = Number(item.quantityOnHand ?? item.quantity ?? 0);
                      const reorderPoint = Number(item.reorderPoint ?? 0);
                      return quantity > 0 && reorderPoint > 0 && quantity <= reorderPoint;
                    }).length
                  }
                </Text>
                <Text style={styles.contextText}>
                  Evidence alerts:{" "}
                  {
                    context.inventoryItems.filter((item) => {
                      const alerts = item.alerts || {};
                      return Boolean(
                        alerts.lowStock ||
                        alerts.outOfStock ||
                        alerts.held ||
                        Number(alerts.expiredLots || 0) > 0 ||
                        Number(alerts.expiringSoonLots || 0) > 0 ||
                        alerts.lotQuantityExceedsItem ||
                        Number(alerts.unallocatedQuantity || 0) > 0 ||
                        alerts.sourceAgeDays === null
                      );
                    }).length
                  }
                </Text>
                <Text style={styles.contextText}>
                  Counts with different stock units are never combined into one total.
                </Text>
                {context.failedSources.includes("inventory") ? (
                  <Text style={[styles.contextText, { color: palette.warning }]}>
                    Inventory records could not be loaded. Refresh before spending another
                    AI credit.
                  </Text>
                ) : null}
              </>
            ) : (
              <>
                <Text style={styles.contextText}>Grows: {context.growCount}</Text>
                <Text style={styles.contextText}>
                  Plants:{" "}
                  {plantsUnavailable ? "Unavailable" : (
                    (selectedGrowId
                      ? context.plants.filter(
                          (plant) =>
                            !plant?.growId || String(plant.growId) === selectedGrowId
                        )
                      : context.plants
                    ).length
                  )}
                </Text>
                <Text style={styles.contextText}>Logs: {context.logCount}</Text>
                <Text style={styles.contextText}>Tasks: {context.taskCount}</Text>
                <Text style={styles.contextText}>
                  Tool runs: {context.toolRuns.length}
                </Text>
                <Text style={styles.contextText}>
                  Diagnoses: {context.diagnoses.length}
                </Text>
                <Text style={styles.contextText}>
                  Crop context:{" "}
                  {plantsUnavailable ? "Refresh before asking about a plant or harvest." : cropContextSummary(
                    selectedGrowId
                      ? context.plants.filter(
                          (plant) =>
                            !plant?.growId || String(plant.growId) === selectedGrowId
                        )
                      : context.plants
                  )}
                </Text>
                {workspaceType === "personal" && selectedGrowId ? (
                  <>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={plantButton}
                      accessibilityState={{
                        busy: plantRetry === "busy",
                        disabled: !canRetryPlants || plantRetry === "busy"
                      }}
                      disabled={!canRetryPlants || plantRetry === "busy"}
                      style={styles.actionButton}
                      onPress={retryPlants}
                    >
                      <Text style={styles.actionButtonText}>
                        {plantRetry === "busy" ? "Loading plants..." : plantButton}
                      </Text>
                    </Pressable>
                    {context.plantsRefreshedAt && plantRetry === "idle" ? (
                      <Text accessibilityLiveRegion="polite" style={styles.contextText}>
                        Plants refreshed at {context.plantsRefreshedAt} for your next question.
                      </Text>
                    ) : null}
                    {plantRetry === "failed" ? (
                      <Text accessibilityRole="alert" style={[styles.contextText, { color: palette.warning }]}>
                        Plants are still unavailable. Try again.
                      </Text>
                    ) : null}
                  </>
                ) : null}
                <Text style={styles.contextText}>Updated: {context.loadedAt}</Text>
                {context.failedSources.length ? (
                  <Text style={[styles.contextText, { color: palette.warning }]}>
                    Partial context: {context.failedSources.join(", ")} unavailable. AI
                    can still use the records shown here.
                  </Text>
                ) : null}
              </>
            )}
            {facilityPreset?.key !== "compliance" &&
            facilityPreset?.key !== "inventory" &&
            context.grows.length ? (
              <View
                accessibilityRole="radiogroup"
                accessibilityLabel="AI grow context"
                style={styles.growPicker}
              >
                {context.grows.map((grow) => {
                  const id = String(grow.id || grow._id || "");
                  const active = id === selectedGrowId;
                  return (
                    <Pressable
                      key={id || grow.name}
                      accessibilityRole="radio"
                      accessibilityLabel={`Select AI grow ${grow.name || id}`}
                      accessibilityState={{ checked: active, disabled: sending }}
                      aria-checked={active}
                      disabled={sending}
                      onPress={() => {
                        if (sending || active) return;
                        if (workspaceType === "personal" &&
                            (messages.length > 1 || conversationId || evidenceAssets.length)) {
                          setPendingGrow(id);
                          return;
                        }
                        changeGrow(id);
                      }}
                      style={[styles.growChip, active && styles.growChipOn]}
                    >
                      <Text
                        style={[styles.growChipText, active && styles.growChipTextOn]}
                      >
                        {grow.name || id}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : facilityPreset?.key === "compliance" ||
              facilityPreset?.key === "inventory" ? null : workspaceType ===
              "facility" ? (
              <Text style={styles.contextText}>
                No Facility grows are recorded. Facility tasks and operational records
                remain available to the assistant.
              </Text>
            ) : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Open AI-assisted Build a Grow"
                onPress={() => router.push("/home/personal/grows/new?source=ai" as any)}
                style={styles.actionButton}
              >
                <Text style={styles.actionButtonText}>Build your first grow</Text>
              </Pressable>
            )}
          </View>
        )}
        {workspaceType !== "facility" ? (
          <View style={styles.sopCard}>
            <Text style={[styles.contextText, styles.contextTitle]}>
              AI procedure recommendations
            </Text>
            <Text style={styles.contextText}>
              Ask AI for a review-only SOP or checklist draft based on the selected grow
              and recorded evidence. Formal approval, assignment, uploads, and version
              history remain Facility controls.
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Draft recommended procedures"
              onPress={() => setDraft(GENERIC_SOP_PROMPT)}
              style={styles.actionButton}
            >
              <Text style={styles.actionButtonText}>Recommend procedures</Text>
            </Pressable>
            <View style={styles.growPicker}>
              {STANDARD_SOP_LIBRARY.map((template) => (
                <Pressable
                  key={template.key}
                  accessibilityRole="button"
                  accessibilityLabel={`Draft ${template.title}`}
                  onPress={() => setDraft(sopPrompt(template))}
                  style={styles.sopChoice}
                >
                  <Text style={styles.sopChoiceText}>{template.title}</Text>
                </Pressable>
              ))}
            </View>
            <Text style={[styles.contextText, { marginTop: 8 }]}>
              Choosing a starter only fills the request. Review it before sending; no AI
              credit or record write occurs until you take the next action.
            </Text>
          </View>
        ) : null}
        {messages.map((m, idx) => (
          <View
            key={idx}
            accessibilityLiveRegion={m.role === "assistant" ? "polite" : undefined}
            style={styles.msg}
          >
            <Text style={styles.msgRole}>{m.role.toUpperCase()}</Text>
            <Text style={styles.msgText}>{m.text}</Text>
          </View>
        ))}
        {providerLabel ? (
          <Text accessibilityLiveRegion="polite" style={styles.hint}>
            {providerLabel}
          </Text>
        ) : null}
        {sopRecommendations.length ? (
          <View style={styles.sopCard}>
            <Text style={[styles.contextText, styles.contextTitle]}>
              Review-only procedure drafts
            </Text>
            <Text style={styles.contextText}>
              These are starting points, not approved Facility SOPs or legal compliance
              findings.
            </Text>
            {sopRecommendations.map((recommendation) => (
              <View key={recommendation.key} style={{ marginTop: 12 }}>
                <Text style={[styles.contextText, styles.contextTitle]}>
                  {recommendation.title}
                </Text>
                <Text style={styles.contextText}>{recommendation.summary}</Text>
                <Text style={styles.contextText}>
                  Why: {recommendation.whyRecommended}
                </Text>
                {recommendation.checklist.map((step, index) => (
                  <Text key={`${recommendation.key}-${index}`} style={styles.contextText}>
                    {index + 1}. {step}
                  </Text>
                ))}
                {recommendation.safetyNotes ? (
                  <Text style={styles.contextText}>
                    Safety boundary: {recommendation.safetyNotes}
                  </Text>
                ) : null}
                <Text style={[styles.contextText, styles.contextTitle]}>
                  Resolve before use
                </Text>
                {recommendation.missingInformation.map((item, index) => (
                  <Text
                    key={`${recommendation.key}-missing-${index}`}
                    style={styles.contextText}
                  >
                    - {item}
                  </Text>
                ))}
                {selectedGrowId ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Review ${recommendation.title} as a task`}
                    onPress={() => reviewSopAsTask(recommendation)}
                    style={styles.actionButton}
                  >
                    <Text style={styles.actionButtonText}>Review as grow task</Text>
                  </Pressable>
                ) : (
                  <Text style={styles.contextText}>
                    Select a grow to turn this draft into a confirmable review task.
                  </Text>
                )}
              </View>
            ))}
          </View>
        ) : null}
        <PersonalFeedPlacement placement="middle" routeKey="personal_ai" longContent />
        {actions.length ? (
          <View style={styles.actionCard}>
            <Text style={[styles.contextText, styles.contextTitle]}>
              Suggested actions
            </Text>
            {actions.map((action) => (
              <Pressable
                key={`${action.label}-${action.href}`}
                accessibilityRole="link"
                accessibilityLabel={action.label}
                onPress={() => router.push(action.href as any)}
                style={styles.actionButton}
              >
                <Text style={styles.actionButtonText}>{action.label}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
        {references.length ? (
          <View style={styles.referenceCard}>
            <Text style={[styles.contextText, styles.contextTitle]}>
              Referenced records
            </Text>
            {references.map((item, index) => (
              <Text key={`${item.type}-${item.id || index}`} style={styles.contextText}>
                {item.type}: {item.title}
                {item.timestamp ? ` (${formatReferenceDate(item)})` : ""}
              </Text>
            ))}
          </View>
        ) : null}
        {proposedWrites.length ? (
          <View style={styles.draftCard}>
            <Text style={[styles.contextText, styles.contextTitle]}>
              Drafted actions require confirmation
            </Text>
            {proposedWrites.map((write, index) => (
              <View key={`${write.type}-${index}`} style={{ marginTop: 8 }}>
                <Text style={styles.contextText}>
                  {write.type}:{" "}
                  {write.payload?.title || write.payload?.notes || "AI draft"}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Confirm ${write.type}`}
                  onPress={() => confirmWrite(write)}
                  style={styles.actionButton}
                >
                  <Text style={styles.actionButtonText}>Confirm</Text>
                </Pressable>
              </View>
            ))}
          </View>
        ) : null}
        {writeFeedback ? (
          <Text accessibilityLiveRegion="polite" style={styles.hint}>
            {writeFeedback}
          </Text>
        ) : null}

        <PersonalFeedPlacement placement="bottom" routeKey="personal_ai" longContent />
      </ScrollView>

      <View style={styles.composer}>
        <Text style={styles.creditNotice}>
          Sending a request uses {workspaceType === "facility" ? "Facility " : ""}AI
          credits when the server accepts it for billing. Adding evidence alone does not
          use a credit.
        </Text>
        <MediaEvidencePicker
          key={workspaceType === "personal" ? selectedGrowId : workspaceType}
          aiUsable
          titleHeadingLevel={2}
          maxPhotos={10}
          allowVideo
          extractFramesFromVideo
          maxExtractedVideoFrames={12}
          maxVideoSeconds={30}
          purpose="other"
          sourceContext={{
            growId: selectedGrowId || undefined,
            facilityId:
              workspaceType === "facility" ? activeFacilityId || undefined : undefined
          }}
          videoWorkspaceType={workspaceType}
          videoWorkspaceId={
            workspaceType === "facility" ? activeFacilityId || undefined : undefined
          }
          value={evidenceAssets}
          onChange={setEvidenceAssets}
        />
        <View style={styles.quickQuestionSection}>
          <Text
            accessibilityRole="header"
            aria-level={2}
            style={styles.quickQuestionTitle}
          >
            Quick questions
          </Text>
          <Text style={styles.quickQuestionHint}>
            Choose one to fill the question, then review or edit it. No AI credit is used
            until you press Send.
          </Text>
          <View style={styles.quickQuestionRow}>
            {quickQuestions.map((question) => (
              <Pressable
                key={question}
                accessibilityRole="button"
                accessibilityLabel={`Use quick question: ${question}`}
                accessibilityState={{ disabled: sending }}
                disabled={sending}
                onPress={() => setDraft(question)}
                style={styles.quickQuestion}
              >
                <Text style={styles.quickQuestionText}>{question}</Text>
              </Pressable>
            ))}
          </View>
        </View>
        <TextInput
          accessibilityLabel={
            facilityPreset ? `Notes for ${facilityPreset.title}` : "Ask GrowPath AI"
          }
          style={styles.input}
          value={draft}
          onChangeText={setDraft}
          placeholder={
            facilityPreset ? `Add notes for ${facilityPreset.title}` : "Type here..."
          }
          placeholderTextColor={palette.textMuted}
          selectionColor={palette.accent}
          autoComplete="off"
          textContentType="none"
          importantForAutofill="no"
          multiline={multilineComposer}
          onSubmitEditing={multilineComposer ? undefined : send}
        />
        <Pressable
          style={[styles.send, { opacity: canSend ? 1 : 0.5 }]}
          disabled={!canSend}
          onPress={send}
          accessibilityRole="button"
          accessibilityLabel="Send"
          accessibilityState={{ disabled: !canSend, busy: sending }}
        >
          <Text style={styles.sendText}>{sending ? "Thinking..." : "Send"}</Text>
        </Pressable>
        <Text style={styles.hint}>
          {facilityPreset
            ? facilityPreset.composerHint
            : "Commands: vpd 78f 60 | vpd 25c 60"}
        </Text>
      </View>
    </View>
  );
}
