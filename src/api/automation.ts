import { apiRequest } from "./apiRequest";
import type {
  AutomationEvent,
  AutomationPolicy,
  AutomationPolicyPayload
} from "../types/automation";

// Aliases for backward compatibility (Phase 2.3)
export const fetchAutomations = listAutomationPolicies;
export const toggleAutomation = setAutomationPolicyEnabled;

function normalizePolicy(raw: any): AutomationPolicy {
  const config = raw?.config && typeof raw.config === "object" ? raw.config : {};
  const trigger = raw?.trigger || config.trigger || {};
  const conditions = Array.isArray(raw?.conditions)
    ? raw.conditions
    : Array.isArray(config.conditions)
      ? config.conditions
      : [];
  const actions = Array.isArray(raw?.actions)
    ? raw.actions
    : Array.isArray(config.actions)
      ? config.actions
      : [];
  return {
    id: String(raw?.id || raw?._id || ""),
    workspaceType: raw?.workspaceType || undefined,
    workspaceId: raw?.workspaceId ? String(raw.workspaceId) : undefined,
    commercialAccountId: raw?.commercialAccountId
      ? String(raw.commercialAccountId)
      : undefined,
    growId: raw?.growId || null,
    plantId: raw?.plantId || null,
    facilityId: String(raw?.facilityId || ""),
    type: String(raw?.type || trigger?.eventType || ""),
    name: String(raw?.name || raw?.type || ""),
    description: String(raw?.description || ""),
    enabled: raw?.enabled === true,
    trigger,
    conditions,
    actions,
    config: {
      ...config,
      trigger,
      conditions,
      actions
    },
    lastTriggeredAt: raw?.lastTriggeredAt || null,
    lastTriggeredByUserId: raw?.lastTriggeredByUserId || null,
    triggerCount: Number(raw?.triggerCount || 0),
    createdAt: String(raw?.createdAt || ""),
    updatedAt: String(raw?.updatedAt || "")
  };
}

function normalizeAutomationList<T extends { id: string }>(
  res: any,
  list: unknown,
  normalize: (row: any) => T,
  strict: boolean
): T[] {
  if (strict) {
    if (res?.success === false || res?.data?.success === false || !Array.isArray(list)) {
      throw new Error("Invalid automation list response.");
    }
    if (
      list.some((row) => {
        const id = row?.id || row?._id;
        return typeof id !== "string" || !id.trim();
      })
    ) {
      throw new Error("Invalid automation record identity.");
    }
  }
  return Array.isArray(list) ? list.map(normalize).filter((row) => row.id) : [];
}

function normalizePolicyList(res: any, strict = false): AutomationPolicy[] {
  const list =
    res?.policies ||
    res?.automationPolicies ||
    res?.data?.policies ||
    res?.data?.automationPolicies ||
    res?.data ||
    res;
  return normalizeAutomationList(res, list, normalizePolicy, strict);
}

function normalizeEvent(raw: any): AutomationEvent {
  return {
    id: String(raw?.id || raw?._id || ""),
    userId: raw?.userId ? String(raw.userId) : "",
    workspaceType: raw?.workspaceType || undefined,
    workspaceId: raw?.workspaceId ? String(raw.workspaceId) : undefined,
    commercialAccountId: raw?.commercialAccountId
      ? String(raw.commercialAccountId)
      : undefined,
    growId: raw?.growId || null,
    plantId: raw?.plantId || null,
    facilityId: raw?.facilityId || null,
    source: String(raw?.source || ""),
    eventType: String(raw?.eventType || ""),
    payload: raw?.payload && typeof raw.payload === "object" ? raw.payload : {},
    processed: raw?.processed === true,
    matchedPolicyIds: Array.isArray(raw?.matchedPolicyIds)
      ? raw.matchedPolicyIds.map(String)
      : [],
    errors: Array.isArray(raw?.errors) ? raw.errors.map(String) : [],
    createdAt: raw?.createdAt || "",
    updatedAt: raw?.updatedAt || ""
  };
}

function normalizeEventList(res: any, strict = false): AutomationEvent[] {
  const list =
    res?.events ||
    res?.automationEvents ||
    res?.data?.events ||
    res?.data?.automationEvents ||
    res?.data ||
    res;
  return normalizeAutomationList(res, list, normalizeEvent, strict);
}

export async function listAutomationPolicies(facilityId: string) {
  const res = await apiRequest(`/api/facilities/${facilityId}/automation/policies`);
  return normalizePolicyList(res);
}

export async function listPersonalAutomationPolicies(params: {
  growId?: string;
  facilityId?: string;
  strict?: boolean;
}) {
  const query = new URLSearchParams();
  if (params.growId) query.set("growId", params.growId);
  if (params.facilityId) query.set("facilityId", params.facilityId);
  const suffix = query.toString() ? `?${query.toString()}` : "";
  const res = await apiRequest(`/api/automation/policies${suffix}`);
  return normalizePolicyList(res, params.strict);
}

export async function listPersonalAutomationEvents(params: {
  growId?: string;
  facilityId?: string;
  source?: string;
  eventType?: string;
  strict?: boolean;
}) {
  const query = new URLSearchParams();
  if (params.growId) query.set("growId", params.growId);
  if (params.facilityId) query.set("facilityId", params.facilityId);
  if (params.source) query.set("source", params.source);
  if (params.eventType) query.set("eventType", params.eventType);
  const suffix = query.toString() ? `?${query.toString()}` : "";
  const res = await apiRequest(`/api/automation/events${suffix}`);
  return normalizeEventList(res, params.strict);
}

type CommercialAutomationFilters = {
  growId?: string;
  plantId?: string;
  source?: string;
  eventType?: string;
  strict?: boolean;
};

function commercialAutomationQuery(params: CommercialAutomationFilters = {}) {
  const query = new URLSearchParams({ workspaceType: "commercial" });
  if (params.growId) query.set("growId", params.growId);
  if (params.plantId) query.set("plantId", params.plantId);
  if (params.source) query.set("source", params.source);
  if (params.eventType) query.set("eventType", params.eventType);
  return query.toString();
}

export async function listCommercialAutomationPolicies(
  params: CommercialAutomationFilters = {}
) {
  const res = await apiRequest(
    `/api/automation/policies?${commercialAutomationQuery(params)}`
  );
  return normalizePolicyList(res, params.strict);
}

export async function listCommercialAutomationEvents(
  params: CommercialAutomationFilters = {}
) {
  const res = await apiRequest(
    `/api/automation/events?${commercialAutomationQuery(params)}`
  );
  return normalizeEventList(res, params.strict);
}

export async function createCommercialAutomationPolicy(payload: AutomationPolicyPayload) {
  const res = await apiRequest("/api/automation/policies", {
    method: "POST",
    body: { ...payload, workspaceType: "commercial" }
  });
  return normalizePolicy(res?.policy || res?.automationPolicy || res?.data || res);
}

export async function updateCommercialAutomationPolicy(
  policyId: string,
  patch: Partial<AutomationPolicyPayload>
) {
  const res = await apiRequest(`/api/automation/policies/${policyId}`, {
    method: "PATCH",
    body: { ...patch, workspaceType: "commercial" }
  });
  return normalizePolicy(res?.policy || res?.automationPolicy || res?.data || res);
}

export async function deleteCommercialAutomationPolicy(policyId: string) {
  return apiRequest(`/api/automation/policies/${policyId}?workspaceType=commercial`, {
    method: "DELETE"
  });
}

export async function testCommercialAutomationPolicy(
  policyId: string,
  params: {
    growId?: string;
    plantId?: string;
    source?: string;
    eventType?: string;
    payload?: Record<string, any>;
  } = {}
) {
  return apiRequest(`/api/automation/policies/${policyId}/test`, {
    method: "POST",
    body: { ...params, workspaceType: "commercial" }
  });
}

export async function setAutomationPolicyEnabled(
  facilityId: string,
  policyId: string,
  enabled: boolean
) {
  const res = await apiRequest(
    `/api/facilities/${facilityId}/automation/policies/${policyId}`,
    {
      method: "PATCH",
      body: { enabled }
    }
  );
  return normalizePolicy(res?.policy || res?.automationPolicy || res?.data || res);
}

export async function createAutomationPolicy(
  facilityId: string,
  payload: AutomationPolicyPayload
) {
  const res = await apiRequest(`/api/facilities/${facilityId}/automation/policies`, {
    method: "POST",
    body: payload
  });
  return normalizePolicy(res?.policy || res?.automationPolicy || res?.data || res);
}

export async function createPersonalAutomationPolicy(payload: AutomationPolicyPayload) {
  const res = await apiRequest("/api/automation/policies", {
    method: "POST",
    body: payload
  });
  return normalizePolicy(res?.policy || res?.automationPolicy || res?.data || res);
}

export async function updateAutomationPolicy(
  facilityId: string,
  policyId: string,
  patch: Partial<AutomationPolicyPayload>
) {
  const res = await apiRequest(
    `/api/facilities/${facilityId}/automation/policies/${policyId}`,
    {
      method: "PATCH",
      body: patch
    }
  );
  return normalizePolicy(res?.policy || res?.automationPolicy || res?.data || res);
}

export async function updatePersonalAutomationPolicy(
  policyId: string,
  patch: Partial<AutomationPolicyPayload>
) {
  const res = await apiRequest(`/api/automation/policies/${policyId}`, {
    method: "PATCH",
    body: patch
  });
  return normalizePolicy(res?.policy || res?.automationPolicy || res?.data || res);
}

export async function deleteAutomationPolicy(facilityId: string, policyId: string) {
  return apiRequest(`/api/facilities/${facilityId}/automation/policies/${policyId}`, {
    method: "DELETE"
  });
}

export async function deletePersonalAutomationPolicy(policyId: string) {
  return apiRequest(`/api/automation/policies/${policyId}`, {
    method: "DELETE"
  });
}

export async function testPersonalAutomationPolicy(
  policyId: string,
  payload: Record<string, any> = {}
) {
  return apiRequest(`/api/automation/policies/${policyId}/test`, {
    method: "POST",
    body: { payload }
  });
}

export async function triggerAutomationPolicy(
  facilityId: string,
  policyId: string,
  reason?: string
) {
  const res = await apiRequest(
    `/api/facilities/${facilityId}/automation/policies/${policyId}/trigger`,
    {
      method: "POST",
      body: reason ? { reason } : {}
    }
  );
  return {
    policy: normalizePolicy(res?.policy || res?.automationPolicy || res?.data || res),
    result: res?.result || null,
    deliveries: Array.isArray(res?.deliveries) ? res.deliveries : []
  };
}
