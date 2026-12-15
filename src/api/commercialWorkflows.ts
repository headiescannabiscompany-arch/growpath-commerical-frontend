import { apiRequest } from "./apiRequest";
import { endpoints } from "./endpoints";
import type { LessonMediaDraft } from "@/features/learning/lessonMedia";

export type ProductLine = {
  id?: string;
  _id?: string;
  name: string;
  category?: string;
  publicSummary?: string;
  description?: string;
  coverImageUrl?: string;
  growInterests?: string[];
  status?: "draft" | "testing" | "active" | "archived";
  createdAt?: string;
  updatedAt?: string;
};

export type CommercialProduct = {
  id?: string;
  _id?: string;
  name?: string;
  category?: string;
  status?: string;
  shortDescription?: string;
  description?: string;
  productLineId?: string;
  linkedProductLineId?: string;
  productLineIds?: string[];
  linkedProductLineIds?: string[];
  growInterests?: string[];
  externalPurchaseUrl?: string;
  stripePriceId?: string;
  purchaseIntentEnabled?: boolean;
  purchaseIntentTarget?: number;
  purchaseIntentSummary?: {
    yes: number;
    maybe: number;
    no: number;
    total: number;
  };
  createdAt?: string;
  updatedAt?: string;
};

export type ProductTrial = {
  id?: string;
  _id?: string;
  trialName: string;
  name?: string;
  purpose?: string;
  productId?: string;
  productLineId?: string;
  batchId?: string;
  growId?: string;
  cropType?: string;
  cultivar?: string;
  plantCount?: number;
  measurements?: Record<string, any>;
  effectivenessSummary?: string;
  harvestQualityNotes?: string;
  commercialCropSummary?: string;
  AIReview?: Record<string, any>;
  aiReview?: Record<string, any>;
  notes?: string;
  photos?: string[];
  photoUrls?: string[];
  imageUrl?: string;
  status?: "planned" | "active" | "complete" | "archived";
  trialType?: "evidence" | "purchase_intent_concept";
  conceptAssetId?: string;
  conceptTitle?: string;
  conceptImageAlt?: string;
  question?: string;
  candidatePrice?: number;
  priceCurrency?: string;
  publicTrial?: boolean;
  ownerApprovedArtwork?: boolean;
  rightsReviewStatus?: "not_required" | "pending" | "approved";
  itemForSale?: false;
  saleEnabled?: false;
  responseCreatesOrder?: false;
  purchaseIntentSummary?: {
    yes: number;
    maybe: number;
    no: number;
    total: number;
  };
  viewerResponse?: "yes" | "maybe" | "no" | null;
  createdAt?: string;
  updatedAt?: string;
};

export type ProductTrialEvidenceRun = {
  id?: string;
  _id?: string;
  name?: string;
  growName?: string;
  purpose?: string;
  cropType?: string;
  cultivar?: string;
  medium?: string;
  plantCount?: number;
  productId?: string;
  productLineId?: string;
  batchId?: string;
  formulaVersion?: string;
  publicShareStatus?: "private" | "evidence_building" | "public_ready";
  measurementPlan?: string;
  harvestQualityNotes?: string;
  commercialCropSummary?: string;
  notes?: string;
  photos?: string[];
  photoUrls?: string[];
  imageUrl?: string;
  status?: "planned" | "active" | "completed" | "archived";
  createdAt?: string;
  updatedAt?: string;
};

export type CommercialGrow = ProductTrialEvidenceRun;

export type SoilNutrientBatch = {
  id?: string;
  _id?: string;
  batchName?: string;
  name?: string;
  batchCode?: string;
  purpose?: string;
  formulaVersion?: string;
  productId?: string;
  productLineId?: string;
  linkedTrialId?: string;
  trialGrowId?: string;
  facilityId?: string;
  linkedToolRunId?: string;
  linkedRecipeId?: string;
  toolRunId?: string;
  batchVolume?: number;
  batchVolumeUnit?: string;
  bagSize?: number;
  bagCount?: number | null;
  usableVolume?: number | null;
  estimatedCost?: number;
  costPerUnit?: number;
  costEstimate?: Record<string, any>;
  guaranteedAnalysisEstimate?: Record<string, any>;
  elementalEstimate?: Record<string, any>;
  releaseTimeline?: Record<string, any>;
  ingredientPullSheet?: Array<Record<string, any>>;
  inventoryReview?: Array<Record<string, any>>;
  warnings?: string[];
  missingInformation?: string[];
  limitations?: string[];
  calculatorInput?: Record<string, any>;
  calculatorOutput?: Record<string, any>;
  releaseTimelineNotes?: string;
  guaranteedAnalysisNotes?: string;
  ingredientSummary?: string;
  mixingInstructions?: string;
  notes?: string;
  status?: "draft" | "planned" | "mixed" | "resting" | "ready" | "used" | "archived";
  createdAt?: string;
  updatedAt?: string;
};

export type CommercialCourseLesson = Record<string, any> & {
  mediaSourceRevision?: string;
  mediaReviewNeeded?: boolean;
};

export type CommercialLessonMediaReview = Pick<
  LessonMediaDraft,
  | "availabilityStatus"
  | "availabilityNote"
  | "creatorRightsConfirmed"
  | "captionsStatus"
  | "transcriptStatus"
  | "textSummary"
  | "allowEmbed"
>;

export type CommercialCourse = {
  id?: string;
  _id?: string;
  title?: string;
  description?: string;
  shortDescription?: string;
  thumbnailUrl?: string;
  bannerUrl?: string;
  category?: string;
  growInterests?: string[];
  skillLevel?: string;
  access?: "free" | "paid" | "followers" | "customers" | "private";
  price?: number;
  stripeProductId?: string;
  stripePriceId?: string;
  linkedProductIds?: string[];
  linkedProductLineIds?: string[];
  linkedTrialIds?: string[];
  linkedGrowIds?: string[];
  linkedLiveIds?: string[];
  linkedFeedCampaignIds?: string[];
  linkedFeedPostIds?: string[];
  linkedVideoUrls?: string[];
  documentUrls?: string[];
  forumThreadId?: string;
  modules?: Array<Record<string, any>>;
  lessons?: CommercialCourseLesson[];
  quizzes?: Array<Record<string, any>>;
  tasks?: Array<Record<string, any>>;
  status?: "draft" | "published" | "archived";
  createdAt?: string;
  updatedAt?: string;
};

export type CommercialLiveEvent = {
  id?: string;
  _id?: string;
  title?: string;
  description?: string;
  thumbnailUrl?: string;
  scheduledStart?: string;
  scheduledEnd?: string;
  timezone?: string;
  allDay?: boolean;
  reminderPreference?: string;
  recurrenceRule?: string;
  twitchChannelName?: string;
  twitchChannelId?: string;
  twitchEmbedUrl?: string;
  eventSubStatus?: string;
  relatedCourseId?: string;
  relatedProductId?: string;
  relatedFeedCampaignId?: string;
  linkedFeedCampaignId?: string;
  relatedFeedPostId?: string;
  forumThreadId?: string;
  growInterests?: string[];
  visibility?: "public" | "followers" | "customers" | "private";
  status?: "draft" | "scheduled" | "live" | "ended" | "replay_available";
  sessionType?: "live" | "premiere";
  sourceVideoId?: string;
  courseId?: string;
  chatEnabled?: boolean;
  chatSlowModeSeconds?: number;
  isPublished?: boolean;
  replayUrl?: string;
  notificationPlan?: string[];
  createdAt?: string;
  updatedAt?: string;
};

function listFromEnvelope(value: any, keys: string[]) {
  if (Array.isArray(value)) return value;
  for (const key of keys) {
    if (Array.isArray(value?.[key])) return value[key];
    if (Array.isArray(value?.data?.[key])) return value.data[key];
  }
  if (Array.isArray(value?.items)) return value.items;
  if (Array.isArray(value?.data?.items)) return value.data.items;
  if (Array.isArray(value?.data)) return value.data;
  return [];
}

export async function fetchProductLines(): Promise<ProductLine[]> {
  const res = await apiRequest(endpoints.commercial.productLines);
  return listFromEnvelope(res, ["productLines", "lines"]);
}

export async function createProductLine(data: Partial<ProductLine>) {
  const res = await apiRequest(endpoints.commercial.productLines, {
    method: "POST",
    body: data
  });
  return res?.productLine ?? res?.line ?? res?.created ?? res;
}

export async function fetchProductLine(id: string): Promise<ProductLine | null> {
  const res = await apiRequest(endpoints.commercial.productLine(id));
  return (
    res?.productLine ?? res?.line ?? res?.data?.productLine ?? res?.data ?? res ?? null
  );
}

export async function updateProductLine(id: string, data: Partial<ProductLine>) {
  const res = await apiRequest(endpoints.commercial.productLine(id), {
    method: "PATCH",
    body: data
  });
  return res?.productLine ?? res?.line ?? res?.updated ?? res;
}

export async function fetchProducts(): Promise<CommercialProduct[]> {
  const res = await apiRequest(endpoints.commercial.products);
  return listFromEnvelope(res, ["products", "items"]);
}

export async function fetchProductTrials(): Promise<ProductTrial[]> {
  const res = await apiRequest(endpoints.commercial.trials);
  return listFromEnvelope(res, ["trials", "productTrials"]);
}

export async function createProductTrial(data: Partial<ProductTrial>) {
  const res = await apiRequest(endpoints.commercial.trials, {
    method: "POST",
    body: data
  });
  return res?.trial ?? res?.productTrial ?? res?.created ?? res;
}

export async function submitPurchaseIntentTrialResponse(
  id: string,
  response: "yes" | "maybe" | "no"
) {
  return apiRequest(`${endpoints.commercial.trial(id)}/purchase-intent`, {
    method: "POST",
    body: { response }
  });
}

export async function fetchProductTrial(id: string): Promise<ProductTrial | null> {
  const res = await apiRequest(endpoints.commercial.trial(id));
  return res?.trial ?? res?.productTrial ?? res?.data?.trial ?? res?.data ?? res ?? null;
}

export async function updateProductTrial(id: string, data: Partial<ProductTrial>) {
  const res = await apiRequest(endpoints.commercial.trial(id), {
    method: "PATCH",
    body: data
  });
  return res?.trial ?? res?.productTrial ?? res?.updated ?? res;
}

export async function saveProductTrialAIReview(
  id: string,
  data: {
    summary?: string;
    evidence?: string[];
    limitations?: string[];
  }
) {
  const res = await apiRequest(`${endpoints.commercial.trial(id)}/ai-review`, {
    method: "POST",
    body: data
  });
  return res?.trial ?? res?.productTrial ?? res?.updated ?? res;
}

export async function fetchProductTrialEvidenceRuns(): Promise<
  ProductTrialEvidenceRun[]
> {
  const res = await apiRequest("/api/commercial/grows");
  return listFromEnvelope(res, ["grows", "commercialGrows"]);
}

export async function fetchProductTrialEvidenceRun(
  id: string
): Promise<ProductTrialEvidenceRun | null> {
  const res = await apiRequest(`/api/commercial/grows/${encodeURIComponent(id)}`);
  return res?.grow ?? res?.commercialGrow ?? res?.data?.grow ?? res?.data ?? res ?? null;
}

export async function createProductTrialEvidenceRun(
  data: Partial<ProductTrialEvidenceRun>
) {
  const res = await apiRequest("/api/commercial/grows", {
    method: "POST",
    body: data
  });
  return res?.grow ?? res?.commercialGrow ?? res?.created ?? res;
}

export async function updateProductTrialEvidenceRun(
  id: string,
  data: Partial<ProductTrialEvidenceRun>
) {
  const res = await apiRequest(`/api/commercial/grows/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: data
  });
  return res?.grow ?? res?.commercialGrow ?? res?.updated ?? res;
}

export const fetchCommercialGrows = fetchProductTrialEvidenceRuns;
export const fetchCommercialGrow = fetchProductTrialEvidenceRun;
export const createCommercialGrow = createProductTrialEvidenceRun;
export const updateCommercialGrow = updateProductTrialEvidenceRun;

export async function fetchSoilNutrientBatches(): Promise<SoilNutrientBatch[]> {
  const res = await apiRequest("/api/commercial/batches");
  return listFromEnvelope(res, ["batches", "soilNutrientBatches"]);
}

export async function createSoilNutrientBatch(data: Partial<SoilNutrientBatch>) {
  const res = await apiRequest("/api/commercial/batches", {
    method: "POST",
    body: data
  });
  return res?.batch ?? res?.soilNutrientBatch ?? res?.created ?? res;
}

export async function fetchSoilNutrientBatch(
  id: string
): Promise<SoilNutrientBatch | null> {
  const res = await apiRequest(`/api/commercial/batches/${encodeURIComponent(id)}`);
  return (
    res?.batch ?? res?.soilNutrientBatch ?? res?.data?.batch ?? res?.data ?? res ?? null
  );
}

export async function updateSoilNutrientBatch(
  id: string,
  data: Partial<SoilNutrientBatch>
) {
  const res = await apiRequest(`/api/commercial/batches/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: data
  });
  return res?.batch ?? res?.soilNutrientBatch ?? res?.updated ?? res;
}

export async function createCommercialTask(data: Record<string, any>) {
  const res = await apiRequest(endpoints.tasksGlobal, {
    method: "POST",
    body: { ...data, workspaceType: "commercial" }
  });
  return res?.task ?? res?.item ?? res;
}

export async function fetchCommercialCourses(): Promise<CommercialCourse[]> {
  const res = await apiRequest("/api/commercial/courses");
  return listFromEnvelope(res, ["courses", "commercialCourses"]);
}

export async function createCommercialCourse(data: Partial<CommercialCourse>) {
  const res = await apiRequest("/api/commercial/courses", {
    method: "POST",
    body: data
  });
  return res?.course ?? res?.commercialCourse ?? res?.created ?? res;
}

export async function fetchCommercialCourse(
  id: string,
  signal?: AbortSignal
): Promise<CommercialCourse | null> {
  const path = `/api/commercial/courses/${encodeURIComponent(id)}`;
  const res = signal ? await apiRequest(path, { signal }) : await apiRequest(path);
  return (
    res?.course ?? res?.commercialCourse ?? res?.data?.course ?? res?.data ?? res ?? null
  );
}

export async function updateCommercialCourse(
  id: string,
  data: Partial<CommercialCourse>
) {
  const res = await apiRequest(`/api/commercial/courses/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: data
  });
  return res?.course ?? res?.commercialCourse ?? res?.updated ?? res;
}

export async function addCommercialCourseLesson(id: string, data: Record<string, any>) {
  const res = await apiRequest(
    `/api/commercial/courses/${encodeURIComponent(id)}/lessons`,
    {
      method: "POST",
      body: data
    }
  );
  return res?.course ?? res?.commercialCourse ?? res?.updated ?? res;
}

export async function updateCommercialCourseLesson(
  id: string,
  lessonId: string,
  data: Record<string, any>
) {
  const res = await apiRequest(
    `/api/commercial/courses/${encodeURIComponent(id)}/lessons/${encodeURIComponent(lessonId)}`,
    {
      method: "PATCH",
      body: data
    }
  );
  return res?.course ?? res?.commercialCourse ?? res?.updated ?? res;
}

export async function saveCommercialLessonMediaReview(
  courseId: string,
  lessonId: string,
  sourceRevision: string,
  review: CommercialLessonMediaReview,
  signal: AbortSignal
): Promise<CommercialCourseLesson> {
  const result = await apiRequest<{
    success: boolean;
    lesson?: CommercialCourseLesson;
  }>(
    `/api/commercial/courses/${encodeURIComponent(courseId)}/lessons/${encodeURIComponent(lessonId)}/media-review`,
    { method: "POST", body: { sourceRevision, review }, retries: 0, signal }
  );
  const lesson = result?.lesson;
  if (
    result?.success !== true ||
    !lesson ||
    String(lesson.id || lesson._id || "") !== lessonId ||
    lesson.mediaSourceRevision !== sourceRevision ||
    typeof lesson.mediaReviewNeeded !== "boolean" ||
    !lesson.mediaSource ||
    typeof lesson.mediaSource !== "object"
  ) {
    throw new Error("GrowPath could not confirm the saved video review.");
  }
  return lesson;
}

export async function deleteCommercialCourseLesson(id: string, lessonId: string) {
  const res = await apiRequest(
    `/api/commercial/courses/${encodeURIComponent(id)}/lessons/${encodeURIComponent(lessonId)}`,
    { method: "DELETE" }
  );
  return res?.course ?? res?.commercialCourse ?? res?.updated ?? res;
}

export async function publishCommercialCourse(id: string) {
  const res = await apiRequest(
    `/api/commercial/courses/${encodeURIComponent(id)}/publish`,
    {
      method: "POST",
      body: {}
    }
  );
  return res?.course ?? res?.commercialCourse ?? res?.updated ?? res;
}

export async function unpublishCommercialCourse(id: string) {
  const res = await apiRequest(
    `/api/commercial/courses/${encodeURIComponent(id)}/unpublish`,
    {
      method: "POST",
      body: {}
    }
  );
  return res?.course ?? res?.commercialCourse ?? res?.updated ?? res;
}

export async function archiveCommercialCourse(id: string) {
  await apiRequest(`/api/commercial/courses/${encodeURIComponent(id)}`, {
    method: "DELETE"
  });
}

export async function fetchCommercialLives(): Promise<CommercialLiveEvent[]> {
  const res = await apiRequest("/api/lives", { params: { mine: true } });
  return listFromEnvelope(res, ["lives", "liveEvents", "commercialLives"]);
}

export async function createCommercialLive(data: Partial<CommercialLiveEvent>) {
  const res = await apiRequest("/api/lives", {
    method: "POST",
    body: data
  });
  return (
    res?.session ??
    res?.live ??
    res?.liveEvent ??
    res?.commercialLive ??
    res?.created ??
    res
  );
}

export async function publishCommercialLive(id: string, goLiveNow = false) {
  const res = await apiRequest(`/api/lives/${encodeURIComponent(id)}/publish`, {
    method: "POST",
    body: { goLiveNow }
  });
  return res?.session ?? res?.live ?? res?.updated ?? res;
}

export async function updateCommercialLive(
  id: string,
  data: Partial<CommercialLiveEvent>
) {
  const res = await apiRequest(`/api/lives/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: data
  });
  return res?.live ?? res?.liveEvent ?? res?.commercialLive ?? res?.updated ?? res;
}
