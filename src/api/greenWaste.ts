import { apiRequest } from "./apiRequest";
import { endpoints } from "./endpoints";

export type GreenWasteLog = {
  id?: string;
  _id?: string;
  date?: string;
  materialType?: string;
  weight?: number;
  unit?: string;
  description?: string;
  disposalMethod?: string;
  approvedBy?: string;
  manifesto?: string;
  createdAt?: string;
};

export const GREEN_WASTE_TYPES = [
  "trim",
  "stems",
  "leaves",
  "roots",
  "whole_plant",
  "soil",
  "other"
] as const;

export const GREEN_WASTE_DISPOSAL_METHODS = [
  "rendering",
  "composting",
  "municipal_waste",
  "incineration",
  "mixed_material",
  "other"
] as const;

export type GreenWasteType = (typeof GREEN_WASTE_TYPES)[number];
export type GreenWasteDisposalMethod = (typeof GREEN_WASTE_DISPOSAL_METHODS)[number];

export type GreenWasteItem = {
  wasteType: GreenWasteType;
  wetWeight?: number | null;
  dryWeight?: number | null;
  plantId?: string | null;
  plantIdentifier?: string | null;
  strain?: string | null;
  notes?: string | null;
};

export type FacilityWasteSummary = Omit<GreenWasteLog, "disposalMethod"> & {
  id: string;
  facilityId: string;
  wasteNumber?: string;
  disposalMethod?: GreenWasteDisposalMethod | null;
};

export type FacilityWasteDetail = FacilityWasteSummary & {
  items: GreenWasteItem[];
  totalWetWeight: number | null;
  totalDryWeight: number | null;
  disposalDetails: string | null;
  notes: string | null;
};

export type FacilityWasteInput = {
  items: GreenWasteItem[];
  disposalMethod: GreenWasteDisposalMethod;
  disposalDetails: string;
  notes: string;
};

export async function getFacilityWasteRecords(facilityId: string, signal: AbortSignal) {
  const response = await apiRequest<{ success: boolean; logs: FacilityWasteSummary[] }>(
    endpoints.greenWaste(facilityId),
    { signal, notifyTransport: false }
  );
  if (response?.success !== true || !Array.isArray(response.logs)) {
    throw new Error("Waste records unavailable");
  }
  return response.logs;
}

export async function getFacilityWasteDetail(
  facilityId: string,
  id: string,
  signal: AbortSignal
) {
  const response = await apiRequest<{ success: boolean; log: FacilityWasteDetail }>(
    endpoints.greenWasteLog(facilityId, id),
    { signal, notifyTransport: false }
  );
  if (
    response?.success !== true ||
    response.log?.id !== id ||
    !Array.isArray(response.log.items)
  ) {
    throw new Error("Waste record detail unavailable");
  }
  return response.log;
}

export async function saveFacilityWasteRecord(
  facilityId: string,
  id: string | null,
  input: FacilityWasteInput,
  signal: AbortSignal
) {
  const url = id
    ? endpoints.greenWasteLog(facilityId, id)
    : endpoints.greenWaste(facilityId);
  const { disposalDetails, ...record } = input;
  // The create route treats description as a fallback for empty record notes.
  const body = id
    ? { ...record, description: disposalDetails }
    : { ...record, disposalDetails };
  const response = await apiRequest<{ success: boolean; log: FacilityWasteSummary }>(
    url,
    {
      method: id ? "PATCH" : "POST",
      body,
      signal,
      retries: 0,
      notifyTransport: false
    }
  );
  if (response?.success !== true || !response.log?.id || (id && response.log.id !== id)) {
    throw new Error("Waste record save unavailable");
  }
  return response.log;
}

export async function getGreenWasteLogs(facilityId: string): Promise<GreenWasteLog[]> {
  const listRes = await apiRequest(endpoints.greenWaste(facilityId));
  return listRes?.logs ?? listRes?.data ?? [];
}

export async function createGreenWasteLog(
  facilityId: string,
  data: any
): Promise<GreenWasteLog> {
  const createRes = await apiRequest(endpoints.greenWaste(facilityId), {
    method: "POST",
    body: data
  });
  return createRes?.created ?? createRes?.log ?? createRes;
}
