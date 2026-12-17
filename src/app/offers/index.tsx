import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";

import {
  createCheckoutSession,
  getSubscription,
  getSubscriptionSetupStatus,
  parseRecurringPriceQuotes,
  type RecurringPriceQuotes
} from "@/api/subscription";
import { useAuth } from "@/auth/AuthContext";
import PaymentHelpDialog from "@/components/PaymentHelpDialog";
import AppCard from "@/components/layout/AppCard";
import AppPage from "@/components/layout/AppPage";
import {
  BILLING_PLANS,
  GIFTABLE_BILLING_PLANS,
  type BillingPlanKey
} from "@/features/billing/planCopy";
import GiftCheckoutReviewAction from "@/features/billing/GiftCheckoutReviewAction";
import { GuestGiftOrder, GuestGiftStatus } from "@/features/billing/GuestGiftCheckout";
import {
  loadGuestGiftReceipt,
  type GuestGiftPlan,
  type GuestGiftReceipt
} from "@/features/billing/guestGiftCheckoutClient";
import GiftCheckoutRecoveryAction from "@/features/billing/GiftCheckoutRecoveryAction";
import { pendingSignupPlan } from "@/features/billing/pendingSignupPlan";
import { isGiftCampaignLanding } from "@/features/billing/isGiftCampaignLanding";
import SubscriptionCheckoutRecoveryAction from "@/features/billing/SubscriptionCheckoutRecoveryAction";
import {
  formatVerifiedRecurringBillingNote,
  formatVerifiedRecurringPrice,
  verifiedRecurringPriceQuote
} from "@/features/billing/recurringPriceQuotes";
import { resolveSubscriptionSafety } from "@/features/billing/subscriptionSafety";
import { useEntitlements } from "@/entitlements";
import { useAppTheme, type ThemePalette } from "@/theme/appTheme";
import { radius } from "@/theme/theme";
import { FREE_POLICY } from "@/config/freePolicy";
import {
  OFFERS_GIFT_RETURN_PATH,
  normalizeLiveGiftSessionId,
  offersGiftReturnPath,
  resolveAuthReturnPath,
  safeLoginPath
} from "@/utils/authReturnPath";

type BillingInterval = "monthly" | "yearly";
type CheckoutMode = "live" | "test" | "unknown";
type FeedbackTone = "info" | "success" | "error";
type ReadStatus = "loading" | "ready" | "failed";
type SubscriptionRead = {
  token: string;
  accountId: string;
} & (
  | { status: "loading" | "failed" }
  | { status: "ready"; value: Awaited<ReturnType<typeof getSubscription>> }
);

function isLikelyEmail(value: string) {
  const next = value.trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(next);
}

function checkoutUrlFromResponse(response: any) {
  return (
    response?.url ||
    response?.checkoutUrl ||
    response?.data?.url ||
    response?.session?.url ||
    ""
  );
}

export function isExactOffersGiftContinuation(
  params: Record<string, string | string[] | undefined>,
  fragment: unknown = "",
  rawBrowserPath?: unknown
): boolean {
  const resolved = resolveAuthReturnPath("/offers", params, fragment, rawBrowserPath);
  return (
    resolved === OFFERS_GIFT_RETURN_PATH ||
    resolved.startsWith(`${OFFERS_GIFT_RETURN_PATH}&liveSessionId=`)
  );
}

async function openCheckoutUrl(url: string) {
  if (Platform.OS === "web" && typeof window !== "undefined" && window.location) {
    window.location.href = url;
    return;
  }
  await Linking.openURL(url);
}

export default function Offers() {
  const auth = useAuth();
  const authenticated = Boolean(!auth.isHydrating && auth.token && auth.user);
  const subscriptionToken = authenticated ? auth.token : null;
  const subscriptionAccountId = authenticated ? String(auth.user?.id ?? "") : "";
  const router = useRouter();
  const ent = useEntitlements();
  const { palette } = useAppTheme();
  const styles = createStyles(palette);
  const { width } = useWindowDimensions();
  const searchParams = useLocalSearchParams<{
    subscription?: string | string[];
    gift?: string | string[];
    liveSessionId?: string | string[];
    signupPlan?: string | string[];
  }>();
  const isWide = width >= 980;

  const [interval, setInterval] = useState<BillingInterval>("monthly");
  const [loadingPlan, setLoadingPlan] = useState<BillingPlanKey | null>(null);
  const [feedback, setFeedback] = useState("");
  const [feedbackTone, setFeedbackTone] = useState<FeedbackTone>("info");
  const [checkoutMode, setCheckoutMode] = useState<CheckoutMode>("unknown");
  const [trialEnabled, setTrialEnabled] = useState(true);
  const [trialDays, setTrialDays] = useState(30);
  const [giftCheckoutConfigured, setGiftCheckoutConfigured] = useState(false);
  const [guestConfigured, setGuestConfigured] = useState(false);
  const [guestPlan, setGuestPlan] = useState<GuestGiftPlan>("pro");
  const [guestReceipt, setGuestReceipt] = useState<GuestGiftReceipt | null>(null);
  const [receiptChecked, setReceiptChecked] = useState(false);
  const [receiptError, setReceiptError] = useState(false);
  const [receiptRead, setReceiptRead] = useState(0);
  const [retryGuestReceipt, setRetryGuestReceipt] = useState(false);
  const [setupReadStatus, setSetupReadStatus] = useState<ReadStatus>("loading");
  const [setupAttempt, setSetupAttempt] = useState(0);
  const [catalogQuotes, setCatalogQuotes] = useState<RecurringPriceQuotes>({});
  const [pendingImmediatePlan, setPendingImmediatePlan] = useState<BillingPlanKey | null>(
    null
  );
  const handledCheckoutResultRef = useRef("");
  const [giftMode, setGiftMode] = useState(false);
  const giftModeRef = useRef(giftMode);
  giftModeRef.current = giftMode;
  const [giftRecipientEmail, setGiftRecipientEmail] = useState("");
  const [giftRecipientName, setGiftRecipientName] = useState("");
  const [giftMessage, setGiftMessage] = useState("");
  const [showPaymentHelp, setShowPaymentHelp] = useState(false);
  const [subscriptionRead, setSubscriptionRead] = useState<SubscriptionRead | null>(null);
  const [subscriptionAttempt, setSubscriptionAttempt] = useState(0);

  const currentRead =
    subscriptionRead &&
    subscriptionRead.token === subscriptionToken &&
    subscriptionRead.accountId === subscriptionAccountId
      ? subscriptionRead
      : null;
  const subscription = currentRead?.status === "ready" ? currentRead.value : null;
  const subscriptionLoaded = !authenticated || currentRead?.status === "ready";
  const subscriptionReadFailed = currentRead?.status === "failed";
  const setupReadFailed = setupReadStatus === "failed";
  const giftSetupLoaded = setupReadStatus === "ready";
  const retryingPlanReads =
    (setupAttempt > 0 && setupReadStatus === "loading") ||
    (subscriptionAttempt > 0 && currentRead?.status === "loading");

  const activePlan = useMemo(() => String(ent.plan || "free"), [ent.plan]);
  const subscriptionActive = ["active", "trial", "trialing"].includes(
    String(auth.user?.subscriptionStatus || "").toLowerCase()
  );
  const access = useMemo(
    () =>
      resolveSubscriptionSafety(
        { ...(auth.user || {}), ...(subscription || {}) },
        {
          effectivePlan: ent.plan,
          loaded: subscriptionLoaded
        }
      ),
    [auth.user, ent.plan, subscription, subscriptionLoaded]
  );
  const reportedTrialPlans: unknown[] = Array.isArray(subscription?.trialPlansUsed)
    ? subscription.trialPlansUsed
    : Array.isArray(auth.user?.trialPlansUsed)
      ? auth.user.trialPlansUsed
      : [];
  const validTrialPlansUsed = reportedTrialPlans.filter(
    (plan): plan is BillingPlanKey =>
      typeof plan === "string" && ["pro", "commercial", "facility"].includes(plan)
  );
  const accountTrialUsed =
    subscription?.trialUsed === true ||
    auth.user?.trialUsed === true ||
    validTrialPlansUsed.length > 0;
  const serverTrialEligible =
    typeof subscription?.trialEligibility?.eligible === "boolean"
      ? subscription.trialEligibility.eligible
      : !accountTrialUsed;
  const trialEligibleForPlan = (_plan: BillingPlanKey) =>
    trialEnabled && serverTrialEligible;
  const eligibleTrialPlanTitles = BILLING_PLANS.filter(
    (plan) =>
      plan.key !== "facility" &&
      trialEligibleForPlan(plan.key) &&
      !(subscriptionActive && activePlan === plan.key)
  ).map((plan) => plan.title);
  const subscriptionResult = useMemo(() => {
    const value = searchParams.subscription;
    return String(Array.isArray(value) ? value[0] : value || "").toLowerCase();
  }, [searchParams.subscription]);
  const browserLocation = (globalThis as any)?.window?.location;
  const fragment = String(browserLocation?.hash || "");
  const rawBrowserPath =
    Platform.OS === "web"
      ? browserLocation
        ? `${String(browserLocation.pathname || "")}${String(
            browserLocation.search || ""
          )}${fragment}`
        : null
      : undefined;
  const giftContinuationRequested =
    isExactOffersGiftContinuation(searchParams, fragment, rawBrowserPath) ||
    isGiftCampaignLanding(searchParams, fragment, rawBrowserPath);
  useEffect(() => {
    if (!giftContinuationRequested) {
      setReceiptChecked(false);
      setGuestReceipt(null);
      setRetryGuestReceipt(false);
      return;
    }
    let active = true;
    setReceiptChecked(false);
    setReceiptError(false);
    loadGuestGiftReceipt()
      .then((receipt) => {
        if (active) setGuestReceipt(receipt);
      })
      .catch(() => {
        if (active) setReceiptError(true);
      })
      .finally(() => {
        if (active) setReceiptChecked(true);
      });
    return () => {
      active = false;
    };
  }, [giftContinuationRequested, receiptRead]);
  const liveGiftSessionId = normalizeLiveGiftSessionId(
    Array.isArray(searchParams.liveSessionId) ? undefined : searchParams.liveSessionId
  );
  const giftRecipientValue = giftRecipientEmail.trim().toLowerCase();
  const giftRecipientValid = isLikelyEmail(giftRecipientValue);
  const signupPlan =
    authenticated &&
    auth.meStatus === "ready" &&
    !giftMode &&
    !searchParams.gift &&
    !searchParams.liveSessionId &&
    !searchParams.subscription
      ? pendingSignupPlan(auth.user)
      : null;
  const signupOffer =
    signupPlan && searchParams.signupPlan === signupPlan
      ? BILLING_PLANS.find((plan) => plan.key === signupPlan)
      : undefined;
  const purchasablePlans = giftMode
    ? GIFTABLE_BILLING_PLANS
    : signupOffer
      ? [signupOffer, ...BILLING_PLANS.filter((plan) => plan.key !== signupOffer.key)]
      : BILLING_PLANS;
  const handleGiftFeedback = useCallback((tone: FeedbackTone, message: string) => {
    setFeedbackTone(tone);
    setFeedback(message);
  }, []);

  useEffect(() => {
    let mounted = true;

    getSubscriptionSetupStatus()
      .then((status) => {
        const mode = String(status?.mode || "unknown").toLowerCase();
        if (mounted && ["live", "test", "unknown"].includes(mode)) {
          setCheckoutMode(mode as CheckoutMode);
        }
        if (mounted && status?.trial) {
          setTrialEnabled(status.trial.enabled !== false);
          setTrialDays(Number(status.trial.days) || 30);
        }
        if (mounted) {
          setGiftCheckoutConfigured(status?.giftCheckoutConfigured === true);
          setGuestConfigured(status?.guestGiftCheckoutConfigured === true);
          setCatalogQuotes(parseRecurringPriceQuotes(status?.quotes));
          setSetupReadStatus("ready");
        }
      })
      .catch(() => {
        if (mounted) {
          setCheckoutMode("unknown");
          setGiftCheckoutConfigured(false);
          setGuestConfigured(false);
          setCatalogQuotes({});
          setSetupReadStatus("failed");
        }
      });

    return () => {
      mounted = false;
    };
  }, [setupAttempt]);

  useEffect(() => {
    let mounted = true;
    setPendingImmediatePlan(null);
    if (!subscriptionToken) {
      setSubscriptionRead(null);
      return;
    }
    const account = { token: subscriptionToken, accountId: subscriptionAccountId };
    setSubscriptionRead({ ...account, status: "loading" });
    getSubscription()
      .then((next) => {
        if (mounted) {
          setSubscriptionRead({ ...account, status: "ready", value: next || {} });
        }
      })
      .catch(() => {
        if (mounted) {
          setSubscriptionRead({ ...account, status: "failed" });
        }
      });
    return () => {
      mounted = false;
    };
  }, [subscriptionToken, subscriptionAccountId, subscriptionAttempt]);

  function retryPlanReads() {
    if (setupReadFailed) {
      setSetupReadStatus("loading");
      setSetupAttempt((attempt) => attempt + 1);
    }
    if (subscriptionReadFailed && subscriptionToken) {
      setSubscriptionRead({
        token: subscriptionToken,
        accountId: subscriptionAccountId,
        status: "loading"
      });
      setSubscriptionAttempt((attempt) => attempt + 1);
    }
  }

  useEffect(() => {
    if (!authenticated || (giftSetupLoaded && !giftCheckoutConfigured)) {
      if (giftModeRef.current) setGiftMode(false);
      return;
    }
    if (!giftContinuationRequested || !giftSetupLoaded) return;
    if (!giftModeRef.current) setGiftMode(true);
  }, [authenticated, giftCheckoutConfigured, giftContinuationRequested, giftSetupLoaded]);

  useEffect(() => {
    if (!["success", "canceled"].includes(subscriptionResult)) return;
    if (handledCheckoutResultRef.current === subscriptionResult) return;
    handledCheckoutResultRef.current = subscriptionResult;

    if (subscriptionResult === "success") {
      setFeedbackTone("info");
      setFeedback(
        "You’re back from Stripe. Your plan may take a moment to update. Check Billing before starting another checkout."
      );
      void auth.retryMe().catch(() => {
        setFeedbackTone("error");
        setFeedback(
          "GrowPath couldn’t refresh your plan. Check Billing before starting another checkout."
        );
      });
      return;
    }

    setFeedbackTone("info");
    setFeedback("Checkout canceled. No new payment was submitted by this checkout.");
  }, [auth, subscriptionResult]);

  async function startCheckout(plan: BillingPlanKey, confirmedImmediateBilling = false) {
    if (plan === "facility" || giftMode || !access.canOpenCheckout) {
      return;
    }

    if (!verifiedRecurringPriceQuote(catalogQuotes, plan, interval)) {
      setFeedbackTone("error");
      setFeedback(
        "Stripe could not verify this exact plan price. Checkout remains disabled."
      );
      return;
    }

    if (!trialEligibleForPlan(plan) && !confirmedImmediateBilling) {
      setPendingImmediatePlan(plan);
      const selected = BILLING_PLANS.find((item) => item.key === plan);
      setFeedbackTone("info");
      setFeedback(
        `${selected?.title || "This plan"} has no trial remaining for this account. Review the price, then continue only if you want Stripe to bill when checkout completes.`
      );
      return;
    }

    setPendingImmediatePlan(null);
    setLoadingPlan(plan);
    setFeedback("");
    setFeedbackTone("info");
    try {
      const response = await createCheckoutSession({ plan, interval });
      const url = checkoutUrlFromResponse(response);
      if (!url) {
        setFeedbackTone("error");
        setFeedback("Checkout is unavailable. The backend did not return a URL.");
        return;
      }
      await openCheckoutUrl(url);
      setFeedback("Stripe checkout opened. You can leave before payment.");
    } catch (e: any) {
      setFeedbackTone("error");
      setFeedback(e?.message || "Unable to start checkout.");
    } finally {
      setLoadingPlan(null);
    }
  }

  if (giftContinuationRequested && guestReceipt && !retryGuestReceipt) {
    return (
      <AppPage routeKey="offers" backFallbackHref="/offers" railOverride={null}>
        <GuestGiftStatus
          receipt={guestReceipt}
          onRetry={() => setRetryGuestReceipt(true)}
          onNew={() => {
            setGuestReceipt(null);
            setRetryGuestReceipt(false);
          }}
          openCheckout={openCheckoutUrl}
        />
      </AppPage>
    );
  }
  if (giftContinuationRequested && (!authenticated || guestReceipt || !receiptChecked)) {
    const ready = giftSetupLoaded && giftCheckoutConfigured && !auth.isHydrating;
    const guestPurchase =
      guestConfigured && checkoutMode !== "unknown" && !liveGiftSessionId;
    const waiting = setupReadStatus === "loading" || auth.isHydrating || !receiptChecked;
    return (
      <AppPage routeKey="offers" backFallbackHref="/offers" railOverride={null}>
        <View style={styles.header}>
          <Text accessibilityRole="header" aria-level={1} style={styles.headerTitle}>
            Give a GrowPath subscription
          </Text>
          <Text style={styles.headerSubtitle}>
            Give a grower one prepaid month or year. Their access starts when they accept
            the gift and ends automatically.
          </Text>
          {checkoutMode === "test" && (
            <Text style={styles.helper}>Test checkout · simulated payments only</Text>
          )}
          <View style={styles.segment}>
            {(["monthly", "yearly"] as const).map((term) => (
              <Pressable
                key={term}
                accessibilityRole="button"
                accessibilityState={{ selected: term === interval }}
                onPress={() => setInterval(term)}
                style={[
                  styles.segmentButton,
                  term === interval && styles.segmentButtonActive
                ]}
              >
                <Text
                  style={[
                    styles.segmentText,
                    term === interval && styles.segmentTextActive
                  ]}
                >
                  {term === "yearly" ? "One year" : "One month"}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
        {waiting ? (
          <Text accessibilityLiveRegion="polite" style={styles.cardDesc}>
            Checking gift prices…
          </Text>
        ) : ready ? (
          <>
            <View style={[styles.planGrid, isWide && styles.planGridWide]}>
              {GIFTABLE_BILLING_PLANS.map((plan) => {
                const quote = verifiedRecurringPriceQuote(
                  catalogQuotes,
                  plan.key,
                  interval
                );
                return (
                  <AppCard key={plan.key} style={styles.planCard}>
                    <Text accessibilityRole="header" style={styles.cardTitle}>
                      {plan.title}
                    </Text>
                    <Text style={styles.cardDesc}>{plan.bullets[0]}</Text>
                    <Text style={styles.priceMeta}>
                      {quote
                        ? `${formatVerifiedRecurringPrice(quote)} · one-time gift`
                        : "Price unavailable for this term"}
                    </Text>
                    {guestPurchase && quote && plan.key !== "facility" ? (
                      <Pressable
                        accessibilityRole="radio"
                        accessibilityState={{ checked: guestPlan === plan.key }}
                        onPress={() => setGuestPlan(plan.key as GuestGiftPlan)}
                        style={styles.helpButton}
                      >
                        <Text style={styles.helpButtonTitle}>
                          {guestPlan === plan.key ? "Selected" : "Choose"} {plan.title}
                        </Text>
                      </Pressable>
                    ) : null}
                  </AppCard>
                );
              })}
            </View>
            {guestPurchase ? (
              receiptError ? (
                <View style={styles.details}>
                  <Text accessibilityRole="alert" style={styles.cardDesc}>
                    This browser could not read your gift receipt. Enable storage to
                    continue securely.
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setReceiptRead((n) => n + 1)}
                    style={styles.helpButton}
                  >
                    <Text style={styles.helpButtonTitle}>Retry receipt storage</Text>
                  </Pressable>
                </View>
              ) : verifiedRecurringPriceQuote(catalogQuotes, guestPlan, interval) ? (
                <GuestGiftOrder
                  plan={guestPlan}
                  interval={interval}
                  previousReceipt={retryGuestReceipt ? guestReceipt : null}
                  onReceipt={(receipt) => {
                    setGuestReceipt(receipt);
                    setRetryGuestReceipt(false);
                  }}
                  openCheckout={openCheckoutUrl}
                />
              ) : (
                <Text style={styles.cardDesc}>
                  Select a gift with an available price.
                </Text>
              )
            ) : (
              <>
                <Text style={styles.cardDesc}>
                  {liveGiftSessionId
                    ? "Gift purchases linked to a Live chat use the purchasing account."
                    : "Guest payment is currently unavailable. If you already have a GrowPath account, you can use it to buy a gift."}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() =>
                    router.push(
                      safeLoginPath("", offersGiftReturnPath(liveGiftSessionId)) as any
                    )
                  }
                  style={styles.button}
                >
                  <Text style={styles.buttonText}>Buy with an existing account</Text>
                </Pressable>
              </>
            )}
          </>
        ) : (
          <View style={styles.details}>
            <Text accessibilityRole="alert" style={styles.cardDesc}>
              {setupReadFailed
                ? "Gift prices could not be loaded."
                : "Gift purchases are currently unavailable."}
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setSetupReadStatus("loading");
                setSetupAttempt((value) => value + 1);
              }}
              style={styles.helpButton}
            >
              <Text style={styles.helpButtonTitle}>Check again</Text>
            </Pressable>
          </View>
        )}
      </AppPage>
    );
  }

  return (
    <AppPage
      routeKey="offers"
      header={
        <View style={styles.header}>
          <Text style={styles.kicker}>Plans</Text>
          <Text accessibilityRole="header" aria-level={1} style={styles.headerTitle}>
            {signupOffer
              ? `Review your ${signupOffer.title} plan`
              : "Choose your GrowPath plan"}
          </Text>
          <Text style={styles.headerSubtitle}>
            {signupOffer?.key === "facility"
              ? "Choose or create the Facility workspace you want to subscribe. Its owner can review the price and continue to Stripe from Facility billing."
              : subscription?.checkoutBlockedReason === "protected_identity"
                ? access.message
                : setupReadStatus !== "ready" || !subscriptionLoaded
                  ? "Choose a billing interval to compare plans. Trial and billing terms depend on verified plan information."
                  : eligibleTrialPlanTitles.length > 0
                    ? `This account has one ${trialDays}-day introductory trial. Choose which plan to try; using it consumes the account's only trial. Stripe requires a payment method and paid billing begins after the trial unless canceled.`
                    : trialEnabled
                      ? `This account has already used its one introductory trial. Starting a paid plan will bill the shown price when Stripe checkout completes.`
                      : "New trials have ended. Stripe checkout begins paid billing immediately."}
          </Text>
          <View style={styles.segment}>
            {(["monthly", "yearly"] as const).map((item) => {
              const active = interval === item;
              return (
                <Pressable
                  key={item}
                  onPress={() => {
                    setInterval(item);
                    setPendingImmediatePlan(null);
                    setFeedback("");
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={
                    giftMode
                      ? item === "monthly"
                        ? "One month of prepaid access"
                        : "One year of prepaid access"
                      : item === "monthly"
                        ? "Monthly billing"
                        : "Yearly billing"
                  }
                  accessibilityState={{ selected: active }}
                  style={[styles.segmentButton, active && styles.segmentButtonActive]}
                >
                  <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
                    {giftMode
                      ? item === "monthly"
                        ? "One month"
                        : "One year"
                      : item === "monthly"
                        ? "Monthly"
                        : "Yearly"}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      }
      railOverride={null}
    >
      <View
        style={[
          styles.modeBanner,
          checkoutMode === "live"
            ? styles.modeBannerLive
            : checkoutMode === "test"
              ? styles.modeBannerTest
              : styles.modeBannerUnknown
        ]}
      >
        <Text
          style={[
            styles.modeBannerText,
            checkoutMode === "live" ? styles.modeBannerTextLive : null
          ]}
        >
          {checkoutMode === "live"
            ? "Stripe checkout is live. Real cards can be charged."
            : checkoutMode === "test"
              ? "Stripe checkout is in test mode. Test card payments are not real charges."
              : setupReadFailed
                ? "Plan pricing could not be loaded."
                : "Stripe checkout mode is being checked before payment."}
        </Text>
      </View>

      {setupReadFailed || subscriptionReadFailed ? (
        <View style={styles.feedback}>
          <Text style={styles.feedbackText} accessibilityRole="alert">
            {setupReadFailed && subscriptionReadFailed
              ? "We couldn’t load plan prices or check your subscription."
              : setupReadFailed
                ? "Retry to load current plan prices."
                : "We couldn’t check your subscription. Try again."}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Retry plan details"
            onPress={retryPlanReads}
            style={[styles.helpButton, styles.retryButton]}
          >
            <Text style={styles.helpButtonTitle}>Retry</Text>
          </Pressable>
        </View>
      ) : retryingPlanReads ? (
        <Text accessibilityLiveRegion="polite" style={styles.helper}>
          Checking plan details again…
        </Text>
      ) : null}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Open payment help"
        onPress={() => setShowPaymentHelp(true)}
        style={styles.helpButton}
      >
        <Text style={styles.helpButtonTitle}>Payment or subscription problem?</Text>
        <Text style={styles.helpButtonText}>
          Open payment help without starting checkout.
        </Text>
      </Pressable>

      <AppCard style={styles.giftCard}>
        <Text style={styles.eyebrow}>Prepaid subscription gifts</Text>
        <Text style={styles.cardTitle}>Buy for someone else</Text>
        <Text style={styles.cardDesc}>
          {giftContinuationRequested && giftSetupLoaded && !authenticated
            ? "Sign in with the purchasing account before gift checkout can continue. No price or payment request has started."
            : giftCheckoutConfigured
              ? "Give one prepaid month or year of Pro or Commercial access. Access starts when the recipient claims it and does not renew. Facility billing stays tied to one selected workspace."
              : "Gift checkout is not available yet because recipient fulfillment and claim delivery are not configured. No gift payment can be started."}
        </Text>
        <View style={styles.segment}>
          {(
            [
              { key: "self", label: "Buy for me" },
              { key: "gift", label: "Gift someone else" }
            ] as const
          ).map((item) => {
            const active = (item.key === "gift") === giftMode;
            return (
              <Pressable
                key={item.key}
                disabled={item.key === "gift" && !giftCheckoutConfigured}
                onPress={() => {
                  if (item.key === "gift" && !authenticated) {
                    router.push(OFFERS_GIFT_RETURN_PATH as any);
                    return;
                  }
                  setGiftMode(item.key === "gift");
                  setFeedback("");
                }}
                accessibilityRole="button"
                accessibilityState={{
                  disabled: item.key === "gift" && !giftCheckoutConfigured,
                  selected: active
                }}
                accessibilityLabel={
                  item.key === "gift"
                    ? giftCheckoutConfigured
                      ? authenticated
                        ? "Gift subscription mode"
                        : "Review prepaid gifts"
                      : "Gift subscriptions unavailable"
                    : "Buy for me mode"
                }
                style={[
                  styles.segmentButton,
                  active && styles.segmentButtonActive,
                  item.key === "gift" && !giftCheckoutConfigured && styles.buttonDisabled
                ]}
              >
                <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
        {giftMode ? (
          <>
            <TextInput
              accessibilityLabel="Gift recipient email"
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              maxLength={254}
              placeholder="recipient@example.com"
              placeholderTextColor={palette.textMuted}
              style={styles.input}
              value={giftRecipientEmail}
              onChangeText={(value) => {
                setGiftRecipientEmail(value);
                setFeedback("");
              }}
            />
            <TextInput
              accessibilityLabel="Gift recipient name"
              autoCapitalize="words"
              autoCorrect={false}
              maxLength={120}
              placeholder="Recipient name (optional)"
              placeholderTextColor={palette.textMuted}
              style={styles.input}
              value={giftRecipientName}
              onChangeText={(value) => {
                setGiftRecipientName(value);
                setFeedback("");
              }}
            />
            <TextInput
              accessibilityLabel="Gift message"
              autoCapitalize="sentences"
              autoCorrect
              maxLength={500}
              multiline
              placeholder="Short gift note (optional)"
              placeholderTextColor={palette.textMuted}
              style={[styles.input, styles.textArea]}
              value={giftMessage}
              onChangeText={(value) => {
                setGiftMessage(value);
                setFeedback("");
              }}
            />
            <Text style={styles.helper}>
              The recipient receives a one-time claim link. Their selected plan begins on
              a successful claim and ends after the selected month or year.
            </Text>
            {liveGiftSessionId ? (
              <Text style={styles.helper}>
                This purchase is securely linked to the Live chat where you selected Gift
                a Sub. The chat announcement never exposes the recipient email.
              </Text>
            ) : null}
          </>
        ) : (
          <Text style={styles.helper}>
            {giftCheckoutConfigured
              ? authenticated
                ? "Switch to gift mode when you want the checkout tied to another email address."
                : "Sign in with the purchasing account before requesting a gift price or opening Stripe."
              : subscription?.checkoutBlockedReason === "protected_identity"
                ? "Gift controls will open only after the recipient handoff is ready."
                : "Buy for me remains available. Gift controls will open only after the recipient handoff is ready."}
          </Text>
        )}
        {!giftMode && giftCheckoutConfigured && !authenticated ? (
          <GiftCheckoutReviewAction
            material={{
              plan: "pro",
              interval,
              recipientEmail: giftRecipientValue,
              recipientName: giftRecipientName,
              message: giftMessage
            }}
            recipientValid={giftRecipientValid}
            configured
            onFeedback={handleGiftFeedback}
            openCheckoutUrl={openCheckoutUrl}
          />
        ) : null}
      </AppCard>

      <GiftCheckoutRecoveryAction visible={!giftMode} />
      <SubscriptionCheckoutRecoveryAction
        pending={
          !giftMode && subscriptionLoaded && subscription?.checkoutInProgress === true
        }
      />

      <Pressable
        accessibilityLabel="View gifts purchased by this account"
        accessibilityRole="button"
        onPress={() => router.push("/account/sent-gifts" as any)}
        style={styles.historyButton}
      >
        <Text style={styles.historyButtonTitle}>Gifts you sent</Text>
        <Text style={styles.historyButtonText}>
          Check delivery, claim, refund, and support status for prepaid gifts without
          changing workspaces.
        </Text>
      </Pressable>

      <AppCard style={styles.freeCard}>
        <Text style={styles.eyebrow}>Ad-supported Free</Text>
        <Text style={styles.cardTitle}>Test the real GrowPath experience</Text>
        <Text style={styles.cardDesc}>
          Track {FREE_POLICY.maxTrackedGrows} grow and {FREE_POLICY.maxTrackedPlants}
          {" plant"}; use rule-based tools for other plants without tracking them; receive
          {` ${FREE_POLICY.aiCreditsPerWeek} AI credits weekly`}; join courses; publish
          one paid course; and use Forum within daily anti-spam limits. Paid accounts
          receive at least {FREE_POLICY.paidAdReductionPercentMinimum}% fewer ads and
          higher limits.
        </Text>
      </AppCard>

      {feedback ? (
        <View
          style={[
            styles.feedback,
            feedbackTone === "success" && styles.feedbackSuccess,
            feedbackTone === "error" && styles.feedbackError
          ]}
          accessibilityRole="alert"
          accessibilityLiveRegion={feedbackTone === "error" ? "assertive" : "polite"}
        >
          <Text
            style={[
              styles.feedbackText,
              feedbackTone === "success" && styles.feedbackTextSuccess,
              feedbackTone === "error" && styles.feedbackTextError
            ]}
          >
            {feedback}
          </Text>
          {subscriptionResult === "success" && authenticated && !giftMode ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Check my plan in Billing"
              onPress={() => router.push("/account/billing" as any)}
              style={[styles.helpButton, styles.retryButton]}
            >
              <Text style={styles.helpButtonTitle}>Check my plan in Billing</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      <View style={[styles.planGrid, isWide ? styles.planGridWide : null]}>
        {purchasablePlans.map((plan) => {
          const current = activePlan === plan.key && subscriptionActive;
          const loading = loadingPlan === plan.key;
          const confirmingImmediateBilling = pendingImmediatePlan === plan.key;
          const planTrialEligible =
            trialEligibleForPlan(plan.key) && !(subscriptionActive && current);
          const priceQuote = verifiedRecurringPriceQuote(
            catalogQuotes,
            plan.key,
            interval
          );
          const buttonDisabled =
            loading || current || !access.canOpenCheckout || !priceQuote;
          return (
            <AppCard key={plan.key} style={[styles.planCard, current && styles.current]}>
              <Text style={styles.eyebrow}>{plan.eyebrow}</Text>
              <Text style={styles.cardTitle}>{plan.title}</Text>
              {!giftMode ? (
                <Text style={styles.price}>
                  {formatVerifiedRecurringPrice(priceQuote)}
                  <Text style={styles.priceMeta}>
                    {` / ${interval === "monthly" ? "month" : "year"}`}
                  </Text>
                </Text>
              ) : null}
              <Text style={styles.billingNote}>
                {giftMode
                  ? `One prepaid ${interval === "monthly" ? "month" : "year"} of ${plan.title}. Starts when claimed and does not renew.`
                  : formatVerifiedRecurringBillingNote(priceQuote)}
              </Text>
              <Text style={styles.cardDesc}>{plan.description}</Text>

              <Text style={styles.sectionLabel}>Plan details</Text>
              <View style={styles.details}>
                {plan.details.map((detail) => (
                  <Text key={detail} style={styles.detail}>
                    • {detail}
                  </Text>
                ))}
              </View>

              <View style={styles.bullets}>
                {plan.bullets.map((bullet) => (
                  <Text key={bullet} style={styles.bullet}>
                    {bullet}
                  </Text>
                ))}
              </View>

              {giftMode ? (
                <GiftCheckoutReviewAction
                  labelPrefix={plan.title}
                  material={{
                    plan: plan.key,
                    interval,
                    recipientEmail: giftRecipientValue,
                    recipientName: giftRecipientName,
                    message: giftMessage,
                    ...(liveGiftSessionId
                      ? {
                          originType: "live_chat" as const,
                          liveSessionId: liveGiftSessionId
                        }
                      : {})
                  }}
                  recipientValid={giftRecipientValid}
                  configured={giftCheckoutConfigured}
                  onFeedback={handleGiftFeedback}
                  openCheckoutUrl={openCheckoutUrl}
                />
              ) : plan.key === "facility" ? (
                <>
                  <Text style={styles.helper}>
                    Facility subscriptions are billed to one workspace. Its owner can
                    review monthly and yearly billing there.
                  </Text>
                  {authenticated ? (
                    <Pressable
                      onPress={() =>
                        router.push(
                          ent.mode === "facility"
                            ? "/home/facility/select?reviewBilling=1"
                            : "/onboarding/create-facility?reviewBilling=1"
                        )
                      }
                      disabled={!ent.ready}
                      accessibilityRole="button"
                      accessibilityState={{ disabled: !ent.ready }}
                      style={[styles.button, !ent.ready && styles.buttonDisabled]}
                    >
                      <Text style={styles.buttonText}>Choose or create a Facility</Text>
                    </Pressable>
                  ) : null}
                </>
              ) : access.canOpenCheckout ? (
                <Pressable
                  onPress={() => startCheckout(plan.key, confirmingImmediateBilling)}
                  disabled={buttonDisabled}
                  accessibilityRole="button"
                  accessibilityState={{ disabled: buttonDisabled }}
                  accessibilityLabel={
                    confirmingImmediateBilling
                      ? `Continue to paid ${plan.title} checkout`
                      : planTrialEligible
                        ? `Start ${plan.title} trial checkout`
                        : `Review paid ${plan.title} checkout`
                  }
                  style={[styles.button, buttonDisabled && styles.buttonDisabled]}
                >
                  <Text style={styles.buttonText}>
                    {loading
                      ? "Starting..."
                      : current
                        ? "Current plan"
                        : confirmingImmediateBilling
                          ? `Continue — billed ${formatVerifiedRecurringPrice(priceQuote)}`
                          : planTrialEligible
                            ? `Start ${trialDays}-day trial`
                            : "Review paid checkout"}
                  </Text>
                </Pressable>
              ) : (
                <Text style={styles.helper}>
                  {subscriptionReadFailed
                    ? "Subscription status is unavailable."
                    : subscriptionLoaded
                      ? access.message
                      : "Checking current access before enabling another checkout."}
                </Text>
              )}
            </AppCard>
          );
        })}
      </View>
      {showPaymentHelp ? (
        <PaymentHelpDialog onClose={() => setShowPaymentHelp(false)} />
      ) : null}
    </AppPage>
  );
}

const createStyles = (palette: ThemePalette) =>
  StyleSheet.create({
    header: { gap: 8 },
    kicker: {
      color: palette.accent,
      fontSize: 12,
      fontWeight: "900",
      textTransform: "uppercase"
    },
    headerTitle: {
      color: palette.text,
      fontSize: 30,
      fontWeight: "900"
    },
    headerSubtitle: {
      color: palette.textMuted,
      fontSize: 14,
      fontWeight: "700",
      maxWidth: 760
    },
    segment: {
      alignSelf: "flex-start",
      backgroundColor: palette.surfaceStrong,
      borderRadius: radius.card,
      flexDirection: "row",
      gap: 4,
      marginTop: 8,
      padding: 4
    },
    segmentButton: {
      borderRadius: radius.card,
      paddingHorizontal: 12,
      paddingVertical: 8
    },
    segmentButtonActive: { backgroundColor: palette.accent },
    segmentText: { color: palette.textMuted, fontSize: 12, fontWeight: "900" },
    segmentTextActive: { color: palette.accentText },
    feedback: {
      backgroundColor: palette.accentSoft,
      borderColor: palette.info,
      borderRadius: radius.card,
      borderWidth: 1,
      padding: 12
    },
    feedbackSuccess: { borderColor: palette.success },
    feedbackError: { borderColor: palette.danger },
    feedbackText: { color: palette.text, fontWeight: "800" },
    feedbackTextSuccess: { color: palette.success },
    feedbackTextError: { color: palette.danger },
    helpButton: {
      backgroundColor: palette.surface,
      borderColor: palette.accent,
      borderRadius: radius.card,
      borderWidth: 1,
      padding: 12
    },
    helpButtonTitle: { color: palette.accent, fontWeight: "900" },
    retryButton: {
      alignSelf: "flex-start",
      justifyContent: "center",
      minHeight: 44,
      marginTop: 8
    },
    helpButtonText: { color: palette.textMuted, fontSize: 12, marginTop: 3 },
    historyButton: {
      backgroundColor: palette.surface,
      borderColor: palette.accent,
      borderRadius: radius.card,
      borderWidth: 1,
      padding: 12
    },
    historyButtonTitle: { color: palette.accent, fontWeight: "900" },
    historyButtonText: { color: palette.textMuted, fontSize: 12, marginTop: 3 },
    giftCard: { gap: 10 },
    modeBanner: {
      borderRadius: radius.card,
      borderWidth: 1,
      padding: 12
    },
    modeBannerLive: {
      backgroundColor: palette.surfaceMuted,
      borderColor: palette.warning
    },
    modeBannerTest: {
      backgroundColor: palette.accentSoft,
      borderColor: palette.success
    },
    modeBannerUnknown: {
      backgroundColor: palette.surfaceMuted,
      borderColor: palette.border
    },
    modeBannerText: { color: palette.text, fontWeight: "900" },
    modeBannerTextLive: { color: palette.warning },
    planGrid: { gap: 12 },
    planGridWide: { flexDirection: "row" },
    planCard: { flex: 1, gap: 10 },
    freeCard: { gap: 8 },
    current: { borderColor: palette.accent },
    eyebrow: {
      color: palette.accent,
      fontSize: 12,
      fontWeight: "900",
      textTransform: "uppercase"
    },
    cardTitle: { color: palette.text, fontSize: 20, fontWeight: "900" },
    helper: { color: palette.textMuted, fontSize: 12, fontWeight: "700", lineHeight: 18 },
    input: {
      backgroundColor: palette.surface,
      borderColor: palette.border,
      color: palette.text,
      borderRadius: radius.card,
      borderWidth: 1,
      fontSize: 15,
      paddingHorizontal: 12,
      paddingVertical: 10
    },
    textArea: {
      minHeight: 92,
      textAlignVertical: "top"
    },
    price: { color: palette.text, fontSize: 30, fontWeight: "900" },
    priceMeta: { color: palette.textMuted, fontSize: 13, fontWeight: "800" },
    billingNote: { color: palette.textMuted, fontSize: 12, fontWeight: "800" },
    cardDesc: { color: palette.textSoft, fontWeight: "700", lineHeight: 20 },
    sectionLabel: {
      color: palette.accent,
      fontSize: 12,
      fontWeight: "900",
      textTransform: "uppercase"
    },
    details: { gap: 4 },
    detail: { color: palette.textMuted, fontSize: 12, fontWeight: "700", lineHeight: 18 },
    bullets: { gap: 6 },
    bullet: { color: palette.textMuted, fontSize: 13, fontWeight: "800" },
    button: {
      alignItems: "center",
      backgroundColor: palette.accent,
      borderRadius: radius.card,
      marginTop: 4,
      paddingVertical: 12
    },
    buttonDisabled: { opacity: 0.55 },
    buttonText: { color: palette.accentText, fontWeight: "900" }
  });
