import { removalPayload, type RemovalTransport } from "./facilitySensorRemoval";
import { facilityProbeStage } from "./facilityProbeStage";
import { ApiError, apiRequest } from "./apiRequest";
import type { Selection, Transport } from "./facilitySensorReview";
import type { ProbeTransport } from "./facilitySensorRecent";

type Session = Pick<Selection, "operatorId" | "sessionEpoch" | "facilityId" | "role" |
  "canWrite" | "grow"> & { bearer: string };
type Request = Parameters<Transport>[0] | Parameters<ProbeTransport>[0] | Parameters<RemovalTransport>[0];
const id = /^[a-f0-9]{24}$/;
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const unavailable = () => ({ status: 0, body: null });

function snapshot(read: () => Session | null) {
  try {
    const s = read();
    if (!s || !s.grow || s.canWrite !== true ||
        (s.role !== "OWNER" && s.role !== "MANAGER") ||
        ![s.operatorId, s.facilityId, s.grow._id].every(v => typeof v === "string" && id.test(v)) ||
        s.grow.facilityId !== s.facilityId || s.grow.isActive !== true ||
        typeof s.sessionEpoch !== "string" || !s.sessionEpoch.trim() ||
        typeof s.bearer !== "string") return null;
    const token = s.bearer.replace(/^Bearer /, "");
    if (!token || token.length > 8192 || !/^[\x21-\x7e]+$/.test(token)) return null;
    return { operator: s.operatorId, epoch: s.sessionEpoch, role: s.role,
      facility: s.facilityId, grow: s.grow._id, token };
  } catch {
    return null;
  }
}

function payload(body: Request["body"], operation: string, grow: string) {
  const keys = ["targetRef", "provider", "probe"];
  if (operation !== "recent") keys.push("csv");
  if (operation === "confirm") keys.push("reviewId");
  if (!body || Object.getPrototypeOf(body) !== Object.prototype ||
      Reflect.ownKeys(body).length !== keys.length ||
      !keys.every(k => typeof Object.getOwnPropertyDescriptor(body, k)?.value === "string")) return null;
  const { targetRef, provider, probe } = body;
  if (targetRef !== grow || (provider !== "bluelab" && provider !== "grodan") ||
      typeof probe !== "string" || probe.trim() !== probe || !/^[a-zA-Z0-9._ -]{1,80}$/.test(probe)) return null;
  const base = { targetRef, provider, probe };
  if (operation === "recent") return base;
  if (!("csv" in body) || !body.csv || body.csv.length > 64000) return null;
  if (operation === "preview") return { ...base, csv: body.csv };
  if (!body.reviewId || !uuid.test(body.reviewId)) return null;
  return { ...base, csv: body.csv, reviewId: body.reviewId };
}

// Disconnected. The review adapter owns parsing, explicit confirmation and single-use
// review handles. The caller must supply a live scope, return null on blur/logout and
// abort outstanding work on a scope change. Never resolve a replacement login here.
export function createFacilitySensorTransport(read: () => Session | null): ProbeTransport & RemovalTransport {
  const browser = facilityProbeStage();
  const initial = browser ? snapshot(read) : null;
  function current() {
    if (!browser || facilityProbeStage() !== browser) return false;
    const s = snapshot(read);
    return !!initial && !!s && s.operator === initial.operator && s.epoch === initial.epoch &&
      s.role === initial.role && s.facility === initial.facility &&
      s.grow === initial.grow && s.token === initial.token;
  }
  return async (request: Request) => {
    try {
      if (!initial || !browser || facilityProbeStage() !== browser ||
          request.method !== "POST" || request.retries !== 0) return unavailable();
      const prefix = "/api/facility/" + initial.facility + "/sensor-import/";
      const operation = ["preview", "confirm", "recent", "remove-probes", "remove-preview", "remove-confirm"].find(op => request.path === prefix + op);
      if (!operation) return unavailable();
      const removal = operation.startsWith("remove-") ||
        (operation === "recent" && Object.hasOwn(request.body, "purpose"));
      if (removal && initial.role !== "OWNER") return unavailable();
      const body = removal ? removalPayload(operation, request.body, initial.grow) :
        payload(request.body, operation, initial.grow);
      const signal = request.signal;
      if (!body || !current() || !signal || signal.aborted !== false) return unavailable();
      try {
        const result = await apiRequest<unknown>(prefix + operation, {
          method: "POST", body, signal, retries: 0, timeoutMs: 15000,
          headers: { Authorization: "Bearer " + initial.token, "Content-Type": "application/json" },
          auth: false, invalidateOn401: false, notifyTransport: false, notifyTokenBalance: false,
          redirect: "error", cache: "no-store", responseType: "json", expectedStatus: 200
        });
        if (!signal.aborted && current()) return { status: 200, body: result };
      } catch (error) {
        // Only definitive rejections recognized by the review adapter can end an
        // uncertain save. Never return the server's error, request ID or message.
        if (error instanceof ApiError && error.status !== null &&
            [400, 401, 402, 403, 409, 429].includes(error.status) && !signal.aborted && current()) {
          return { status: error.status, body: null };
        }
      }
    } catch {
      // Reject malformed input without leaking request data.
    }
    return unavailable();
  };
}
