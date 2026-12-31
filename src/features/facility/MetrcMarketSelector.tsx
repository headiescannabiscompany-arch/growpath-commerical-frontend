import React, { useLayoutEffect, useMemo, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { useIsFocused } from "@react-navigation/native";
import { useAuth } from "@/auth/AuthContext";
import { useEntitlements } from "@/entitlements";
import { useFacility } from "@/state/useFacility";
import { useAppTheme } from "@/theme/appTheme";
import markets from "./metrcMarkets.json";

type Choice = "closed" | "choose" | "MD";
type Scope = { facilityId: string; enabled: boolean; matches: boolean };
export type MarketSelection = {
  scope: Scope;
  choice: Choice;
  set: (next: Choice) => void;
};

// Keep the choice in this mounted session only. A stored state can veto an
// operator's selection, but cannot choose a market or grant sandbox access.
export function useMetrcSelection(facilityId: string | null | undefined, visible: boolean): MarketSelection {
  const focused = useIsFocused();
  const { selected, selectedId } = useFacility();
  const auth = useAuth();
  const ent = useEntitlements();
  const user = auth.user as {
    id?: string; _id?: string;
    contentControls?: { cannabisVisibility?: string; parentalLockEnabled?: boolean };
    ageAssurance?: { cannabisEligible?: boolean };
  } | null;
  const actor = user?.id || user?._id;
  const visibility = user?.contentControls;
  const raw = selected?.state;
  const state = typeof raw === "string" ? raw.trim().toUpperCase() : "";
  const matches = raw == null || state === "MD" || state === "MARYLAND";
  const enabled = Boolean(visible && focused && auth.token && actor && facilityId &&
    selectedId === facilityId && selected?.id === facilityId &&
    ent.facilityId && (ent.facilityId === facilityId || ent.facilityId === selected?.canonicalFacilityId) &&
    ["OWNER", "MANAGER"].includes(ent.facilityRole ?? "") &&
    visibility?.cannabisVisibility === "show" && visibility.parentalLockEnabled !== true &&
    user?.ageAssurance?.cannabisEligible !== false);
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

export default function MetrcMarketSelector({ selection, facilityId, rowsOnly, children }: {
  selection: MarketSelection;
  facilityId: string;
  rowsOnly?: boolean;
  children: React.ReactNode;
}) {
  const { palette } = useAppTheme();
  const { scope, choice, set } = selection;
  if (!scope.enabled || scope.facilityId !== facilityId) return null;
  const ready = scope.matches && choice === "MD";
  if (rowsOnly) return ready ? <>{children}</> : null;
  const trigger = ready ? "Change Metrc state" : choice === "choose" ? "Cancel state selection" : "Select Metrc state";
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
        onPress={() => set(choice === "choose" ? "closed" : "choose")}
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
