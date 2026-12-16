import React, { useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useRouter } from "expo-router";

import { getTokenBalance } from "../api/tokens";
import { useAuth } from "../auth/AuthContext";
import { radius } from "../theme/theme";
import { useAppTheme } from "../theme/appTheme";
import { subscribeToTokenBalanceChange } from "../utils/tokenBalanceEvents";

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const readCreditAmount = (value) => {
  if (typeof value !== "number" && (typeof value !== "string" || !value.trim()))
    return null;
  const amount = Number(value);
  return Number.isFinite(amount) && amount >= 0 ? amount : null;
};

/**
 * @param {{
 *   onPress?: () => void,
 *   interactive?: boolean,
 *   workspaceType?: "personal" | "commercial" | "facility",
 *   facilityId?: string,
 *   workspaceName?: string
 * }} props
 */
export default function TokenBalanceWidget({
  onPress = undefined,
  interactive = true,
  workspaceType = "personal",
  facilityId = "",
  workspaceName = ""
}) {
  const router = useRouter();
  const auth = useAuth();
  const { palette } = useAppTheme();
  const styles = useMemo(() => createTokenBalanceStyles(palette), [palette]);
  const normalizedWorkspaceType = String(workspaceType || "personal").toLowerCase();
  const facilityScoped = workspaceType === "facility";
  const commercialScoped = normalizedWorkspaceType === "commercial";
  const normalizedFacilityId = String(facilityId || "").trim();
  const [balance, setBalance] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [allowanceMismatch, setAllowanceMismatch] = useState(false);
  const [refreshVersion, setRefreshVersion] = useState(0);
  const stalePaidRetryTokenRef = useRef("");
  const accountStateKey = [
    auth?.token || "",
    auth?.user?.plan || "",
    auth?.user?.subscriptionStatus || "",
    auth?.ctx?.plan || "",
    auth?.ctx?.subscriptionStatus || ""
  ].join("|");
  const scopeStateKey = [
    workspaceType,
    normalizedFacilityId,
    workspaceName,
    auth?.ctx?.facilityPlan || "",
    auth?.ctx?.facilitySubscriptionStatus || ""
  ].join("|");
  const authToken = String(auth?.token || "");
  const stalePaidRetryKey = `${authToken}|${scopeStateKey}`;
  const retryMe = auth?.retryMe;
  const subscriptionStatus = String(
    facilityScoped
      ? auth?.ctx?.facilitySubscriptionStatus || ""
      : auth?.user?.subscriptionStatus || auth?.ctx?.subscriptionStatus || ""
  ).toLowerCase();
  const requestedPlan = String(
    facilityScoped
      ? auth?.ctx?.facilityPlan || "facility"
      : auth?.ctx?.requestedPlan || auth?.ctx?.plan || auth?.user?.plan || "free"
  ).toLowerCase();
  const hasPaidAccess =
    ["active", "trial", "trialing"].includes(subscriptionStatus) &&
    requestedPlan !== "free";

  useEffect(
    () =>
      subscribeToTokenBalanceChange(() => {
        setRefreshVersion((version) => version + 1);
      }),
    []
  );

  useEffect(() => {
    let alive = true;

    async function load() {
      if (facilityScoped && !normalizedFacilityId) {
        setBalance(null);
        setLoadFailed(false);
        setAllowanceMismatch(false);
        setLoading(false);
        return;
      }
      setLoading(true);
      setLoadFailed(false);
      setAllowanceMismatch(false);
      setBalance(null);
      try {
        const requestOptions = {
          timeoutMs: 8000,
          ...(facilityScoped
            ? {
                params: {
                  workspaceType: "facility",
                  facilityId: normalizedFacilityId
                }
              }
            : commercialScoped
              ? {
                  params: {
                    workspaceType: "commercial"
                  }
                }
              : {})
        };
        let res = await getTokenBalance(undefined, requestOptions);
        let nextBalance = res?.data ?? res;
        const hasStaleFreeAllowance =
          hasPaidAccess && Number(nextBalance?.maxTokens) <= 5;

        if (
          hasStaleFreeAllowance &&
          stalePaidRetryTokenRef.current !== stalePaidRetryKey
        ) {
          stalePaidRetryTokenRef.current = stalePaidRetryKey;
          await retryMe?.();
          res = await getTokenBalance(undefined, requestOptions);
          nextBalance = res?.data ?? res;
        }

        if (alive) {
          setBalance(nextBalance);
          setAllowanceMismatch(hasPaidAccess && Number(nextBalance?.maxTokens) <= 5);
        }
      } catch (err) {
        console.error("Failed to load token balance:", err);
        if (alive) setLoadFailed(true);
      } finally {
        if (alive) setLoading(false);
      }
    }

    load();
    return () => {
      alive = false;
    };
  }, [
    accountStateKey,
    authToken,
    facilityScoped,
    hasPaidAccess,
    normalizedFacilityId,
    refreshVersion,
    retryMe,
    scopeStateKey,
    stalePaidRetryKey,
    commercialScoped
  ]);

  const { aiTokens, maxTokens, percentage, isLow, missingMax, hasBalance } =
    useMemo(() => {
      const rawMax = readCreditAmount(balance?.maxTokens);
      const hasValidMax = rawMax !== null && rawMax > 0;
      const resolvedMax = hasValidMax ? rawMax : null;
      const resolvedCurrent = readCreditAmount(balance?.aiTokens);
      const hasValidBalance = resolvedCurrent !== null && hasValidMax;

      const pct = hasValidBalance
        ? clamp((resolvedCurrent / resolvedMax) * 100, 0, 100)
        : 0;

      return {
        aiTokens: resolvedCurrent,
        maxTokens: resolvedMax,
        percentage: pct,
        isLow: hasValidBalance && pct < 30,
        missingMax: !hasValidMax,
        hasBalance: hasValidBalance
      };
    }, [balance]);

  useEffect(() => {
    if (balance && missingMax) {
      console.error("Token balance missing maxTokens value", balance);
    }
  }, [balance, missingMax]);

  const needsFacility = facilityScoped && !normalizedFacilityId;
  const balanceAvailable = !needsFacility && !loading && !loadFailed && hasBalance;
  const balanceLabel = needsFacility
    ? "Select a Facility"
    : loading
      ? "Checking balance..."
      : balanceAvailable
        ? `${aiTokens} / ${maxTokens}`
        : "Balance unavailable";
  const refillCopy = needsFacility
    ? "Select a Facility to view and use its AI-credit balance."
    : loading
      ? null
      : !balanceAvailable
        ? "Live balance is unavailable. No estimated balance is being shown."
        : balance?.refillDescription || "Your configured allowance refreshes weekly.";
  const usageCopy =
    "AI credits pay for real model work. Rule-based calculators and fallbacks are free; Plant Diagnose uses 3 credits and provider-backed text help uses 1.";
  const verifiedPlanCopy = balance?.plan
    ? `${facilityScoped ? "Facility" : commercialScoped ? "Commercial" : "Server"} plan: ${String(balance.plan).toUpperCase()} (${balance.subscriptionStatus || "unknown status"}); ${maxTokens ?? "-"} weekly credits from ${balance.allowanceSource || "plan"}.`
    : null;
  const weeklyUsageCopy = balance?.usage
    ? `Used this week: ${Number(balance.usage.creditsUsed || 0)} credits across ${Number(balance.usage.billedRequests || 0)} billed requests; ${Number(balance.usage.creditsRefunded || 0)} credits refunded.`
    : null;

  const Container = interactive ? TouchableOpacity : View;
  const detailsHref = facilityScoped
    ? normalizedFacilityId
      ? `/ai/how-it-works?workspaceType=facility&facilityId=${encodeURIComponent(normalizedFacilityId)}`
      : "/ai/how-it-works?workspaceType=facility"
    : commercialScoped
      ? "/ai/how-it-works?workspaceType=commercial"
      : "/ai/how-it-works";

  return (
    <Container
      style={[styles.container, balanceAvailable && isLow && styles.containerLow]}
      {...(interactive ? { onPress: onPress || (() => router.push(detailsHref)) } : {})}
    >
      <View style={styles.headerRow}>
        <View style={styles.iconContainer}>
          <Text style={styles.icon}>AI</Text>
        </View>
        <View style={styles.headerContent}>
          <Text style={styles.label}>
            {facilityScoped
              ? "Facility AI Credits"
              : commercialScoped
                ? "Commercial AI Credits"
                : "AI Credits"}
          </Text>
          <Text style={styles.balance}>{balanceLabel}</Text>
        </View>
        {balanceAvailable ? (
          <View testID="token-balance-meter" style={styles.barContainer}>
            <View
              style={[styles.bar, { width: `${percentage}%` }, isLow && styles.barLow]}
            />
          </View>
        ) : null}
      </View>

      <View style={styles.details}>
        <Text style={styles.description}>{usageCopy}</Text>
        {verifiedPlanCopy ? (
          <Text style={styles.description}>{verifiedPlanCopy}</Text>
        ) : null}
        {facilityScoped && workspaceName ? (
          <Text style={styles.description}>Balance owner: {workspaceName}.</Text>
        ) : null}
        {weeklyUsageCopy ? (
          <Text style={styles.description}>{weeklyUsageCopy}</Text>
        ) : null}
        {loading ? (
          <Text style={styles.description}>Checking live AI-credit balance...</Text>
        ) : null}
        {refillCopy ? <Text style={styles.description}>{refillCopy}</Text> : null}
        {allowanceMismatch ? (
          <Text style={styles.syncWarning}>
            {facilityScoped ? "The Facility" : "Your paid or trial plan"} is active, but
            the server is still reporting the free 5-credit allowance. Refresh plan status
            before using AI credits.
          </Text>
        ) : null}
        {balance?.usage && !balance.usage.reconciled ? (
          <Text style={styles.syncWarning}>
            Balance and usage ledger differ by {balance.usage.ledgerDifference} credits.
            Report this account for reconciliation before using more AI credits.
          </Text>
        ) : null}
      </View>

      {interactive ? (
        <View style={styles.ctaRow}>
          <Text style={styles.ctaText}>See how AI credits work</Text>
        </View>
      ) : null}
    </Container>
  );
}

export function createTokenBalanceStyles(palette) {
  return StyleSheet.create({
    container: {
      backgroundColor: palette.surface,
      borderRadius: radius.card,
      padding: 16,
      marginVertical: 8,
      borderWidth: 2,
      borderColor: palette.border
    },
    containerLow: {
      borderColor: palette.danger
    },
    headerRow: {
      flexDirection: "row",
      alignItems: "center",
      marginBottom: 12
    },
    iconContainer: {
      width: 44,
      height: 44,
      borderRadius: radius.pill,
      borderWidth: 1,
      backgroundColor: palette.surfaceMuted,
      borderColor: palette.border,
      justifyContent: "center",
      alignItems: "center",
      marginRight: 12
    },
    icon: {
      color: palette.accent,
      fontSize: 14,
      fontWeight: "900"
    },
    headerContent: {
      flex: 1
    },
    label: {
      color: palette.textMuted,
      fontSize: 14,
      marginBottom: 2
    },
    balance: {
      color: palette.text,
      fontSize: 20,
      fontWeight: "700"
    },
    barContainer: {
      width: 96,
      height: 8,
      backgroundColor: palette.border,
      borderRadius: radius.pill,
      overflow: "hidden",
      marginLeft: 12
    },
    bar: {
      backgroundColor: palette.accent,
      height: "100%",
      borderRadius: radius.pill
    },
    barLow: {
      backgroundColor: palette.danger
    },
    details: {
      marginBottom: 12
    },
    description: {
      fontSize: 14,
      color: palette.textMuted,
      lineHeight: 20
    },
    syncWarning: {
      color: palette.warning,
      fontSize: 13,
      fontWeight: "800",
      lineHeight: 19,
      marginTop: 8
    },
    ctaRow: {
      flexDirection: "row",
      justifyContent: "flex-end"
    },
    ctaText: {
      fontSize: 14,
      fontWeight: "600",
      color: palette.link
    }
  });
}
