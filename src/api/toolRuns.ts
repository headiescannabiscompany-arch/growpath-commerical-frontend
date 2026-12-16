import { apiRequest } from "./apiRequest";
import { withFreshnessParam } from "./freshRequest";

export interface ToolRun {
  id?: string;
  _id?: string;
  growId?: string;
  plantId?: string | null;
  facilityId?: string | null;
  roomId?: string | null;
  productId?: string | null;
  batchId?: string | null;
  courseId?: string | null;
  cropProfileId?: string | null;
  cropIdentity?: Record<string, any> | null;
  selectedPlantContext?: Record<string, any> | null;
  plantGrowthProfile?: Record<string, any> | null;
  toolName?: string;
  toolType?: string;
  params?: Record<string, any>;
  input?: Record<string, any>;
  inputs?: Record<string, any>;
  result?: Record<string, any>;
  output?: Record<string, any>;
  outputs?: Record<string, any>;
  schemaVersion?: number;
  calculatorVersion?: string;
  status?: string;
  formulas?: string[];
  uncertainty?: any;
  sourceType?: string;
  sourceObjectId?: string | null;
  summary?: string;
  recommendations?: string[];
  warnings?: string[];
  confidence?: string | null;
  methodIds?: string[];
  sourceIds?: string[];
  citations?: Array<Record<string, any>>;
  disagreements?: Array<Record<string, any>>;
  limitations?: string[];
  linkedLogId?: string | null;
  linkedTimelineEventId?: string | null;
  linkedTaskIds?: string[];
  linkedTaskId?: string | null;
  linkedDiagnosisId?: string | null;
  linkedRecipeId?: string | null;
  linkedModuleRecordId?: string | null;
  immutableSnapshot?: Record<string, any> | null;
  immutableSnapshotStored?: boolean;
  secureFollowUpSupported?: boolean;
  createdAt?: string;
}

export type CalculatorTool =
  | "vpd"
  | "ppfd-dli"
  | "dew-point-guard"
  | "watering"
  | "bud-rot-risk"
  | "npk-recipe"
  | "ph-ec-check"
  | "topdress-plan"
  | "feeding-schedule-review"
  | "dry-amendment-mix"
  | "dry-cure-guard"
  | "soil-builder"
  | "nutrient-source-comparison"
  | "stress-test"
  | "clone-rooting"
  | "run-comparison"
  | "auto-grow-calendar"
  | "tissue-culture"
  | "soil-nutrient-batch"
  | "ipm-scout"
  | "genetics-inventory"
  | "harvest-readiness"
  | "species-crop-id"
  | "crop-steering-project"
  | "pheno-hunt";

export type RunComparisonScope =
  | "whole_run"
  | "vegetative"
  | "flowering_fruiting"
  | "harvest_final"
  | "post_harvest";

export type RunComparisonObjective =
  | "balanced_review"
  | "yield"
  | "final_quality"
  | "issue_reduction"
  | "task_execution"
  | "cycle_time";

export type ToolRunWorkspaceScope = {
  workspaceType?: "personal" | "commercial" | "facility";
  facilityId?: string;
};

export type PermanentToolRunDeletionResult = {
  deleted: true;
  permanent: true;
  toolRunId: string;
  deleteSourceVideo: boolean;
  sourceVideoDeleted: boolean;
  deletedFrameCount: number;
  retainedSharedFrameCount: number;
  retainedCalibrationAnalyzedEvidenceCount: number;
  removedModuleRecordCount: number;
  scrubbedReviewCount: number;
  removedInspectionViewReviewCount: number;
  scrubbedDeepOperationCount: number;
  cleanupPending: boolean;
  cleanupStatus: "completed" | "cleanup_pending";
  logicalDeletedAt: string;
  completedAt?: string | null;
  cleanupErrorCode?: string | null;
};

function workspaceQuery(scope: ToolRunWorkspaceScope = {}) {
  return {
    ...(scope.workspaceType ? { workspaceType: scope.workspaceType } : {}),
    ...(scope.facilityId ? { facilityId: scope.facilityId } : {})
  };
}

function workspaceBody(scope: ToolRunWorkspaceScope = {}) {
  return workspaceQuery(scope);
}

export type SavedGrowComparisonInput = {
  growIds: string[];
  referenceGrowId?: string;
  workspaceType?: "personal" | "commercial";
  scope?: RunComparisonScope;
  objective?: RunComparisonObjective;
  title?: string;
  notes?: string;
};

export async function compareSavedGrows(input: SavedGrowComparisonInput) {
  const response: any = await apiRequest("/api/tools/run-comparison/from-grows", {
    method: "POST",
    body: {
      ...input,
      growId: input.referenceGrowId || input.growIds[0]
    }
  });
  return {
    toolRun: normalizeToolRun(response?.toolRun || response?.data?.toolRun),
    outputs: response?.outputs || response?.data?.outputs || {}
  };
}

export function normalizeToolRun(row: any): ToolRun {
  if (!row || typeof row !== "object") return {};

  const normalized: ToolRun = { ...row };

  const id = String(row?._id || row?.id || "");
  if (id) {
    normalized.id = id;
    normalized._id = id;
  }

  // Backend canonical naming (toolName/params/result) with frontend aliases.
  normalized.toolName = String(
    row?.toolName || row?.toolType || normalized.toolName || ""
  );
  normalized.toolType = String(
    row?.toolType || row?.toolName || normalized.toolType || ""
  );
  const inputs = (row?.inputs ?? row?.input ?? row?.params ?? {}) as Record<string, any>;
  const outputs = (row?.outputs ?? row?.output ?? row?.result ?? {}) as Record<
    string,
    any
  >;
  normalized.inputs = inputs;
  normalized.input = inputs;
  normalized.params = inputs;
  normalized.outputs = outputs;
  normalized.output = outputs;
  normalized.result = outputs;
  normalized.plantId = row?.plantId ? String(row.plantId) : (row?.plantId ?? null);
  normalized.cropProfileId = row?.cropProfileId
    ? String(row.cropProfileId)
    : (row?.cropProfileId ?? null);
  normalized.cropIdentity =
    row?.cropIdentity && typeof row.cropIdentity === "object" ? row.cropIdentity : null;
  normalized.selectedPlantContext =
    row?.selectedPlantContext && typeof row.selectedPlantContext === "object"
      ? row.selectedPlantContext
      : null;
  normalized.plantGrowthProfile =
    row?.plantGrowthProfile && typeof row.plantGrowthProfile === "object"
      ? row.plantGrowthProfile
      : normalized.selectedPlantContext?.growthProfile &&
          typeof normalized.selectedPlantContext.growthProfile === "object"
        ? normalized.selectedPlantContext.growthProfile
        : null;
  normalized.schemaVersion = Number.isFinite(Number(row?.schemaVersion))
    ? Number(row.schemaVersion)
    : 1;
  normalized.calculatorVersion = String(row?.calculatorVersion || "legacy");
  normalized.status = String(row?.status || "completed");
  normalized.formulas = Array.isArray(row?.formulas) ? row.formulas : [];
  normalized.linkedTaskIds = Array.isArray(row?.linkedTaskIds)
    ? row.linkedTaskIds.map(String)
    : row?.linkedTaskId
      ? [String(row.linkedTaskId)]
      : [];
  const hasStoredImmutableSnapshot = Boolean(
    row?.immutableSnapshot && typeof row.immutableSnapshot === "object"
  );
  normalized.immutableSnapshotStored =
    row?.immutableSnapshotStored === true || hasStoredImmutableSnapshot;
  normalized.secureFollowUpSupported = row?.secureFollowUpSupported === true;
  normalized.immutableSnapshot = hasStoredImmutableSnapshot
    ? row.immutableSnapshot
    : {
        toolName: normalized.toolName,
        toolType: normalized.toolType,
        growId: row?.growId || null,
        plantId: normalized.plantId || null,
        facilityId: row?.facilityId || null,
        roomId: row?.roomId || null,
        productId: row?.productId || null,
        batchId: row?.batchId || null,
        courseId: row?.courseId || null,
        cropProfileId: normalized.cropProfileId || null,
        cropIdentity: normalized.cropIdentity || null,
        selectedPlantContext: normalized.selectedPlantContext || null,
        plantGrowthProfile: normalized.plantGrowthProfile || null,
        schemaVersion: normalized.schemaVersion,
        calculatorVersion: normalized.calculatorVersion,
        inputs,
        outputs
      };

  return normalized;
}

function toolTypeFilterKey(value: unknown) {
  const key = String(value || "")
    .trim()
    .toLowerCase()
    .replaceAll("-", "_")
    .replaceAll(" ", "_");
  return key === "species_crop_identification" ? "species_crop_id" : key;
}

export async function runCalculator<TOutput extends Record<string, any>>(
  tool: CalculatorTool,
  payload: Record<string, any>
): Promise<{ toolRun: ToolRun; outputs: TOutput }> {
  const res: any = await apiRequest(`/api/tools/${tool}`, {
    method: "POST",
    body: payload
  });
  const body = res?.data ?? res;
  return {
    toolRun: normalizeToolRun(body?.toolRun),
    outputs: (body?.outputs ?? {}) as TOutput
  };
}

export async function saveToolRunToLog(
  toolRunId: string,
  payload: {
    title?: string;
    notes?: string;
    growId?: string;
    plantId?: string | null;
    linkedGrowId?: string;
    linkedPlantId?: string | null;
    linkedToolRunId?: string;
  } = {},
  scope: ToolRunWorkspaceScope = {}
) {
  return apiRequest(`/api/tools/runs/${encodeURIComponent(toolRunId)}/save-log`, {
    method: "POST",
    body: {
      toolRunId,
      linkedToolRunId: toolRunId,
      ...payload,
      ...workspaceBody(scope)
    }
  });
}

export async function createTaskFromToolRun(
  toolRunId: string,
  payload: {
    title?: string;
    description?: string;
    priority?: "low" | "medium" | "high";
    dueDate?: string;
    growId?: string;
    plantId?: string | null;
    linkedGrowId?: string;
    linkedPlantId?: string | null;
    linkedToolRunId?: string;
    sourceType?: string;
    sourceObjectId?: string;
    sourceToolRunId?: string;
    endAt?: string | null;
    allDay?: boolean;
    calendarType?: string | null;
    sourceStage?: string | null;
    reminderPlan?: Record<string, any> | null;
    recurrence?: Record<string, any> | null;
  } = {},
  scope: ToolRunWorkspaceScope = {}
) {
  return apiRequest(`/api/tools/runs/${encodeURIComponent(toolRunId)}/create-task`, {
    method: "POST",
    body: {
      sourceType: "tool_run",
      sourceObjectId: toolRunId,
      sourceToolRunId: toolRunId,
      linkedToolRunId: toolRunId,
      ...payload,
      ...workspaceBody(scope)
    }
  });
}

export async function getToolRun(
  toolRunId: string,
  scope: ToolRunWorkspaceScope = {}
): Promise<ToolRun | null> {
  try {
    const query = workspaceQuery(scope);
    const res: any = await apiRequest(
      `/api/tools/runs/${encodeURIComponent(toolRunId)}`,
      Object.keys(query).length
        ? { method: "GET", cache: "no-store", params: query }
        : { method: "GET" }
    );
    const row = res?.toolRun ?? res?.data?.toolRun ?? res;
    return normalizeToolRun(row);
  } catch (_err) {
    return null;
  }
}

function isToolRunRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function toolRunCollection(response: unknown): Record<string, unknown>[] {
  const invalid = () =>
    new Error("Saved run history could not be verified. Please retry.");
  let rows: unknown;
  if (Array.isArray(response)) {
    rows = response;
  } else {
    if (
      !isToolRunRecord(response) ||
      response.ok === false ||
      response.success === false ||
      response.error != null
    ) {
      throw invalid();
    }
    // Preserve the existing envelopes and precedence, but never skip an invalid
    // collection in favor of a lower-priority field or pretend it was empty.
    if ("items" in response) rows = response.items;
    else if ("tools" in response) rows = response.tools;
    else if (isToolRunRecord(response.data)) {
      if (
        response.data.ok === false ||
        response.data.success === false ||
        response.data.error != null
      ) {
        throw invalid();
      }
      if ("tools" in response.data) rows = response.data.tools;
      else if ("items" in response.data) rows = response.data.items;
    }
  }
  if (!Array.isArray(rows)) throw invalid();

  const ids = new Set<string>();
  for (const row of rows) {
    if (!isToolRunRecord(row)) throw invalid();
    const id = row._id ?? row.id;
    const identities = [row._id, row.id].filter((value) => value != null);
    if (
      typeof id !== "string" ||
      !id.trim() ||
      id !== id.trim() ||
      identities.some((value) => value !== id) ||
      ids.has(id)
    ) {
      throw invalid();
    }
    const names = [row.toolName, row.toolType];
    if (
      !names.some((value) => typeof value === "string" && Boolean(value.trim())) ||
      names.some((value) => value != null && typeof value !== "string") ||
      [row.summary, row.createdAt, row.growId, row.facilityId].some(
        (value) => value != null && typeof value !== "string"
      )
    ) {
      throw invalid();
    }
    ids.add(id);
  }
  return rows;
}

export async function listToolRuns(options?: {
  growId?: string;
  toolType?: string;
  includeArchived?: boolean;
  workspaceType?: "personal" | "commercial" | "facility";
  facilityId?: string;
}): Promise<ToolRun[]> {
  const params: Record<string, string> = {};
  if (options?.growId) params.growId = options.growId;
  if (options?.toolType) params.toolType = options.toolType;
  if (options?.includeArchived) params.includeArchived = "true";
  if (options?.workspaceType) params.workspaceType = options.workspaceType;
  if (options?.facilityId) params.facilityId = options.facilityId;
  const res: unknown = await apiRequest("/api/tools", {
    method: "GET",
    cache: "no-store",
    params: withFreshnessParam(params)
  });
  const normalizedRows = toolRunCollection(res).map(normalizeToolRun);
  const requestedToolType = toolTypeFilterKey(options?.toolType);
  if (!requestedToolType) return normalizedRows;
  return normalizedRows.filter(
    (run) => toolTypeFilterKey(run.toolType || run.toolName) === requestedToolType
  );
}

export async function updateToolRun(
  toolRunId: string,
  payload: Partial<{
    growId: string | null;
    plantId: string | null;
    inputs: Record<string, any>;
    input: Record<string, any>;
    params: Record<string, any>;
    outputs: Record<string, any>;
    output: Record<string, any>;
    result: Record<string, any>;
    status: string;
    summary: string;
    recommendations: string[];
    warnings: string[];
    confidence: string | null;
    sourceType: string;
    sourceObjectId: string | null;
    linkedRecipeId: string | null;
  }>,
  scope: ToolRunWorkspaceScope = {}
): Promise<ToolRun | null> {
  try {
    const res: any = await apiRequest(
      `/api/tools/runs/${encodeURIComponent(toolRunId)}`,
      { method: "PATCH", body: { ...payload, ...workspaceBody(scope) } }
    );
    const row = res?.toolRun ?? res?.data?.toolRun ?? res;
    return normalizeToolRun(row);
  } catch (_err) {
    return null;
  }
}

export async function updateIpmToolRunDecision(
  toolRunId: string,
  decision: "accepted" | "uncertain" | "rejected",
  scope: ToolRunWorkspaceScope = {}
): Promise<ToolRun | null> {
  const res: any = await apiRequest(
    `/api/tools/runs/${encodeURIComponent(toolRunId)}/ipm-decision`,
    {
      method: "PATCH",
      body: { decision, ...workspaceBody(scope) }
    }
  );
  const row = res?.toolRun ?? res?.data?.toolRun ?? res;
  return row ? normalizeToolRun(row) : null;
}

export async function archiveToolRun(
  toolRunId: string,
  scope: ToolRunWorkspaceScope = {}
): Promise<boolean> {
  try {
    const body = workspaceBody(scope);
    const res: any = await apiRequest(
      `/api/tools/runs/${encodeURIComponent(toolRunId)}`,
      Object.keys(body).length ? { method: "DELETE", body } : { method: "DELETE" }
    );
    return Boolean(res?.archived ?? res?.data?.archived ?? true);
  } catch (_err) {
    return false;
  }
}

export async function permanentlyDeleteToolRun(
  toolRunId: string,
  input: { confirmPermanentDelete: true; deleteSourceVideo: boolean },
  scope: ToolRunWorkspaceScope = {}
): Promise<PermanentToolRunDeletionResult> {
  const expectedId = String(toolRunId || "").trim();
  if (!expectedId || input.confirmPermanentDelete !== true) {
    throw new Error("Explicit permanent-delete confirmation is required.");
  }
  const res: any = await apiRequest(
    `/api/tools/runs/${encodeURIComponent(expectedId)}/permanent`,
    {
      method: "DELETE",
      body: { ...input, ...workspaceBody(scope) }
    }
  );
  const body = res?.data ?? res;
  const countFields = [
    "deletedFrameCount",
    "retainedSharedFrameCount",
    "retainedCalibrationAnalyzedEvidenceCount",
    "removedModuleRecordCount",
    "scrubbedReviewCount",
    "removedInspectionViewReviewCount",
    "scrubbedDeepOperationCount"
  ];
  if (
    body?.deleted !== true ||
    body?.permanent !== true ||
    String(body?.toolRunId || "") !== expectedId ||
    body?.deleteSourceVideo !== input.deleteSourceVideo ||
    typeof body?.sourceVideoDeleted !== "boolean" ||
    countFields.some(
      (field) =>
        typeof body?.[field] !== "number" ||
        !Number.isInteger(body[field]) ||
        body[field] < 0
    ) ||
    typeof body?.cleanupPending !== "boolean" ||
    !["completed", "cleanup_pending"].includes(body?.cleanupStatus) ||
    body.cleanupPending !== (body.cleanupStatus === "cleanup_pending") ||
    typeof body?.logicalDeletedAt !== "string" ||
    !Number.isFinite(new Date(body.logicalDeletedAt).getTime()) ||
    (body.cleanupPending && body?.completedAt != null) ||
    (!body.cleanupPending &&
      (typeof body?.completedAt !== "string" ||
        !Number.isFinite(new Date(body.completedAt).getTime())))
  ) {
    throw new Error(
      "GrowPath returned an incomplete permanent-deletion cleanup receipt."
    );
  }
  return body as PermanentToolRunDeletionResult;
}

export async function updatePlantIdCorrection(
  toolRunId: string,
  payload:
    | { decision: "accepted" | "rejected" | "uncertain" }
    | {
        userCorrection: {
          commonName: string;
          scientificName?: string | null;
          note?: string;
        };
      },
  scope: ToolRunWorkspaceScope = {}
): Promise<ToolRun | null> {
  try {
    const res: any = await apiRequest(
      `/api/tools/runs/${encodeURIComponent(toolRunId)}/correction`,
      {
        method: "PATCH",
        body: { ...payload, ...workspaceBody(scope) }
      }
    );
    const row = res?.toolRun ?? res?.data?.toolRun ?? res;
    return normalizeToolRun(row);
  } catch (_err) {
    return null;
  }
}

export type ToolRunWriteSession = { token: string; isCurrent: () => boolean };

export async function createToolRun(
  payload: {
    toolType: string;
    workspaceType?: "personal" | "commercial" | "facility";
    growId?: string;
    plantId?: string;
    facilityId?: string;
    roomId?: string;
    productId?: string;
    batchId?: string;
    courseId?: string;
    cropProfileId?: string | null;
    cropIdentity?: Record<string, any> | null;
    selectedPlantContext?: Record<string, any> | null;
    plantGrowthProfile?: Record<string, any> | null;
    input: Record<string, any>;
    output: Record<string, any>;
    calculatorVersion?: string;
    sourceType?: string;
    sourceObjectId?: string;
  },
  session?: ToolRunWriteSession
): Promise<ToolRun | null> {
  try {
    const body = {
      // Backend canonical contract
      toolName: payload.toolType,
      params: payload.input,
      result: payload.output,
      inputs: payload.input,
      outputs: payload.output,
      schemaVersion: 1,
      calculatorVersion: payload.calculatorVersion || "1",
      sourceType: payload.sourceType || "manual_tool_run",
      sourceObjectId: payload.sourceObjectId || null,
      plantId: payload.plantId || payload.selectedPlantContext?.id || undefined,
      facilityId: payload.facilityId || undefined,
      roomId: payload.roomId || undefined,
      productId: payload.productId || undefined,
      batchId: payload.batchId || undefined,
      courseId: payload.courseId || undefined,
      cropProfileId:
        payload.cropProfileId ||
        payload.selectedPlantContext?.cropProfileId ||
        payload.plantGrowthProfile?.cropProfile ||
        null,
      cropIdentity: payload.cropIdentity || payload.selectedPlantContext || null,
      selectedPlantContext: payload.selectedPlantContext || null,
      plantGrowthProfile:
        payload.plantGrowthProfile || payload.selectedPlantContext?.growthProfile || null,
      ...(payload.workspaceType ? { workspaceType: payload.workspaceType } : {}),
      // Frontend/backward compatibility aliases
      toolType: payload.toolType,
      input: payload.input,
      output: payload.output,
      growId: payload.growId
    };
    const token = session?.token.replace(/^Bearer /i, "");
    if (session && (!token || !session.isCurrent())) return null;
    const res: any = await apiRequest("/api/tools", {
      method: "POST",
      body,
      ...(token
        ? {
            headers: { Authorization: `Bearer ${token}` },
            redirect: "error" as const,
            retries: 0
          }
        : {})
    });
    const row = res?.created ?? res?.tool ?? res?.data?.created ?? res?.data?.tool ?? res;
    return normalizeToolRun(row);
  } catch (_err) {
    return null;
  }
}
