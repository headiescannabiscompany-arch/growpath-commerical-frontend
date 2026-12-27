import { apiRequest } from "./apiRequest";
import type { IntegrationConnection, IntegrationGrowSpace } from "./integrations";

type Row = Record<string, unknown>;
const record = (x: unknown): x is Row => !!x && typeof x === "object" && !Array.isArray(x);
const objectId = (x: unknown): x is string => typeof x === "string" && /^[a-f0-9]{24}$/.test(x);
const instant = (x: unknown): x is string =>
  typeof x === "string" && Number.isFinite(Date.parse(x)) && new Date(x).toISOString() === x;
const facility = (row: Row, id: string) =>
  row.workspaceType === "facility" && row.workspaceId === id && row.facilityId === id;
const grow = (row: Row, id: string) => row.targetType === "grow" && row.targetRef === id;

export type ReadingChoice = {
  facilityId: string;
  targetRef: string;
  provider: string;
  connectionId: string;
  spaceId: string;
  deviceId: string;
  roomId: string;
  sourceId: string;
  label: string;
  startIso: string;
  endIso: string;
};

// Only offer devices in the latest complete import and still in the current mapping.
export function readingChoices(
  connection: IntegrationConnection,
  spaces: IntegrationGrowSpace[],
  facilityId: string,
  targetRef: string
): ReadingChoice[] {
  const summary = connection.lastSync?.summary;
  const { provider, id } = connection;
  if (!facilityId || !objectId(targetRef) || !objectId(id) ||
      !["pulse", "ubibot", "zentra"].includes(provider) ||
      !facility(connection, facilityId) || connection.readOnly !== true ||
      connection.permissionLevel !== "read_only" || connection.lastSync?.status !== "succeeded" ||
      !record(summary) || !facility(summary, facilityId) || summary.provider !== provider ||
      !grow(summary, targetRef) || summary.requestedTargetRef !== targetRef ||
      !instant(summary.startIso) || !instant(summary.endIso) || summary.endIso <= summary.startIso ||
      summary.failures !== 0 || !Array.isArray(summary.results) ||
      summary.devices !== summary.results.length) return [];

  const choices: ReadingChoice[] = [];
  const sources = new Set<string>();
  const devices = new Set<string>();
  for (const result of summary.results) {
    if (!record(result) || result.status !== "succeeded" || !objectId(result.sourceId) ||
        !objectId(result.spaceId) || typeof result.deviceId !== "string" || !result.deviceId.trim() ||
        sources.has(result.sourceId) || devices.has(result.deviceId) ||
        typeof result.pulled !== "number" || !Number.isSafeInteger(result.pulled) || result.pulled < 0) return [];
    sources.add(result.sourceId);
    devices.add(result.deviceId);
    if (!result.pulled) continue;
    const matching = spaces.filter(s => s.id === result.spaceId);
    const space = matching[0];
    if (matching.length !== 1 || !space || !facility(space, facilityId) ||
        !grow(space, targetRef) || space.growId !== targetRef || space.connectionId !== id ||
        space.provider !== provider || space.permissionLevel !== "read_only" ||
        !objectId(space.roomId)) continue;
    const mapped = space.devices.filter(device => device.providerDeviceId === result.deviceId);
    if (mapped.length !== 1 || mapped[0].permissionLevel !== "read_only") continue;
    choices.push({
      facilityId, targetRef, provider, connectionId: id, spaceId: space.id, roomId: space.roomId,
      deviceId: result.deviceId, sourceId: result.sourceId, startIso: summary.startIso,
      endIso: summary.endIso, label: space.name + " / " + mapped[0].name
    });
  }
  return choices;
}

function verify(ok: unknown): asserts ok {
  if (!ok) throw new Error("Could not verify the saved reading.");
}

async function read(path: "sources" | "points", query: Record<string, string>) {
  const response = await apiRequest<unknown>(
    "/api/telemetry/" + path + "?" + new URLSearchParams(query).toString(),
    { method: "GET", expectedStatus: 200, retries: 0, cache: "no-store" }
  );
  verify(record(response) && response.ok === true && record(response.data));
  return response.data;
}

// Only show known measurement keys and explicitly recorded units. The normalized
// temperature field alone cannot tell us which unit the provider originally sent.
const metric = /^(?:(?:air|leaf|canopy|soil)?temp(?:erature)?[cf]?|(?:relative)?humidity|rh|vpd(?:kpa)?|co2(?:ppm)?|lux|lightlux|ppfd|soilmoisture|watercontent|vwc|ec|ph|field[1-9][0-9]?)$/i;
const unit = /^(?:%|%RH|(?:\u00b0|deg ?)?[CF]|ppm|kPa|hPa|lux|lx|mS\/cm|[\u00b5\u03bc]mol\/m(?:2|\u00b2)\/s)$/i;

export async function readFirstStoredPoint(choice: ReadingChoice, current: () => boolean) {
  const { facilityId, targetRef, sourceId, startIso, endIso } = choice;
  const scope = { workspaceType: "facility", facilityId, targetType: "grow", targetRef };
  const list = await read("sources", { ...scope, growId: targetRef });
  verify(current() && record(list.workspace) && facility(list.workspace, facilityId) &&
    grow(list, targetRef) && list.requestedTargetRef === targetRef &&
    list.requestedGrowId === targetRef && Array.isArray(list.sources));
  const matching = list.sources.filter(row => record(row) && row.id === sourceId);
  const source: unknown = matching[0];
  verify(matching.length === 1 && record(source) && facility(source, facilityId) &&
    grow(source, targetRef) && source.growId === targetRef && source.type === "integration" &&
    source.isActive === true && source.deletedAt === null);
  const link = source.provenance;
  verify(record(link) && link.permissionLevel === "read_only" && link.provider === choice.provider &&
    link.connectionId === choice.connectionId && link.spaceId === choice.spaceId &&
    link.deviceId === choice.deviceId && link.roomId === choice.roomId);

  const window = await read("points", { ...scope, sourceId, startIso, endIso, limit: "1" });
  verify(current() && window.sourceId === sourceId && window.startIso === startIso &&
    window.endIso === endIso && Array.isArray(window.points) && window.points.length === 1);
  const point: unknown = window.points[0];
  verify(record(point) && point.sourceId === sourceId && point.facilityId === facilityId &&
    point.roomId === choice.roomId && point.deviceId === choice.deviceId && point.synthetic === false &&
    instant(point.ts) && point.ts >= startIso && point.ts <= endIso && record(point.rawValue));
  const values: string[] = [];
  for (const [key, sample] of Object.entries(point.rawValue)) {
    const pulseHumidity = choice.provider === "pulse" && key === "humidityRh";
    if (key.length > 40 || (!pulseHumidity && !metric.test(key.replace(/[ _-]/g, ""))) ||
        !record(sample) || typeof sample.value !== "number" || !Number.isFinite(sample.value)) continue;
    const units = typeof sample.unit === "string" && unit.test(sample.unit)
      ? sample.unit : "(unit unavailable)";
    values.push(key + ": " + sample.value + " " + units);
  }
  verify(values.length);
  return { timestamp: point.ts, values };
}
