import { apiRequest } from "./apiRequest";
import {
  dispensaryDiscoveryUnavailableError,
  isDispensaryDiscoveryAvailable,
  isPublicStorefrontAvailable
} from "@/utils/dispensaryAvailability";
import { extractPublicCommercialPayload } from "@/utils/publicCommerce";

// Public metadata, not learner access. No identity, balance notification or
// automatic retries are needed when opening a saved direct course link.
export function fetchPublicStorefrontCourse(slug: string, courseId: string) {
  return apiRequest(
    `/api/commercial/storefront/public/${encodeURIComponent(slug)}/courses/${encodeURIComponent(courseId)}`,
    {
      method: "GET",
      auth: false,
      retries: 0,
      timeoutMs: 15000,
      notifyTokenBalance: false,
      invalidateOn401: false,
      cache: "no-store"
    }
  );
}

const STOREFRONT_BASE = "/api/commercial/storefront";

export type Storefront = {
  id: string;
  name: string;
  slug?: string;
  storefrontType?: "general" | "dispensary";
  city?: string;
  stateCode?: string;
  latitude?: number;
  longitude?: number;
  websiteUrl?: string;
  pickupAvailable?: boolean;
  pickupInstructions?: string;
  logoUrl?: string;
  bannerUrl?: string;
  imageUrl?: string;
  isPublished?: boolean;
  createdAt?: string;
  updatedAt?: string;
};

export type PublicProductAccessResult = {
  allowed: boolean;
  decision: "allowed" | "denied" | "review_required" | "not_regulated";
  reasonCodes?: string[];
  policyVersion?: string | null;
  externalPurchaseUrl?: string;
  message?: string;
};

export async function fetchStorefront(): Promise<Storefront | null> {
  const res = await apiRequest(STOREFRONT_BASE);
  return res?.storefront ?? res?.data?.storefront ?? res?.data ?? res ?? null;
}

export async function createStorefront(data: { name: string }) {
  return apiRequest(STOREFRONT_BASE, {
    method: "POST",
    body: data
  });
}

export async function updateStorefront(data: Partial<Storefront>) {
  return apiRequest(STOREFRONT_BASE, {
    method: "PATCH",
    body: data
  });
}

export async function fetchPublicStorefront(slug: string) {
  const response = await apiRequest(
    `${STOREFRONT_BASE}/public/${encodeURIComponent(slug)}`,
    { method: "GET", cache: "no-store" }
  ).catch((error) => {
    if (error?.code === "DISPENSARY_DISCOVERY_UNAVAILABLE") {
      throw dispensaryDiscoveryUnavailableError();
    }
    throw error;
  });
  // Also withhold an older server/cached response during a rolling release.
  if (!isPublicStorefrontAvailable(extractPublicCommercialPayload(response).storefront)) {
    throw dispensaryDiscoveryUnavailableError();
  }
  return response;
}

export async function checkPublicProductAccess(
  productId: string,
  input: {
    capability: string;
    destination: { countryCode: string; subdivisionCode?: string };
    buyerEligibility: string;
    fulfillmentMethod: string;
  }
): Promise<PublicProductAccessResult> {
  return apiRequest(
    `${STOREFRONT_BASE}/public/products/${encodeURIComponent(productId)}/access`,
    { method: "POST", body: input }
  );
}

export async function searchPublicStorefronts(
  options: {
    q?: string;
    similarTo?: string;
    storefrontType?: "general" | "dispensary";
    stateCode?: string;
    latitude?: number;
    longitude?: number;
    radiusMiles?: number;
    limit?: number;
  } = {}
) {
  if (
    !isDispensaryDiscoveryAvailable() &&
    String(options.storefrontType || "")
      .trim()
      .toLowerCase() === "dispensary"
  ) {
    throw dispensaryDiscoveryUnavailableError();
  }
  const params = new URLSearchParams();
  if (options.q) params.set("q", options.q);
  if (options.similarTo) params.set("similarTo", options.similarTo);
  if (options.storefrontType) params.set("storefrontType", options.storefrontType);
  if (options.stateCode) params.set("state", options.stateCode);
  if (Number.isFinite(options.latitude)) params.set("latitude", String(options.latitude));
  if (Number.isFinite(options.longitude))
    params.set("longitude", String(options.longitude));
  if (Number.isFinite(options.radiusMiles))
    params.set("radiusMiles", String(options.radiusMiles));
  if (options.limit) params.set("limit", String(options.limit));
  const query = params.toString();

  return apiRequest(`${STOREFRONT_BASE}/public${query ? `?${query}` : ""}`, {
    method: "GET"
  });
}

export async function discoverPublicProductsAndTrials(
  options: { q?: string; limit?: number; view?: "paged"; cursor?: string } = {}
) {
  const params = new URLSearchParams();
  if (options.q) params.set("q", options.q);
  if (options.limit) params.set("limit", String(options.limit));
  if (options.view === "paged") {
    params.set("view", "paged");
    if (options.cursor) params.set("cursor", options.cursor);
    return apiRequest(`${STOREFRONT_BASE}/public/discover?${params.toString()}`, {
      method: "GET",
      auth: false,
      expectedStatus: 200,
      retries: 0,
      cache: "no-store",
      timeoutMs: 15000,
      notifyTokenBalance: false,
      notifyTransport: false
    });
  }
  const query = params.toString();
  return apiRequest(`${STOREFRONT_BASE}/public/discover${query ? `?${query}` : ""}`, {
    method: "GET"
  });
}
