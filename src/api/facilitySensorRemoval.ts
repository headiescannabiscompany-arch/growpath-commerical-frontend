import type { Selection, Transport } from "./facilitySensorReview";
import { validSensorReadings } from "../utils/sensorRows.js";

export type Point = { ts: string; readings: Record<string, number> };
type Scope = Pick<Selection, "probe" | "provider"> & { targetRef: string };
type Body = (Scope & ({ purpose: "remove"; before?: string } | (Point & { reviewId?: string }))) |
  { targetRef: string; provider: Selection["provider"]; after?: string; probe?: never };
export type RemovalTransport = (request: {
  method: "POST"; path: string; body: Body; signal: AbortSignal; retries: 0;
}) => ReturnType<Transport>;

const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
function exact(value: unknown, keys: string[]): value is Record<string, unknown> {
  return !!value && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype &&
    Reflect.ownKeys(value).length === keys.length &&
    keys.every(k => {
      const d = Object.getOwnPropertyDescriptor(value, k);
      return d?.enumerable && "value" in d;
    });
}

const utc = (ts: unknown): ts is string => typeof ts === "string" &&
  Number.isFinite(Date.parse(ts)) && new Date(ts).toISOString() === ts;

// The caller supplies the current authenticated OWNER scope. Never forward extras
// or reuse the ordinary recent-read request as proof of removal authority.
export function removalPayload(op: string, data: unknown, grow: string) {
  if (op === "remove-probes") {
    const cursor = data != null && Object.hasOwn(data, "after");
    if (!exact(data, cursor ? ["targetRef", "provider", "after"] : ["targetRef", "provider"])) return null;
    const { targetRef, provider, after } = data;
    if (targetRef !== grow || (provider !== "bluelab" && provider !== "grodan") ||
        (cursor && !label(after))) return null;
    return { targetRef, provider, ...(cursor ? { after } : {}) };
  }
  const keys = ["targetRef", "provider", "probe"];
  const cursor = op === "recent" && data != null && Object.hasOwn(data, "before");
  if (op === "recent") keys.push("purpose", ...(cursor ? ["before"] : []));
  else if (op === "remove-preview" || op === "remove-confirm") {
    keys.push("ts", "readings");
    if (op === "remove-confirm") keys.push("reviewId");
  } else return null;
  if (!exact(data, keys)) return null;
  const { targetRef, provider, probe, ts, readings, reviewId } = data;
  if (targetRef !== grow || (provider !== "bluelab" && provider !== "grodan") ||
      !label(probe)) return null;
  const scope = { targetRef, provider, probe };
  if (op === "recent") {
    if (data.purpose !== "remove" || (cursor && !utc(data.before))) return null;
    return { ...scope, purpose: "remove", ...(cursor ? { before: data.before } : {}) };
  }
  if (!utc(ts) || !readings || !exact(readings, Object.keys(readings)) ||
      !validSensorReadings(provider, readings)) return null;
  const row = { ...scope, ts, readings: { ...readings } };
  if (op === "remove-preview") return row;
  return typeof reviewId === "string" && uuid.test(reviewId) ? { ...row, reviewId } : null;
}

export function reviewedPoint(body: unknown, point: Point) {
  if (!exact(body, ["reviewId", "ts", "readings"]) || body.ts !== point.ts ||
      typeof body.reviewId !== "string" || !uuid.test(body.reviewId)) return null;
  const readings = body.readings;
  return exact(readings, Object.keys(point.readings)) &&
    Object.entries(point.readings).every(([k, v]) => readings[k] === v) ? body.reviewId : null;
}

export function removedPoint(body: unknown, ts: string) {
  return exact(body, ["removed", "ts"]) && body.removed === 1 && body.ts === ts;
}

function label(value: unknown): value is string {
  return typeof value === "string" && value.trim() === value && /^[a-zA-Z0-9._ -]{1,80}$/.test(value);
}

// The API sorts strictly by ASCII byte value. Do not trim, fold case or use locale collation.
export function savedProbeNames(body: unknown, after?: string): string[] | null {
  if (!exact(body, ["probes"]) || !Array.isArray(body.probes) || body.probes.length > 10 ||
      Object.keys(body.probes).length !== body.probes.length ||
      (after !== undefined && !label(after))) return null;
  const result: string[] = [];
  let previous = after ?? "";
  for (const name of body.probes) {
    if (!label(name) || name <= previous) return null;
    previous = name;
    result.push(name);
  }
  return result;
}
