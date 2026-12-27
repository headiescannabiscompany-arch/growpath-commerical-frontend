import { apiRequest } from "./apiRequest";

export type IntegrationProvider = {
  id: string;
  name: string;
  category: string;
  contractStatus:
    | "implemented"
    | "access_required"
    | "contract_pending"
    | "gateway_required";
  access: string;
  capabilities: string[];
  documentationUrl?: string | null;
  requestUrl?: string | null;
  credentialRequired?: boolean;
  setupNote?: string;
  readOnly: true;
  permissionLevel: "read_only";
};

export type IntegrationConnection = {
  id: string;
  provider: string;
  label: string;
  workspaceType?: IntegrationWorkspaceType;
  workspaceId?: string | null;
  facilityId?: string | null;
  commercialAccountId?: string | null;
  config: Record<string, unknown>;
  status: "draft" | "configured" | "connected" | "error" | "access_requested";
  auth: {
    type: string;
    encrypted: boolean;
    configured: boolean;
  };
  permissionLevel: "read_only";
  readOnly: true;
  capabilities: string[];
  hasCredentials: boolean;
  connectionRevision?: string;
  lastTestAt?: string | null;
  lastError?: string | null;
  error?: { code: string; message: string; at?: string | null } | null;
  lastSync: {
    at?: string | null;
    status: "never" | "running" | "succeeded" | "failed";
    summary?: Record<string, unknown> | null;
  };
  mappingConfirmation?: IntegrationMappingConfirmation;
};

export type IntegrationWorkspaceType = "personal" | "commercial" | "facility";

export type IntegrationWorkspaceScope = {
  workspaceType: IntegrationWorkspaceType;
  workspaceId?: string;
  facilityId?: string;
};

export type IntegrationTargetType = "grow" | "productTrial";

export type IntegrationMappingTarget = {
  sourceRevision?: string;
  targetRef: string;
  targetType: IntegrationTargetType | "facility";
};

export type IntegrationMappingConfirmation = IntegrationMappingTarget & {
  id: string;
  requestedTargetRef: string;
};

export type IntegrationDeviceMapping = {
  deviceId: string;
  deviceName: string;
  roomName: string;
  zoneName: string;
  metrics: string[];
  metricMap?: Record<string, string>;
};

export type IntegrationMappingPreview = {
  sourceRevision?: string;
  provider: string;
  permissionLevel: "read_only";
  deviceCount: number;
  roomCount: number;
  zoneCount: number;
  mappings: IntegrationDeviceMapping[];
  targetRef?: string;
  requestedTargetRef?: string;
  targetType?: IntegrationMappingTarget["targetType"];
};

export type IntegrationGrowSpace = {
  id: string;
  connectionId: string;
  provider: string;
  name: string;
  zoneName: string;
  roomId?: string | null;
  growId?: string | null;
  devices: Array<{
    providerDeviceId: string;
    name: string;
    metrics: string[];
    metricMap?: Record<string, string>;
    permissionLevel: "read_only";
  }>;
  permissionLevel: "read_only";
  provenance?: Record<string, unknown>;
};

function dataOf(response: any) {
  return response?.data ?? response;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isNonblankString(value: unknown): value is string {
  return typeof value === "string" && Boolean(value.trim());
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(isNonblankString);
}

function collectionOf<T>(
  response: unknown,
  key: "providers" | "connections" | "spaces",
  validRow: (row: Record<string, unknown>) => boolean
): T[] {
  const data = isRecord(response) && "data" in response ? response.data : response;
  const rows = isRecord(data) ? data[key] : undefined;
  const ids = new Set<string>();
  if (
    !isRecord(response) ||
    response.ok === false ||
    !Array.isArray(rows) ||
    !rows.every((row) => {
      if (!isRecord(row) || !isNonblankString(row.id) || ids.has(row.id)) return false;
      ids.add(row.id);
      return validRow(row);
    })
  ) {
    throw new Error(`Integration ${key} could not be verified. Please retry.`);
  }
  return rows as T[];
}

export async function listIntegrationProviders(): Promise<IntegrationProvider[]> {
  const response = await apiRequest("/api/integrations/providers");
  return collectionOf<IntegrationProvider>(
    response,
    "providers",
    (row) =>
      isNonblankString(row.name) &&
      ["implemented", "access_required", "contract_pending", "gateway_required"].includes(
        row.contractStatus as string
      ) &&
      isStringArray(row.capabilities) &&
      (row.credentialRequired == null || typeof row.credentialRequired === "boolean") &&
      (row.setupNote == null || typeof row.setupNote === "string")
  );
}

export async function listIntegrationConnections(
  scope: IntegrationWorkspaceScope
): Promise<IntegrationConnection[]> {
  const query = new URLSearchParams({ workspaceType: scope.workspaceType });
  if (scope.workspaceId) query.set("workspaceId", scope.workspaceId);
  if (scope.facilityId) query.set("facilityId", scope.facilityId);
  const response = await apiRequest(`/api/integrations/connections?${query.toString()}`);
  return collectionOf<IntegrationConnection>(
    response,
    "connections",
    (row) =>
      isNonblankString(row.provider) &&
      isNonblankString(row.label) &&
      ["draft", "configured", "connected", "error", "access_requested"].includes(
        row.status as string
      )
  );
}

export async function createIntegrationConnection(input: {
  provider: string;
  label?: string;
  credentials?: Record<string, string>;
  config?: Record<string, string>;
  workspaceType: IntegrationWorkspaceType;
  workspaceId?: string;
  facilityId?: string;
}): Promise<IntegrationConnection> {
  const response = await apiRequest("/api/integrations/connections", {
    method: "POST",
    body: input
  });
  return dataOf(response).connection;
}

export async function testIntegrationConnection(
  id: string
): Promise<IntegrationConnection> {
  const response = await apiRequest(`/api/integrations/connections/${id}/test`, {
    method: "POST"
  });
  return dataOf(response).connection;
}

export async function listIntegrationDevices(id: string): Promise<any[]> {
  const response = await apiRequest(`/api/integrations/connections/${id}/devices`);
  return dataOf(response)?.devices ?? [];
}

export async function fetchIntegrationStructure(id: string): Promise<{
  devices: any[];
  suggestedMappings: IntegrationDeviceMapping[];
  sourceRevision?: string;
}> {
  const response = await apiRequest(`/api/integrations/connections/${id}/structure`);
  const data = dataOf(response);
  return {
    devices: data?.devices ?? [],
    suggestedMappings: data?.suggestedMappings ?? [],
    ...(data?.sourceRevision !== undefined ? { sourceRevision: data.sourceRevision } : {})
  };
}

export async function previewIntegrationMapping(
  id: string,
  mappings: IntegrationDeviceMapping[],
  target?: IntegrationMappingTarget
): Promise<IntegrationMappingPreview> {
  const response = await apiRequest(
    `/api/integrations/connections/${id}/mapping/preview`,
    { method: "POST", body: { mappings, ...target } }
  );
  return dataOf(response).preview;
}

export async function confirmIntegrationMapping(
  id: string,
  mappings: IntegrationDeviceMapping[],
  target?: IntegrationMappingTarget
): Promise<IntegrationConnection> {
  const response = await apiRequest(
    target
      ? `/api/integrations/connections/${id}/mapping/confirm-reviewed`
      : `/api/integrations/connections/${id}/mapping/confirm`,
    { method: "POST", body: { mappings, ...target } }
  );
  const data = dataOf(response);
  return data.confirmation
    ? { ...data.connection, mappingConfirmation: data.confirmation }
    : data.connection;
}

export async function autoBuildIntegrationSpaces(
  id: string,
  input: {
    mode: IntegrationWorkspaceType;
    targetRef: string;
    targetType?: IntegrationTargetType;
    confirmationId?: string;
  }
): Promise<{ mode: string; targetRef: string; spaces: any[]; createdOrUpdated: number }> {
  const action = input.mode === "facility" ? "auto-build-reviewed" : "auto-build";
  const response = await apiRequest(`/api/integrations/connections/${id}/${action}`, {
    method: "POST",
    body: input
  });
  return dataOf(response);
}

export async function listIntegrationSpaces(input: {
  workspaceType: IntegrationWorkspaceType;
  workspaceId?: string;
  facilityId?: string;
  targetRef: string;
  targetType?: IntegrationTargetType;
}): Promise<IntegrationGrowSpace[]> {
  const query = new URLSearchParams({
    workspaceType: input.workspaceType,
    targetRef: input.targetRef
  });
  if (input.workspaceId) query.set("workspaceId", input.workspaceId);
  if (input.facilityId) query.set("facilityId", input.facilityId);
  if (input.targetType) query.set("targetType", input.targetType);
  const response = await apiRequest(`/api/integrations/spaces?${query.toString()}`);
  return collectionOf<IntegrationGrowSpace>(
    response,
    "spaces",
    (row) =>
      isNonblankString(row.connectionId) &&
      isNonblankString(row.provider) &&
      isNonblankString(row.name) &&
      (row.zoneName == null || typeof row.zoneName === "string") &&
      Array.isArray(row.devices) &&
      row.devices.every(
        (device) =>
          isRecord(device) &&
          isNonblankString(device.providerDeviceId) &&
          isNonblankString(device.name) &&
          isStringArray(device.metrics)
      )
  );
}

export type IntegrationHistoryImportSummary = {
  provider: string;
  startIso: string;
  endIso: string;
  devices: number;
  failures: number;
  pulled: number;
  ingested: number;
  updated: number;
};

export async function importIntegrationHistory(
  id: string,
  input: {
    mode: IntegrationWorkspaceType;
    targetRef: string;
    targetType?: IntegrationTargetType;
    startIso: string;
    endIso: string;
    timezone?: string;
  }
): Promise<IntegrationHistoryImportSummary> {
  const response = await apiRequest(
    `/api/integrations/connections/${id}/history/import`,
    { method: "POST", body: input }
  );
  return dataOf(response).summary;
}

export async function createIntegrationAccessRequest(provider: string) {
  const response = await apiRequest("/api/integrations/access-requests", {
    method: "POST",
    body: { provider, organization: "GrowPath" }
  });
  return dataOf(response);
}

export type TrolMasterModel = "HCS-1" | "HCS-2" | "NFS-1";

export async function readTrolMasterCurrent(input: {
  facilityId: string;
  connectionId: string;
  connectionRevision: string;
  targetRef: string;
  targetType: "grow";
  model: TrolMasterModel;
  controllerId: string;
}): Promise<unknown> {
  const response = await apiRequest<unknown>(
    "/api/integrations/connections/trolmaster/current",
    { method: "POST", body: input, retries: 0, expectedStatus: 200 }
  );
  if (!isRecord(response) || response.ok !== true || !isRecord(response.data)) {
    throw new Error("Could not verify sensor data.");
  }
  return response.data.report;
}
