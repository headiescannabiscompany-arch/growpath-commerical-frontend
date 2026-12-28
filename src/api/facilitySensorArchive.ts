import { facilityProbeStage } from "./facilityProbeStage";
import { ApiError, apiRequest } from "./apiRequest";
import { removalPayload, type RemovalTransport } from "./facilitySensorRemoval";

type Cursor = { facilityId: string; targetRef: string };
export type ArchiveScope = Readonly<Cursor & {
  facilityName: string; growName: string; archived: boolean;
}>;
export type ArchivePage = { scopes: readonly ArchiveScope[]; more: boolean };

export function archiveEnabled() {
  return !!facilityProbeStage();
}

const exact = (value: unknown, keys: string[]): value is Record<string, unknown> =>
  !!value && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype &&
  Reflect.ownKeys(value).length === keys.length && keys.every(k => {
    const field = Object.getOwnPropertyDescriptor(value, k);
    return field?.enumerable && "value" in field;
  });
const canonical = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f]{24}$/.test(v);
const label = (v: unknown): v is string => typeof v === "string" && !!v && v === v.trim() &&
  Array.from(v).every(c => c.charCodeAt(0) >= 32 && c.charCodeAt(0) !== 127);

function verifiedPage(data: unknown, after?: Cursor): ArchivePage | null {
  if (!exact(data, ["scopes", "more"]) || typeof data.more !== "boolean" ||
      !Array.isArray(data.scopes) || data.scopes.length > 10 ||
      (data.more && data.scopes.length !== 10) || Object.keys(data.scopes).length !== data.scopes.length) return null;
  const scopes: ArchiveScope[] = [];
  let prev = after;
  for (const row of data.scopes) {
    if (!exact(row, ["facilityId", "targetRef", "facilityName", "growName", "archived"])) return null;
    const { facilityId, targetRef, facilityName, growName, archived } = row;
    if (!canonical(facilityId) || !canonical(targetRef) || !label(facilityName) || !label(growName) ||
        typeof archived !== "boolean" || (prev && (facilityId < prev.facilityId ||
          (facilityId === prev.facilityId && targetRef <= prev.targetRef)))) return null;
    prev = { facilityId, targetRef };
    scopes.push(Object.freeze({ facilityId, targetRef, facilityName, growName, archived }));
  }
  return Object.freeze({ scopes: Object.freeze(scopes), more: data.more });
}

const unavailable = () => ({ status: 0, body: null });

// The owner list comes only from the server. A Personal workspace or an expired plan
// neither grants nor denies ownership. Every phase requires a fresh server check.
export function createSensorArchive(token: string, current: () => boolean) {
  const browser = facilityProbeStage();
  let page: ArchivePage | null = null;
  const valid = (signal: AbortSignal) => !!browser && facilityProbeStage() === browser && current() && signal?.aborted === false && typeof token === "string" &&
    /^[\x21-\x7e]{1,8192}$/.test(token) && !token.startsWith("local-preview-");
  async function post(path: string, body: object, signal: AbortSignal) {
    if (!valid(signal)) return unavailable();
    try {
      const result = await apiRequest<unknown>(path, {
        method: "POST", body, signal, retries: 0, timeoutMs: 15000,
        headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
        auth: false, invalidateOn401: false, notifyTransport: false, notifyTokenBalance: false,
        redirect: "error", cache: "no-store", responseType: "json", expectedStatus: 200
      });
      if (valid(signal)) return { status: 200, body: result };
    } catch (error) {
      if (valid(signal) && error instanceof ApiError && error.status !== null &&
          [400, 401, 402, 403, 409, 429].includes(error.status)) return { status: error.status, body: null };
    }
    return unavailable();
  }
  async function list(signal: AbortSignal, next = false) {
    const last = next && page?.more ? page.scopes[page.scopes.length - 1] : undefined;
    if (next && !last) return null;
    const after = last && { facilityId: last.facilityId, targetRef: last.targetRef };
    page = null;
    const result = await post("/api/sensor-archive/scopes", after ? { after } : {}, signal);
    if (result.status !== 200 || !valid(signal)) return null;
    page = verifiedPage(result.body, after);
    return page;
  }
  function removal(scope: ArchiveScope, selected: () => boolean, denied?: () => void): RemovalTransport {
    return async request => {
      if (!selected() || !page?.scopes.includes(scope) ||
          request.method !== "POST" || request.retries !== 0) return unavailable();
      const prefix = "/api/facility/" + scope.facilityId + "/sensor-import/";
      const op = ["remove-probes", "recent", "remove-preview", "remove-confirm"]
        .find(name => request.path === prefix + name);
      const body = op && removalPayload(op, request.body, scope.targetRef);
      if (!body) return unavailable();
      const result = await post(prefix + op, body, request.signal);
      if (!selected() || !page?.scopes.includes(scope)) return unavailable();
      // A current denial invalidates all choices on this page. Ambiguous replies
      // must still allow a single readback of the reviewed probe.
      if (result.status === 401 || result.status === 403) {
        page = null;
        denied?.();
      }
      return result;
    };
  }
  return { list, removal };
}
