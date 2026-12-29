import { apiRequest } from "./apiRequest";
import { personalPlantRecordId, type PersonalPlant } from "./plants";

export type TentMove = {
  growId: string;
  operationId: string;
  destination: string;
  plants: { plantId: string; expectedVersion: number }[];
};

export type PlacedPlant = PersonalPlant & Required<Pick<PersonalPlant, "tentName" | "tentVersion" | "tentMoves">>;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const timestamp = (value: unknown) => typeof value === "string" && Number.isFinite(Date.parse(value));
const plainId = (value: unknown) => typeof value === "string" && /^[A-Za-z0-9_-]+$/.test(value);
export const tentKey = (value: string) => value.normalize("NFKC").trim().toLowerCase();

export function validTentName(value: unknown): value is string {
  return typeof value === "string" && value === value.trim() && value.length > 0 &&
    value.length <= 80 && !/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/u.test(value) &&
    /[\p{L}\p{N}\p{P}\p{S}]/u.test(value) && !/^[\s\u115f\u1160\u2800\u3164\uffa0]+$/u.test(value);
}

export function validTentMove(input: TentMove | null, growId: string): input is TentMove {
  return !!input && plainId(growId) && input.growId === growId && typeof input.operationId === "string" &&
    uuid.test(input.operationId) && validTentName(input.destination) && Array.isArray(input.plants) &&
    input.plants.length > 0 && input.plants.length <= 100 && input.plants.every(row =>
      row && plainId(row.plantId) && Number.isSafeInteger(row.expectedVersion) && row.expectedVersion >= 0
    ) && new Set(input.plants.map(row => row.plantId)).size === input.plants.length;
}

export function hasTentRecord(plant: PersonalPlant, growId: string): plant is PlacedPlant {
  if (!plant || plant.growId !== growId || !plainId(personalPlantRecordId(plant)) ||
      !Array.isArray(plant.tentMoves) || plant.tentVersion !== plant.tentMoves.length ||
      typeof plant.tentName !== "string") return false;
  let last = "";
  const seen = new Set<string>();
  for (const event of plant.tentMoves) {
    if (!event || !uuid.test(event.operationId) || seen.has(event.operationId) ||
        !timestamp(event.recordedAt) || !validTentName(event.to) || event.from !== last) return false;
    last = event.to;
    seen.add(event.operationId);
  }
  return last === plant.tentName;
}

export function verifiedTents(rows: PersonalPlant[], growId: string): rows is PlacedPlant[] {
  return rows.every(plant => hasTentRecord(plant, growId)) &&
    new Set(rows.map(personalPlantRecordId)).size === rows.length;
}

export function canMove(rows: PlacedPlant[], input: Pick<TentMove, "plants" | "destination">) {
  const byId = new Map(rows.map(plant => [personalPlantRecordId(plant), plant]));
  return validTentName(input.destination) && input.plants.length > 0 && input.plants.length <= 100 &&
    new Set(input.plants.map(row => row.plantId)).size === input.plants.length &&
    input.plants.every(({ plantId, expectedVersion }) => {
      const row = byId.get(plantId);
      return row?.lifecycleStatus === "active" && row.isActive === true &&
        row.tentVersion === expectedVersion && tentKey(row.tentName) !== tentKey(input.destination);
    });
}

function exactSet(ids: unknown, input: TentMove) {
  if (!Array.isArray(ids) || ids.length !== input.plants.length) return false;
  const actual = new Set(ids);
  return actual.size === ids.length && input.plants.every(({ plantId }) => actual.has(plantId));
}

export function verifiedTentHistory(rows: PlacedPlant[], input: TentMove, recordedAt?: string) {
  const affected = rows.filter(row => row.tentMoves.some(event => event.operationId === input.operationId));
  const time = recordedAt ?? affected[0]?.tentMoves.find(event => event.operationId === input.operationId)?.recordedAt;
  return timestamp(time) && exactSet(affected.map(personalPlantRecordId), input) &&
    input.plants.every(({ plantId, expectedVersion }) => {
      const event = affected.find(row => personalPlantRecordId(row) === plantId)?.tentMoves[expectedVersion];
      return event?.operationId === input.operationId && event.to === input.destination &&
        event.recordedAt === time;
    });
}

export async function postTentMove(input: TentMove, signal: AbortSignal) {
  if (!validTentMove(input, input.growId)) throw new Error("Invalid move.");
  const result = await apiRequest<{
    success: boolean;
    move: { growId: string; operationId: string; destination: string; plantIds: string[]; recordedAt: string };
  }>("/api/personal/plants/move", {
    method: "POST", auth: true, expectedStatus: 200, responseType: "json", retries: 0,
    signal, cache: "no-store", redirect: "error",
    body: {
      growId: input.growId, operationId: input.operationId, destination: input.destination,
      plants: input.plants.map(({ plantId, expectedVersion }) => ({ plantId, expectedVersion }))
    }
  });
  const move = result?.move;
  if (result?.success !== true || !move || move.growId !== input.growId ||
      move.operationId !== input.operationId || move.destination !== input.destination ||
      !timestamp(move.recordedAt) || !exactSet(move.plantIds, input)) {
    throw new Error("Move receipt unavailable.");
  }
  return move.recordedAt;
}

export const spaceTypes = ["room", "flowerbed", "tent", "other"] as const;
export type SpaceType = (typeof spaceTypes)[number];
export type Organization = {
  growId: string;
  spaces: { id: string; name: string; spaceType: SpaceType }[];
  batches: { id: string; name: string; plantIds: string[] }[];
};
export type Creation = { growId: string; operationId: string; name: string } & (
  { kind: "space"; spaceType: SpaceType } | { kind: "batch"; plantIds: string[] }
);
const idsValid = (ids: string[]) => Array.isArray(ids) && ids.length > 0 && ids.length <= 100 &&
  ids.every(plainId) && new Set(ids).size === ids.length;

export function validCreation(value: Creation, growId: string) {
  return !!value && value.growId === growId && plainId(growId) && typeof value.operationId === "string" &&
    uuid.test(value.operationId) && validTentName(value.name) &&
    ((value.kind === "space" && spaceTypes.includes(value.spaceType)) ||
     (value.kind === "batch" && idsValid(value.plantIds)));
}

export function hasCreation(org: Organization, input: Creation) {
  if (org.growId !== input.growId) return false;
  if (input.kind === "space") return org.spaces.some(row => row.id === input.operationId &&
    row.name === input.name && row.spaceType === input.spaceType);
  return org.batches.some(row => row.id === input.operationId && row.name === input.name &&
    row.plantIds.length === input.plantIds.length && input.plantIds.every(key => row.plantIds.includes(key)));
}

export async function plantOrganization(growId: string, signal: AbortSignal, create?: Creation) {
  if (!plainId(growId) || (create && !validCreation(create, growId))) throw new Error("Invalid selection.");
  const body = create && {
    growId, operationId: create.operationId, name: create.name, kind: create.kind,
    ...(create.kind === "space" ? { spaceType: create.spaceType } : { plantIds: create.plantIds })
  };
  const result = await apiRequest<{ success: boolean; organization: Organization }>(
    "/api/personal/plants/organization", {
      ...(body ? { method: "POST", body } : { method: "GET", params: { growId } }),
      auth: true, expectedStatus: 200, signal, responseType: "json", redirect: "error", retries: 0, cache: "no-store"
    }
  );
  const org = result?.organization;
  if (result?.success !== true || !org || org.growId !== growId ||
      !Array.isArray(org.spaces) || !Array.isArray(org.batches) ||
      !org.spaces.every(row => row && spaceTypes.includes(row.spaceType)) ||
      !org.batches.every(row => row && idsValid(row.plantIds))) throw new Error("Spaces unavailable.");
  for (const rows of [org.spaces, org.batches]) {
    if (!rows.every(row => plainId(row.id) && validTentName(row.name)) ||
        new Set(rows.map(row => row.id)).size !== rows.length ||
        new Set(rows.map(row => tentKey(row.name))).size !== rows.length) throw new Error("Check saved names.");
  }
  if (create && !hasCreation(org, create)) throw new Error("Save not confirmed.");
  return org;
}
