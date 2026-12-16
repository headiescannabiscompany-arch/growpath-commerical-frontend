import { ApiError } from "@/api/apiRequest";
import {
  adminVaultRequest as apiRequest,
  getAdminStepUpExpiry
} from "@/api/adminPasskeys";
import apiRoutes from "./routes.js";

const BASE = "/api/admin/evidence-vault";

export type EvidenceVaultCapabilities = {
  configured: boolean;
  capabilities: {
    accountRemovalOwner: boolean;
    evidenceAccess: boolean;
    evidenceApproval: boolean;
    severeHarmReview: boolean;
  };
};

export const LEGAL_EVIDENCE_ARCHIVE_SCOPES = [
  "account.identity",
  "account.profile",
  "account.subscription",
  "account.security",
  "grow.lifecycle",
  "ai.activity",
  "communications.activity",
  "community.activity",
  "commerce.activity",
  "courses.activity",
  "payments.activity",
  "moderation.safety",
  "media.activity",
  "businessdesk.commercial",
  "businessdesk.facility_activity",
  "account.operations",
  "facility.membership",
  "grow.commercial_tools",
  "facility.operations",
  "creator.profile"
] as const;

export type LegalEvidenceArchiveScope = (typeof LEGAL_EVIDENCE_ARCHIVE_SCOPES)[number];

export type EvidenceVerificationRecord = {
  verified?: boolean;
  method?: string;
  reference?: string;
};

export type EvidenceJurisdictionReview = {
  reviewed?: boolean;
  determination?: string;
  reference?: string;
};

export type AdminEvidenceRequestView = {
  _id: string;
  requestType: string;
  status: string;
  preservationHold: boolean;
  legacyReviewAllowed?: boolean;
  canCloseCasePreservation?: boolean;
  targetBound: boolean;
  restricted: boolean;
  detailsAvailable: boolean;
  requesterName: string;
  requesterOrganization?: string;
  requesterEmail?: string;
  authorityDescription?: string;
  jurisdiction?: string;
  targetUserId?: string | null;
  scope: string;
  dateFrom?: string | null;
  dateTo?: string | null;
  preservationAuthority?: string;
  preservationStartedAt?: string | null;
  preservationExpiresAt?: string | null;
  preservationRenewalCount?: number;
  requesterIdentityVerification?: EvidenceVerificationRecord | null;
  requesterAuthorityVerification?: EvidenceVerificationRecord | null;
  jurisdictionReview?: EvidenceJurisdictionReview | null;
  minimumNecessaryScope?: string;
  userNoticeStatus?: string;
  approvedArchiveScopes?: string[];
  approvedArchiveExport?: boolean;
  legalReview?: Record<string, unknown> | null;
  approvedAt?: string | null;
  approvedBy?: string | null;
  evidenceItems?: Array<{
    _id?: string;
    sourceType: string;
    sourceId: string;
    description?: string;
    sha256?: string;
    preservedAt?: string | null;
    preservedBy?: string | { _id?: string; email?: string } | null;
  }>;
  createdBy?: string | { _id?: string; email?: string } | null;
  reviewedBy?: string | { _id?: string; email?: string } | null;
  createdAt?: string;
  updatedAt?: string;
  closedAt?: string | null;
};

export type LegalEvidenceApprovalProposal = {
  targetUserId: string;
  scopes: LegalEvidenceArchiveScope[];
  reason: string;
  allowArchiveExport?: true;
  legalReview: {
    decision: "approve";
    approverName: string;
    approverEmail: string;
    approverRole: string;
    reference: string;
  };
};

export type LegalEvidenceApprovalReview = {
  evidenceRequestId: string;
  targetUserId: string;
  scopes: LegalEvidenceArchiveScope[];
  allowArchiveExport?: boolean;
  reviewToken: string;
  reviewExpiresAt: string;
  nextConfirmation: string;
  externalTransmissionPerformed: false;
};

export type LegalEvidenceApprovalReceipt = {
  evidenceRequestId: string;
  targetUserId: string;
  status: "approved";
  approvedArchiveScopes: LegalEvidenceArchiveScope[];
  approvedArchiveExport?: boolean;
  approvedAt: string;
  approvedBy: string;
  externalTransmissionPerformed: false;
};

function record(value: unknown): Record<string, any> {
  return value && typeof value === "object" ? (value as Record<string, any>) : {};
}

function text(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function referenceId(value: unknown) {
  const source = record(value);
  return text(typeof value === "string" ? value : source._id || source.id) || null;
}

export function normalizeAdminEvidenceRequest(value: unknown): AdminEvidenceRequestView {
  const source = record(value);
  const requester = record(source.requester);
  const preservation = record(source.preservation);
  const detailsAvailable =
    Object.prototype.hasOwnProperty.call(source, "requester") ||
    [
      "requesterName",
      "requesterEmail",
      "authorityDescription",
      "jurisdiction",
      "targetUserId",
      "scope"
    ].some((field) => Object.prototype.hasOwnProperty.call(source, field));
  const targetUserId = referenceId(source.targetUserId);
  return {
    _id: text(source.id || source._id),
    requestType: text(source.requestType) || "restricted_request",
    status: text(source.status) || "unknown",
    preservationHold: source.preservationHold === true,
    ...(typeof source.legacyReviewAllowed === "boolean"
      ? { legacyReviewAllowed: source.legacyReviewAllowed }
      : {}),
    ...(source.canCloseCasePreservation === true
      ? { canCloseCasePreservation: true }
      : {}),
    targetBound: source.targetBound === true || Boolean(targetUserId),
    restricted: source.restricted !== false,
    detailsAvailable,
    requesterName: text(requester.name || source.requesterName),
    requesterOrganization: text(requester.organization || source.requesterOrganization),
    requesterEmail: text(requester.email || source.requesterEmail).toLowerCase(),
    authorityDescription: text(source.authorityDescription),
    jurisdiction: text(source.jurisdiction),
    targetUserId,
    scope: text(source.scope),
    dateFrom: source.dateFrom || null,
    dateTo: source.dateTo || null,
    preservationAuthority: text(preservation.authority || source.preservationAuthority),
    preservationStartedAt: preservation.startedAt || source.preservationStartedAt || null,
    preservationExpiresAt: preservation.expiresAt || source.preservationExpiresAt || null,
    preservationRenewalCount: Math.max(
      Number(preservation.renewalCount ?? source.preservationRenewalCount) || 0,
      0
    ),
    requesterIdentityVerification: source.requesterIdentityVerification || null,
    requesterAuthorityVerification: source.requesterAuthorityVerification || null,
    jurisdictionReview: source.jurisdictionReview || null,
    minimumNecessaryScope: text(source.minimumNecessaryScope),
    userNoticeStatus: text(source.userNoticeStatus),
    approvedArchiveScopes: Array.isArray(source.approvedArchiveScopes)
      ? source.approvedArchiveScopes.map(text).filter(Boolean)
      : [],
    ...(typeof source.approvedArchiveExport === "boolean"
      ? { approvedArchiveExport: source.approvedArchiveExport }
      : {}),
    legalReview: source.legalReview || null,
    approvedAt: source.approvedAt || null,
    approvedBy: referenceId(source.approvedBy),
    evidenceItems: Array.isArray(source.evidenceItems) ? source.evidenceItems : [],
    createdBy: source.createdBy || null,
    reviewedBy: source.reviewedBy || null,
    createdAt: source.createdAt || undefined,
    updatedAt: source.updatedAt || undefined,
    closedAt: source.closedAt || null
  };
}

export function normalizeAdminEvidenceRequests(values: unknown) {
  return Array.isArray(values)
    ? values.map(normalizeAdminEvidenceRequest).filter((item) => Boolean(item._id))
    : [];
}

export async function listAdminEvidenceRequests() {
  const response = await apiRequest<{ ok: true; requests: unknown[] }>(
    "/api/admin/evidence-requests",
    { cache: "no-store" }
  );
  if (response?.ok !== true || !Array.isArray(response.requests)) {
    throw new Error("GrowPath returned an invalid evidence-request list.");
  }
  return normalizeAdminEvidenceRequests(response.requests);
}

export type AccountRemovalCategory =
  | "test_cleanup"
  | "user_request"
  | "policy_enforcement"
  | "security_fraud"
  | "legal_process"
  | "other";

export type AccountRemovalInput = {
  expectedEmail: string;
  removalCategory: AccountRemovalCategory;
  reason: string;
  caseReference: string;
};

export type AccountRemovalReview = {
  allowed: boolean;
  target: { id: string; email: string };
  blockers: string[];
  advisories: {
    facilityOwnership: number;
    courseOwnership: number;
    storefrontOwnership: number;
  };
  stripe: {
    verified: boolean;
    customerCount: number;
    subscriptionCount: number;
    unsettledInvoiceCount: number;
  };
  billingEffect: {
    automaticCancellationPerformed: false;
    automaticRefundPerformed: false;
    requiredAction: string;
  };
  retentionDays: number;
  nextConfirmation: string;
  reviewToken?: string;
  reviewExpiresAt?: string;
};

export type AccountQuarantineReceipt = {
  archiveId: string;
  targetUserId: string;
  quarantineStatus: "quarantined";
  quarantinedAt: string;
  purgeAfter: string;
  reversible: true;
};

export type RemovedAccountSummary = {
  archiveId: string;
  anonymousAccountLabel: string;
  status: string;
  removalStatus: string;
  quarantineStatus: string;
  archivedAt: string | null;
  quarantinedAt: string | null;
  restoredAt: string | null;
  purgeAfter: string | null;
  legalHold: boolean;
  legalHoldAuthority: string;
  legalHoldExpiresAt: string | null;
  purgedAt: string | null;
  operationalIssue: boolean;
};

export type RestoreReview = {
  target: { id: string; email: string };
  archiveId: string;
  nextConfirmation: string;
  reviewToken: string;
  reviewExpiresAt: string;
};

export type RestrictedCaseSummary = {
  id: string;
  restricted: true;
  status: string;
  severity: string;
  assigned: boolean;
  createdAt: string;
  updatedAt: string;
  resolvedAt: string | null;
};

export type RestrictedCaseRecord = {
  id: string;
  caseId: string;
  recordType: "case_note" | "manual_external_report";
  actorUserId: string;
  agencyCategory: string;
  submittedAt: string | null;
  createdAt: string;
  data: {
    note?: string;
    agencyReference?: string;
    reportReference?: string;
    summary?: string;
  };
};

export type RestrictedPreservationTarget = { targetType: string; targetId: string };

export type RestrictedPreservationInput = RestrictedPreservationTarget & {
  requesterName: string;
  requesterEmail: string;
  authorityDescription: string;
  scope: string;
};

export type RestrictedPreservationReceipt = {
  caseId: string;
  evidenceRequestId: string;
  preservationHold: boolean;
  status: string;
  createdAt: string;
  replayed: boolean;
  externalTransmissionPerformed: false;
};

const RESTRICTED_CASE_ID = /^[a-f0-9]{24}$/i;
const RESTRICTED_TARGET_TYPES = new Set([
  "post",
  "forumPost",
  "comment",
  "course",
  "commercialPost",
  "feedItem",
  "storefrontProduct",
  "video",
  "videoComment",
  "liveSession",
  "liveChatMessage",
  "growTimelinePublicCopy",
  "user"
]);
const PRESERVATION_STATUSES = new Set([
  "received",
  "identity_review",
  "legal_review",
  "preserved",
  "approved",
  "rejected",
  "disclosed",
  "closed"
]);

function requireRestrictedPreservationProof(caseId: string) {
  if (typeof caseId !== "string" || !RESTRICTED_CASE_ID.test(caseId)) {
    throw new Error("Select a valid restricted case.");
  }
  if (!(Date.parse(getAdminStepUpExpiry() || "") > Date.now())) {
    throw new Error(
      "Verify your passkey in Admin security before this restricted action."
    );
  }
}

export async function submitSyntheticRestrictedReport(
  userId: string,
  caseReference: string
) {
  if (!RESTRICTED_CASE_ID.test(userId) || !caseReference.trim()) {
    throw new Error("Select a reviewed QA account and enter its test reference.");
  }
  if (!(Date.parse(getAdminStepUpExpiry() || "") > Date.now())) {
    throw new Error("Verify your passkey in Admin security before creating a test case.");
  }

  const category = "repeated_hard_drug_sales";
  const receipt = await apiRequest<{
    _id?: string;
    restricted?: boolean;
    contentType?: string;
    category?: string;
    status?: string;
  }>(apiRoutes.REPORTS.SUBMIT, {
    method: "POST",
    auth: true,
    body: {
      contentType: "user",
      contentId: userId,
      category,
      reason: `SYNTHETIC INTERNAL QA ${caseReference}. Restricted routing test for a designated QA account. No actual allegation, media, emergency, or outside report.`
    }
  });
  if (
    receipt?.restricted !== true ||
    receipt.contentType !== "user" ||
    receipt.category !== category ||
    receipt.status !== "open" ||
    typeof receipt._id !== "string" ||
    !RESTRICTED_CASE_ID.test(receipt._id)
  ) {
    throw new Error("GrowPathAI returned an unexpected report receipt.");
  }
  return receipt._id;
}

export async function getEvidenceVaultCapabilities() {
  const response = await apiRequest<{ ok: true } & EvidenceVaultCapabilities>(
    `${BASE}/capabilities`,
    { cache: "no-store" }
  );
  if (response?.ok !== true || !response.capabilities) {
    throw new Error("GrowPath returned an invalid evidence-vault capability receipt.");
  }
  return { configured: response.configured, capabilities: response.capabilities };
}

export async function reviewAccountRemoval(userId: string, input: AccountRemovalInput) {
  let response: { ok: boolean; review: AccountRemovalReview };
  try {
    response = await apiRequest<{ ok: boolean; review: AccountRemovalReview }>(
      `${BASE}/users/${encodeURIComponent(userId)}/removal-review`,
      { method: "POST", body: input, cache: "no-store" }
    );
  } catch (error) {
    // A completed review can intentionally return 409 with named safety blockers.
    // Preserve that reviewed result; all other failures remain failures.
    if (
      error instanceof ApiError &&
      error.status === 409 &&
      error.data?.review &&
      Array.isArray(error.data.review.blockers)
    ) {
      response = error.data as { ok: boolean; review: AccountRemovalReview };
    } else {
      throw error;
    }
  }
  if (!response?.review) {
    throw new Error("GrowPath returned an invalid account-removal review.");
  }
  return response.review;
}

export async function quarantineAccount(
  userId: string,
  input: AccountRemovalInput & { reviewToken: string; confirmation: string }
) {
  const response = await apiRequest<{ ok: true; quarantine: AccountQuarantineReceipt }>(
    `${BASE}/users/${encodeURIComponent(userId)}/quarantine`,
    { method: "POST", body: input, cache: "no-store" }
  );
  if (response?.ok !== true || response.quarantine?.quarantineStatus !== "quarantined") {
    throw new Error("GrowPath returned an invalid quarantine receipt.");
  }
  return response.quarantine;
}

export async function listRemovedAccounts(cursor?: string) {
  const response = await apiRequest<{
    ok: true;
    accounts: RemovedAccountSummary[];
    nextCursor: string | null;
  }>(`${BASE}/removed-accounts`, {
    params: { limit: 10, ...(cursor ? { cursor } : {}) },
    cache: "no-store"
  });
  if (response?.ok !== true || !Array.isArray(response.accounts)) {
    throw new Error("GrowPath returned an invalid removed-account list.");
  }
  return { accounts: response.accounts, nextCursor: response.nextCursor || null };
}

export type ArchiveAuditVerification = {
  valid: boolean;
  eventCount: number;
  brokenSequence?: number;
};

export async function verifyArchiveAudit(
  archiveId: string,
  kind: "access" | "retention"
): Promise<ArchiveAuditVerification> {
  if (!/^[a-f0-9]{24}$/.test(archiveId) || !["access", "retention"].includes(kind)) {
    throw new Error("Invalid archive audit selection.");
  }
  const response = await apiRequest<{
    ok: boolean;
    verification: ArchiveAuditVerification;
  }>(`${BASE}/audit/${encodeURIComponent(`evidence-${kind}:${archiveId}`)}/verify`, {
    cache: "no-store"
  });
  const receipt = response?.verification;
  if (
    !receipt ||
    typeof receipt.valid !== "boolean" ||
    response.ok !== receipt.valid ||
    !Number.isSafeInteger(receipt.eventCount) ||
    receipt.eventCount < 0 ||
    (!receipt.valid &&
      (!Number.isSafeInteger(receipt.brokenSequence) ||
        receipt.brokenSequence! < 1 ||
        receipt.brokenSequence! > receipt.eventCount))
  )
    throw new Error("GrowPath returned an invalid audit verification.");
  return {
    valid: receipt.valid,
    eventCount: receipt.eventCount,
    ...(!receipt.valid ? { brokenSequence: receipt.brokenSequence } : {})
  };
}

export async function reviewAccountRestore(archiveId: string) {
  const response = await apiRequest<{ ok: true; review: RestoreReview }>(
    `${BASE}/removed-accounts/${encodeURIComponent(archiveId)}/restore-review`,
    { method: "POST", body: {}, cache: "no-store" }
  );
  if (response?.ok !== true || !response.review?.reviewToken) {
    throw new Error("GrowPath returned an invalid restore review.");
  }
  return response.review;
}

export async function restoreQuarantinedAccount(
  archiveId: string,
  input: { reviewToken: string; confirmation: string }
) {
  const response = await apiRequest<{
    ok: true;
    restore: { archiveId: string; targetUserId: string; quarantineStatus: "restored" };
  }>(`${BASE}/removed-accounts/${encodeURIComponent(archiveId)}/restore`, {
    method: "POST",
    body: input,
    cache: "no-store"
  });
  if (response?.ok !== true || response.restore?.quarantineStatus !== "restored") {
    throw new Error("GrowPath returned an invalid restore receipt.");
  }
  return response.restore;
}

export async function listRestrictedCases() {
  const response = await apiRequest<{ ok: true; cases: RestrictedCaseSummary[] }>(
    `${BASE}/restricted-cases`,
    { cache: "no-store" }
  );
  if (response?.ok !== true || !Array.isArray(response.cases)) {
    throw new Error("GrowPath returned an invalid restricted-case list.");
  }
  return response.cases;
}

export async function loadRestrictedPreservationTargets(
  caseId: string
): Promise<RestrictedPreservationTarget[]> {
  requireRestrictedPreservationProof(caseId);
  const response = record(
    await apiRequest<unknown>(`${BASE}/restricted-cases/${encodeURIComponent(caseId)}`, {
      cache: "no-store"
    })
  );
  const review = record(response.case);
  const evidence = record(review.evidence);
  const handling = record(evidence.handling);
  if (
    response.ok !== true ||
    review._id !== caseId ||
    review.restricted !== true ||
    review.caseKind !== "restricted_severe_harm" ||
    handling.minimumNecessary !== true ||
    handling.snapshotMode !== "metadata_only" ||
    handling.rawMediaIncluded !== false ||
    handling.storageLocationsIncluded !== false ||
    handling.objectKeysIncluded !== false ||
    handling.secretsIncluded !== false ||
    !Array.isArray(evidence.targetHistory)
  ) {
    throw new Error("GrowPath returned an invalid restricted-case review.");
  }

  const subjectId = text(review.subjectUserId);
  if (!RESTRICTED_CASE_ID.test(subjectId)) return [];

  const targets = new Map<string, RestrictedPreservationTarget>();
  for (const value of evidence.targetHistory) {
    const target = record(value);
    if (
      target.subjectUserId !== subjectId ||
      typeof target.targetType !== "string" ||
      !RESTRICTED_TARGET_TYPES.has(target.targetType) ||
      typeof target.targetId !== "string" ||
      !RESTRICTED_CASE_ID.test(target.targetId)
    ) {
      continue;
    }
    const { targetType, targetId } = target;
    targets.set(`${targetType}:${targetId}`, { targetType, targetId });
  }
  return Array.from(targets.values());
}

export async function recordRestrictedPreservation(
  caseId: string,
  input: RestrictedPreservationInput
): Promise<RestrictedPreservationReceipt> {
  requireRestrictedPreservationProof(caseId);
  const { targetType, targetId } = input;
  if (
    !RESTRICTED_TARGET_TYPES.has(targetType) ||
    typeof targetId !== "string" ||
    !RESTRICTED_CASE_ID.test(targetId)
  ) {
    throw new Error("Select a retained target for this restricted case.");
  }

  const requesterName = text(input.requesterName);
  const requesterEmail = text(input.requesterEmail).toLowerCase();
  const authorityDescription = text(input.authorityDescription);
  const scope = text(input.scope);
  if (
    !requesterName ||
    requesterName.length > 300 ||
    !requesterEmail ||
    requesterEmail.length > 500 ||
    !authorityDescription ||
    authorityDescription.length > 5000 ||
    !scope ||
    scope.length > 4000
  ) {
    throw new Error(
      "Enter the requester, authority and scope in the allowed field lengths."
    );
  }

  const response = record(
    await apiRequest<unknown>(
      `/api/admin/moderation-cases/${encodeURIComponent(caseId)}/preserve-restricted-target`,
      {
        method: "POST",
        cache: "no-store",
        body: {
          requestType: "preservation",
          targetType,
          targetId,
          requesterName,
          requesterEmail,
          authorityDescription,
          scope
        }
      }
    )
  );
  const receipt = record(response.receipt);
  const { evidenceRequestId, preservationHold, status, createdAt, replayed } = receipt;
  if (
    response.ok !== true ||
    receipt.caseId !== caseId ||
    typeof evidenceRequestId !== "string" ||
    !RESTRICTED_CASE_ID.test(evidenceRequestId) ||
    typeof preservationHold !== "boolean" ||
    typeof status !== "string" ||
    !PRESERVATION_STATUSES.has(status) ||
    typeof createdAt !== "string" ||
    !Number.isFinite(Date.parse(createdAt)) ||
    typeof replayed !== "boolean" ||
    receipt.externalTransmissionPerformed !== false
  ) {
    throw new Error("GrowPath returned an invalid restricted preservation receipt.");
  }

  return {
    caseId,
    evidenceRequestId,
    preservationHold,
    status,
    createdAt,
    replayed,
    externalTransmissionPerformed: false
  };
}

export async function listRestrictedCaseRecords(caseId: string) {
  const response = await apiRequest<{ ok: true; records: RestrictedCaseRecord[] }>(
    `${BASE}/restricted-cases/${encodeURIComponent(caseId)}/records`,
    { cache: "no-store" }
  );
  if (response?.ok !== true || !Array.isArray(response.records)) {
    throw new Error("GrowPath returned an invalid restricted-case record list.");
  }
  return response.records;
}

export async function addRestrictedCaseNote(
  caseId: string,
  input: { note: string; confirmation: string }
) {
  const response = await apiRequest<{ ok: true; record: { id: string } }>(
    `${BASE}/restricted-cases/${encodeURIComponent(caseId)}/records`,
    {
      method: "POST",
      body: { recordType: "case_note", ...input },
      cache: "no-store"
    }
  );
  if (response?.ok !== true || !response.record?.id) {
    throw new Error("GrowPath returned an invalid restricted-note receipt.");
  }
  return response.record;
}

export async function recordRestrictedExternalReport(
  caseId: string,
  input: {
    agencyCategory: "local" | "state" | "federal" | "ncmec" | "other";
    agencyReference: string;
    reportReference: string;
    submittedAt: string;
    summary: string;
    confirmation: string;
  }
) {
  const response = await apiRequest<{
    ok: true;
    record: { id: string; externalTransmissionPerformed: false };
  }>(`${BASE}/restricted-cases/${encodeURIComponent(caseId)}/records`, {
    method: "POST",
    body: { recordType: "manual_external_report", ...input },
    cache: "no-store"
  });
  if (
    response?.ok !== true ||
    !response.record?.id ||
    response.record.externalTransmissionPerformed !== false
  ) {
    throw new Error("GrowPath returned an invalid external-report record receipt.");
  }
  return response.record;
}

export async function updateLegalEvidenceRequestReview(
  evidenceRequestId: string,
  input:
    | {
        requesterIdentityVerification: {
          verified: true;
          method: string;
          reference: string;
        };
        requesterAuthorityVerification: {
          verified: true;
          method: string;
          reference: string;
        };
        reason: string;
      }
    | {
        jurisdiction: string;
        jurisdictionReview: {
          reviewed: true;
          determination: string;
          reference: string;
        };
        minimumNecessaryScope: string;
        userNoticeStatus: "permitted" | "delayed" | "prohibited" | "sent";
        reason: string;
      }
) {
  const response = await apiRequest<{ ok: true; request: unknown }>(
    `/api/admin/evidence-requests/${encodeURIComponent(evidenceRequestId)}`,
    { method: "PATCH", body: input, cache: "no-store" }
  );
  if (response?.ok !== true || !response.request) {
    throw new Error("GrowPath returned an invalid evidence-review receipt.");
  }
  return normalizeAdminEvidenceRequest(response.request);
}

function requireArchiveExportApprovalProof(input: LegalEvidenceApprovalProposal) {
  if (
    input.allowArchiveExport === true &&
    !(Date.parse(getAdminStepUpExpiry() || "") > Date.now())
  ) {
    throw new Error("Verify your passkey before allowing a legal JSON export.");
  }
}

function matchesArchiveExportApproval(requested: true | undefined, returned: unknown) {
  return requested === true
    ? returned === true
    : returned === undefined || returned === false;
}

export async function reviewLegalEvidenceApproval(
  evidenceRequestId: string,
  input: LegalEvidenceApprovalProposal
) {
  requireArchiveExportApprovalProof(input);
  const response = await apiRequest<{ ok: true; review: LegalEvidenceApprovalReview }>(
    `${BASE}/evidence-requests/${encodeURIComponent(evidenceRequestId)}/approval-review`,
    { method: "POST", body: input, cache: "no-store" }
  );
  if (
    response?.ok !== true ||
    !response.review?.reviewToken ||
    response.review.evidenceRequestId !== evidenceRequestId ||
    response.review.targetUserId !== input.targetUserId ||
    response.review.nextConfirmation !==
      `APPROVE EVIDENCE REQUEST ${evidenceRequestId} FOR ${input.targetUserId}` ||
    !Array.isArray(response.review.scopes) ||
    response.review.scopes.length !== input.scopes.length ||
    response.review.scopes.some((scope, index) => scope !== input.scopes[index]) ||
    !matchesArchiveExportApproval(
      input.allowArchiveExport,
      response.review.allowArchiveExport
    ) ||
    Number.isNaN(new Date(response.review.reviewExpiresAt).getTime()) ||
    new Date(response.review.reviewExpiresAt).getTime() <= Date.now() ||
    response.review.externalTransmissionPerformed !== false
  ) {
    throw new Error("GrowPath returned an invalid legal-approval review.");
  }
  return response.review;
}

export async function approveLegalEvidenceRequest(
  evidenceRequestId: string,
  input: LegalEvidenceApprovalProposal & {
    reviewToken: string;
    confirmation: string;
  }
) {
  requireArchiveExportApprovalProof(input);
  const response = await apiRequest<{
    ok: true;
    approval: LegalEvidenceApprovalReceipt;
  }>(`${BASE}/evidence-requests/${encodeURIComponent(evidenceRequestId)}/approval`, {
    method: "POST",
    body: input,
    cache: "no-store"
  });
  if (
    response?.ok !== true ||
    response.approval?.status !== "approved" ||
    response.approval.evidenceRequestId !== evidenceRequestId ||
    response.approval.targetUserId !== input.targetUserId ||
    !Array.isArray(response.approval.approvedArchiveScopes) ||
    response.approval.approvedArchiveScopes.length !== input.scopes.length ||
    response.approval.approvedArchiveScopes.some(
      (scope, index) => scope !== input.scopes[index]
    ) ||
    !matchesArchiveExportApproval(
      input.allowArchiveExport,
      response.approval.approvedArchiveExport
    ) ||
    response.approval.externalTransmissionPerformed !== false
  ) {
    throw new Error("GrowPath returned an invalid legal-approval receipt.");
  }
  return response.approval;
}
