import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState
} from "react";
import { useAuth } from "../auth/AuthContext";
import { buildCan } from "./can";
import { CAPABILITY_KEYS, KNOWN_CAPS } from "./capabilityKeys";
import { normalizeCapabilityKey, normalizeFacilityRole } from "./normalize";
import { fallbackPlanLimits } from "@/config/planLimits";
import { privateSafeConsole } from "@/utils/courseGiftDiagnosticPrivacy";
import {
  getPreferredMode as loadPreferredMode,
  setPreferredMode as persistPreferredMode,
  type PreferredMode
} from "../auth/modeStore";

type EntitlementsMode = "personal" | "commercial" | "facility";
const ACTIVE_SUBSCRIPTION_STATUSES = new Set(["active", "trial", "trialing"]);
const DEV_ENTITLEMENT_PLANS = new Set(["pro", "commercial", "facility"]);

export type EntitlementsState = {
  ready: boolean;
  bootstrapError: string | null;
  mode: EntitlementsMode;
  plan: string | null;
  facilityId: string | null;
  selectedFacilityId: string | null; // Alias for facilityId (backward compatibility)
  facilityRole: string | null; // User's role in facility mode
  commercialWorkspaceAccess: boolean;
  capabilities: Record<string, any>;
  limits: Record<string, any>;
  can: ((capability: string | string[]) => boolean) & Record<string, boolean>;
  refresh?: (plan?: string, capabilities?: Record<string, any>) => void;
  preferredMode?: PreferredMode | null;
  setPreferredMode?: (mode: PreferredMode | null) => void;
};

const DEFAULT_STATE: Omit<EntitlementsState, "can"> = {
  ready: false,
  bootstrapError: null,
  mode: "personal",
  plan: null,
  facilityId: null,
  selectedFacilityId: null,
  facilityRole: null,
  commercialWorkspaceAccess: false,
  capabilities: {},
  limits: {}
};

const EntitlementsContext = createContext<EntitlementsState>({
  ...DEFAULT_STATE,
  can: Object.assign(((capability: string | string[]) => false) as any, {}),
  refresh: () => {}
});

let lastUnknownCapsDigest = "";

function warnUnknownCapsOnce(unknownKeys: string[]) {
  if (!__DEV__) return;
  if (!unknownKeys || unknownKeys.length === 0) return;

  const digest = unknownKeys.slice().sort().join("|");
  if (digest === lastUnknownCapsDigest) return;
  lastUnknownCapsDigest = digest;

  privateSafeConsole(
    "warn",
    "[ENT] Unknown capability keys (not canonical):",
    unknownKeys
  );
}

function safeStringify(v: any) {
  try {
    return JSON.stringify(v ?? null);
  } catch {
    return String(v);
  }
}

export function entitlementApplicationFingerprint(
  ctx: any,
  user: any,
  preferredMode: PreferredMode | null
) {
  return safeStringify({ ctx, user, preferredMode });
}

function pickMode(ctxMode: any): EntitlementsMode {
  if (ctxMode === "commercial") return "commercial";
  if (ctxMode === "facility") return "facility";
  return "personal";
}

function ctxHasCapability(ctx: any, capability: string) {
  if (Array.isArray(ctx?.capabilities)) {
    return ctx.capabilities.some(
      (raw: unknown) => normalizeCapabilityKey(String(raw)) === capability
    );
  }
  if (ctx?.capabilities && typeof ctx.capabilities === "object") {
    return Object.entries(ctx.capabilities).some(
      ([raw, enabled]) => enabled && normalizeCapabilityKey(raw) === capability
    );
  }
  return false;
}

function hasFacilityAccess(ctx: any) {
  return !!(
    ctx?.facilityId ||
    ctx?.facilityRole ||
    ctxHasCapability(ctx, CAPABILITY_KEYS.FACILITY_ACCESS)
  );
}

function hasCommercialAccess(ctx: any) {
  return ctxHasCapability(ctx, CAPABILITY_KEYS.COMMERCIAL_HOME);
}

export function resolveDevEntitlementsPlan(rawPlan?: string | null, isDev = __DEV__) {
  if (!isDev) return null;
  const queryPlan =
    typeof window !== "undefined" && window.location
      ? new URLSearchParams(window.location.search).get("devPlan")
      : null;
  const paidPreview =
    typeof window !== "undefined" && window.location
      ? new URLSearchParams(window.location.search).get("paid")
      : null;
  const normalized = String(
    rawPlan ??
      queryPlan ??
      (paidPreview === "1" || paidPreview === "true" ? "pro" : null) ??
      process.env.EXPO_PUBLIC_DEV_ENTITLEMENTS_PLAN ??
      ""
  )
    .trim()
    .toLowerCase();
  return DEV_ENTITLEMENT_PLANS.has(normalized) ? normalized : null;
}

function withCapability(ctx: any, capability: string) {
  if (Array.isArray(ctx?.capabilities)) {
    return {
      ...ctx,
      capabilities: Array.from(new Set([...ctx.capabilities, capability]))
    };
  }
  return {
    ...ctx,
    capabilities: {
      ...(ctx?.capabilities && typeof ctx.capabilities === "object"
        ? ctx.capabilities
        : {}),
      [capability]: true
    }
  };
}

function applyDevEntitlementsOverride(ctx: any, devPlan: string | null) {
  if (!devPlan) return ctx ?? {};
  if (devPlan === "pro") {
    return {
      ...(ctx ?? {}),
      mode: "personal"
    };
  }

  const mode = devPlan === "facility" ? "facility" : "commercial";
  let next = withCapability({ ...(ctx ?? {}), mode }, CAPABILITY_KEYS.COMMERCIAL_HOME);
  if (devPlan === "facility") {
    next = withCapability(next, CAPABILITY_KEYS.FACILITY_ACCESS);
    next.facilityId = next.facilityId ?? "local-dev-facility";
    next.facilityRole = next.facilityRole ?? "OWNER";
  }
  return next;
}

export function hasActiveSubscriptionStatus(status: any) {
  const normalized = String(status || "")
    .trim()
    .toLowerCase();
  return ACTIVE_SUBSCRIPTION_STATUSES.has(normalized);
}

export function getEffectivePlan(plan: string | null, subscriptionStatus: any) {
  const normalizedPlan = String(plan || "free")
    .trim()
    .toLowerCase();
  if (normalizedPlan === "free") return "free";
  return hasActiveSubscriptionStatus(subscriptionStatus) ? normalizedPlan : "free";
}

export function resolveCommercialWorkspaceAccess(ctx: any, accountPlan: string | null) {
  // Use the individual's effective plan before the selected Facility subscription
  // overlay, so Facility-plan accounts qualify without promoting invited members.
  const normalizedPlan = String(accountPlan || "")
    .trim()
    .toLowerCase();
  return (
    ctx?.commercialWorkspaceAccess === true ||
    pickMode(ctx?.mode) === "commercial" ||
    hasCommercialAccess(ctx) ||
    normalizedPlan === "commercial" ||
    normalizedPlan === "facility"
  );
}

export function resolveWorkspaceAccessPlan(
  mode: EntitlementsMode,
  accountPlan: string,
  ctx: any
) {
  if (mode !== "facility") return accountPlan;
  if (ctx?.facilityPlan === undefined && ctx?.facilitySubscriptionStatus === undefined) {
    return accountPlan;
  }
  return getEffectivePlan(
    ctx?.facilityPlan ?? "free",
    ctx?.facilitySubscriptionStatus ?? "inactive"
  );
}

export function shouldBlockEntitlementBootstrap(
  meStatus: "idle" | "loading" | "ready" | "error",
  hasResolvedEntitlements: boolean
) {
  return (meStatus === "idle" || meStatus === "loading") && !hasResolvedEntitlements;
}

const BUSINESS_DESK_CAPABILITIES = [
  CAPABILITY_KEYS.BUSINESS_DESK_READ,
  CAPABILITY_KEYS.BUSINESS_DESK_WRITE,
  CAPABILITY_KEYS.BUSINESS_DESK_EXPORT,
  CAPABILITY_KEYS.BUSINESS_DESK_AI,
  CAPABILITY_KEYS.BUSINESS_DESK_HANDOFF
] as const;

function setBusinessDeskCapabilities(
  normalized: Record<string, boolean>,
  allowed: boolean
) {
  for (const capability of BUSINESS_DESK_CAPABILITIES) {
    normalized[capability] = allowed;
  }
}

export function applyFacilityRoleCapabilities(
  normalized: Record<string, boolean>,
  facilityRole: string | null
) {
  // Server capability objects can lag a membership-role change. Revoke every
  // Desk grant before applying the current normalized Facility role.
  setBusinessDeskCapabilities(normalized, false);
  if (!facilityRole) return;

  normalized[CAPABILITY_KEYS.FACILITY_ACCESS] = true;
  normalized[CAPABILITY_KEYS.TASKS_READ] = true;
  normalized[CAPABILITY_KEYS.GROWS_READ] = true;
  normalized[CAPABILITY_KEYS.PLANTS_READ] = true;
  normalized[CAPABILITY_KEYS.GROWLOGS_READ] = true;
  normalized[CAPABILITY_KEYS.INVENTORY_READ] = true;
  normalized[CAPABILITY_KEYS.COMPLIANCE_READ] = true;
  // The canonical backend audit export permits OWNER, MANAGER, and VIEWER,
  // while STAFF remains operationally read-only without full-audit access.
  // Replace any stale server capability with the current membership role so
  // the UI never offers an export that the scoped backend will deny.
  normalized[CAPABILITY_KEYS.AUDIT_READ] = ["OWNER", "MANAGER", "VIEWER"].includes(
    facilityRole
  );
  normalized[CAPABILITY_KEYS.SOP_RUNS_READ] = true;
  normalized[CAPABILITY_KEYS.TEAM_VIEW] = true;
  normalized[CAPABILITY_KEYS.ROOMS_EQUIPMENT_STAFF] = true;
  normalized[CAPABILITY_KEYS.VIDEOS_VIEW] = true;
  normalized[CAPABILITY_KEYS.VIDEOS_UPLOAD] = false;
  normalized[CAPABILITY_KEYS.VIDEOS_PUBLISH] = false;
  normalized[CAPABILITY_KEYS.VIDEOS_MANAGE] = false;

  if (facilityRole === "OWNER" || facilityRole === "MANAGER") {
    normalized[CAPABILITY_KEYS.GROWS_WRITE] = true;
    normalized[CAPABILITY_KEYS.PLANTS_WRITE] = true;
    normalized[CAPABILITY_KEYS.INVENTORY_WRITE] = true;
    normalized[CAPABILITY_KEYS.SOP_RUNS_WRITE] = true;
    normalized[CAPABILITY_KEYS.VIDEOS_UPLOAD] = true;
    normalized[CAPABILITY_KEYS.VIDEOS_PUBLISH] = true;
    normalized[CAPABILITY_KEYS.VIDEOS_MANAGE] = true;
    setBusinessDeskCapabilities(normalized, true);
  }

  if (
    facilityRole === "OWNER" ||
    facilityRole === "MANAGER" ||
    facilityRole === "STAFF"
  ) {
    normalized[CAPABILITY_KEYS.TASKS_WRITE] = true;
    normalized[CAPABILITY_KEYS.GROWLOGS_WRITE] = true;
    normalized[CAPABILITY_KEYS.VIDEOS_UPLOAD] = true;
  }

  if (facilityRole === "OWNER") {
    normalized[CAPABILITY_KEYS.TEAM_INVITE] = true;
    normalized[CAPABILITY_KEYS.TEAM_UPDATE_ROLE] = true;
    normalized[CAPABILITY_KEYS.TEAM_REMOVE] = true;
    normalized[CAPABILITY_KEYS.FACILITY_SETTINGS_EDIT] = true;
  }

  if (facilityRole === "OWNER" || facilityRole === "MANAGER") {
    normalized[CAPABILITY_KEYS.COMPLIANCE_WRITE] = true;
    normalized[CAPABILITY_KEYS.EXPORT_COMPLIANCE] = true;
  }
}

export function applyCommercialBusinessDeskCapabilities(
  normalized: Record<string, boolean>,
  mode: EntitlementsMode,
  commercialWorkspaceAccess: boolean
) {
  const allowed = mode === "commercial" && commercialWorkspaceAccess;
  setBusinessDeskCapabilities(normalized, allowed);
}

export function applyUniversalCapabilities(
  normalized: Record<string, boolean>,
  plan: string | null = null
) {
  normalized[CAPABILITY_KEYS.COURSES_VIEW] = true;
  normalized[CAPABILITY_KEYS.SEE_PAID_COURSES] = true;
  normalized[CAPABILITY_KEYS.COURSES_CREATE] = true;
  normalized[CAPABILITY_KEYS.COURSES_SELL_PAID] = true;
  normalized[CAPABILITY_KEYS.PUBLISH_COURSES] = true;
  normalized[CAPABILITY_KEYS.FORUM_VIEW] = true;
  normalized[CAPABILITY_KEYS.FORUM_POST] =
    String(plan || "free").toLowerCase() !== "free";
  normalized[CAPABILITY_KEYS.VIDEOS_VIEW] = true;
  normalized[CAPABILITY_KEYS.VIDEOS_UPLOAD] = true;
  normalized[CAPABILITY_KEYS.VIDEOS_PUBLISH] = true;
  normalized[CAPABILITY_KEYS.VIDEOS_MANAGE] = true;
}

export function applyDefaultCourseLimits(
  limits: Record<string, any>,
  plan: string | null
): Record<string, any> {
  const next = { ...limits };
  const normalizedPlan = String(plan || "free")
    .trim()
    .toLowerCase();
  const fallback = fallbackPlanLimits(normalizedPlan);

  if (next.maxPaidCourses === undefined || next.maxPaidCourses === null) {
    next.maxPaidCourses = fallback.maxPaidCourses;
  }

  if (next.maxLessonsPerCourse === undefined || next.maxLessonsPerCourse === null) {
    next.maxLessonsPerCourse = fallback.maxLessonsPerCourse;
  }

  if (next.maxGrows === undefined || next.maxGrows === null) {
    next.maxGrows = fallback.maxGrows;
  }

  if (next.maxPlants === undefined || next.maxPlants === null) {
    next.maxPlants = fallback.maxPlants;
  }

  if (next.videoStorageBytes === undefined || next.videoStorageBytes === null) {
    next.videoStorageBytes = fallback.videoStorageBytes;
  }

  return next;
}

export function applyPlanCapabilities(
  normalized: Record<string, boolean>,
  plan: string | null,
  _mode: EntitlementsMode
) {
  const normalizedPlan = String(plan || "")
    .trim()
    .toLowerCase();
  const isPro = normalizedPlan === "pro";
  const isPaidPersonal =
    isPro || normalizedPlan === "personal" || normalizedPlan === "premium";
  const isCommercial = normalizedPlan === "commercial";
  const isFacility = normalizedPlan === "facility";

  normalized[CAPABILITY_KEYS.GROWS_PERSONAL_VIEW] = true;
  normalized[CAPABILITY_KEYS.GROWS_PERSONAL_WRITE] = true;
  normalized[CAPABILITY_KEYS.LOGS_PERSONAL_VIEW] = true;
  normalized[CAPABILITY_KEYS.LOGS_PERSONAL_WRITE] = true;
  normalized[CAPABILITY_KEYS.PLANTS_PERSONAL_VIEW] = true;
  normalized[CAPABILITY_KEYS.PLANTS_PERSONAL_WRITE] = true;
  normalized[CAPABILITY_KEYS.AI_ASSISTANT] = true;
  normalized[CAPABILITY_KEYS.DIAGNOSE_BASIC] = true;
  normalized[CAPABILITY_KEYS.DIAGNOSE_AI] = true;
  normalized[CAPABILITY_KEYS.TOOLS_VPD] = true;
  normalized[CAPABILITY_KEYS.FEEDING_SCHEDULE] = true;
  normalized[CAPABILITY_KEYS.TASK_REMINDERS] = true;
  normalized[CAPABILITY_KEYS.TOOL_TIMELINE_PLANNER] = true;

  if (isPaidPersonal || isCommercial || isFacility) {
    normalized[CAPABILITY_KEYS.ALERTS_VIEW] = true;
    normalized[CAPABILITY_KEYS.ALERTS_ACK] = true;
    normalized[CAPABILITY_KEYS.DASHBOARD_ANALYTICS] = true;
    normalized[CAPABILITY_KEYS.DASHBOARD_EXPORT] = true;
    normalized[CAPABILITY_KEYS.DIAGNOSE_ADVANCED] = true;
    normalized[CAPABILITY_KEYS.DIAGNOSE_EXPORT] = true;
    normalized[CAPABILITY_KEYS.COURSES_SELL_PAID] = true;
    normalized[CAPABILITY_KEYS.TOOL_NPK] = true;
    normalized[CAPABILITY_KEYS.TOOL_HARVEST_ESTIMATOR] = true;
    normalized[CAPABILITY_KEYS.TOOL_PDF_EXPORT] = true;
    normalized[CAPABILITY_KEYS.TOOL_PHENO_MATRIX] = true;
  }

  if (isCommercial || isFacility) {
    normalized[CAPABILITY_KEYS.COMMERCIAL_HOME] = true;
    normalized[CAPABILITY_KEYS.COMMERCIAL_INVENTORY_VIEW] = true;
    normalized[CAPABILITY_KEYS.COMMERCIAL_INVENTORY_WRITE] = true;
    normalized[CAPABILITY_KEYS.COMMERCIAL_TASKS_VIEW] = true;
    normalized[CAPABILITY_KEYS.COMMERCIAL_FEED_VIEW] = true;
    normalized[CAPABILITY_KEYS.COMMERCIAL_ALERTS_VIEW] = true;
    normalized[CAPABILITY_KEYS.STORE_FRONT_VIEW] = true;
  }
}

export function resolveEntitlementsMode(
  ctx: any,
  preferredMode: PreferredMode | null,
  effectivePlan: string | null = null
): EntitlementsMode {
  const baseMode = pickMode(ctx?.mode);
  const canFacility = hasFacilityAccess(ctx);
  const normalizedPlan = String(effectivePlan || "")
    .trim()
    .toLowerCase();
  const canCommercial =
    hasCommercialAccess(ctx) ||
    normalizedPlan === "commercial" ||
    normalizedPlan === "facility";

  if (preferredMode === "facility" && canFacility) return "facility";
  if (preferredMode === "commercial" && canCommercial) return "commercial";
  if (preferredMode === "personal") return "personal";

  if (baseMode === "facility" && !canFacility && canCommercial) return "commercial";
  if (baseMode === "commercial") return "commercial";
  if (!canFacility && !canCommercial) return "personal";

  return baseMode;
}

export function resolveWorkspaceMode(
  requestedPlan: any,
  resolvedMode: EntitlementsMode,
  preferredMode: PreferredMode | null = null
): EntitlementsMode {
  const requestedPlanKey = String(requestedPlan || "free")
    .trim()
    .toLowerCase();

  // An explicit preference wins only when entitlement resolution confirmed that
  // exact mode. Unsupported preferences fall through to the paid-account intent.
  if (preferredMode && resolvedMode === preferredMode) return resolvedMode;

  if (requestedPlanKey === "facility" || resolvedMode === "facility") {
    return "facility";
  }
  if (requestedPlanKey === "commercial" || resolvedMode === "commercial") {
    return "commercial";
  }
  return "personal";
}

export function shouldApplyFacilityRoleCapabilities(
  mode: EntitlementsMode,
  plan: string | null = null
) {
  // Membership selects the role. Paid or trialing Facility entitlement unlocks
  // the role's operational capabilities.
  return mode === "facility" && String(plan || "").toLowerCase() === "facility";
}

export function resolveRequestedPlan(
  ctx: any,
  user: any,
  previousPlan: string | null = null
) {
  return ctx?.requestedPlan ?? ctx?.plan ?? user?.plan ?? previousPlan ?? "free";
}

export function resolveForumParticipationPlan(ctx: any, user: any) {
  // /me resolves individual trial, gift and subscription authority in ctx.plan.
  // A selected Facility's subscription (or a previous workspace) is not that
  // authority. Explicit canonical Free must also override stale paid intent.
  const individualPlan =
    ctx?.plan !== undefined ? ctx.plan : resolveRequestedPlan(ctx, user);
  const subscriptionStatus =
    ctx?.subscriptionStatus ?? ctx?.user?.subscriptionStatus ?? user?.subscriptionStatus;
  if (typeof individualPlan !== "string" || typeof subscriptionStatus !== "string") {
    return "free";
  }
  const effectivePlan = getEffectivePlan(individualPlan, subscriptionStatus);
  return ["pro", "commercial", "facility"].includes(effectivePlan)
    ? effectivePlan
    : "free";
}

// Pure "apply" function (no side effects other than returning next state)
function applyServerCtx(
  prev: Omit<EntitlementsState, "can">,
  ctx: any,
  user: any,
  preferredMode: PreferredMode | null
): Omit<EntitlementsState, "can"> {
  const devPlan = resolveDevEntitlementsPlan();
  const effectiveCtx = applyDevEntitlementsOverride(ctx, devPlan);
  const requestedPlan = devPlan ?? resolveRequestedPlan(effectiveCtx, user, prev.plan);
  const subscriptionStatus =
    effectiveCtx?.subscriptionStatus ??
    effectiveCtx?.user?.subscriptionStatus ??
    user?.subscriptionStatus;
  const accountPlan = devPlan ?? getEffectivePlan(requestedPlan, subscriptionStatus);
  const resolvedMode = resolveEntitlementsMode(effectiveCtx, preferredMode, accountPlan);
  const mode = resolveWorkspaceMode(requestedPlan, resolvedMode, preferredMode);
  const plan = devPlan ?? resolveWorkspaceAccessPlan(mode, accountPlan, effectiveCtx);
  const facilityId = effectiveCtx?.facilityId ?? null;
  const facilityRole = normalizeFacilityRole(effectiveCtx?.facilityRole);
  const commercialWorkspaceAccess = resolveCommercialWorkspaceAccess(
    effectiveCtx,
    accountPlan
  );

  const normalized: Record<string, boolean> = {};
  const unknownKeys: string[] = [];
  if (effectiveCtx?.capabilities) {
    if (Array.isArray(effectiveCtx.capabilities)) {
      for (const raw of effectiveCtx.capabilities) {
        const key = normalizeCapabilityKey(raw);
        if (!key) {
          unknownKeys.push(String(raw));
          continue;
        }
        if (!(KNOWN_CAPS as Set<string>).has(key)) {
          unknownKeys.push(String(raw));
          continue;
        }
        normalized[key] = true;
      }
    } else if (typeof effectiveCtx.capabilities === "object") {
      for (const [raw, v] of Object.entries(effectiveCtx.capabilities)) {
        const key = normalizeCapabilityKey(raw);
        if (!key) {
          unknownKeys.push(String(raw));
          continue;
        }
        if (!(KNOWN_CAPS as Set<string>).has(key)) {
          unknownKeys.push(String(raw));
          continue;
        }
        normalized[key] = normalized[key] || Boolean(v);
      }
    }
  }
  warnUnknownCapsOnce(unknownKeys);
  applyUniversalCapabilities(
    normalized,
    devPlan ?? resolveForumParticipationPlan(effectiveCtx, user)
  );
  applyPlanCapabilities(normalized, plan, mode);
  applyCommercialBusinessDeskCapabilities(normalized, mode, commercialWorkspaceAccess);
  if (shouldApplyFacilityRoleCapabilities(mode, plan)) {
    applyFacilityRoleCapabilities(normalized, facilityRole);
  }

  return {
    ready: true,
    bootstrapError: null,
    mode,
    plan,
    facilityId,
    selectedFacilityId: facilityId, // Alias
    facilityRole,
    commercialWorkspaceAccess,
    capabilities: normalized,
    limits: applyDefaultCourseLimits(
      effectiveCtx?.limits && typeof effectiveCtx.limits === "object"
        ? effectiveCtx.limits
        : {},
      plan
    )
  };
}

export function EntitlementsProvider({ children }: { children: React.ReactNode }) {
  const auth = useAuth();
  const { token, isHydrating, logout, meStatus, meError } = auth;

  const [state, setState] = useState<Omit<EntitlementsState, "can">>(DEFAULT_STATE);
  const [preferredMode, setPreferredModeState] = useState<PreferredMode | null>(null);

  // Guard: prevent re-applying the same server ctx over and over
  const lastAppliedRef = useRef<string>("");

  // Stabilize logout reference to prevent effect re-runs from logout identity changes
  const logoutRef = useRef(logout);
  useEffect(() => {
    logoutRef.current = logout;
  }, [logout]);

  useEffect(() => {
    // While auth is hydrating, keep entitlements not-ready (prevents early fetches)
    if (isHydrating) {
      setState((s) => (s.ready ? DEFAULT_STATE : s));
      return () => {};
    }

    // No token => personal defaults, ready=true (so app can route deterministically)
    if (!token) {
      setState({
        ready: true,
        bootstrapError: null,
        selectedFacilityId: null,
        facilityRole: null,
        commercialWorkspaceAccess: false,
        mode: "personal",
        plan: "free",
        facilityId: null,
        capabilities: {
          [CAPABILITY_KEYS.COURSES_VIEW]: true,
          [CAPABILITY_KEYS.SEE_PAID_COURSES]: true,
          [CAPABILITY_KEYS.FORUM_VIEW]: true
        },
        limits: applyDefaultCourseLimits({}, "free")
      });
      setPreferredModeState(null);
      lastAppliedRef.current = "NO_TOKEN";
      return () => {};
    }

    // Token exists but /api/me is not yet confirmed: keep bootstrap blocked.
    if (meStatus === "loading" || meStatus === "idle") {
      // A background /api/me refresh must not erase already-resolved access.
      // Doing so previously left Profile and Tools permanently loading because
      // a same-token guard skipped the successful refresh result.
      setState((s) =>
        shouldBlockEntitlementBootstrap(meStatus, s.ready)
          ? { ...s, ready: false, bootstrapError: null }
          : s
      );
      return () => {};
    }

    if (meStatus === "error") {
      setState((s) =>
        s.ready
          ? s
          : {
              ...s,
              ready: false,
              bootstrapError: meError || "Failed to load /api/me."
            }
      );
      return () => {};
    }

    // Read ctx and user from AuthContext (no duplicate fetch)
    const ctx = auth.ctx ?? null;
    const user = auth.user ?? null;

    const fingerprint = entitlementApplicationFingerprint(ctx, user, preferredMode);

    // Only apply if changed
    if (fingerprint !== lastAppliedRef.current) {
      lastAppliedRef.current = fingerprint;
      setState((prev) => applyServerCtx(prev, ctx, user, preferredMode));
    } else {
      // Ensure ready is true even if ctx unchanged
      setState((prev) =>
        prev.ready ? prev : { ...prev, ready: true, bootstrapError: null }
      );
    }

    return () => {};
  }, [isHydrating, token, auth.ctx, auth.user, preferredMode, meStatus, meError]);

  useEffect(() => {
    let alive = true;
    if (!token) return () => {};
    (async () => {
      const pref = await loadPreferredMode();
      if (alive) setPreferredModeState(pref);
    })();
    return () => {
      alive = false;
    };
  }, [token]);
  const can = useMemo(() => {
    const fn = buildCan(state.capabilities);
    return Object.assign(
      (capability: string | string[]) => (state.ready ? fn(capability) : false),
      state.capabilities
    );
  }, [state.ready, state.capabilities]);

  const refresh = useCallback((plan?: string, capabilities?: Record<string, any>) => {
    let normalizedCaps: Record<string, any> | null = null;
    if (capabilities !== undefined) {
      const nextCaps: Record<string, boolean> = {};
      const unknownKeys: string[] = [];
      if (Array.isArray(capabilities)) {
        for (const raw of capabilities) {
          const key = normalizeCapabilityKey(raw);
          if (!key) {
            unknownKeys.push(String(raw));
            continue;
          }
          if (!(KNOWN_CAPS as Set<string>).has(key)) {
            unknownKeys.push(String(raw));
            continue;
          }
          nextCaps[key] = true;
        }
      } else if (capabilities && typeof capabilities === "object") {
        for (const [raw, v] of Object.entries(capabilities)) {
          const key = normalizeCapabilityKey(raw);
          if (!key) {
            unknownKeys.push(String(raw));
            continue;
          }
          if (!(KNOWN_CAPS as Set<string>).has(key)) {
            unknownKeys.push(String(raw));
            continue;
          }
          nextCaps[key] = nextCaps[key] || Boolean(v);
        }
      }
      warnUnknownCapsOnce(unknownKeys);
      normalizedCaps = nextCaps;
    }
    setState((s) => ({
      ...s,
      ready: true,
      bootstrapError: null,
      plan: plan ?? s.plan,
      capabilities: normalizedCaps ?? s.capabilities
    }));
  }, []);

  const setPreferredMode = useCallback(
    async (mode: PreferredMode | null) => {
      setPreferredModeState(mode);

      // Apply the selected workspace from the already-authorized session before
      // routing. Waiting only for the preference effect lets workspace layouts
      // evaluate the previous mode and redirect the user back during a switch.
      if (token && (auth.ctx || auth.user)) {
        const ctx = auth.ctx ?? null;
        const user = auth.user ?? null;
        lastAppliedRef.current = entitlementApplicationFingerprint(ctx, user, mode);
        setState((previous) => applyServerCtx(previous, ctx, user, mode));
      }

      await persistPreferredMode(mode);
    },
    [auth.ctx, auth.user, token]
  );

  const value = useMemo(
    () => ({ ...state, can, refresh, preferredMode, setPreferredMode }),
    [state, can, refresh, preferredMode, setPreferredMode]
  );

  return (
    <EntitlementsContext.Provider value={value}>{children}</EntitlementsContext.Provider>
  );
}

export function useEntitlements() {
  return useContext(EntitlementsContext);
}
