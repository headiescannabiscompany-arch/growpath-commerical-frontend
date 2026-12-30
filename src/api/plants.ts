import { apiRequest } from "./apiRequest";
import { strictRecordCollection } from "./strictRecordCollection";
import { withFreshnessParam } from "./freshRequest";
import { endpoints } from "./endpoints";
import routes from "./routes.js";
import { persistImageUri } from "@/utils/photoUploads";

export type Plant = {
  id: string;
  name?: string;
  createdAt?: string;
  // Keep fields optional during migration; tighten later from backend schema
};

function normalizePlantList(res: any) {
  if (Array.isArray(res)) return res;
  return (
    res?.plants ?? res?.items ?? res?.data?.plants ?? res?.data?.items ?? res?.data ?? []
  );
}

function normalizePlantEntity(res: any) {
  return res?.created ?? res?.updated ?? res?.plant ?? res;
}

function asLegacyTokenOptions(token?: string) {
  return { auth: token ? true : false };
}

// CONTRACT: facility-scoped resources must use endpoints.ts (no hardcoded paths)
// and must return canonical envelopes.

export async function getPlants(facilityIdOrToken?: string): Promise<Plant[]> {
  if (facilityIdOrToken) {
    const listRes = await apiRequest(endpoints.plants(facilityIdOrToken), {
      method: "GET"
    });
    return normalizePlantList(listRes);
  }
  const listRes = await apiRequest(routes.PLANTS.LIST);
  return normalizePlantList(listRes);
}

export async function createPlant(a: string | any, b?: any): Promise<Plant> {
  if (typeof a === "string" && b !== undefined) {
    const createRes = await apiRequest(endpoints.plants(a), {
      method: "POST",
      body: b
    });
    return normalizePlantEntity(createRes);
  }
  const createRes = await apiRequest(routes.PLANTS.CREATE, {
    method: "POST",
    body: a
  });
  return normalizePlantEntity(createRes);
}

export async function updatePlant(a: string, b: string | any, c?: any): Promise<Plant> {
  if (typeof b === "string" && c !== undefined) {
    const updateRes = await apiRequest(endpoints.plant(a, b), {
      method: "PATCH",
      body: c
    });
    return normalizePlantEntity(updateRes);
  }
  const updateRes = await apiRequest(routes.PLANTS.DETAIL(a), {
    method: "PUT",
    ...asLegacyTokenOptions(c),
    body: b
  });
  return normalizePlantEntity(updateRes);
}

type FacilityPlantLabelReadback = {
  _id: string;
  facilityId: string;
  externalPlantLabel?: string;
};

export async function saveFacilityPlantExternalLabel(
  facilityId: string,
  plantId: string,
  externalPlantLabel?: string | null
): Promise<FacilityPlantLabelReadback | undefined> {
  if (externalPlantLabel === undefined) return undefined;
  const scopedId = /^[A-Za-z0-9:_-]+$/;
  if (!scopedId.test(facilityId) || !scopedId.test(plantId)) {
    throw new Error("Select a valid Facility plant before saving its external label.");
  }
  const response = await apiRequest(endpoints.plant(facilityId, plantId), {
    method: "PATCH",
    body: { externalPlantLabel }
  });
  const saved = normalizePlantEntity(response) as FacilityPlantLabelReadback | null;
  if (
    saved?._id !== plantId ||
    saved.facilityId !== facilityId ||
    (externalPlantLabel === null
      ? Object.hasOwn(saved, "externalPlantLabel")
      : saved.externalPlantLabel !== externalPlantLabel)
  ) {
    throw new Error(
      "Could not confirm the external plant label. Refresh before trying again."
    );
  }
  return saved;
}

export async function deletePlant(a: string, b?: string) {
  if (typeof b === "string") {
    const deleteRes = await apiRequest(endpoints.plant(a, b), { method: "DELETE" });
    return deleteRes?.deleted ?? deleteRes?.ok ?? deleteRes;
  }
  const deleteRes = await apiRequest(routes.PLANTS.DETAIL(a), {
    method: "DELETE",
    ...asLegacyTokenOptions(b)
  });
  return deleteRes?.deleted ?? deleteRes?.ok ?? deleteRes;
}

export async function uploadPlantPhoto(file: any) {
  const uri = file && typeof file === "object" && file.uri ? file.uri : file;
  const url = await persistImageUri(uri);
  return { url };
}

export async function getPlantWithLogs(plantId: string, token?: string) {
  const [plant, logs] = await Promise.all([
    apiRequest(routes.PLANTS.DETAIL(plantId), asLegacyTokenOptions(token)),
    apiRequest(routes.PLANTS.LOGS(plantId), asLegacyTokenOptions(token))
  ]);
  return {
    plant: plant?.plant ?? plant,
    logs: logs?.logs ?? logs?.data ?? logs ?? []
  };
}

export async function exportPlantPdf(plantId: string, token?: string) {
  return apiRequest(routes.PLANTS.EXPORT_PDF(plantId), {
    method: "GET",
    ...asLegacyTokenOptions(token)
  });
}

// ===== Personal Mode Plants (User/Grow-Scoped) =====

export type PersonalPlant = Plant & {
  growId: string;
  strain?: string;
  cultivar?: string;
  cropCommonName?: string;
  scientificName?: string;
  cropProfileId?: string | null;
  growthProfile?: {
    id?: string;
    cropProfile?: string | null;
    confirmationStatus?: string;
    sizeMetrics?: Record<string, unknown>;
    timingAdjustments?: Record<string, unknown>;
    waterUseProfile?: Record<string, unknown>;
    phenoTags?: string[];
    phenoLabel?: string;
    stressSensitivities?: string[];
    pestDiseaseSensitivities?: string[];
  } | null;
  stage?: string;
  medium?: string;
  status?: string;
  isActive?: boolean;
  lifecycleStatus?: "active" | "harvested" | "destroyed" | "inactive";
  lifecycleEvents?: PersonalPlantLifecycleEvent[];
  terminalAt?: string | null;
  tentName?: string;
  tentVersion?: number;
  tentMoves?: { operationId: string; from: string; to: string; recordedAt: string }[];
  updatedAt?: string;
};

export type PersonalPlantLifecycleKind = "destruction" | "manicure" | "harvest";
export type PersonalPlantLifecycleWeight = { value: number; unit: "g" | "kg" | "oz" | "lb" };
export type PersonalPlantLifecycleEvent = {
  operationId: string;
  kind: PersonalPlantLifecycleKind;
  occurredAt: string;
  recordedAt: string;
  reason: string;
  notes: string;
  weight: PersonalPlantLifecycleWeight | null;
};
export type PersonalPlantLifecycleInput = {
  growId: string;
  operationId: string;
  kind: PersonalPlantLifecycleKind;
  occurredAt: string;
  confirmTerminal?: true;
  reason?: string;
  notes?: string;
  weight?: PersonalPlantLifecycleWeight;
};

export function personalPlantRecordId(plant: PersonalPlant) {
  const canonical = (plant as PersonalPlant & { _id?: string })._id;
  if (canonical && plant.id && canonical !== plant.id) return "";
  return String(canonical || plant.id || "");
}

export function hasVerifiedPersonalPlantLifecycleState(plant: PersonalPlant) {
  const status = plant.lifecycleStatus;
  return status === "active" ? plant.isActive === true :
    (status === "harvested" || status === "destroyed" || status === "inactive") && plant.isActive === false;
}

function matchesLifecycleEvent(event: PersonalPlantLifecycleEvent, input: PersonalPlantLifecycleInput) {
  return Boolean(event && event.operationId === input.operationId && event.kind === input.kind &&
    Date.parse(event.occurredAt) === Date.parse(input.occurredAt) &&
    Number.isFinite(Date.parse(event.recordedAt)) &&
    event.reason === (input.reason || "") && event.notes === (input.notes || "") &&
    (input.weight ? event.weight?.value === input.weight.value && event.weight?.unit === input.weight.unit : event.weight === null));
}

export function hasSavedPersonalPlantLifecycle(
  plant: PersonalPlant, plantId: string, input: PersonalPlantLifecycleInput
) {
  const status = plant.lifecycleStatus;
  const expectedTerminal = input.kind === "harvest" ? "harvested" : "destroyed";
  return Boolean(personalPlantRecordId(plant) === plantId && plant.growId === input.growId && hasVerifiedPersonalPlantLifecycleState(plant) &&
    (input.kind === "manicure" || (status === expectedTerminal && Date.parse(plant.terminalAt || "") === Date.parse(input.occurredAt))) &&
    Array.isArray(plant.lifecycleEvents) && plant.lifecycleEvents.some(event => matchesLifecycleEvent(event, input)));
}

export async function savePersonalPlantLifecycle(plantId: string, input: PersonalPlantLifecycleInput) {
  const response = await apiRequest<{
    success: boolean;
    plant: PersonalPlant;
    event: PersonalPlantLifecycleEvent;
    replayed: boolean;
  }>(`/api/personal/plants/${encodeURIComponent(plantId)}/lifecycle`, { method: "POST", body: input });
  if (response?.success !== true || typeof response.replayed !== "boolean" || !response.plant ||
      !matchesLifecycleEvent(response.event, input) || !hasSavedPersonalPlantLifecycle(response.plant, plantId, input)) {
    throw new Error("Could not confirm the saved plant activity. Check the plant before retrying.");
  }
  return response.plant;
}

function normalizePersonalPlants(response: any): PersonalPlant[] {
  const rows = Array.isArray(response)
    ? response
    : (response?.plants ??
      response?.items ??
      response?.data?.plants ??
      response?.data?.items);
  return Array.isArray(rows) ? (rows as PersonalPlant[]) : [];
}

export async function listPersonalPlants(options?: {
  growId?: string;
  throwOnError?: boolean;
  verifyRecords?: boolean;
  requireCompleteList?: boolean;
}): Promise<PersonalPlant[]> {
  const verify = options?.verifyRecords || options?.requireCompleteList;
  try {
    const response = await apiRequest("/api/personal/plants", {
      method: "GET",
      ...(verify ? { cache: "no-store" as const } : {}),
      ...(options?.requireCompleteList ? { expectedStatus: 200 } : {}),
      params: verify
        ? withFreshnessParam(options?.growId ? { growId: options.growId } : {})
        : options?.growId
          ? { growId: options.growId }
          : undefined
    });
    if (verify) {
      return strictRecordCollection<PersonalPlant>(
        response,
        [["plants"], ["items"], ["data", "plants"], ["data", "items"]],
        "Plant records",
        {
          stringFields: ["name", "growId", "createdAt", "updatedAt"],
          validate: (row) =>
            !options?.requireCompleteList || !options.growId || row.growId === options.growId
        }
      );
    }
    return normalizePersonalPlants(response);
  } catch (_error) {
    if (options?.throwOnError || verify) throw _error;
    return [];
  }
}

export async function createPersonalPlant(data: {
  growId: string;
  name: string;
  cultivar?: string;
  strain?: string;
  cropCommonName?: string;
  scientificName?: string;
  cropProfileId?: string;
  confirmationStatus?:
    | "user_confirmed"
    | "ai_suggested"
    | "needs_confirmation"
    | "unknown";
  sizeMetrics?: Record<string, unknown>;
  timingAdjustments?: Record<string, unknown>;
  waterUseProfile?: Record<string, unknown>;
  phenoLabel?: string;
  stressSensitivities?: string[];
  pestDiseaseSensitivities?: string[];
  stage?: string;
  medium?: string;
  notes?: string;
}, options: { throwOnError?: boolean } = {}): Promise<PersonalPlant | null> {
  try {
    const response: any = await apiRequest("/api/personal/plants", {
      method: "POST",
      body: data
    });
    if (response?.success === false || response?.ok === false) return null;
    return (response?.created ??
      response?.plant ??
      response?.data?.plant ??
      response) as PersonalPlant;
  } catch (_error) {
    if (options.throwOnError) throw _error;
    return null;
  }
}

export async function savePersonalPlantCropIdentity(
  plantId: string,
  identity: {
    growId?: string;
    cropCommonName: string;
    scientificName?: string;
    commonNames?: string[] | string;
    cultivar?: string;
    cropProfileId?: string | null;
    confidence?: string;
    sourceToolRunId?: string | null;
    userConfirmed: true;
  }
): Promise<PersonalPlant> {
  const response: any = await apiRequest(
    `/api/personal/plants/${encodeURIComponent(plantId)}/crop-identity`,
    { method: "PATCH", body: identity }
  );
  return (response?.updated ??
    response?.plant ??
    response?.data?.plant ??
    response) as PersonalPlant;
}
