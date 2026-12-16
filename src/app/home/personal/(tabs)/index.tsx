import React, { useCallback, useMemo, useState } from "react";
import { useFocusEffect } from "@react-navigation/native";
import { Link, useRouter } from "expo-router";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";

import { getDiagnosisHistory } from "@/api/diagnose";
import { listPublicFieldObservations } from "@/api/fieldStudies";
import { listPersonalGrows } from "@/api/grows";
import { listPersonalLogs } from "@/api/logs";
import { listPersonalPlants } from "@/api/plants";
import { listPersonalTasks } from "@/api/tasks";
import { listTelemetrySources } from "@/api/telemetry";
import { listToolRuns } from "@/api/toolRuns";
import { useAuth } from "@/auth/AuthContext";
import AppCard from "@/components/layout/AppCard";
import AppPage from "@/components/layout/AppPage";
import PersonalFeaturedFeed from "@/components/home/PersonalFeaturedFeed";
import FieldObservationGlobe from "@/components/fieldStudies/FieldObservationGlobe";
import { CAPABILITY_KEYS, useEntitlements } from "@/entitlements";
import { fmtDate } from "@/features/grows/routeUtils";
import { buildPersonalHomeModel } from "@/features/personal/homeModel";
import { radius } from "@/theme/theme";
import { useAppTheme, type ThemePalette } from "@/theme/appTheme";

type HomeModel = ReturnType<typeof buildPersonalHomeModel>;
type HomeAlert = HomeModel["alerts"][number];

function ActionLink({ href, label }: { href: string; label: string }) {
  const { palette } = useAppTheme();
  const styles = useMemo(() => createPersonalHomeStyles(palette), [palette]);
  return (
    <Link href={href} asChild>
      <Pressable style={styles.action} accessibilityRole="button">
        <Text style={styles.actionText}>{label}</Text>
      </Pressable>
    </Link>
  );
}

function alertSeverityStyle(
  severity: HomeAlert["severity"],
  styles: ReturnType<typeof createPersonalHomeStyles>
) {
  if (severity === "critical") return styles.alert_critical;
  if (severity === "warning") return styles.alert_warning;
  return styles.alert_info;
}

export default function PersonalHomeTab() {
  const router = useRouter();
  const { palette } = useAppTheme();
  const styles = useMemo(() => createPersonalHomeStyles(palette), [palette]);
  const auth = useAuth();
  const ent = useEntitlements();
  const canCreateGrow = ent.can(CAPABILITY_KEYS.GROWS_PERSONAL_WRITE);
  const canCreateLog = ent.can(CAPABILITY_KEYS.LOGS_PERSONAL_WRITE);
  const canCreateTask = ent.can(CAPABILITY_KEYS.TASK_REMINDERS);
  const [model, setModel] = useState<HomeModel | null>(null);
  const [globeObservations, setGlobeObservations] = useState<any[]>([]);
  const [globeLoading, setGlobeLoading] = useState(true);
  const [globeVisible, setGlobeVisible] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<"sign-in" | "overview" | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [grows, logs, plants, tasks, toolRuns, diagnosisResponse] = await Promise.all(
        [
          listPersonalGrows({ throwOnError: true }),
          listPersonalLogs(),
          listPersonalPlants(),
          listPersonalTasks(),
          listToolRuns(),
          getDiagnosisHistory()
        ]
      );
      const diagnoses = Array.isArray(diagnosisResponse)
        ? diagnosisResponse
        : diagnosisResponse?.diagnoses || diagnosisResponse?.data || [];
      const baseModel = buildPersonalHomeModel({
        grows,
        logs,
        plants,
        tasks,
        toolRuns,
        diagnoses
      });
      let telemetrySources: Awaited<ReturnType<typeof listTelemetrySources>> = [];
      let telemetryUnavailable = false;
      if (baseModel.activeGrowId) {
        try {
          telemetrySources = await listTelemetrySources(baseModel.activeGrowId);
        } catch {
          telemetryUnavailable = true;
        }
      }
      setModel(
        buildPersonalHomeModel({
          grows,
          logs,
          plants,
          tasks,
          toolRuns,
          diagnoses,
          telemetrySources,
          telemetryUnavailable
        })
      );
    } catch (requestError) {
      const signInRejected =
        requestError &&
        typeof requestError === "object" &&
        "status" in requestError &&
        requestError.status === 401;
      setError(signInRejected ? "sign-in" : "overview");
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  useFocusEffect(
    useCallback(() => {
      setGlobeVisible(true);
      return () => {
        setGlobeVisible(false);
      };
    }, [])
  );

  React.useEffect(() => {
    let alive = true;
    async function loadGlobePreview() {
      setGlobeLoading(true);
      try {
        const observations = await listPublicFieldObservations({ limit: 12 });
        if (alive) {
          setGlobeObservations(Array.isArray(observations) ? observations : []);
        }
      } catch {
        if (alive) setGlobeObservations([]);
      } finally {
        if (alive) setGlobeLoading(false);
      }
    }
    void loadGlobePreview();
    return () => {
      alive = false;
    };
  }, []);

  const growId = model?.activeGrowId || "";
  const growHref = growId ? `/home/personal/grows/${growId}` : "/home/personal/grows";
  const homeJournalHref = `/home/personal/logs/new?growId=${encodeURIComponent(growId)}&from=personal-home`;
  const showGrowSetup = !loading && !error && model !== null && !model.activeGrow;

  return (
    <AppPage
      routeKey="home"
      header={
        <View>
          <Text style={[styles.kicker, { color: palette.link }]}>Personal workspace</Text>
          <Text
            accessibilityRole="header"
            style={[styles.headerTitle, { color: palette.text }]}
          >
            Your Garden
          </Text>
          <Text style={[styles.headerSubtitle, { color: palette.textMuted }]}>
            {[auth.user?.email, `${ent.plan || "free"} plan`].filter(Boolean).join(" | ")}
          </Text>
          {!loading && !error && model?.activeGrow && growId ? (
            <View style={styles.resumeGrow}>
              <Text accessibilityRole="header" aria-level={2} style={styles.sectionTitle}>
                Continue {model.activeGrow.name || "your grow"}
              </Text>
              <View style={styles.actions}>
                <ActionLink href={growHref} label="Open grow" />
                {canCreateLog ? (
                  <ActionLink
                    href={homeJournalHref}
                    label="Add journal entry"
                  />
                ) : null}
              </View>
            </View>
          ) : null}
        </View>
      }
    >
      {loading ? <ActivityIndicator color={palette.accent} /> : null}
      {error ? (
        <AppCard>
          <Text accessibilityRole="alert" style={styles.error}>
            {error === "sign-in"
              ? "We couldn't load your grow overview with this sign-in."
              : "Unable to refresh your grow overview."}
          </Text>
          <View style={styles.actions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Retry grow overview"
              onPress={() => void load()}
              style={styles.inlineAction}
            >
              <Text style={styles.inlineActionText}>Retry</Text>
            </Pressable>
            {error === "sign-in" ? (
              <Link href="/login" asChild>
                <Pressable accessibilityRole="link" style={styles.inlineAction}>
                  <Text style={styles.inlineActionText}>Sign in again</Text>
                </Pressable>
              </Link>
            ) : null}
          </View>
        </AppCard>
      ) : null}

      {showGrowSetup ? (
        <View style={styles.section}>
          <AppCard style={styles.firstRunCard}>
            <Text style={styles.commandEyebrow}>Grow setup</Text>
            <Text style={styles.commandTitle}>Start a grow</Text>
            <Text style={styles.commandDescription}>
              Start with one grow, then attach plants, photos, journal notes, tasks, tool
              runs, and diagnosis history to the same record.
            </Text>
            <View style={styles.actions}>
              {canCreateGrow ? (
                <ActionLink href="/home/personal/grows/new" label="Create Grow" />
              ) : null}
              <ActionLink href="/home/personal/tools" label="Explore AI Tools" />
              <ActionLink href="/home/personal/diagnose" label="Run Diagnosis" />
              <ActionLink href="/home/personal/community" label="Ask Forum / Q&A" />
            </View>
            {!canCreateGrow ? (
              <Text style={styles.upgradeNote}>
                Upgrade to create and save personal grow records.
              </Text>
            ) : null}
          </AppCard>

          <View style={styles.onboardingGrid}>
            <AppCard style={styles.onboardingCard}>
              <Text style={styles.stepNumber}>1</Text>
              <Text style={styles.cardTitle}>Create the grow</Text>
              <Text style={styles.cardDescription}>
                Name the crop, stage, medium, room, and target outcome so every future log
                has context.
              </Text>
              {canCreateGrow ? (
                <ActionLink href="/home/personal/grows/new" label="Start Setup" />
              ) : null}
            </AppCard>
            <AppCard style={styles.onboardingCard}>
              <Text style={styles.stepNumber}>2</Text>
              <Text style={styles.cardTitle}>Add observations</Text>
              <Text style={styles.cardDescription}>
                Save photos, watering notes, symptoms, environment readings, and task
                decisions in the journal.
              </Text>
              <ActionLink href="/home/personal/tools" label="Open AI Tools" />
            </AppCard>
            <AppCard style={styles.onboardingCard}>
              <Text style={styles.stepNumber}>3</Text>
              <Text style={styles.cardTitle}>Turn findings into tasks</Text>
              <Text style={styles.cardDescription}>
                Use diagnosis and tool results to create reminders that stay linked to the
                grow.
              </Text>
              <ActionLink href="/home/personal/tasks" label="View Tasks" />
            </AppCard>
          </View>
        </View>
      ) : null}

      <PersonalFeaturedFeed />

      {model?.activeGrow ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Active Grow</Text>
          <Link href={growHref} asChild>
            <Pressable accessibilityRole="link" accessibilityLabel="Open active grow">
              <AppCard style={styles.commandCard}>
                <View style={styles.commandHeader}>
                  <View style={styles.commandCopy}>
                    <Text style={styles.commandEyebrow}>Personal command center</Text>
                    <Text style={styles.commandTitle}>
                      {model.activeGrow.name || "Active grow"}
                    </Text>
                    <Text style={styles.commandDescription}>
                      {model.activeGrow.status} | Updated{" "}
                      {fmtDate(model.activeGrow.updatedAt)}
                    </Text>
                  </View>
                  <View style={styles.pulseStack}>
                    <View style={styles.pulse}>
                      <Text style={styles.pulseValue}>
                        {model.activeGrow.status || "Active"}
                      </Text>
                      <Text style={styles.pulseLabel}>Stage</Text>
                    </View>
                    <View style={styles.pulse}>
                      <Text style={styles.pulseValue}>{model.alerts.length}</Text>
                      <Text style={styles.pulseLabel}>Alerts</Text>
                    </View>
                    <View style={styles.pulse}>
                      <Text style={styles.pulseValue}>{model.openTaskCount}</Text>
                      <Text style={styles.pulseLabel}>Open tasks</Text>
                    </View>
                  </View>
                </View>
                <View style={styles.metrics}>
                  <View style={styles.metric}>
                    <Text style={styles.metricValue}>{model.stats.plantCount}</Text>
                    <Text style={styles.metricLabel}>Plants</Text>
                  </View>
                  <View style={styles.metric}>
                    <Text style={styles.metricValue}>{model.stats.logCount}</Text>
                    <Text style={styles.metricLabel}>Journal entries</Text>
                  </View>
                  <View style={styles.metric}>
                    <Text style={styles.metricValue}>{model.openTaskCount}</Text>
                    <Text style={styles.metricLabel}>Open tasks</Text>
                  </View>
                  <View style={styles.metric}>
                    <Text style={styles.metricValue}>
                      {model.latestToolRun?.toolType ||
                        model.latestToolRun?.toolName ||
                        "None"}
                    </Text>
                    <Text style={styles.metricLabel}>Latest tool</Text>
                  </View>
                </View>
              </AppCard>
            </Pressable>
          </Link>
          <View style={styles.actions}>
            {canCreateLog ? (
              <ActionLink
                href={`${homeJournalHref}&focus=photos`}
                label="Add Photo"
              />
            ) : null}
            <ActionLink
              href={`/home/personal/tools?growId=${encodeURIComponent(growId)}`}
              label="Open AI Tools"
            />
            <ActionLink
              href={`/home/personal/diagnose?growId=${encodeURIComponent(growId)}`}
              label="Diagnose"
            />
            {canCreateTask ? (
              <ActionLink href={`${growHref}/tasks`} label="Create Task" />
            ) : null}
          </View>
          {!canCreateLog || !canCreateTask ? (
            <Text style={styles.upgradeNote}>
              Free plan includes basic grow tracking, logs, tasks, and limited AI credits.
              Upgrade for more grows, more storage, advanced tools, exports, and higher AI
              limits.
            </Text>
          ) : null}
        </View>
      ) : null}

      {model?.activeGrow ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Today</Text>
          <AppCard>
            <Text style={styles.cardTitle}>Active alerts</Text>
            {model.alerts.length ? (
              <View style={styles.alertList}>
                {model.alerts.map((alert) => (
                  <View
                    key={alert.id}
                    style={[styles.alertRow, alertSeverityStyle(alert.severity, styles)]}
                  >
                    <View style={styles.alertText}>
                      <Text style={styles.alertTitle}>{alert.title}</Text>
                      <Text style={styles.alertMessage}>{alert.message}</Text>
                    </View>
                    <Link href={alert.href} asChild>
                      <Pressable
                        style={styles.inlineAction}
                        accessibilityRole="button"
                        accessibilityLabel={`Open ${alert.title}`}
                      >
                        <Text style={styles.inlineActionText}>Open</Text>
                      </Pressable>
                    </Link>
                  </View>
                ))}
              </View>
            ) : (
              <Text style={styles.cardDescription}>No active grow alerts are open.</Text>
            )}
          </AppCard>
          <AppCard>
            <Text style={styles.cardTitle}>{"Today's tasks"}</Text>
            {model.todayTasks.length ? (
              <View style={styles.taskList}>
                {model.todayTasks.map((task) => (
                  <View key={task.id} style={styles.taskRow}>
                    <Text style={styles.taskTitle}>{task.title}</Text>
                    <Text style={styles.taskMeta}>
                      Due {fmtDate(task.dueDate)} | {task.priority || "medium"} | Source:{" "}
                      {task.sourceLabel}
                    </Text>
                    <Link href={task.sourceHref} asChild>
                      <Pressable
                        style={styles.inlineAction}
                        accessibilityRole="button"
                        accessibilityLabel={`Open source for ${task.title}`}
                      >
                        <Text style={styles.inlineActionText}>Open Source</Text>
                      </Pressable>
                    </Link>
                  </View>
                ))}
              </View>
            ) : (
              <Text style={styles.cardDescription}>
                {model.nextTask
                  ? `Next: ${model.nextTask.title} | ${fmtDate(model.nextTask.dueDate)}`
                  : "No open task is scheduled for this grow."}
              </Text>
            )}
            <ActionLink href={`${growHref}/tasks`} label="View Tasks" />
          </AppCard>
          <AppCard>
            <Text style={styles.cardTitle}>Recent journal activity</Text>
            <Text style={styles.cardDescription}>
              {model.latestLog
                ? `${model.latestLog.title} | ${fmtDate(model.latestLog.date)}`
                : "No journal entries have been recorded yet."}
            </Text>
            <ActionLink href={`${growHref}/journal`} label="Open Journal" />
          </AppCard>
          <AppCard>
            <Text style={styles.cardTitle}>Latest diagnosis</Text>
            <Text style={styles.cardDescription}>
              {model.latestDiagnosis
                ? `${model.latestDiagnosis.issueSummary || model.latestDiagnosis.diagnosisClass || "Diagnosis saved"} | ${fmtDate(model.latestDiagnosis.createdAt)}`
                : "No diagnosis has been saved for this grow yet."}
            </Text>
            <ActionLink
              href={`/home/personal/diagnose?growId=${encodeURIComponent(growId)}`}
              label="Run Diagnosis"
            />
          </AppCard>
          <AppCard>
            <Text style={styles.cardTitle}>Recent photos</Text>
            <Text style={styles.cardDescription}>
              {model.recentPhotos.length
                ? `${model.recentPhotos.length} recent photo${model.recentPhotos.length === 1 ? "" : "s"} attached to this grow. Latest: ${model.recentPhotos[0].title}`
                : "No photos have been attached to this grow yet."}
            </Text>
            {canCreateLog ? (
              <ActionLink
                href={`${homeJournalHref}&focus=photos`}
                label="Add Photo"
              />
            ) : null}
          </AppCard>
          <AppCard>
            <Text style={styles.cardTitle}>Garden statistics</Text>
            <View style={styles.metrics}>
              <View style={styles.metric}>
                <Text style={styles.metricValue}>{model.stats.activeGrowCount}</Text>
                <Text style={styles.metricLabel}>Active grows</Text>
              </View>
              <View style={styles.metric}>
                <Text style={styles.metricValue}>{model.stats.completedTaskCount}</Text>
                <Text style={styles.metricLabel}>Completed tasks</Text>
              </View>
              <View style={styles.metric}>
                <Text style={styles.metricValue}>{model.stats.toolRunCount}</Text>
                <Text style={styles.metricLabel}>Tool runs</Text>
              </View>
              <View style={styles.metric}>
                <Text style={styles.metricValue}>{model.stats.diagnosisCount}</Text>
                <Text style={styles.metricLabel}>Diagnoses</Text>
              </View>
              <View style={styles.metric}>
                <Text style={styles.metricValue}>{model.stats.photoCount}</Text>
                <Text style={styles.metricLabel}>Photos</Text>
              </View>
            </View>
          </AppCard>
        </View>
      ) : null}

      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: palette.text }]}>
          Discovery globe
        </Text>
        <AppCard
          style={[
            styles.globeCard,
            { backgroundColor: palette.surface, borderColor: palette.border }
          ]}
        >
          <Text style={[styles.cardTitle, { color: palette.text }]}>
            Shared plant findings
          </Text>
          <Text style={[styles.cardDescription, { color: palette.textMuted }]}>
            Opt-in public observations appear on the globe. Personal details stay excluded
            from this shared view.
          </Text>
          <View style={styles.globeFrame}>
            {globeLoading && globeVisible ? (
              <ActivityIndicator color={palette.accent} />
            ) : null}
            {globeVisible ? (
              <FieldObservationGlobe
                observations={globeObservations}
                opensNature
                onSelectObservations={() => router.push("/field-observations")}
              />
            ) : null}
          </View>
          <View style={styles.actions}>
            <ActionLink href="/field-observations" label="Open Globe" />
            <ActionLink href="/home/personal/tools/species-crop-id" label="Plant ID" />
          </View>
        </AppCard>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Single-user shortcuts</Text>
        <View style={styles.actions}>
          {String(auth.user?.role || "").toLowerCase() === "admin" ? (
            <ActionLink href="/admin" label="Platform Administration" />
          ) : null}
          <ActionLink href="/videos?tab=library" label="My Videos" />
          <ActionLink href="/lives" label="Lives" />
          <ActionLink href="/live-studio" label="Live Studio" />
          <ActionLink href="/home/notifications" label="Notifications" />
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Explore</Text>
        <View style={styles.actions}>
          <ActionLink href="/home/personal/community" label="Forum / Q&A" />
          <ActionLink href="/store" label="Discover Storefronts" />
          <ActionLink href="/feed" label="Commercial Feed" />
          <ActionLink href="/field-observations" label="Discovery Globe" />
          <ActionLink href="/home/personal/discover" label="Discover" />
          <ActionLink href="/home/personal/more/analytics" label="Grow Analytics" />
          <ActionLink href="/home/personal/profile" label="Profile" />
        </View>
      </View>
    </AppPage>
  );
}

export const createPersonalHomeStyles = (palette: ThemePalette) =>
  StyleSheet.create({
    kicker: {
      color: palette.link,
      fontSize: 12,
      fontWeight: "900",
      marginBottom: 4,
      textTransform: "uppercase"
    },
    headerTitle: {
      color: palette.text,
      fontSize: 28,
      fontWeight: "700",
      marginBottom: 4
    },
    headerSubtitle: { color: palette.textMuted, fontSize: 14 },
    resumeGrow: { marginTop: 12, gap: 8 },
    section: { gap: 10 },
    sectionTitle: { color: palette.text, fontSize: 18, fontWeight: "700" },
    commandCard: {
      backgroundColor: palette.accentSoft,
      borderColor: palette.border
    },
    firstRunCard: {
      backgroundColor: palette.accentSoft,
      borderColor: palette.border,
      borderWidth: 1
    },
    onboardingGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 10
    },
    onboardingCard: {
      backgroundColor: palette.card,
      borderColor: palette.border,
      flexBasis: 230,
      flexGrow: 1
    },
    globeCard: {
      backgroundColor: palette.surfaceMuted,
      borderColor: palette.border
    },
    globeFrame: {
      minHeight: 280,
      marginBottom: 8
    },
    stepNumber: {
      alignSelf: "flex-start",
      backgroundColor: palette.accent,
      borderRadius: 999,
      color: palette.accentText,
      fontSize: 13,
      fontWeight: "900",
      marginBottom: 8,
      minWidth: 26,
      overflow: "hidden",
      paddingHorizontal: 8,
      paddingVertical: 4,
      textAlign: "center"
    },
    commandHeader: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 14,
      justifyContent: "space-between",
      marginBottom: 12
    },
    commandCopy: { flex: 1, minWidth: 210 },
    commandEyebrow: {
      color: palette.accent,
      fontSize: 12,
      fontWeight: "900",
      letterSpacing: 0,
      marginBottom: 4,
      textTransform: "uppercase"
    },
    commandTitle: {
      color: palette.text,
      fontSize: 24,
      fontWeight: "900",
      lineHeight: 29
    },
    commandDescription: { color: palette.textSoft, lineHeight: 20, marginTop: 5 },
    pulseStack: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
      justifyContent: "flex-end"
    },
    pulse: {
      minWidth: 92,
      borderWidth: 1,
      borderColor: palette.border,
      borderRadius: radius.card,
      paddingHorizontal: 10,
      paddingVertical: 8,
      backgroundColor: palette.surface
    },
    pulseValue: { color: palette.text, fontSize: 17, fontWeight: "900" },
    pulseLabel: { color: palette.accent, fontSize: 11, fontWeight: "800", marginTop: 2 },
    cardTitle: {
      color: palette.text,
      fontSize: 16,
      fontWeight: "700",
      marginBottom: 5
    },
    cardDescription: { color: palette.textMuted, lineHeight: 20, marginBottom: 8 },
    metrics: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 10 },
    metric: {
      minWidth: 120,
      padding: 9,
      borderWidth: 1,
      borderColor: palette.border,
      borderRadius: radius.card,
      backgroundColor: palette.surfaceMuted
    },
    metricValue: { color: palette.text, fontSize: 17, fontWeight: "800" },
    metricLabel: { color: palette.textMuted, fontSize: 12 },
    actions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    taskList: { gap: 10, marginBottom: 10 },
    alertList: { gap: 10 },
    alertRow: {
      borderWidth: 1,
      borderRadius: radius.card,
      flexDirection: "row",
      gap: 10,
      justifyContent: "space-between",
      padding: 10
    },
    alert_critical: {
      backgroundColor: palette.surfaceMuted,
      borderColor: palette.danger
    },
    alert_warning: {
      backgroundColor: palette.surfaceMuted,
      borderColor: palette.warning
    },
    alert_info: {
      backgroundColor: palette.surfaceMuted,
      borderColor: palette.info
    },
    alertText: { flex: 1, minWidth: 0 },
    alertTitle: { color: palette.text, fontWeight: "900" },
    alertMessage: {
      color: palette.textMuted,
      fontSize: 12,
      lineHeight: 17,
      marginTop: 3
    },
    taskRow: {
      borderWidth: 1,
      borderColor: palette.border,
      borderRadius: radius.card,
      padding: 10,
      backgroundColor: palette.surfaceMuted
    },
    taskTitle: { color: palette.text, fontWeight: "800" },
    taskMeta: {
      color: palette.textMuted,
      fontSize: 12,
      lineHeight: 17,
      marginTop: 4
    },
    action: {
      borderWidth: 1,
      borderColor: palette.accent,
      borderRadius: radius.card,
      justifyContent: "center",
      minHeight: 44,
      paddingHorizontal: 11,
      paddingVertical: 8,
      backgroundColor: palette.surface
    },
    actionText: { color: palette.link, fontWeight: "800" },
    inlineAction: {
      marginTop: 8,
      alignSelf: "flex-start",
      borderWidth: 1,
      borderColor: palette.border,
      borderRadius: radius.card,
      justifyContent: "center",
      minHeight: 44,
      paddingHorizontal: 9,
      paddingVertical: 6,
      backgroundColor: palette.surface
    },
    inlineActionText: { color: palette.text, fontWeight: "800", fontSize: 12 },
    upgradeNote: {
      color: palette.textMuted,
      fontSize: 12,
      lineHeight: 17,
      marginTop: 8
    },
    error: { color: palette.danger, fontWeight: "700" }
  });
