import { parseClaimReturnPath } from "@/utils/claimReturnPath";
import { COMPLIMENTARY_CLAIM_PATH } from "@/utils/complimentaryClaimTokenStore";
import { courseGiftReturnPath } from "./courseGiftPaths";

export const GIFT_CHECKOUT_SUCCESS_PATH = "/account/gift-checkout/success";
export const GIFT_CHECKOUT_CANCEL_PATH = "/account/gift-checkout/cancel";
export const GIFT_CHECKOUT_RECOVERY_PATH = "/account/gift-checkout/recover";
export const OFFERS_GIFT_RETURN_PATH = "/offers?gift=1";
export const CREATOR_PROFILE_EDITOR_PATH = "/home/personal/more/links";

const MAX_RETURN_LENGTH = 1024;
const SESSION_ID_PATTERN = /^cs_[A-Za-z0-9_]{3,252}$/;
const CHECKOUT_ATTEMPT_ID_PATTERN = /^[A-Za-z0-9_-]{20,128}$/;
const LIVE_SESSION_ID_PATTERN = /^[a-f0-9]{24}$/;

type ReturnParams = Record<string, string | string[] | undefined>;

function exactString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function exactParamKeys(params: ReturnParams): string[] {
  return Object.entries(params)
    .filter(([, value]) => value !== undefined)
    .map(([key]) => key);
}

function containsControlCharacter(value: string): boolean {
  return Array.from(value).some((character) => {
    const code = character.charCodeAt(0);
    return code <= 0x1f || code === 0x7f;
  });
}

export function normalizeGiftCheckoutSessionId(value: unknown): string {
  const candidate = exactString(value);
  return SESSION_ID_PATTERN.test(candidate) ? candidate : "";
}

export function normalizeGiftCheckoutAttemptId(value: unknown): string {
  const candidate = exactString(value);
  return CHECKOUT_ATTEMPT_ID_PATTERN.test(candidate) ? candidate : "";
}

export function normalizeLiveGiftSessionId(value: unknown): string {
  const candidate = exactString(value).toLowerCase();
  return LIVE_SESSION_ID_PATTERN.test(candidate) ? candidate : "";
}

export function offersGiftReturnPath(liveSessionId?: unknown): string {
  const normalized = normalizeLiveGiftSessionId(liveSessionId);
  return normalized
    ? `${OFFERS_GIFT_RETURN_PATH}&liveSessionId=${encodeURIComponent(normalized)}`
    : OFFERS_GIFT_RETURN_PATH;
}

export function parseAuthReturnPath(value: unknown): string {
  if (typeof value !== "string" || !value || value !== value.trim()) return "";
  if (
    value.length > MAX_RETURN_LENGTH ||
    !value.startsWith("/") ||
    value.startsWith("//") ||
    value.includes("\\") ||
    value.includes("#") ||
    containsControlCharacter(value)
  ) {
    return "";
  }

  let parsed: URL;
  try {
    parsed = new URL(value, "https://growpath.invalid");
  } catch {
    return "";
  }
  if (
    parsed.origin !== "https://growpath.invalid" ||
    `${parsed.pathname}${parsed.search}` !== value
  ) {
    return "";
  }

  const entries = Array.from(parsed.searchParams.entries());
  if (parsed.pathname === GIFT_CHECKOUT_SUCCESS_PATH) {
    if (
      entries.length !== 1 ||
      entries[0][0] !== "session_id" ||
      !normalizeGiftCheckoutSessionId(entries[0][1])
    ) {
      return "";
    }
    const canonical = `${GIFT_CHECKOUT_SUCCESS_PATH}?session_id=${encodeURIComponent(
      entries[0][1]
    )}`;
    return value === canonical ? canonical : "";
  }
  if (parsed.pathname === GIFT_CHECKOUT_CANCEL_PATH) {
    if (entries.length === 0 && parsed.search === "") {
      return GIFT_CHECKOUT_CANCEL_PATH;
    }
    if (
      entries.length !== 1 ||
      entries[0][0] !== "checkout_attempt_id" ||
      !normalizeGiftCheckoutAttemptId(entries[0][1])
    ) {
      return "";
    }
    const canonical = `${GIFT_CHECKOUT_CANCEL_PATH}?checkout_attempt_id=${encodeURIComponent(
      entries[0][1]
    )}`;
    return value === canonical ? canonical : "";
  }
  if (
    parsed.pathname === GIFT_CHECKOUT_RECOVERY_PATH &&
    entries.length === 0 &&
    parsed.search === ""
  ) {
    return GIFT_CHECKOUT_RECOVERY_PATH;
  }
  if (parsed.pathname === "/offers") {
    if (entries.length === 1 && entries[0][0] === "gift" && entries[0][1] === "1") {
      return value === OFFERS_GIFT_RETURN_PATH ? OFFERS_GIFT_RETURN_PATH : "";
    }
    if (
      entries.length === 2 &&
      entries[0][0] === "gift" &&
      entries[0][1] === "1" &&
      entries[1][0] === "liveSessionId"
    ) {
      const canonical = offersGiftReturnPath(entries[1][1]);
      return canonical !== OFFERS_GIFT_RETURN_PATH && value === canonical
        ? canonical
        : "";
    }
  }
  return "";
}

export function buildAuthReturnPath(
  pathname: unknown,
  params: ReturnParams,
  fragment: unknown = ""
): string {
  if (typeof pathname !== "string" || fragment !== "") {
    return "";
  }
  const keys = exactParamKeys(params);
  if (pathname === GIFT_CHECKOUT_RECOVERY_PATH) {
    return keys.length === 0 ? GIFT_CHECKOUT_RECOVERY_PATH : "";
  }
  if (pathname === "/offers") {
    if (keys.length === 1 && keys[0] === "gift" && params.gift === "1") {
      return OFFERS_GIFT_RETURN_PATH;
    }
    if (
      keys.length === 2 &&
      keys[0] === "gift" &&
      keys[1] === "liveSessionId" &&
      params.gift === "1"
    ) {
      const liveSessionId = normalizeLiveGiftSessionId(params.liveSessionId);
      return liveSessionId ? offersGiftReturnPath(liveSessionId) : "";
    }
    return "";
  }
  if (pathname === GIFT_CHECKOUT_SUCCESS_PATH) {
    if (keys.length !== 1 || keys[0] !== "session_id") return "";
    const sessionId = normalizeGiftCheckoutSessionId(params.session_id);
    return sessionId
      ? `${GIFT_CHECKOUT_SUCCESS_PATH}?session_id=${encodeURIComponent(sessionId)}`
      : "";
  }
  if (pathname === GIFT_CHECKOUT_CANCEL_PATH) {
    if (keys.length === 0) return GIFT_CHECKOUT_CANCEL_PATH;
    if (keys.length !== 1 || keys[0] !== "checkout_attempt_id") return "";
    const attemptId = normalizeGiftCheckoutAttemptId(params.checkout_attempt_id);
    return attemptId
      ? `${GIFT_CHECKOUT_CANCEL_PATH}?checkout_attempt_id=${encodeURIComponent(
          attemptId
        )}`
      : "";
  }
  return "";
}

export function resolveAuthReturnPath(
  pathname: unknown,
  params: ReturnParams,
  fragment: unknown = "",
  rawBrowserPath?: unknown
): string {
  const decoded = buildAuthReturnPath(pathname, params, fragment);
  if (rawBrowserPath === undefined) return decoded;
  if (typeof rawBrowserPath !== "string") return "";
  const raw = parseAuthReturnPath(rawBrowserPath);
  return raw && raw === decoded ? raw : "";
}

export function isCanonicalLegacyCancelReturn(rawBrowserPath?: unknown): boolean {
  return rawBrowserPath === undefined || rawBrowserPath === GIFT_CHECKOUT_CANCEL_PATH;
}

// A product payment return is for login only. Never resume Buy or signup from it.
function parsePaymentStatusReturn(value: unknown): string {
  if (typeof value !== "string" || value !== value.trim()) return "";
  const match =
    /^\/store\/[a-z0-9]+(?:-[a-z0-9]+)*(?:\/products\/([a-f0-9]{24}))?\?checkout=success&product=([a-f0-9]{24})$/.exec(
      value
    );
  return match && (!match[1] || match[1] === match[2]) ? value : "";
}

export function paymentStatusLoginPath(
  params: Record<string, unknown>,
  savedSlug: unknown,
  savedProductId: unknown,
  detail: boolean
): string {
  const allowed = detail
    ? ["slug", "productId", "checkout", "product"]
    : ["slug", "checkout", "product"];
  if (
    Object.keys(params).some((key) => !allowed.includes(key)) ||
    params.checkout !== "success" ||
    typeof savedSlug !== "string" ||
    params.slug !== savedSlug ||
    typeof savedProductId !== "string" ||
    params.product !== savedProductId ||
    (detail && params.productId !== savedProductId)
  ) {
    return "";
  }
  const base = detail ? `/store/${savedSlug}/products/${savedProductId}` : `/store/${savedSlug}`;
  const next = parsePaymentStatusReturn(`${base}?checkout=success&product=${savedProductId}`);
  return next ? safeLoginPath(undefined, next) : "";
}

// Login may return to a Live detail page. Never carry an action or player URL.
function parseLiveLoginReturnPath(value: unknown): string {
  return typeof value === "string" &&
    value === value.trim() &&
    /^\/live-session\?sessionId=[a-f0-9]{24}$/.test(value)
    ? value
    : "";
}

export function parseSafeLoginReturnPath(value: unknown): string {
  return (
    courseGiftReturnPath(value) ||
    parsePublicTimelineReturnPath(value) ||
    parsePaymentStatusReturn(value) ||
    parsePublicProductReturnPath(value) ||
    parsePublicCourseReturnPath(value) ||
    parseVideoLoginReturnPath(value) ||
    parseLiveLoginReturnPath(value) ||
    parseAuthReturnPath(value) ||
    parseClaimReturnPath(value) ||
    (value === "/feedback" ? "/feedback" : "") ||
    (value === CREATOR_PROFILE_EDITOR_PATH ? CREATOR_PROFILE_EDITOR_PATH : "") ||
    (value === COMPLIMENTARY_CLAIM_PATH ? COMPLIMENTARY_CLAIM_PATH : "")
  );
}

export function parsePublicTimelineReturnPath(value: unknown): string {
  return typeof value === "string" &&
    value === value.trim() &&
    /^\/grow-timeline\/[A-Za-z0-9_-]{40,60}$/.test(value)
    ? value
    : "";
}

// Exact video detail only; login does not grant access or submit a discussion action.
export function parseVideoLoginReturnPath(value: unknown): string {
  return typeof value === "string" &&
    value === value.trim() &&
    /^\/videos\/[a-f0-9]{24}$/.test(value)
    ? value
    : "";
}

// Only canonical public product routes; no arbitrary redirect, query or fragment.
export function parsePublicProductReturnPath(value: unknown): string {
  return typeof value === "string" &&
    /^\/store\/[a-z0-9][a-z0-9-]{0,99}\/products\/[a-f0-9]{24}$/.test(value)
    ? value
    : "";
}

// Exact public course destinations only; no aliases, extra query keys or fragments.
export function parsePublicCourseReturnPath(value: unknown): string | null {
  if (typeof value !== "string" || value !== value.trim()) return null;
  return /^\/courses\?courseId=[a-f0-9]{24}$/.test(value) ||
    /^\/store\/[a-z0-9][a-z0-9-]{0,99}\/courses\/[a-f0-9]{24}$/.test(value)
    ? value
    : null;
}

// Signup continuation is narrower than the general login return allowlist.
export function parseShopperSignupReturnPath(value: unknown): string {
  if (typeof value !== "string" || value !== value.trim()) return "";
  return parsePublicProductReturnPath(value) || parsePublicCourseReturnPath(value) || "";
}

export function safeLoginPath(email: unknown, next: unknown): string {
  const params = new URLSearchParams();
  const normalizedEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
  const safeNext = parseSafeLoginReturnPath(next);
  if (normalizedEmail) params.set("email", normalizedEmail);
  if (safeNext) params.set("next", safeNext);
  const query = params.toString();
  return query ? `/login?${query}` : "/login";
}
