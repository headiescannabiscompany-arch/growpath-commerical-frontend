import type { Selection, Transport } from "./facilitySensorReview";
import { validSensorReadings } from "../utils/sensorRows.js";

type Format = Selection["provider"];
type RecentBody = Readonly<{ targetRef: string; provider: Format; probe: string }>;
type Send = (request: {
  method: "POST"; path: string; body: RecentBody; signal: AbortSignal; retries: 0;
}) => ReturnType<Transport>;
export type ProbeTransport = Transport & Send;
type Scope = Pick<Selection, "operatorId" | "facilityId" | "role" | "grow">;
type Point = { ts: string; readings: Record<string, number> };

function exact(value: unknown, keys: string[]): value is Record<string, unknown> {
  return !!value && typeof value === "object" &&
    [Object.prototype, null].includes(Object.getPrototypeOf(value)) &&
    Reflect.ownKeys(value).length === keys.length && keys.every(k => Object.hasOwn(value, k));
}

// Do not sort, remove invalid rows or infer a successful import from this bounded list.
export function verifiedSensorPage(body: unknown, provider: Format, before?: string): Point[] | null {
  if (!exact(body, ["rows"]) || !Array.isArray(body.rows) || body.rows.length > 10 ||
      Object.keys(body.rows).length !== body.rows.length) return null;
  const result: Point[] = [];
  let previous = Infinity;
  if (before !== undefined) {
    previous = Date.parse(before);
    if (!Number.isFinite(previous) || new Date(previous).toISOString() !== before) return null;
  }
  for (const row of body.rows) {
    if (!exact(row, ["ts", "readings"]) || typeof row.ts !== "string" ||
        !validSensorReadings(provider, row.readings)) return null;
    const time = Date.parse(row.ts);
    if (!Number.isFinite(time) || time >= previous || new Date(time).toISOString() !== row.ts) {
      return null;
    }
    previous = time;
    result.push({ ts: row.ts, readings: { ...(row.readings as Record<string, number>) } });
  }
  return result;
}

export async function recentSensorReadings(send: Send, scope: Scope, provider: Format,
  probe: string, signal: AbortSignal): Promise<Point[] | null> {
  const { operatorId, facilityId, grow, role } = scope;
  if (signal.aborted || (role !== "OWNER" && role !== "MANAGER") || !grow ||
      ![operatorId, facilityId, grow._id].every(id => typeof id === "string" && /^[a-f0-9]{24}$/.test(id)) ||
      grow.isActive !== true || grow.facilityId !== facilityId ||
      (provider !== "bluelab" && provider !== "grodan") || typeof probe !== "string" ||
      probe.trim() !== probe || !/^[a-zA-Z0-9._ -]{1,80}$/.test(probe)) return null;
  try {
    const response = await send({
      method: "POST", path: "/api/facility/" + facilityId + "/sensor-import/recent",
      body: Object.freeze({ targetRef: grow._id, provider, probe }), signal, retries: 0
    });
    return !signal.aborted && exact(response, ["status", "body"]) && response.status === 200 ? verifiedSensorPage(response.body, provider) : null;
  } catch {
    return null;
  }
}
