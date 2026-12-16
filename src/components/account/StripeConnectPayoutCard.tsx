import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Picker } from "@react-native-picker/picker";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";

import {
  createConnectPayoutDashboardLink,
  getConnectPayoutStatus,
  startConnectPayoutOnboarding,
  startConnectCoursePaymentOnboarding,
  type StripeConnectPayoutStatus
} from "@/api/stripeConnect";
import AppCard from "@/components/layout/AppCard";
import { isStripeConnectPayoutReady as isPayoutReady } from "@/features/billing/stripeConnectReadiness";
import { SELLER_COUNTRIES } from "@/constants/sellerCountries";
import { useAppTheme, type ThemePalette } from "@/theme/appTheme";
import { radius } from "@/theme/theme";
import { openExternalUrl } from "@/utils/openExternalUrl";
import { useOptionalAuth } from "@/auth/AuthContext";

type StripeConnectPayoutCardProps = {
  enabled?: boolean;
  title?: string;
  titleLevel?: 1 | 2 | 3;
};

function statusLabel(status: StripeConnectPayoutStatus | null) {
  if (!status) return "Unable to verify";
  if (!status.connected) return "Not connected";
  if (isPayoutReady(status)) return "Ready";
  if (status.onboardingStatus === "restricted") return "Stripe action required";
  if (status.onboardingStatus === "pending") return "Setup in progress";
  return "Verification pending";
}

function statusDetail(status: StripeConnectPayoutStatus | null) {
  if (!status) {
    return "Stripe payout status is unavailable. Refresh to check again; no payout setting was changed.";
  }
  if (!status.connected) {
    return "Connect a Stripe payout account before receiving seller proceeds from eligible GrowPathAI sales.";
  }
  if (isPayoutReady(status)) {
    return "Stripe has verified the connected account for seller transfers and bank payouts.";
  }
  if (status.onboardingStatus === "restricted") {
    return "Stripe needs updated information before seller transfers or bank payouts can continue.";
  }
  return "Finish Stripe setup and wait for any required verification before seller transfers or bank payouts are ready.";
}

function actionLabel(status: StripeConnectPayoutStatus | null) {
  if (isPayoutReady(status)) return "Open Stripe payouts";
  if (status?.connected) return "Resume Stripe setup";
  return "Set up Stripe payouts";
}

function trustedStripeConnectUrl(value: string | null) {
  if (!value) return false;
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      ["connect.stripe.com", "accounts.stripe.com"].includes(url.hostname) &&
      !url.username &&
      !url.password &&
      !url.port
    );
  } catch {
    return false;
  }
}

function remainingRequirementCount(status: StripeConnectPayoutStatus | null) {
  if (!status) return 0;
  return (
    status.requirements.currentlyDueCount +
    status.requirements.pastDueCount +
    status.requirements.pendingVerificationCount
  );
}

function coursePaymentDetail(status: StripeConnectPayoutStatus | null) {
  switch (status?.coursePayments?.status) {
    case "ready":
      return "Course payments: Stripe capability ready.";
    case "payout_setup_required":
      return "Course payments: Set up payouts first, then use that same account for course payments.";
    case "not_requested":
      return "Course payments: Not set up. Payout readiness alone does not let you accept course payments.";
    case "pending":
      return "Course payments: Setup or Stripe verification is still pending.";
    case "restricted":
      return "Course payments: Stripe needs your attention. Resume setup to review its requirements.";
    case "unsupported":
      return "Course payments: This account needs support review. Keep your existing Stripe account; do not create a replacement.";
    case "review_required":
      return "Course payments: The earlier setup needs support review before another request.";
    default:
      return "Course payments: Unable to verify. Refresh status; payout readiness is separate.";
  }
}

export default function StripeConnectPayoutCard({
  enabled = true,
  title = "Stripe seller payouts",
  titleLevel = 2
}: StripeConnectPayoutCardProps) {
  const { palette } = useAppTheme();
  const styles = useMemo(() => createStyles(palette), [palette]);
  const [status, setStatus] = useState<StripeConnectPayoutStatus | null>(null);
  const [loading, setLoading] = useState(enabled);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [country, setCountry] = useState("");
  const [courseConfirmed, setCourseConfirmed] = useState(false);
  const [courseConfirmationFocused, setCourseConfirmationFocused] = useState(false);
  const [courseUncertain, setCourseUncertain] = useState(false);
  const auth = useOptionalAuth();
  const identity = String(auth?.user?.id || auth?.user?._id || "");
  const scope = useMemo(
    () => ({
      active: true,
      courseSessionReady:
        enabled && Boolean(identity && auth?.token) && auth?.isHydrating !== true
    }),
    [enabled, identity, auth?.token, auth?.isHydrating]
  );
  const currentScope = useRef(scope);
  if (currentScope.current !== scope) {
    currentScope.current.active = false;
    currentScope.current = scope;
  }
  const inFlight = useRef<object | null>(null);

  const loadStatus = useCallback(async () => {
    if (!enabled) return;
    setLoading(true);
    setError("");
    setCourseConfirmed(false);
    try {
      const nextStatus = await getConnectPayoutStatus();
      if (!scope.active) return;
      setStatus(nextStatus);
      setCourseUncertain(false);
    } catch (nextError: any) {
      if (!scope.active) return;
      setStatus(null);
      setError(
        nextError?.message ||
          "Stripe payout status could not be verified. No payout setting was changed."
      );
    } finally {
      if (scope.active) setLoading(false);
    }
  }, [enabled, scope]);

  useEffect(() => {
    let active = true;
    scope.active = true;
    setStatus(null);
    setBusy(false);
    setFeedback("");
    setCountry("");
    setCourseConfirmed(false);
    setCourseUncertain(false);
    if (!enabled) {
      setLoading(false);
      return () => {
        active = false;
      };
    }
    setLoading(true);
    setError("");
    void getConnectPayoutStatus()
      .then((nextStatus) => {
        if (active && scope.active) setStatus(nextStatus);
      })
      .catch((nextError: any) => {
        if (!active || !scope.active) return;
        setStatus(null);
        setError(
          nextError?.message ||
            "Stripe payout status could not be verified. No payout setting was changed."
        );
      })
      .finally(() => {
        if (active && scope.active) setLoading(false);
      });
    return () => {
      active = false;
      scope.active = false;
    };
  }, [enabled, scope]);

  if (!enabled) return null;

  const ready = isPayoutReady(status);
  const remaining = remainingRequirementCount(status);
  const needsCountry = status !== null && !status.connected;
  const countrySelected = SELLER_COUNTRIES.some((item) => item.code === country);
  const actionDisabled = busy || loading || !status || (needsCountry && !countrySelected);
  const courseAction =
    status?.connected &&
    (status.coursePayments?.canStart || status.coursePayments?.canResume);
  const courseDisabled =
    busy || loading || !courseConfirmed || courseUncertain || !scope.courseSessionReady;

  async function handleProviderAction() {
    if (actionDisabled) return;
    setBusy(true);
    setError("");
    setFeedback("");
    try {
      const result = ready
        ? await createConnectPayoutDashboardLink()
        : await startConnectPayoutOnboarding(needsCountry ? country : undefined);
      if (!scope.active) return;
      if (!trustedStripeConnectUrl(result.url)) {
        throw new Error("Stripe returned an invalid payout-management link.");
      }
      if (!ready) setStatus(result.status);
      await openExternalUrl(result.url!);
      setFeedback(
        ready
          ? "Stripe opened for verified balance and bank-payout management."
          : "Stripe setup opened. Refresh this status after returning to GrowPathAI."
      );
    } catch (nextError: any) {
      if (!scope.active) return;
      setError(
        nextError?.message ||
          (ready
            ? "Stripe payout management could not be opened."
            : "Stripe payout setup could not be opened.")
      );
    } finally {
      if (scope.active) setBusy(false);
    }
  }

  async function handleCourseSetup() {
    if (!courseAction || courseDisabled || inFlight.current === scope) return;
    inFlight.current = scope;
    setBusy(true);
    setError("");
    setFeedback("");
    setCourseConfirmed(false);
    try {
      const result = await startConnectCoursePaymentOnboarding(auth!.token!);
      if (!scope.active) return;
      setStatus(result.status);
      if (result.status.coursePayments?.status === "ready" && !result.url) {
        setFeedback(
          "Stripe reports the course-payment capability ready. No course was published and gifting was not enabled."
        );
        return;
      }
      if (!trustedStripeConnectUrl(result.url))
        throw new Error("Course-payment setup link could not be verified.");
      await openExternalUrl(result.url!);
      if (!scope.active) return;
      setFeedback(
        "Course-payment setup opened on your existing Stripe account. Refresh status when you return."
      );
    } catch {
      if (!scope.active) return;
      setCourseUncertain(true);
      setError(
        "Course-payment setup could not be confirmed. Refresh Stripe status before retrying the same account. Do not create another account."
      );
    } finally {
      if (inFlight.current === scope) inFlight.current = null;
      if (scope.active) setBusy(false);
    }
  }

  return (
    <AppCard title={title} titleLevel={titleLevel} accessibilityLabel={title}>
      {loading ? (
        <View accessibilityLiveRegion="polite" style={styles.loadingRow}>
          <ActivityIndicator color={palette.accent} />
          <Text style={styles.body}>Checking Stripe payout status...</Text>
        </View>
      ) : (
        <>
          <View style={styles.statusRow}>
            <Text style={styles.statusLabel}>Stripe-verified status</Text>
            <Text
              style={[
                styles.statusValue,
                ready
                  ? styles.ready
                  : status?.onboardingStatus === "restricted"
                    ? styles.warning
                    : null
              ]}
            >
              {statusLabel(status)}
            </Text>
          </View>
          <Text style={styles.body}>{statusDetail(status)}</Text>
          {status?.connected ? (
            <View style={styles.factRow}>
              <Text style={styles.fact}>
                Seller transfers: {status.transfersEnabled ? "Ready" : "Not ready"}
              </Text>
              <Text style={styles.fact}>
                Bank payouts: {status.payoutsEnabled ? "Ready" : "Not ready"}
              </Text>
            </View>
          ) : null}
          {remaining > 0 ? (
            <Text style={styles.requirementText}>
              Stripe requirements awaiting action or verification: {remaining}
            </Text>
          ) : null}
          <Text style={styles.note}>
            GrowPathAI records eligible seller earnings. Stripe is the source of truth for
            connected-account readiness, balances, and bank-payout status.
          </Text>
          <View style={styles.countrySection}>
            <Text style={styles.statusLabel}>Course payments</Text>
            <Text style={styles.body}>{coursePaymentDetail(status)}</Text>
            <Text style={styles.note}>
              Payment setup is optional for free courses. It does not approve every course
              or market, publish content, enable gifting, or change your plan or credits.
            </Text>
            {courseAction ? (
              <>
                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityLabel="I want to set up course payments on my existing Stripe account"
                  accessibilityHint="Select this option, then choose Set up course payments. Selecting it alone does not contact Stripe."
                  accessibilityState={{
                    checked: courseConfirmed,
                    disabled: busy || courseUncertain
                  }}
                  aria-checked={courseConfirmed}
                  disabled={busy || courseUncertain}
                  onFocus={() => setCourseConfirmationFocused(true)}
                  onBlur={() => setCourseConfirmationFocused(false)}
                  onPress={() => setCourseConfirmed((value) => !value)}
                  style={[
                    styles.courseConfirmation,
                    courseConfirmed && styles.courseConfirmationSelected,
                    courseConfirmationFocused && styles.courseConfirmationFocused
                  ]}
                >
                  <View
                    accessible={false}
                    accessibilityElementsHidden
                    importantForAccessibility="no-hide-descendants"
                    aria-hidden
                    testID="course-payment-confirmation-box"
                    style={[
                      styles.courseConfirmationBox,
                      courseConfirmed && styles.courseConfirmationBoxSelected
                    ]}
                  >
                    {courseConfirmed ? (
                      <Text style={styles.courseConfirmationCheck}>✓</Text>
                    ) : null}
                  </View>
                  <Text style={styles.courseConfirmationLabel}>
                    I want to set up course payments on my existing Stripe account.
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={
                    status?.coursePayments?.canResume
                      ? "Resume course-payment setup"
                      : "Set up course payments"
                  }
                  accessibilityState={{ disabled: courseDisabled }}
                  disabled={courseDisabled}
                  onPress={() => void handleCourseSetup()}
                  style={[styles.secondaryButton, courseDisabled && styles.disabled]}
                >
                  <Text style={styles.secondaryButtonText}>
                    {status?.coursePayments?.canResume
                      ? "Resume course-payment setup"
                      : "Set up course payments"}
                  </Text>
                </Pressable>
              </>
            ) : null}
          </View>
          {needsCountry ? (
            <View style={styles.countrySection}>
              <Text style={styles.statusLabel}>Seller country</Text>
              <Text style={styles.note}>
                Choose where your business is based. Stripe verifies eligibility. This
                choice is kept when retrying setup.
              </Text>
              <Picker
                accessibilityLabel="Seller country"
                enabled={!busy && !loading}
                selectedValue={country}
                onValueChange={(value) => setCountry(String(value))}
                style={styles.countryPicker}
              >
                <Picker.Item label="Choose your country" value="" />
                {SELLER_COUNTRIES.map((item) => (
                  <Picker.Item key={item.code} label={item.label} value={item.code} />
                ))}
              </Picker>
            </View>
          ) : null}
          {error ? (
            <Text
              accessibilityLiveRegion="assertive"
              accessibilityRole="alert"
              style={styles.error}
            >
              {error}
            </Text>
          ) : null}
          {feedback ? (
            <Text accessibilityLiveRegion="polite" style={styles.success}>
              {feedback}
            </Text>
          ) : null}
          <View style={styles.actions}>
            {status ? (
              <Pressable
                accessibilityLabel={actionLabel(status)}
                accessibilityRole="button"
                accessibilityState={{ disabled: actionDisabled }}
                disabled={actionDisabled}
                onPress={() => void handleProviderAction()}
                style={[styles.primaryButton, actionDisabled && styles.disabled]}
                testID="stripe-connect-provider-action"
              >
                <Text style={styles.primaryButtonText}>
                  {busy ? "Opening Stripe..." : actionLabel(status)}
                </Text>
              </Pressable>
            ) : null}
            <Pressable
              accessibilityLabel="Refresh Stripe payout status"
              accessibilityRole="button"
              accessibilityState={{ disabled: busy || loading }}
              disabled={busy || loading}
              onPress={() => void loadStatus()}
              style={[styles.secondaryButton, (busy || loading) && styles.disabled]}
            >
              <Text style={styles.secondaryButtonText}>
                {loading ? "Refreshing..." : "Refresh Stripe status"}
              </Text>
            </Pressable>
          </View>
        </>
      )}
    </AppCard>
  );
}

function createStyles(palette: ThemePalette) {
  return StyleSheet.create({
    loadingRow: { alignItems: "center", flexDirection: "row", gap: 10 },
    statusRow: {
      alignItems: "center",
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
      justifyContent: "space-between"
    },
    statusLabel: { color: palette.textMuted, fontSize: 13, fontWeight: "700" },
    countrySection: { marginTop: 14 },
    countryPicker: {
      backgroundColor: palette.surface,
      color: palette.text,
      borderColor: palette.border,
      borderWidth: 1,
      borderRadius: radius.card,
      marginTop: 8,
      minHeight: 44
    },
    statusValue: { color: palette.text, fontSize: 14, fontWeight: "900" },
    ready: { color: palette.success },
    warning: { color: palette.warning },
    body: { color: palette.text, lineHeight: 20, marginTop: 8 },
    factRow: { flexDirection: "row", flexWrap: "wrap", gap: 12, marginTop: 10 },
    fact: { color: palette.textMuted, fontSize: 13, fontWeight: "700" },
    requirementText: { color: palette.warning, fontWeight: "700", marginTop: 10 },
    note: { color: palette.textSoft, fontSize: 13, lineHeight: 19, marginTop: 10 },
    courseConfirmation: {
      alignItems: "center",
      backgroundColor: palette.surface,
      borderColor: palette.accent,
      borderRadius: radius.card,
      borderWidth: 2,
      flexDirection: "row",
      gap: 12,
      marginTop: 14,
      marginBottom: 12,
      minHeight: 64,
      padding: 14
    },
    courseConfirmationSelected: { backgroundColor: palette.accentSoft },
    courseConfirmationFocused: {
      outlineColor: palette.text,
      outlineOffset: 3,
      outlineStyle: "solid",
      outlineWidth: 2
    } as any,
    courseConfirmationBox: {
      alignItems: "center",
      backgroundColor: palette.surface,
      borderColor: palette.accent,
      borderRadius: 4,
      borderWidth: 2,
      flexShrink: 0,
      height: 28,
      justifyContent: "center",
      width: 28
    },
    courseConfirmationBoxSelected: { backgroundColor: palette.accent },
    courseConfirmationCheck: {
      color: palette.accentText,
      fontSize: 20,
      fontWeight: "900",
      lineHeight: 24
    },
    courseConfirmationLabel: {
      color: palette.text,
      flex: 1,
      flexShrink: 1,
      fontSize: 16,
      fontWeight: "700",
      lineHeight: 24
    },
    error: { color: palette.danger, fontWeight: "700", lineHeight: 20, marginTop: 10 },
    success: {
      color: palette.success,
      fontWeight: "700",
      lineHeight: 20,
      marginTop: 10
    },
    actions: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 14 },
    primaryButton: {
      alignItems: "center",
      backgroundColor: palette.accent,
      borderRadius: radius.card,
      flexGrow: 1,
      minHeight: 42,
      minWidth: 180,
      justifyContent: "center",
      paddingHorizontal: 14,
      paddingVertical: 10
    },
    primaryButtonText: { color: palette.accentText, fontWeight: "900" },
    secondaryButton: {
      alignItems: "center",
      backgroundColor: palette.surface,
      borderColor: palette.accent,
      borderRadius: radius.card,
      borderWidth: 1,
      flexGrow: 1,
      minHeight: 42,
      minWidth: 180,
      justifyContent: "center",
      paddingHorizontal: 14,
      paddingVertical: 10
    },
    secondaryButtonText: { color: palette.link, fontWeight: "900" },
    disabled: { opacity: 0.55 }
  });
}
