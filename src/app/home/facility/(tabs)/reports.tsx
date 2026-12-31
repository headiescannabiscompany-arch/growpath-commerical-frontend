import { facilityChoiceLabel } from "@/features/facility/facilityChoiceLabel";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useIsFocused } from "@react-navigation/native";

import { getFacilityComplianceExport } from "@/api/complianceExport";
import { getFacilityReport } from "@/api/reports";
import { InlineError } from "@/components/InlineError";
import { ScreenBoundary } from "@/components/ScreenBoundary";
import { CAPABILITY_KEYS, useEntitlements } from "@/entitlements";
import FacilityMarylandPlantLocationCsv from "@/features/facility/FacilityMarylandPlantLocationCsv";
import {
  useFacilityRecordRead,
  useFacilityRecordScope
} from "@/features/facility/useFacilityRecordRead";
import { useFacility } from "@/state/useFacility";
import type { FacilityReport } from "@/types/report";
import { plantReviewFromQuery } from "@/features/facility/marylandPlantReviews";
import { radius } from "@/theme/theme";
import { useAppTheme, type ThemePalette } from "@/theme/appTheme";

const EXPORT_COUNT_LABELS: Array<[string, string]> = [
  ["facility", "Facility"],
  ["members", "Team"],
  ["rooms", "Rooms"],
  ["equipment", "Equipment"],
  ["batchCycles", "Batches"],
  ["plants", "Plants"],
  ["growLogs", "Grow logs"],
  ["inventoryItems", "Inventory"],
  ["complianceLogs", "Compliance logs"],
  ["auditLogs", "Audit logs"],
  ["deviations", "Deviations"],
  ["verifications", "Verifications"],
  ["sopTemplates", "SOP templates"],
  ["sopRuns", "SOP runs"],
  ["metrcCredentialStatus", "METRC status"],
  ["metrcPlants", "METRC plants"],
  ["metrcPackages", "METRC packages"],
  ["metrcTransfers", "METRC transfers"]
];

type ExportSummary = {
  filename: string;
  generatedAt: string;
  totalRecords: number;
  counts: Record<string, number>;
  readiness: {
    status: "Ready" | "Needs cleanup" | "Action required";
    tone: "ok" | "warn" | "danger";
    issues: string[];
  };
  sopEvidence?: {
    totalRuns: number;
    completedRuns: number;
    inProgressRuns: number;
    totalSteps: number;
    doneSteps: number;
    skippedSteps: number;
    pendingSteps: number;
    runsMissingSteps: number;
  };
  deviationEvidence?: {
    totalDeviations: number;
    openDeviations: number;
    resolvedDeviations: number;
    cancelledDeviations: number;
  };
};

function isRecordCount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function validReport(value: FacilityReport, facilityId: string) {
  return (
    value?.facilityId === facilityId &&
    [
      value.tasks?.total,
      value.tasks?.open,
      value.tasks?.overdue,
      value.tasks?.completedLast7d,
      value.compliance?.totalLogs,
      value.team?.totalMembers,
      value.automation?.policiesEnabled,
      value.automation?.triggersLast7d
    ].every(isRecordCount) &&
    (value.compliance?.missedLast7d == null ||
      isRecordCount(value.compliance.missedLast7d))
  );
}

export function buildReadinessSummary(
  counts: Record<string, number>,
  sopEvidence: ExportSummary["sopEvidence"],
  deviationEvidence?: ExportSummary["deviationEvidence"]
): ExportSummary["readiness"] {
  const issues: string[] = [];
  const openDeviations = Number(
    deviationEvidence?.openDeviations ?? counts.deviations ?? 0
  );
  const pendingSteps = Number(sopEvidence?.pendingSteps || 0);
  const runsMissingSteps = Number(sopEvidence?.runsMissingSteps || 0);

  if (openDeviations > 0) {
    issues.push(`${openDeviations} open deviation record(s) in packet`);
  }
  if (pendingSteps > 0) issues.push(`${pendingSteps} SOP checklist step(s) pending`);
  if (runsMissingSteps > 0) {
    issues.push(`${runsMissingSteps} SOP run(s) missing checklist evidence`);
  }
  if (Number(counts.auditLogs || 0) === 0) issues.push("No audit events exported");
  if (Number(counts.sopRuns || 0) === 0) issues.push("No SOP runs exported");

  if (!issues.length) {
    return {
      status: "Ready",
      tone: "ok",
      issues: ["Packet has audit, SOP, and compliance evidence coverage."]
    };
  }

  const critical =
    pendingSteps > 0 || runsMissingSteps > 0 || Number(counts.auditLogs || 0) === 0;
  return {
    status: critical ? "Action required" : "Needs cleanup",
    tone: critical ? "danger" : "warn",
    issues
  };
}

function StatTile({
  label,
  value,
  detail
}: {
  label: string;
  value: number | string;
  detail?: string;
}) {
  const { palette } = useAppTheme();
  const styles = useMemo(() => createStyles(palette), [palette]);
  return (
    <View style={styles.tile}>
      <Text style={styles.tileValue}>{String(value)}</Text>
      <Text style={styles.tileLabel}>{label}</Text>
      {detail ? <Text style={styles.tileDetail}>{detail}</Text> : null}
    </View>
  );
}

export function formatMissedComplianceCount(value: number | null | undefined) {
  return typeof value === "number" && Number.isFinite(value) ? value : "Not tracked";
}

export function facilityComplianceExportFilename(
  facilityName: unknown,
  facilityId?: string | null
) {
  const candidate = String(facilityName || "").trim();
  const readableName =
    candidate && candidate !== facilityId ? candidate : "selected-facility";
  const slug = readableName
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return `${slug || "selected-facility"}-compliance-export.json`;
}

export function facilityComplianceExportFilenameFromSources(
  packetFacilityName: unknown,
  selectedFacilityName: unknown,
  facilityId?: string | null
) {
  const packetName = String(packetFacilityName || "").trim();
  return facilityComplianceExportFilename(packetName || selectedFacilityName, facilityId);
}

export default function FacilityReportsTab() {
  const ent = useEntitlements();
  const { selectedId, selected } = useFacility();
  const focused = useIsFocused();
  const router = useRouter();
  const { manualCsv } = useLocalSearchParams<{ manualCsv?: string | string[] }>();
  const request = plantReviewFromQuery(manualCsv);
  const canonicalId = typeof selected?.canonicalFacilityId === "string"
    ? selected.canonicalFacilityId
    : undefined;
  const scope = useFacilityRecordScope([
    "reports",
    ent.facilityId,
    canonicalId,
    Boolean(ent.can?.(CAPABILITY_KEYS.EXPORT_COMPLIANCE))
  ]);

  // A blocked plant shortcut can remain in the route after switching workspaces.
  // Withhold it immediately, even if the router has not cleared the query yet.
  const previous = useRef({ scope, request, expired: false });
  const expired = Boolean(
    request && request === previous.current.request &&
    (previous.current.scope !== scope || previous.current.expired)
  );
  React.useLayoutEffect(() => {
    previous.current = { scope, request, expired };
  }, [scope, request, expired]);
  useEffect(() => {
    if (focused && expired) router.setParams({ manualCsv: "" });
  }, [focused, expired, router]);

  // The primary role can stay unchanged after a secondary membership is withdrawn.
  // Leave the file picker alone when only the browser window loses focus.
  const primary = Boolean(
    ent.facilityId && (ent.facilityId === selectedId || ent.facilityId === canonicalId)
  );
  if (Platform.OS === "web" && !primary && !focused) return null;
  return (
    <FacilityReportsContent
      key={scope}
      requestedReview={expired ? undefined : request}
      matchesEntitlementFacility={primary}
    />
  );
}

function FacilityReportsContent({
  requestedReview,
  matchesEntitlementFacility
}: {
  requestedReview?: ReturnType<typeof plantReviewFromQuery>;
  matchesEntitlementFacility: boolean;
}) {
  const router = useRouter();
  const { palette } = useAppTheme();
  const styles = useMemo(() => createStyles(palette), [palette]);
  const entitlements = useEntitlements();
  const canExportCompliance = Boolean(
    entitlements.can?.(CAPABILITY_KEYS.EXPORT_COMPLIANCE)
  );
  const { selectedId: facilityId, selected: selectedFacility } = useFacility();
  const hasBoundCsvEntitlement =
    matchesEntitlementFacility &&
    canExportCompliance &&
    ["OWNER", "MANAGER"].includes(entitlements.facilityRole ?? "");
  const selectedFacilityName = selectedFacility?.name?.trim();
  const { mounted, error, handleApiError, clearError, readFailed, setReadFailed } =
    useFacilityRecordRead();

  const [draft, setDraft] = useState<"empty" | "editing" | "confirmRefresh">("empty");
  const draftChanged = useCallback((populated: boolean) => {
    setDraft(populated ? "editing" : "empty");
  }, []);
  const [formVersion, setFormVersion] = useState(0);
  const [report, setReport] = useState<FacilityReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const reportedCsvAccess = report?.viewerAccess;
  const hasCurrentCsvAuthority =
    reportedCsvAccess === undefined
      ? hasBoundCsvEntitlement
      : reportedCsvAccess?.canPrepareMarylandCsv === true &&
        (!matchesEntitlementFacility || hasBoundCsvEntitlement);
  const canPrepareMarylandCsv =
    Platform.OS === "web" &&
    Boolean(
      facilityId &&
        selectedFacility?.id === facilityId &&
        report?.facilityId === facilityId &&
        !loading &&
        !refreshing &&
        !readFailed &&
        hasCurrentCsvAuthority
    );
  const allowedReview =
    canPrepareMarylandCsv &&
    hasBoundCsvEntitlement &&
    entitlements.can?.(CAPABILITY_KEYS.PLANTS_WRITE)
      ? requestedReview
      : undefined;
  const [showExternalReporting, setShowExternalReporting] = useState(false);
  const consumePlantReview = useCallback(() => {
    setShowExternalReporting(true);
    router.setParams({ manualCsv: "" });
  }, [router]);
  const [exporting, setExporting] = useState(false);
  const [exportFeedback, setExportFeedback] = useState("");
  const [exportSummary, setExportSummary] = useState<ExportSummary | null>(null);
  const loadInFlightRef = useRef(false);
  const exportInFlightRef = useRef(false);
  const exportObjectUrlRef = useRef<string | null>(null);
  const releaseExportObjectUrl = useCallback(() => {
    if (exportObjectUrlRef.current) {
      URL.revokeObjectURL(exportObjectUrlRef.current);
      exportObjectUrlRef.current = null;
    }
  }, []);
  useEffect(() => releaseExportObjectUrl, [releaseExportObjectUrl]);

  const load = useCallback(
    async (opts?: { refresh?: boolean }) => {
      if (!mounted.current || !facilityId || loadInFlightRef.current) return;
      loadInFlightRef.current = true;
      if (opts?.refresh) {
        // A fast response may batch both refreshing updates. Never reuse approval.
        setFormVersion((version) => version + 1);
        setRefreshing(true);
      } else setLoading(true);
      try {
        clearError();
        const next = await getFacilityReport(facilityId);
        if (!mounted.current) return;
        if (!validReport(next, facilityId)) {
          throw new Error("Report summary is unavailable. Retry to read this Facility.");
        }
        setReport(next);
        setReadFailed(false);
      } catch (e) {
        if (!mounted.current) return;
        handleApiError(e);
        setReadFailed(true);
      } finally {
        loadInFlightRef.current = false;
        if (mounted.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [clearError, facilityId, handleApiError, mounted, setReadFailed]
  );

  const requestRefresh = () => {
    if (draft !== "empty") setDraft("confirmRefresh");
    else void load({ refresh: true });
  };

  useEffect(() => {
    if (!facilityId) {
      router.replace("/home/facility/select");
      return;
    }
    load();
  }, [facilityId, load, router]);

  async function exportCompliancePacket() {
    if (
      !mounted.current ||
      !facilityId ||
      exportInFlightRef.current ||
      !canExportCompliance
    )
      return;
    exportInFlightRef.current = true;
    setExporting(true);
    setExportFeedback("");
    setExportSummary(null);
    releaseExportObjectUrl();
    try {
      clearError();
      const packet = await getFacilityComplianceExport(facilityId);
      if (!mounted.current) return;
      if (
        !packet ||
        packet.success !== true ||
        packet.exportType !== "facility_compliance_packet" ||
        packet.facilityId !== facilityId ||
        typeof packet.generatedAt !== "string" ||
        !Number.isFinite(Date.parse(packet.generatedAt)) ||
        !packet.counts ||
        Array.isArray(packet.counts) ||
        typeof packet.counts !== "object" ||
        !Object.values(packet.counts).every(isRecordCount) ||
        !packet.collections ||
        typeof packet.collections !== "object" ||
        Array.isArray(packet.collections)
      ) {
        throw new Error("Export packet is unavailable for this Facility. Retry Export.");
      }
      const filename = facilityComplianceExportFilenameFromSources(
        packet.facilityName,
        selectedFacility?.name,
        facilityId
      );
      const json = JSON.stringify(packet, null, 2);
      const counts = packet.counts || {};
      const totalRecords = Object.values(counts).reduce(
        (sum, value) => sum + Number(value || 0),
        0
      );

      const nextSummary: ExportSummary = {
        filename,
        generatedAt: packet.generatedAt,
        totalRecords,
        counts,
        readiness: buildReadinessSummary(
          counts,
          packet.evidenceSummary?.sopRuns,
          packet.evidenceSummary?.deviations
        ),
        sopEvidence: packet.evidenceSummary?.sopRuns,
        deviationEvidence: packet.evidenceSummary?.deviations
      };

      if (typeof document !== "undefined") {
        const blob = new Blob([json], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        // Keep the resource alive while the browser consumes the download.
        // A new export or a scope change/unmount releases the previous packet.
        exportObjectUrlRef.current = url;
        const a = document.createElement("a");
        try {
          a.href = url;
          a.download = filename;
          document.body.appendChild(a);
          a.click();
        } finally {
          a.remove();
        }
        setExportFeedback(
          `Download requested: ${filename}. Check your browser's downloads.`
        );
      } else {
        setExportFeedback(`Export ready with ${totalRecords} records.`);
      }
      setExportSummary(nextSummary);
    } catch (e) {
      releaseExportObjectUrl();
      handleApiError(e);
    } finally {
      exportInFlightRef.current = false;
      if (mounted.current) setExporting(false);
    }
  }

  const externalReportingToggle = (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ expanded: showExternalReporting }}
      aria-expanded={showExternalReporting}
      style={styles.secondaryButton}
      onPress={() => setShowExternalReporting(value => !value)}
    >
      <Text style={styles.secondaryButtonText}>External reporting options</Text>
    </Pressable>
  );

  return (
    <ScreenBoundary title="Reports" showBack backFallbackHref="/home/facility/dashboard">
      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={requestRefresh}
            tintColor={palette.accent}
            colors={[palette.accent]}
            progressBackgroundColor={palette.surface}
          />
        }
      >
        {error ? <InlineError error={error} /> : null}

        <View style={styles.headerRow}>
          <View style={styles.headerCopy}>
            <Text accessibilityRole="header" aria-level={1} style={styles.h1}>
              Facility Reports
            </Text>
            <Text style={styles.muted}>
              {canExportCompliance
                ? "Download evidence JSON for internal review. Filing is separate."
                : "Review activity in this Facility."}
            </Text>
          </View>
          <View style={styles.actions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Refresh facility reports"
              accessibilityState={{
                busy: loading || refreshing,
                disabled: loading || refreshing
              }}
              disabled={loading || refreshing}
              style={[styles.button, (loading || refreshing) && styles.buttonDisabled]}
              onPress={requestRefresh}
            >
              <Text style={styles.buttonText}>
                {loading || refreshing
                  ? "Loading report..."
                  : readFailed
                    ? "Retry"
                    : "Refresh"}
              </Text>
            </Pressable>
            {canExportCompliance ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Export compliance packet"
                accessibilityState={{ busy: exporting, disabled: exporting }}
                style={[styles.button, exporting ? styles.buttonDisabled : null]}
                disabled={exporting}
                onPress={exportCompliancePacket}
              >
                <Text style={styles.buttonText}>
                  {exporting ? "Exporting..." : "Export compliance packet"}
                </Text>
              </Pressable>
            ) : null}
          </View>
        </View>
        {canPrepareMarylandCsv && draft === "confirmRefresh" ? (
          <View style={styles.card}>
            <Text accessibilityLiveRegion="polite" style={styles.muted}>
              Refreshing clears all rows and approval for this manual CSV.
            </Text>
            <View style={styles.nextActions}>
              <Pressable
                accessibilityRole="button"
                style={styles.secondaryButton}
                onPress={() => setDraft("editing")}
              >
                <Text style={styles.secondaryButtonText}>Keep CSV draft</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                style={styles.secondaryButton}
                onPress={() => void load({ refresh: true })}
              >
                <Text style={styles.secondaryButtonText}>Clear CSV and refresh</Text>
              </Pressable>
            </View>
          </View>
        ) : null}
        {facilityId && canExportCompliance && !readFailed ? (
          <View style={styles.card}>
            <Text accessibilityRole="header" aria-level={2} style={styles.cardTitle}>Review records before exporting</Text>
            <Text style={styles.muted}>Check the selected Facility’s plants and compliance records before downloading the evidence packet.</Text>
            <View style={styles.nextActions}>
              <Pressable
                accessibilityRole="button"
                style={styles.secondaryButton}
                onPress={() => router.push("/home/facility/plants")}
              >
                <Text style={styles.secondaryButtonText}>Review plants</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                style={styles.secondaryButton}
                onPress={() => router.push("/home/facility/compliance")}
              >
                <Text style={styles.secondaryButtonText}>Review compliance records</Text>
              </Pressable>
              {externalReportingToggle}
            </View>
            {showExternalReporting ? (
              <Text style={styles.muted}>
                Download the evidence JSON for internal review. For a required filing,
                use the official reporting system and the format it specifies. This
                page downloads the packet and leaves submission to you.
              </Text>
            ) : null}
          </View>
        ) : null}
        {requestedReview && !loading && !refreshing && !allowedReview ? (
          <Text accessibilityLiveRegion="polite" style={styles.muted}>
            The plant CSV review is unavailable with the current Facility access.
          </Text>
        ) : null}
        {/* A selected Facility can allow manual CSV even when the primary role lacks JSON export. */}
        {canPrepareMarylandCsv && !canExportCompliance ? (
          <View style={styles.nextActions}>{externalReportingToggle}</View>
        ) : null}
        {canPrepareMarylandCsv && !matchesEntitlementFacility ? (
          <Text style={styles.muted}>
            Leaving Reports clears this manual CSV. Download it before switching screens.
            Reloading can open your primary Facility. Check the workspace before entering rows.
          </Text>
        ) : null}
        {canPrepareMarylandCsv ? (
          <FacilityMarylandPlantLocationCsv
            key={formVersion}
            onDraftChange={draftChanged}
            showTasks={showExternalReporting}
            plantReview={allowedReview}
            onPlantReviewOpened={consumePlantReview}
            facilityName={
              selectedFacility && selectedFacilityName && selectedFacilityName !== facilityId
                ? facilityChoiceLabel(selectedFacility)
                : "Selected Facility"
            }
          />
        ) : null}

        {exportFeedback ? (
          <Text accessibilityLiveRegion="polite" style={styles.success}>
            {exportFeedback}
          </Text>
        ) : null}

        {exportSummary ? (
          <View style={styles.card}>
            <View style={styles.exportHeader}>
              <View>
                <Text accessibilityRole="header" aria-level={2} style={styles.cardTitle}>
                  Export packet coverage
                </Text>
                <Text style={styles.muted}>
                  {exportSummary.totalRecords} records | generated{" "}
                  {new Date(exportSummary.generatedAt).toLocaleString()}
                </Text>
              </View>
              <Text style={styles.fileName}>{exportSummary.filename}</Text>
            </View>
            <View
              style={[
                styles.readinessPanel,
                exportSummary.readiness.tone === "ok" && styles.readinessOk,
                exportSummary.readiness.tone === "warn" && styles.readinessWarn,
                exportSummary.readiness.tone === "danger" && styles.readinessDanger
              ]}
            >
              <Text style={styles.readinessTitle}>
                Inspection readiness: {exportSummary.readiness.status}
              </Text>
              {exportSummary.readiness.issues.map((issue) => (
                <Text key={issue} style={styles.readinessIssue}>
                  {issue}
                </Text>
              ))}
              <View style={styles.nextActions}>
                <Pressable
                  accessibilityRole="link"
                  accessibilityLabel="Open AI readiness from export"
                  style={styles.secondaryButton}
                  onPress={() =>
                    router.push("/home/facility/ai-ask?preset=compliance" as any)
                  }
                >
                  <Text style={styles.secondaryButtonText}>AI readiness</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="link"
                  accessibilityLabel="Open compliance cleanup from export"
                  style={styles.secondaryButton}
                  onPress={() => router.push("/home/facility/compliance" as any)}
                >
                  <Text style={styles.secondaryButtonText}>Compliance</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="link"
                  accessibilityLabel="Open SOP runs from export"
                  style={styles.secondaryButton}
                  onPress={() => router.push("/home/facility/sop-runs" as any)}
                >
                  <Text style={styles.secondaryButtonText}>SOP runs</Text>
                </Pressable>
              </View>
            </View>
            <View style={styles.grid}>
              {EXPORT_COUNT_LABELS.map(([key, label]) => (
                <StatTile
                  key={key}
                  label={label}
                  value={exportSummary.counts[key] ?? 0}
                />
              ))}
            </View>
            {exportSummary.sopEvidence ? (
              <View style={styles.evidencePanel}>
                <Text
                  accessibilityRole="header"
                  aria-level={3}
                  style={styles.evidenceTitle}
                >
                  SOP evidence readiness
                </Text>
                <View style={styles.grid}>
                  <StatTile
                    label="Completed runs"
                    value={exportSummary.sopEvidence.completedRuns}
                    detail={`${exportSummary.sopEvidence.totalRuns} total`}
                  />
                  <StatTile
                    label="Done steps"
                    value={exportSummary.sopEvidence.doneSteps}
                    detail={`${exportSummary.sopEvidence.totalSteps} total`}
                  />
                  <StatTile
                    label="Skipped"
                    value={exportSummary.sopEvidence.skippedSteps}
                  />
                  <StatTile
                    label="Pending"
                    value={exportSummary.sopEvidence.pendingSteps}
                  />
                  <StatTile
                    label="Missing steps"
                    value={exportSummary.sopEvidence.runsMissingSteps}
                    detail="runs without checklist evidence"
                  />
                </View>
              </View>
            ) : null}
            {exportSummary.deviationEvidence ? (
              <View style={styles.evidencePanel}>
                <Text
                  accessibilityRole="header"
                  aria-level={3}
                  style={styles.evidenceTitle}
                >
                  Deviation evidence status
                </Text>
                <View style={styles.grid}>
                  <StatTile
                    label="Total deviations"
                    value={exportSummary.deviationEvidence.totalDeviations}
                  />
                  <StatTile
                    label="Open deviations"
                    value={exportSummary.deviationEvidence.openDeviations}
                  />
                  <StatTile
                    label="Resolved deviations"
                    value={exportSummary.deviationEvidence.resolvedDeviations}
                  />
                  <StatTile
                    label="Cancelled deviations"
                    value={exportSummary.deviationEvidence.cancelledDeviations}
                  />
                </View>
              </View>
            ) : null}
          </View>
        ) : null}

        {loading ? (
          <View
            accessibilityLabel="Loading facility reports"
            accessibilityLiveRegion="polite"
            accessibilityRole="progressbar"
            style={styles.loading}
          >
            <ActivityIndicator color={palette.accent} />
            <Text style={styles.muted}>Loading report...</Text>
          </View>
        ) : null}

        {!loading && !report ? (
          <View style={styles.card}>
            <Text accessibilityRole="header" aria-level={2} style={styles.cardTitle}>
              Report unavailable
            </Text>
            <Text style={styles.muted}>
              Report counts are unknown. Retry the read to check this Facility.
            </Text>
          </View>
        ) : null}

        {report && (loading || refreshing || readFailed) ? (
          <Text style={styles.muted}>
            Previously loaded report — not a current summary. Retry to refresh.
          </Text>
        ) : null}

        {report ? (
          <>
            <View style={styles.card}>
              <Text accessibilityRole="header" aria-level={2} style={styles.cardTitle}>
                Tasks
              </Text>
              <View style={styles.grid}>
                <StatTile label="Total" value={report.tasks?.total ?? 0} />
                <StatTile label="Open" value={report.tasks?.open ?? 0} />
                <StatTile label="Overdue" value={report.tasks?.overdue ?? 0} />
                <StatTile
                  label="Completed"
                  value={report.tasks?.completedLast7d ?? 0}
                  detail="last 7 days"
                />
              </View>
            </View>

            <View style={styles.card}>
              <Text accessibilityRole="header" aria-level={2} style={styles.cardTitle}>
                Compliance
              </Text>
              <View style={styles.grid}>
                <StatTile label="Logs" value={report.compliance?.totalLogs ?? 0} />
                <StatTile
                  label="Missed"
                  value={formatMissedComplianceCount(report.compliance?.missedLast7d)}
                  detail="last 7 days"
                />
              </View>
              {Object.entries(report.compliance?.byType || {}).map(([type, value]) => (
                <View key={type} style={styles.row}>
                  <Text style={styles.rowTitle}>{type}</Text>
                  <Text style={styles.rowValue}>{String(value)}</Text>
                </View>
              ))}
            </View>

            <View style={styles.card}>
              <Text accessibilityRole="header" aria-level={2} style={styles.cardTitle}>
                Team
              </Text>
              <View style={styles.grid}>
                <StatTile label="Members" value={report.team?.totalMembers ?? 0} />
              </View>
              {Object.entries(report.team?.byRole || {}).map(([role, value]) => (
                <View key={role} style={styles.row}>
                  <Text style={styles.rowTitle}>{role}</Text>
                  <Text style={styles.rowValue}>{String(value)}</Text>
                </View>
              ))}
            </View>

            <View style={styles.card}>
              <Text accessibilityRole="header" aria-level={2} style={styles.cardTitle}>
                Automation
              </Text>
              <View style={styles.grid}>
                <StatTile
                  label="Policies"
                  value={report.automation?.policiesEnabled ?? 0}
                />
                <StatTile
                  label="Triggers"
                  value={report.automation?.triggersLast7d ?? 0}
                  detail="last 7 days"
                />
              </View>
            </View>
          </>
        ) : null}
      </ScrollView>
    </ScreenBoundary>
  );
}

const createStyles = (palette: ThemePalette) =>
  StyleSheet.create({
    container: { padding: 16, paddingBottom: 32 },
    headerCopy: { flexBasis: 260, flexGrow: 1, flexShrink: 1, minWidth: 0 },
    headerRow: {
      flexWrap: "wrap",
      alignItems: "flex-start",
      flexDirection: "row",
      gap: 12,
      justifyContent: "space-between",
      marginBottom: 12
    },
    h1: { color: palette.text, fontSize: 22, fontWeight: "900", marginBottom: 4 },
    muted: { color: palette.textMuted },
    button: {
      maxWidth: "100%",
      backgroundColor: palette.accent,
      borderRadius: radius.card,
      paddingHorizontal: 12,
      paddingVertical: 10
    },
    buttonDisabled: { opacity: 0.6 },
    buttonText: { color: palette.accentText, fontWeight: "900" },
    actions: {
      maxWidth: "100%",
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
      justifyContent: "flex-start"
    },
    success: { color: palette.success, fontWeight: "800", marginBottom: 8 },
    exportHeader: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 10,
      justifyContent: "space-between",
      marginBottom: 10
    },
    fileName: {
      color: palette.textMuted,
      flexShrink: 1,
      fontSize: 12,
      fontWeight: "800"
    },
    readinessPanel: {
      borderRadius: radius.card,
      borderWidth: 1,
      gap: 6,
      marginBottom: 12,
      padding: 12
    },
    readinessOk: { backgroundColor: palette.surfaceMuted, borderColor: palette.success },
    readinessWarn: {
      backgroundColor: palette.surfaceMuted,
      borderColor: palette.warning
    },
    readinessDanger: {
      backgroundColor: palette.surfaceMuted,
      borderColor: palette.danger
    },
    readinessTitle: { color: palette.text, fontWeight: "900" },
    readinessIssue: { color: palette.textMuted, fontWeight: "700", lineHeight: 18 },
    nextActions: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 4 },
    secondaryButton: {
      backgroundColor: palette.surface,
      borderColor: palette.border,
      borderRadius: radius.card,
      borderWidth: 1,
      paddingHorizontal: 10,
      paddingVertical: 8
    },
    secondaryButtonText: { color: palette.text, fontWeight: "900" },
    evidencePanel: {
      borderTopColor: palette.borderSoft,
      borderTopWidth: 1,
      marginTop: 12,
      paddingTop: 12
    },
    evidenceTitle: { color: palette.text, fontWeight: "900", marginBottom: 10 },
    loading: { alignItems: "center", paddingVertical: 24 },
    card: {
      backgroundColor: palette.surface,
      borderColor: palette.border,
      borderRadius: radius.card,
      borderWidth: 1,
      marginTop: 12,
      padding: 14
    },
    cardTitle: { color: palette.text, fontSize: 16, fontWeight: "900", marginBottom: 10 },
    grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
    tile: {
      borderColor: palette.border,
      borderRadius: radius.card,
      borderWidth: 1,
      minWidth: 120,
      padding: 12
    },
    tileValue: { color: palette.text, fontSize: 22, fontWeight: "900" },
    tileLabel: { color: palette.textMuted, fontWeight: "800", marginTop: 4 },
    tileDetail: { color: palette.textMuted, fontSize: 12, marginTop: 2 },
    row: {
      borderTopColor: palette.borderSoft,
      borderTopWidth: 1,
      flexDirection: "row",
      paddingVertical: 10
    },
    rowTitle: { color: palette.text, flex: 1, fontWeight: "800" },
    rowValue: { color: palette.text, fontWeight: "900" }
  });
