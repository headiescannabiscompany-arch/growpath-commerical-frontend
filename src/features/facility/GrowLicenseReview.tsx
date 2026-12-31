import React, { useLayoutEffect, useMemo, useRef, useState } from "react";
import { Platform, Pressable, Text, View } from "react-native";
import { API_URL, apiRequest } from "@/api/apiRequest";
import { useIsFocused } from "@react-navigation/native";
import { useAuth } from "@/auth/AuthContext";
import { useEntitlements } from "@/entitlements";
import { useFacility } from "@/state/useFacility";
import { useAppTheme } from "@/theme/appTheme";
import markets from "./metrcMarkets.json";

type Choice = "closed" | "choose" | "MD";
type Scope = { facilityId: string; enabled: boolean; matches: boolean };
type MarketSelection = {
  scope: Scope;
  choice: Choice;
  set: (next: Choice) => void;
};

// Keep the choice in this mounted session only. A stored state can veto an
// operator's selection, but cannot choose a market or grant sandbox access.
function useMetrcSelection(facilityId: string): MarketSelection {
  const focused = useIsFocused();
  const { selected, selectedId } = useFacility();
  const auth = useAuth();
  const ent = useEntitlements();
  const user = auth.user as {
    id?: string; _id?: string;
    cannabisVisibility?: string;
    cannabisEligible?: boolean;
    parentalLockEnabled?: boolean;
    contentControls?: { cannabisVisibility?: string; parentalLockEnabled?: boolean };
    ageAssurance?: { cannabisEligible?: boolean };
  } | null;
  const actor = user?.id || user?._id;
  // Staging login and /api/me return flat visibility controls. Older
  // sessions may carry nested controls. Either shape can veto access.
  const visibility = user?.contentControls;
  const flat = user?.cannabisVisibility;
  const nested = visibility?.cannabisVisibility;
  const shown = (flat === "show" || nested === "show") &&
    (flat === undefined || flat === "show") && (nested === undefined || nested === "show") &&
    (user?.parentalLockEnabled === undefined || user.parentalLockEnabled === false) &&
    (visibility?.parentalLockEnabled === undefined || visibility.parentalLockEnabled === false) &&
    (user?.cannabisEligible === undefined || user.cannabisEligible === true) &&
    (user?.ageAssurance?.cannabisEligible === undefined || user.ageAssurance.cannabisEligible === true);
  const raw = selected?.state;
  const state = typeof raw === "string" ? raw.trim().toUpperCase() : "";
  const matches = raw == null || state === "MD" || state === "MARYLAND";
  const enabled = Boolean(
    Platform.OS === "web" && API_URL === "https://growpath-api-staging.onrender.com" &&
    typeof window !== "undefined" && window.location?.origin === "https://growpath-web-staging.onrender.com" &&
    process.env.EXPO_PUBLIC_MARYLAND_SANDBOX_REVIEW === "grow-license" &&
    focused && auth.token && actor && /^[A-Za-z0-9_-]+$/.test(facilityId) &&
    selectedId === facilityId && selected?.id === facilityId &&
    ent.facilityId && (ent.facilityId === facilityId || ent.facilityId === selected?.canonicalFacilityId) &&
    ["OWNER", "MANAGER"].includes(ent.facilityRole ?? "") &&
    shown);
  const scope = useMemo<Scope>(() => ({ facilityId: facilityId || "", enabled, matches }), [
    facilityId, selected?.canonicalFacilityId, raw, matches, actor, auth.token,
    ent.facilityId, ent.facilityRole, enabled
  ]);
  const [saved, save] = useState<{ scope: Scope; choice: Choice } | null>(null);
  const live = useRef<Scope | null>(null);
  useLayoutEffect(() => {
    live.current = scope;
    return () => { live.current = null; };
  }, [scope]);
  const choice = saved?.scope === scope && enabled ? saved.choice : "closed";
  return {
    scope, choice,
    set(next) {
      if (live.current !== scope || !scope.enabled) return;
      if (next === "MD" && (!scope.matches || choice !== "choose")) return;
      if (next !== "MD" && next !== "choose" && next !== "closed") return;
      save(before => {
        const current = before?.scope === scope ? before.choice : "closed";
        return current === choice ? { scope, choice: next } : before;
      });
    }
  };
}

export default function GrowLicenseReview({ facilityId }: { facilityId: string }) {
  const selection = useMetrcSelection(facilityId);
  const { token } = useAuth();
  const { palette } = useAppTheme();
  const [opened, setOpened] = useState<Scope | null>(null);
  if (!selection.scope.enabled || !token) return null;
  const expanded = opened === selection.scope;
  const label = "External reporting options";
  return (
    <View style={{ gap: 8 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ expanded }}
        style={{ minHeight: 44, justifyContent: "center" }}
        onPress={() => {
          if (expanded) selection.set("closed");
          setOpened(expanded ? null : selection.scope);
        }}>
        <Text style={{ color: palette.accent, fontWeight: "700" }}>{label}</Text>
      </Pressable>
      {expanded ? (
        <MetrcMarketSelector selection={selection} facilityId={facilityId}>
          <GrowLicenseCheck facilityId={facilityId} token={token} />
        </MetrcMarketSelector>
      ) : null}
    </View>
  );
}

function MetrcMarketSelector({ selection, facilityId, children }: {
  selection: MarketSelection;
  facilityId: string;
  children: React.ReactNode;
}) {
  const { palette } = useAppTheme();
  const { scope, choice, set } = selection;
  if (!scope.enabled || scope.facilityId !== facilityId) return null;
  const ready = scope.matches && choice === "MD";
  const trigger = ready ? "Reset" : choice === "choose" ? "Cancel state selection" : "Select Metrc state";
  return (
    <View style={{ gap: 8 }}>
      <Text accessibilityRole="header" style={{ color: palette.text, fontWeight: "700" }}>
        {ready ? "Maryland sandbox" : "Metrc state or territory"}
      </Text>
      <Text style={{ color: palette.textMuted }}>
        {ready ? "Test environment only. Your Facility and operator approvals still apply." :
          scope.matches ? "Select the market for this Facility. Only the Maryland sandbox is available." :
          "This Facility’s saved state does not match Maryland. Sandbox access is unavailable."}
      </Text>
      <Pressable accessibilityRole="button" accessibilityLabel={trigger}
        accessibilityState={{ expanded: choice === "choose" }}
        onPress={() => set(ready || choice === "choose" ? "closed" : "choose")}
        style={{ minHeight: 44, justifyContent: "center" }}>
        <Text style={{ color: palette.accent, fontWeight: "700" }}>{trigger}</Text>
      </Pressable>
      {choice === "choose" ? (
        <View style={{ gap: 4 }}>
          {markets.map(row => {
            const available = row.code === "MD" && row.name === "Maryland" && scope.matches;
            const label = available ? "Maryland sandbox" : row.name + " · unavailable";
            return available ? (
              <Pressable key={row.code} accessibilityRole="button" accessibilityLabel={label}
                onPress={() => set("MD")} style={{ minHeight: 44, justifyContent: "center" }}>
                <Text style={{ color: palette.accent, fontWeight: "700" }}>{label}</Text>
              </Pressable>
            ) : (
              <Text key={row.code} style={{ color: palette.textMuted, paddingVertical: 4 }}>{label}</Text>
            );
          })}
        </View>
      ) : null}
      {ready ? children : null}
    </View>
  );
}

// Only the separately scoped Grow check may produce this listing result.
// One request per explicit state selection, even after a transport failure.
function GrowLicenseCheck({ facilityId, token }: { facilityId: string; token: string }) {
  const { palette } = useAppTheme();
  const [state, setState] = useState<"ready" | "checking" | "listed" | "unknown">("ready");
  const mounted = useRef(false);
  const started = useRef(false);
  const active = useRef<AbortController | null>(null);
  useLayoutEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      const pending = active.current;
      active.current = null;
      pending?.abort();
    };
  }, []);

  async function check() {
    if (!mounted.current || started.current) return;
    started.current = true;
    const request = new AbortController();
    active.current = request;
    setState("checking");
    let listed = false;
    try {
      const path = "/api/maryland-sandbox/facilities/" + encodeURIComponent(facilityId) + "/check";
      const bearer = token.startsWith("Bearer ") ? token : "Bearer " + token;
      const response = await apiRequest<{ success?: boolean; data?: { status?: string } }>(path, {
        auth: true, headers: { Authorization: bearer, "X-Metrc-State": "MD" },
        method: "POST", retries: 0, timeoutMs: 30000, signal: request.signal,
        redirect: "error", cache: "no-store", expectedStatus: 200, responseType: "json",
        invalidateOn401: false, notifyTransport: false, notifyTokenBalance: false
      });
      listed = response?.success === true && response.data?.status === "GROW_LICENSE_LISTED" &&
        Object.keys(response).length === 2 && Object.keys(response.data).length === 1;
    } catch {
      // Transport details and provider data stay out of the panel.
    } finally {
      if (mounted.current && active.current === request) {
        active.current = null;
        setState(listed ? "listed" : "unknown");
      }
    }
  }

  const disabled = state !== "ready";
  return (
    <View style={{ gap: 10, paddingVertical: 12 }}>
      <Text style={{ color: palette.textMuted }}>
        Check whether the Maryland sandbox lists the approved Grow license for this Facility.
        This uses one read and makes no changes.
      </Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Check Grow license"
        accessibilityState={{ busy: state === "checking", disabled }} disabled={disabled}
        onPress={() => void check()}
        style={{ minHeight: 44, padding: 12, borderRadius: 8, justifyContent: "center",
          backgroundColor: palette.accent, opacity: disabled ? 0.7 : 1 }}>
        <Text style={{ fontWeight: "700", textAlign: "center", color: palette.accentText }}>
          Check Grow license
        </Text>
      </Pressable>
      <Text accessibilityLiveRegion="polite" style={{ color: palette.text }}>
        {state === "listed"
          ? "The Maryland sandbox listed the approved Grow license. This check does not verify reporting permissions."
          : state === "unknown" ? "The Grow license could not be confirmed."
          : state === "checking" ? "Checking the listing…" : ""}
      </Text>
    </View>
  );
}
