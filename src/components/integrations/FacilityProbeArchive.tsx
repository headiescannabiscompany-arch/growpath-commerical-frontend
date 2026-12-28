import { FacilityProbeAccess } from "./FacilityProbeAccess";
import React, { useLayoutEffect, useMemo, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useIsFocused } from "@react-navigation/native";
import { useAuth } from "@/auth/AuthContext";
import { useAppTheme, type ThemePalette } from "@/theme/appTheme";
import { radius } from "@/theme/theme";
import {
  archiveEnabled, createSensorArchive, type ArchivePage, type ArchiveScope
} from "@/api/facilitySensorArchive";
import { FacilityProbeRemoval } from "./FacilityProbeRemoval";

export function FacilityProbeArchive() {
  return archiveEnabled() ? <SignedArchive /> : null;
}

function SignedArchive() {
  const auth = useAuth();
  const focused = useIsFocused();
  const id = auth.user?.id ?? auth.user?._id;
  const token = typeof auth.token === "string" ? auth.token.replace(/^Bearer /, "") : "";
  // Discard the whole browser on session changes, without putting a token in a React key.
  const session = useMemo(() => ({ token }), [id, token, auth.user, auth.ctx]);
  const [bound, setBound] = useState(session);
  useLayoutEffect(() => { setBound(session); }, [session]);
  if (session !== bound || !focused || auth.isAuthed !== true || auth.isHydrating !== false ||
      auth.meStatus !== "ready" || auth.meError != null || typeof id !== "string" ||
      !/^[0-9a-f]{24}$/.test(id) || (auth.user?._id != null && auth.user._id !== id) ||
      !/^[\x21-\x7e]{1,8192}$/.test(token) || token.startsWith("local-preview-")) return null;
  return (
    <FacilityProbeAccess token={token} operatorId={id}>
      {current => <ArchiveBrowser token={token} current={current} />}
    </FacilityProbeAccess>
  );
}

type ViewState =
  | { kind: "closed" | "loading" | "failed" | "denied" }
  | { kind: "list"; page: ArchivePage }
  | { kind: "selected"; scope: ArchiveScope; page: ArchivePage };

function displayScope(scope: ArchiveScope) {
  return scope.facilityName + " / " + scope.growName + (scope.archived ? " (archived)" : " (active)");
}
function readingLabel(key: string, n: number) {
  switch (key) {
    case "ph": return "pH " + n;
    case "waterPct": return "Water " + n + "%";
    case "ecMsCm": return "EC " + n + " mS/cm";
    case "solutionTempC": return "Solution temperature " + n + " °C";
    case "rootTempC": return "Root temperature " + n + " °C";
    default: return "";
  }
}

function ArchiveBrowser({ token, current }: { token: string; current: () => boolean }) {
  const { palette } = useAppTheme();
  const styles = useMemo(() => archiveStyles(palette), [palette]);
  const initial = useRef<ViewState>({ kind: "closed" });
  const [view, setView] = useState<ViewState>(initial.current);
  const live = useRef<ViewState | null>(view);
  const request = useRef<AbortController | null>(null);
  const client = useMemo(() => createSensorArchive(token, () => current() && live.current !== null), [token, current]);
  useLayoutEffect(() => {
    live.current = initial.current;
    return () => {
      live.current = null;
      request.current?.abort();
      request.current = null;
    };
  }, [client]);

  // Consume each rendered action once. A stale page cannot select a grow after
  // closing the archive, changing pages or leaving the account screen.
  function show(next: ViewState) {
    live.current = next;
    setView(next);
  }
  async function load(next = false) {
    if (live.current !== view || request.current) return;
    const active = new AbortController();
    request.current = active;
    show({ kind: "loading" });
    const page = await client.list(active.signal, next);
    if (request.current !== active || active.signal.aborted) return;
    request.current = null;
    show(page ? { kind: "list", page } : { kind: "failed" });
  }
  function action(label: string, run: () => void, detail?: string) {
    return <Pressable accessibilityRole="button" accessibilityLabel={detail} style={styles.secondaryAction}
      onPress={() => { if (live.current === view) run(); }}>
      <Text style={styles.secondaryActionText}>{label}</Text>
    </Pressable>;
  }
  function references(scope: ArchiveScope) {
    return <Text style={styles.body}>Facility {scope.facilityId}{"\n"}Grow {scope.targetRef}</Text>;
  }
  if (view.kind === "selected") {
    const { scope, page } = view;
    const selected = () => live.current === view;
    return <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.cardTitle}>{displayScope(scope)}</Text>
      {references(scope)}
      <FacilityProbeRemoval name={scope.growName} probe="" facilityId={scope.facilityId}
        targetRef={scope.targetRef} styles={styles}
        send={client.removal(scope, selected, () => show({ kind: "denied" }))}
        backLabel="Back to saved grows" back={refresh => {
          if (!selected()) return;
          if (refresh) void load();
          else show({ kind: "list", page });
        }}
        readingLabel={readingLabel} />
    </View>;
  }
  return <View style={styles.card}>
    <Text accessibilityRole="header" style={styles.cardTitle}>Facility sensor archive</Text>
    <Text style={styles.body}>
      Current Facility owners can view saved probe readings and review individual readings for deletion,
      even after a plan ends. You can’t add or edit readings here.
    </Text>
    {view.kind === "denied" && <Text accessibilityLiveRegion="polite" style={styles.body}>
      Couldn’t verify owner access. Check saved readings before trying to delete again.
    </Text>}
    {(view.kind === "closed" || view.kind === "denied") &&
      action("Find saved grows", () => void load())}
    {view.kind === "loading" && <Text accessibilityLiveRegion="polite" style={styles.body}>Checking ownership…</Text>}
    {view.kind === "failed" && <>
      <Text accessibilityLiveRegion="polite" style={styles.body}>Couldn’t verify your saved grows.</Text>
      {action("Try again", () => void load())}
    </>}
    {view.kind === "list" && <>
      {!view.page.scopes.length && <Text style={styles.body}>No saved grows found on this page.</Text>}
      {view.page.scopes.map(scope => <View key={scope.facilityId + scope.targetRef}>
        {action("View " + displayScope(scope), () => show({ kind: "selected", scope, page: view.page }),
          "View " + displayScope(scope) + ", Facility " + scope.facilityId + ", grow " + scope.targetRef)}
        {references(scope)}
      </View>)}
      {view.page.more && action("Next grows", () => void load(true))}
      {action("Refresh from first page", () => void load())}
    </>}
    {view.kind !== "closed" && action("Close sensor archive", () => {
      request.current?.abort();
      request.current = null;
      show({ kind: "closed" });
    })}
  </View>;
}

function archiveStyles(palette: ThemePalette) {
  return StyleSheet.create({
    card: { gap: 12, backgroundColor: palette.surface, padding: 12, borderRadius: radius.card },
    cardTitle: { color: palette.text, fontWeight: "800", fontSize: 16 },
    body: { color: palette.textMuted, fontSize: 14, lineHeight: 20 },
    secondaryAction: { paddingVertical: 12, minHeight: 44 },
    secondaryActionText: { color: palette.link, fontWeight: "700", fontSize: 15 }
  });
}
