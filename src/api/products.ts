import { apiRequest } from "./apiRequest";

const PRODUCTS_BASE = "/api/commercial/products";

export type Product = {
  id: string;
  name: string;
  price?: number;
  priceCents?: number;
  sku?: string;
  description?: string;
  imageUrl?: string;
  unitSize?: string;
  category?: string;
  shortDescription?: string;
  fullDescription?: string;
  npk?: string;
  labelNpk?: string;
  guaranteedAnalysis?: string;
  ingredients?: string[];
  directions?: string;
  applicationRate?: string;
  warnings?: string[];
  documentUrls?: string[];
  batchLot?: string;
  productLineId?: string;
  linkedProductLineId?: string;
  linkedRecipeId?: string | null;
  linkedToolRunId?: string | null;
  specs?: Record<string, any>;
  growInterests?: string[];
  inventoryCount?: number | null;
  purchaseIntentEnabled?: boolean;
  purchaseIntentTarget?: number;
  purchaseIntentSummary?: {
    yes: number;
    maybe: number;
    no: number;
    total: number;
  };
  inventoryItemId?: string | null;
  inventoryItem?: {
    id?: string;
    _id?: string;
    name?: string;
    sku?: string;
    quantity?: number;
    qty?: number;
    unit?: string;
    status?: string;
  } | null;
  currency?: string;
  externalPurchaseUrl?: string;
  stripeProductId?: string;
  stripePriceId?: string;
  regulatedCannabis?: boolean;
  isCannabis?: boolean;
  productType?: string;
  status?: "draft" | "published";
  createdAt?: string;
  updatedAt?: string;
};

export async function fetchProducts(): Promise<Product[]> {
  const res = await apiRequest(PRODUCTS_BASE);
  if (Array.isArray(res)) return res;
  if (Array.isArray(res?.products)) return res.products;
  if (Array.isArray(res?.items)) return res.items;
  if (Array.isArray(res?.data)) return res.data;
  if (Array.isArray(res?.data?.products)) return res.data.products;
  if (Array.isArray(res?.data?.items)) return res.data.items;
  return [];
}

export async function fetchProduct(productId: string): Promise<Product | null> {
  const res = await apiRequest(`${PRODUCTS_BASE}/${encodeURIComponent(productId)}`);
  return res?.product ?? res?.data?.product ?? res?.data ?? res ?? null;
}

export async function createProduct(data: Partial<Product>) {
  return apiRequest(PRODUCTS_BASE, { method: "POST", body: data });
}

export async function updateProduct(productId: string, data: Partial<Product>) {
  return apiRequest(`${PRODUCTS_BASE}/${encodeURIComponent(productId)}`, {
    method: "PATCH",
    body: data
  });
}

export async function enableProductPurchaseIntent(productIds: string[], target = 25) {
  return apiRequest(`${PRODUCTS_BASE}/purchase-intent/bulk-enable`, {
    method: "POST",
    body: { productIds, target }
  });
}

export async function submitProductPurchaseIntent(
  productId: string,
  response: "yes" | "maybe" | "no"
) {
  return apiRequest(`${PRODUCTS_BASE}/${encodeURIComponent(productId)}/purchase-intent`, {
    method: "POST",
    body: { response }
  });
}

export async function deleteProduct(productId: string) {
  return apiRequest(`${PRODUCTS_BASE}/${encodeURIComponent(productId)}`, {
    method: "DELETE"
  });
}

export async function fetchProductEffectiveness(productId: string) {
  return apiRequest(`${PRODUCTS_BASE}/${encodeURIComponent(productId)}/effectiveness`);
}

function currentOrigin() {
  const location = (globalThis as any)?.window?.location;
  return typeof location?.origin === "string" ? location.origin : "";
}

function checkoutReturnUrl(
  origin: string,
  returnPath: string,
  status: string,
  productId: string
) {
  const path = returnPath.startsWith("/") ? returnPath : `/${returnPath}`;
  const separator = path.includes("?") ? "&" : "?";
  return `${origin}${path}${separator}checkout=${status}&product=${encodeURIComponent(
    productId
  )}`;
}

export async function checkoutProduct(
  productId: string,
  options?: { returnPath?: string }
) {
  const origin = currentOrigin();
  const returnPath = options?.returnPath || "/store";
  return apiRequest(`${PRODUCTS_BASE}/${encodeURIComponent(productId)}/checkout`, {
    method: "POST",
    body: origin
      ? {
          successUrl: checkoutReturnUrl(origin, returnPath, "success", productId),
          cancelUrl: checkoutReturnUrl(origin, returnPath, "canceled", productId)
        }
      : {}
  });
}

export type StorefrontPurchaseStatus = {
  productId: string;
  recordId: string | null;
  amountCents: number;
  currency: string;
  paymentStatus: string;
  checkoutStatus: string;
  fulfillmentStatus: string | null;
  refundStatus: string;
  refundLifecycleStatus: string;
  refundRequestStatus: string;
  refundedAmountCents: number;
  disputeStatus: string;
  providerDisputeStatus: string;
  disputeReportStatus: string;
  connectRecoveryStatus: string;
  inventoryStatus: string | null;
  accountingStatus: string | null;
};

export async function getProductPurchaseStatus(
  productId: string
): Promise<StorefrontPurchaseStatus> {
  return apiRequest(`${PRODUCTS_BASE}/${encodeURIComponent(productId)}/purchase-status`, {
    method: "GET"
  });
}

export async function getLatestProductCheckoutStatus(productId: string): Promise<{
  view: "latest_checkout";
  productId: string;
  paymentStatus: string;
  fulfillmentStatus: string | null;
}> {
  return apiRequest(
    `${PRODUCTS_BASE}/${encodeURIComponent(productId)}/purchase-status?view=latest_checkout`,
    { method: "GET" }
  );
}

export type BuyerStorefrontPaymentReviewInput = {
  recordId: string;
  expectedRefundedAmountCents: number;
  reason: string;
};

export async function requestProductRefund(
  productId: string,
  input: BuyerStorefrontPaymentReviewInput
) {
  return apiRequest(`${PRODUCTS_BASE}/${encodeURIComponent(productId)}/refund-request`, {
    method: "POST",
    body: input
  });
}

export async function reportProductPaymentIssue(
  productId: string,
  input: BuyerStorefrontPaymentReviewInput
) {
  return apiRequest(`${PRODUCTS_BASE}/${encodeURIComponent(productId)}/dispute-report`, {
    method: "POST",
    body: input
  });
}
