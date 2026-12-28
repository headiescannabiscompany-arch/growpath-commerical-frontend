// Disconnected client proposal. No default transport, credential lookup, file picker or storage.
import { parseSensorRows } from "../utils/sensorRows.js";

type Provider = "bluelab" | "grodan";
type Input = { provider: Provider; probe: string; csv: string };
export type Selection = Input & {
  operatorId: string;
  sessionEpoch: string; // Non-secret identity for this login.
  selectionEpoch: string; // Change on any edit, replacement or scope transition.
  facilityId: string;
  role: string;
  canWrite: boolean;
  grow: { _id: string; facilityId: string; isActive: boolean };
};
type Body = Readonly<Input & { targetRef: string; reviewId?: string }>;
export type Transport = (request: {
  method: "POST"; path: string; body: Body; signal: AbortSignal; retries: 0;
}) => Promise<{ status: number; body: unknown }>;
type Row = { ts: Date; readings: Record<string, number> };
type Review = Readonly<{
  state: "ready" | "conflict" | "already-present";
  count: number; newCount: number;
  identicalTimes: readonly string[]; changedTimes: readonly string[];
  sample: readonly { ts: string; readings: Readonly<Record<string, number>> }[];
}>;
type Preview = Review | { state: "unavailable" | "stale" | "busy" };
type Result = { state: "saved"; added: number } |
  { state: "review-required" | "unconfirmed" | "busy" };
const id = /^[a-f0-9]{24}$/;
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const ttl = 5 * 60 * 1000;
const has = (s: unknown): s is string => typeof s === "string" && !!s && s.trim() === s;
const object = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
const shape = (obj: Record<string, unknown>, fields: string[]) =>
  Object.keys(obj).length === fields.length && fields.every(k => Object.hasOwn(obj, k));

function project(s: Selection | null) {
  if (!s || !has(s.operatorId) || !id.test(s.operatorId) || !has(s.sessionEpoch) ||
      !has(s.selectionEpoch) || !has(s.facilityId) || !id.test(s.facilityId) ||
      !s.grow || !has(s.grow._id) || !id.test(s.grow._id) ||
      s.grow.facilityId !== s.facilityId || s.grow.isActive !== true ||
      s.canWrite !== true || !(s.role === "OWNER" || s.role === "MANAGER") ||
      !(s.provider === "bluelab" || s.provider === "grodan") ||
      !has(s.probe) || !/^[a-zA-Z0-9._ -]{1,80}$/.test(s.probe) ||
      typeof s.csv !== "string" || s.csv.length > 64000) return null;
  return {
    key: JSON.stringify([s.operatorId, s.sessionEpoch, s.selectionEpoch, s.facilityId,
      s.role, s.grow._id, s.provider, s.probe]),
    epoch: s.selectionEpoch,
    path: "/api/facility/" + s.facilityId + "/sensor-import/",
    body: Object.freeze({ targetRef: s.grow._id, provider: s.provider, probe: s.probe, csv: s.csv })
  };
}

const fields = ["count", "newCount", "changedTimes", "identicalTimes"];

function checkPreview(raw: unknown, rows: Row[]) {
  if (!object(raw) || raw.count !== rows.length || !Array.isArray(raw.changedTimes) ||
      !Array.isArray(raw.identicalTimes) || !Array.isArray(raw.sample)) return null;
  const remaining = new Set(rows.map(row => row.ts.toISOString()));
  for (const ts of [...raw.changedTimes, ...raw.identicalTimes]) {
    if (typeof ts !== "string" || !remaining.delete(ts)) return null;
  }
  const conflicts = raw.changedTimes.length > 0;
  if (raw.newCount !== remaining.size ||
      !shape(raw, [...fields, "sample", ...(conflicts ? [] : ["reviewId"])])) return null;
  const reviewId = conflicts ? "" : raw.reviewId;
  if (typeof reviewId !== "string" || (!conflicts && !uuid.test(reviewId))) return null;
  // Cross-check the full server sample. Return only known fields from local parsing.
  const sample = rows.slice(0, 3).map(({ ts, readings }) =>
    Object.freeze({ ts: ts.toISOString(), readings: Object.freeze(readings) }));
  if (raw.sample.length !== sample.length) return null;
  for (const [i, row] of sample.entries()) {
    const value = raw.sample[i];
    if (!object(value) || !shape(value, ["ts", "readings"]) || value.ts !== row.ts) return null;
    const values = value.readings;
    if (!object(values) || !shape(values, Object.keys(row.readings)) ||
        Object.entries(row.readings).some(([k,v]) => values[k] !== v)) return null;
  }
  const review: Review = Object.freeze({
    state: conflicts ? "conflict" : remaining.size ? "ready" : "already-present",
    count: rows.length, newCount: remaining.size, sample: Object.freeze(sample),
    changedTimes: Object.freeze([...raw.changedTimes]),
    identicalTimes: Object.freeze([...raw.identicalTimes])
  });
  return { reviewId, review };
}

function confirmed(raw: unknown, review: Review) {
  return object(raw) && shape(raw, [...fields, "added"]) &&
    raw.count === review.count && raw.newCount === review.newCount &&
    raw.added === review.newCount && Array.isArray(raw.changedTimes) && !raw.changedTimes.length &&
    Array.isArray(raw.identicalTimes) &&
    JSON.stringify(raw.identicalTimes) === JSON.stringify(review.identicalTimes);
}

// readSelection must be synchronous and report null after blur/logout. Call cancel()
// on any change, blur or unmount. The returned review is the exact confirm capability.
export function createFacilitySensorReview(
  readSelection: () => Selection | null, send: Transport, now: () => number = Date.now
) {
  type Snapshot = NonNullable<ReturnType<typeof project>>;
  let pending: { input: Snapshot; view: Review; reviewId: string; started: number } | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let active: AbortController | undefined;
  let saving = false;
  let uncertainEpoch: string | undefined;
  function discard() {
    pending = undefined;
    clearTimeout(timer);
    timer = undefined;
  }
  function cancel() {
    discard();
    const old = active;
    active = undefined;
    old?.abort();
  }
  function same(input: Snapshot) {
    const current = project(readSelection());
    return current?.key === input.key && current.body.csv === input.body.csv;
  }

  async function preview(): Promise<Preview> {
    if (saving) return { state: "busy" };
    cancel();
    const op = active = new AbortController();
    try {
      const input = project(readSelection());
      const started = now();
      if (!input || !Number.isFinite(started)) return { state: "unavailable" };
      if (input.epoch === uncertainEpoch) return { state: "stale" };
      // The reviewed JS parser initializes an empty readings object then fills numeric fields.
      const rows = parseSensorRows(input.body.provider, input.body.csv) as Row[];
      const res = await send({ method:"POST", path: input.path + "preview", body: input.body,
        signal: op.signal, retries: 0 });
      if (active !== op || !same(input)) return { state: "stale" };
      const age = now() - started;
      const checked = res.status === 200 && checkPreview(res.body, rows);
      if (!checked || !(age >= 0 && age < ttl)) return { state: "unavailable" };
      if (checked.review.state === "ready") {
        pending = { input, view: checked.review, reviewId: checked.reviewId, started };
        timer = setTimeout(discard, ttl - age);
      }
      return checked.review;
    } catch {
      return { state: active === op ? "unavailable" : "stale" };
    } finally {
      if (active === op) active = undefined;
    }
  }

  async function confirm(view: Preview): Promise<Result> {
    if (saving) return { state: "busy" };
    if (!pending || pending.view !== view) return { state: "review-required" };
    const item = pending;
    discard(); // Consume before any asynchronous work or competing confirmation.
    const op = active = new AbortController();
    saving = true;
    let dispatched = false;
    function uncertain(): Result {
      uncertainEpoch = item.input.epoch;
      return { state: "unconfirmed" };
    }
    try {
      const age = now() - item.started;
      if (!(age >= 0 && age < ttl) || !same(item.input)) return { state: "review-required" };
      const body = Object.freeze({ ...item.input.body, reviewId: item.reviewId });
      dispatched = true;
      const res = await send({ method:"POST", path: item.input.path + "confirm", body,
        signal: op.signal, retries: 0 });
      if (active !== op || !same(item.input)) return uncertain();
      if (res.status === 200 && confirmed(res.body, item.view))
        return { state: "saved", added: item.view.newCount };
      if ([400,401,402,403,409,429].includes(res.status)) return { state: "review-required" };
      return uncertain();
    } catch {
      return dispatched ? uncertain() : { state: "review-required" };
    } finally {
      saving = false;
      if (active === op) active = undefined;
    }
  }
  return { preview, confirm, cancel };
}
