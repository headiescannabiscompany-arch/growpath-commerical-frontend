import { apiRequest } from "./apiRequest";

// Allow the existing 150-second provider deadline plus preparation/receipt time.
// A client timeout does not cancel the server operation or establish its charge.
export const PLANT_ID_REQUEST_TIMEOUT_MS = 180_000;

export type AssistantReference = {
  type: string;
  id?: string | null;
  title: string;
  timestamp?: string | null;
};

export type AssistantProposedWrite = {
  type: "create_task" | "draft_log" | string;
  payload: Record<string, any>;
};

export type AssistantSopRecommendation = {
  key: string;
  sourceVersion: number;
  title: string;
  category: string;
  summary: string;
  whyRecommended: string;
  checklist: string[];
  safetyNotes?: string;
  missingInformation: string[];
  reviewStatus: "review_required";
};

export type PersonalAssistantResponse = {
  success: boolean;
  intent?: string;
  reply?: string;
  actions?: { label: string; href: string }[];
  contextSummary?: Record<string, any>;
  referencedData?: AssistantReference[];
  proposedWrites?: AssistantProposedWrite[];
  sopRecommendations?: AssistantSopRecommendation[];
  provider?: string;
  providerLabel?: string;
  conversationId?: string;
  evidenceUsed?: string[];
  mediaAnalysis?: {
    requested?: boolean;
    photosAttached?: number;
    photosAnalyzed?: number;
    diagnosticViewsAnalyzed?: number;
    status?: string;
    provider?: string;
    providerModel?: string;
    providerLabel?: string;
  };
  analysisReceipt?: {
    aiUsageEventId: string;
    normalizedPlantIdResultDigest?: string;
    normalizedIpmResultDigest?: string;
    evidenceFingerprint: string;
    reviewPolicyVersion: string;
  };
  missingInformation?: string[];
  limitations?: string[];
  methodIds?: string[];
  sourceIds?: string[];
  citations?: Array<Record<string, any>>;
  disagreements?: Array<Record<string, any>>;
  agreementStatus?: string;
  aiCreditsUsed?: number;
  aiTokensRemaining?: number;
  creditNotice?: string;
};

function compactPersonalPlantContext(
  context: Record<string, any>,
  growId: string | undefined,
  hasPhotos: boolean
): Record<string, any> {
  if (!context || typeof context !== "object") return context;
  const selectedGrowId = String(growId || context.selectedGrowId || "");
  const scopeMatches =
    !hasPhotos &&
    Boolean(selectedGrowId) &&
    (!growId ||
      !context.selectedGrowId ||
      String(growId) === String(context.selectedGrowId));
  const compact = (plants: any[]) =>
    plants.map((plant) => {
      if (!plant || typeof plant !== "object") return plant;
      const {
        lifecycleStatus,
        isActive,
        terminalAt,
        lifecycleEvents,
        lifecycleEventCount,
        ...profile
      } = plant;
      // Space assignments and move operation IDs belong to the grow organizer.
      delete profile.tentName;
      delete profile.tentVersion;
      delete profile.tentMoves;
      if (!scopeMatches || String(plant.growId || "") !== selectedGrowId) return profile;
      const activity: Record<string, any> = {};
      if (["active", "harvested", "destroyed", "inactive"].includes(lifecycleStatus))
        activity.lifecycleStatus = lifecycleStatus;
      if (typeof isActive === "boolean") activity.isActive = isActive;
      if (
        terminalAt === null ||
        (typeof terminalAt === "string" && Number.isFinite(Date.parse(terminalAt)))
      )
        activity.terminalAt = terminalAt;
      if (Array.isArray(lifecycleEvents)) {
        if (lifecycleEventCount == null) {
          activity.lifecycleEventCount = lifecycleEvents.length;
        } else if (
          Number.isSafeInteger(lifecycleEventCount) &&
          lifecycleEventCount >= lifecycleEvents.length
        ) {
          activity.lifecycleEventCount = lifecycleEventCount;
        }
        activity.lifecycleEvents = lifecycleEvents
          .slice(-5)
          .filter(
            (event) =>
              ["manicure", "harvest", "destruction"].includes(event?.kind) &&
              typeof event.occurredAt === "string" &&
              /^\d{4}-\d{2}-\d{2}T/.test(event.occurredAt) &&
              Number.isFinite(Date.parse(event.occurredAt))
          )
          .map((event) => ({
            kind: event?.kind,
            occurredAt: event?.occurredAt,
            weight:
              typeof event?.weight?.value === "number" &&
              Number.isFinite(event.weight.value) &&
              event.weight.value > 0 &&
              ["g", "kg", "oz", "lb"].includes(event.weight.unit)
                ? { value: event.weight.value, unit: event.weight.unit }
                : null
          }));
      }
      return { ...profile, ...activity };
    });
  return {
    ...context,
    ...(Array.isArray(context.plants) ? { plants: compact(context.plants) } : {}),
    ...(Array.isArray(context.recentPlants)
      ? { recentPlants: compact(context.recentPlants) }
      : {})
  };
}

export async function askPersonalAssistant(payload: {
  message: string;
  context: Record<string, any>;
  growId?: string;
  facilityId?: string;
  workspaceType?: "personal" | "commercial" | "facility";
  plantId?: string;
  sourceToolRunId?: string;
  conversationId?: string;
  evidenceAssetIds?: string[];
}): Promise<PersonalAssistantResponse> {
  const hasPhotos = Boolean(payload.evidenceAssetIds?.length);
  return apiRequest<PersonalAssistantResponse>("/api/ai/assistant/personal", {
    method: "POST",
    body: !payload.workspaceType || payload.workspaceType === "personal"
      ? { ...payload, context: compactPersonalPlantContext(payload.context, payload.growId, hasPhotos) }
      : payload,
    ...(hasPhotos ? { timeoutMs: PLANT_ID_REQUEST_TIMEOUT_MS, retries: 0 } : {})
  });
}
