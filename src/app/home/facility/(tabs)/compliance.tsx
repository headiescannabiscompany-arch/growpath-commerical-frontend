import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View
} from "react-native";
import { useRouter } from "expo-router";

import { createAuditLog, listAuditLogs } from "@/api/audit";
import {
  createDeviation,
  getDeviations,
  resolveDeviation,
  type Deviation
} from "@/api/deviations";
import {
  approveVerification,
  getVerifications,
  rejectVerification,
  type VerificationRecord
} from "@/api/verification";
import { getSOPTemplates, type SOPTemplate } from "@/api/sop";
import { InlineError } from "@/components/InlineError";
import { ScreenBoundary } from "@/components/ScreenBoundary";
import { CAPABILITY_KEYS, useEntitlements } from "@/entitlements";
import { FacilityWasteRecords } from "@/features/facility/FacilityWasteRecords";
import {
  useFacilityRecordRead,
  useFacilityRecordScope
} from "@/features/facility/useFacilityRecordRead";
import { useFacility } from "@/state/useFacility";
import type { AuditLog } from "@/types/contracts";
import { radius } from "@/theme/theme";
import { useAppTheme, type ThemePalette } from "@/theme/appTheme";
import {
  formatFacilityAuditAction,
  formatFacilityAuditDetails
} from "@/utils/facilityAuditPresentation";

export { formatFacilityAuditAction, formatFacilityAuditDetails };

function rowId(row: any) {
  return String(row?._id || row?.id || row?.logId || "");
}

function canWriteRole(role: unknown) {
  return role === "OWNER" || role === "MANAGER" || role === "STAFF";
}

function canResolveRole(role: unknown) {
  return role === "OWNER" || role === "MANAGER";
}

function statusOf(row: any) {
  return String(row?.status || row?.state || "open").toLowerCase();
}

function openDeviation(row: Deviation) {
  const status = statusOf(row);
  return status !== "resolved" && status !== "closed";
}

const DEVIATION_SEVERITIES = ["minor", "major", "critical"] as const;

export default function FacilityComplianceTab() {
  const ent = useEntitlements();
  const scope = useFacilityRecordScope([
    "compliance",
    ent?.can?.(CAPABILITY_KEYS.COMPLIANCE_READ),
    ent?.can?.(CAPABILITY_KEYS.COMPLIANCE_WRITE),
    ent?.can?.(CAPABILITY_KEYS.AUDIT_READ)
  ]);
  return <ComplianceContent key={scope} />;
}

function ComplianceContent() {
  const router = useRouter();
  const { palette } = useAppTheme();
  const styles = useMemo(() => createStyles(palette), [palette]);
  const ent = useEntitlements();
  const { selectedId: facilityId, selected: selectedFacility } = useFacility();

  const facilityName = useMemo(() => {
    const selectedName = String(selectedFacility?.name || "").trim();
    return selectedName && selectedName !== facilityId
      ? selectedName
      : "Selected facility";
  }, [facilityId, selectedFacility?.name]);

  const {
    mounted,
    error,
    handleApiError,
    clearError,
    hasLoaded,
    setHasLoaded,
    readFailed,
    setReadFailed
  } = useFacilityRecordRead();

  const [deviations, setDeviations] = useState<Deviation[]>([]);
  const [verifications, setVerifications] = useState<VerificationRecord[]>([]);
  const [sops, setSops] = useState<SOPTemplate[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState("");
  const loadInFlightRef = useRef(false);
  const mutationInFlightRef = useRef(false);

  const [deviationTitle, setDeviationTitle] = useState("");
  const [deviationSeverity, setDeviationSeverity] = useState("minor");
  const [deviationDescription, setDeviationDescription] = useState("");
  const [rejectReason, setRejectReason] = useState("");

  const canReadCompliance = Boolean(ent?.can?.(CAPABILITY_KEYS.COMPLIANCE_READ));
  const canWriteCompliance =
    Boolean(ent?.can?.(CAPABILITY_KEYS.COMPLIANCE_WRITE)) &&
    canWriteRole(ent?.facilityRole);
  const canResolveCompliance = canWriteCompliance && canResolveRole(ent?.facilityRole);
  const canReadAudit = Boolean(ent?.can?.(CAPABILITY_KEYS.AUDIT_READ));
  const readable =
    canReadCompliance && hasLoaded && !readFailed && !loading && !refreshing;
  const actionDisabled = !readable || saving;

  const load = useCallback(
    async (opts?: { refresh?: boolean; afterWrite?: boolean }) => {
      if (
        !facilityId ||
        loadInFlightRef.current ||
        (mutationInFlightRef.current && !opts?.afterWrite)
      )
        return false;
      loadInFlightRef.current = true;
      if (opts?.refresh) setRefreshing(true);
      else setLoading(true);

      try {
        clearError();
        if (!canReadCompliance) {
          setDeviations([]);
          setVerifications([]);
          setSops([]);
          setAuditLogs([]);
          return false;
        }
        const [deviationRows, verificationRows, sopRows, auditRes] = await Promise.all([
          getDeviations(facilityId),
          getVerifications(facilityId),
          getSOPTemplates(facilityId),
          canReadAudit ? listAuditLogs(facilityId) : Promise.resolve({ data: [] })
        ]);
        if (!mounted.current) return false;
        if (
          ![deviationRows, verificationRows, sopRows, auditRes.data].every(Array.isArray)
        ) {
          throw new Error(
            "Compliance records are unavailable. Retry before making changes."
          );
        }
        setDeviations(deviationRows);
        setVerifications(verificationRows);
        setSops(sopRows);
        setAuditLogs(auditRes.data);
        setHasLoaded(true);
        setReadFailed(false);
        return true;
      } catch (e) {
        if (!mounted.current) return false;
        setReadFailed(true);
        handleApiError(e);
        return false;
      } finally {
        loadInFlightRef.current = false;
        if (mounted.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [
      canReadAudit,
      canReadCompliance,
      clearError,
      facilityId,
      handleApiError,
      mounted,
      setHasLoaded,
      setReadFailed
    ]
  );

  useEffect(() => {
    if (!facilityId) {
      router.replace("/home/facility/select");
      return;
    }
    load();
  }, [facilityId, load, router]);

  async function writeAudit(action: string, details: string) {
    if (!mounted.current || !facilityId || !canReadAudit) return;
    try {
      await createAuditLog(facilityId, {
        action,
        details
      });
    } catch {
      // Audit writes are best-effort; the primary compliance action already succeeded.
    }
  }

  async function refreshAfterWrite(success: string) {
    if (!mounted.current) return;
    setFeedback(success);
    const refreshed = await load({ refresh: true, afterWrite: true });
    if (mounted.current && !refreshed)
      setFeedback(
        success + " Records could not refresh. Retry the read before another change."
      );
  }

  async function addDeviation() {
    if (
      !facilityId ||
      !canWriteCompliance ||
      actionDisabled ||
      loadInFlightRef.current ||
      !deviationTitle.trim() ||
      mutationInFlightRef.current
    )
      return;
    mutationInFlightRef.current = true;
    setSaving(true);
    setFeedback("");
    try {
      const created = await createDeviation(facilityId, {
        title: deviationTitle.trim(),
        description: deviationDescription.trim() || undefined,
        severity: deviationSeverity,
        status: "open",
        facilityId
      });
      if (!mounted.current) return;
      await writeAudit(
        "COMPLIANCE_DEVIATION_CREATED",
        `Deviation ${rowId(created) || deviationTitle.trim()} created in facility ${facilityId}`
      );
      if (!mounted.current) return;
      setDeviationTitle("");
      setDeviationDescription("");
      await refreshAfterWrite("Deviation created.");
    } catch (e) {
      handleApiError(e);
    } finally {
      mutationInFlightRef.current = false;
      if (mounted.current) setSaving(false);
    }
  }

  async function resolve(id: string) {
    if (
      !facilityId ||
      !id ||
      !canResolveCompliance ||
      actionDisabled ||
      loadInFlightRef.current ||
      mutationInFlightRef.current
    )
      return;
    mutationInFlightRef.current = true;
    setSaving(true);
    setFeedback("");
    try {
      await resolveDeviation(facilityId, id, {
        resolution: "Resolved from compliance tab."
      });
      await writeAudit(
        "COMPLIANCE_DEVIATION_RESOLVED",
        `Deviation ${id} resolved in facility ${facilityId}`
      );
      await refreshAfterWrite("Deviation resolved.");
    } catch (e) {
      handleApiError(e);
    } finally {
      mutationInFlightRef.current = false;
      if (mounted.current) setSaving(false);
    }
  }

  async function verify(recordId: string) {
    if (
      !facilityId ||
      !recordId ||
      !canWriteCompliance ||
      actionDisabled ||
      loadInFlightRef.current ||
      mutationInFlightRef.current
    )
      return;
    mutationInFlightRef.current = true;
    setSaving(true);
    setFeedback("");
    try {
      await approveVerification(facilityId, recordId);
      await writeAudit(
        "COMPLIANCE_RECORD_VERIFIED",
        `Verification record ${recordId} approved in facility ${facilityId}`
      );
      await refreshAfterWrite("Verification approved.");
    } catch (e) {
      handleApiError(e);
    } finally {
      mutationInFlightRef.current = false;
      if (mounted.current) setSaving(false);
    }
  }

  async function reject(recordId: string) {
    if (
      !facilityId ||
      !recordId ||
      !canWriteCompliance ||
      actionDisabled ||
      loadInFlightRef.current ||
      mutationInFlightRef.current
    )
      return;
    mutationInFlightRef.current = true;
    setSaving(true);
    setFeedback("");
    try {
      await rejectVerification(facilityId, recordId, rejectReason.trim() || undefined);
      await writeAudit(
        "COMPLIANCE_RECORD_REJECTED",
        `Verification record ${recordId} rejected in facility ${facilityId}`
      );
      if (!mounted.current) return;
      setRejectReason("");
      await refreshAfterWrite("Verification rejected.");
    } catch (e) {
      handleApiError(e);
    } finally {
      mutationInFlightRef.current = false;
      if (mounted.current) setSaving(false);
    }
  }

  const openDeviations = deviations.filter(openDeviation);
  const pendingVerifications = verifications.filter((record) => {
    const status = statusOf(record);
    return status !== "approved" && status !== "verified" && status !== "rejected";
  });

  return (
    <ScreenBoundary title="Compliance">
      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              await load({ refresh: true });
            }}
            tintColor={palette.accent}
            colors={[palette.accent]}
            progressBackgroundColor={palette.surface}
          />
        }
      >
        {error ? <InlineError error={error} /> : null}
        {feedback ? (
          <Text accessibilityLiveRegion="polite" style={styles.feedback}>
            {feedback}
          </Text>
        ) : null}

        <View style={styles.headerRow}>
          <View style={styles.headerText}>
            <Text accessibilityRole="header" aria-level={1} style={styles.h1}>
              Facility Compliance
            </Text>
            <Text style={styles.muted}>
              Facility-scoped primitives for deviations, SOPs, verification, and audit
              events.
            </Text>
            <Text style={styles.ownerLine}>Facility: {facilityName}</Text>
          </View>
          {loading ? (
            <View
              accessibilityLabel="Loading facility compliance"
              accessibilityLiveRegion="polite"
              accessibilityRole="progressbar"
              style={styles.loading}
            >
              <ActivityIndicator color={palette.accent} />
              <Text style={styles.loadingText}>Loading...</Text>
            </View>
          ) : null}
        </View>

        {!canReadCompliance ? (
          <View style={styles.card}>
            <Text accessibilityRole="header" aria-level={2} style={styles.cardTitle}>
              No Compliance Access
            </Text>
            <Text style={styles.muted}>
              This account does not have the `COMPLIANCE_READ` capability for the selected
              facility.
            </Text>
          </View>
        ) : null}

        {canReadCompliance ? (
          <>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Refresh facility compliance"
              disabled={loading || refreshing || saving}
              accessibilityState={{ disabled: loading || refreshing || saving }}
              onPress={() => load({ refresh: true })}
              style={styles.secondaryBtn}
            >
              <Text style={styles.secondaryText}>
                {loading || refreshing
                  ? "Loading records..."
                  : readFailed
                    ? "Retry"
                    : "Refresh"}
              </Text>
            </Pressable>
            {hasLoaded && !readable ? (
              <Text style={styles.muted}>
                Previously loaded compliance records — not current readiness. Retry before
                making changes.
              </Text>
            ) : null}
            {!hasLoaded ? (
              <Text style={styles.muted}>
                Compliance counts are unknown until records load successfully.
              </Text>
            ) : null}
            <View style={styles.grid}>
              <View style={styles.tile}>
                <Text style={styles.tileValue}>
                  {hasLoaded ? openDeviations.length : "—"}
                </Text>
                <Text style={styles.tileLabel}>Open deviations</Text>
              </View>
              <View style={styles.tile}>
                <Text style={styles.tileValue}>
                  {hasLoaded ? pendingVerifications.length : "—"}
                </Text>
                <Text style={styles.tileLabel}>Pending verification</Text>
              </View>
              <View style={styles.tile}>
                <Text style={styles.tileValue}>{hasLoaded ? sops.length : "—"}</Text>
                <Text style={styles.tileLabel}>SOP templates</Text>
              </View>
              <View style={styles.tile}>
                <Text style={styles.tileValue}>
                  {canReadAudit && hasLoaded ? auditLogs.length : "—"}
                </Text>
                <Text style={styles.tileLabel}>Audit events</Text>
              </View>
            </View>

            {facilityId ? (
              <FacilityWasteRecords
                key={facilityId}
                facilityId={facilityId}
                canWrite={canWriteCompliance}
              />
            ) : null}

            <View style={styles.card}>
              <Text accessibilityRole="header" aria-level={2} style={styles.cardTitle}>
                Inspection readiness
              </Text>
              <Text style={styles.muted}>
                Use the current compliance counts to export evidence, run AI readiness,
                and keep SOP run proof current.
              </Text>
              <View style={styles.actionGrid}>
                <Pressable
                  accessibilityRole="link"
                  accessibilityLabel="Open compliance export reports"
                  onPress={() => router.push("/home/facility/reports" as any)}
                  style={styles.actionBtn}
                >
                  <Text style={styles.actionText}>Export packet</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="link"
                  accessibilityLabel="Open AI inspection readiness"
                  onPress={() =>
                    router.push("/home/facility/ai-ask?preset=compliance" as any)
                  }
                  style={styles.actionBtn}
                >
                  <Text style={styles.actionText}>AI readiness</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="link"
                  accessibilityLabel="Open SOP runs"
                  onPress={() => router.push("/home/facility/sop-runs" as any)}
                  style={styles.actionBtn}
                >
                  <Text style={styles.actionText}>SOP runs</Text>
                </Pressable>
                {canWriteCompliance ? (
                  <Pressable
                    accessibilityRole="link"
                    accessibilityLabel="Start new SOP run"
                    onPress={() => router.push("/home/facility/sop-runs/start" as any)}
                    style={styles.actionBtn}
                  >
                    <Text style={styles.actionText}>Start SOP run</Text>
                  </Pressable>
                ) : null}
              </View>
            </View>

            <View style={styles.card}>
              <Text accessibilityRole="header" aria-level={2} style={styles.cardTitle}>
                Create Deviation
              </Text>
              {!canWriteCompliance ? (
                <Text style={styles.muted}>
                  You do not have permission to create compliance records.
                </Text>
              ) : (
                <View style={styles.form}>
                  <TextInput
                    accessibilityLabel="Deviation title"
                    value={deviationTitle}
                    editable={!saving}
                    onChangeText={setDeviationTitle}
                    style={styles.input}
                    placeholder="Deviation title"
                    placeholderTextColor={palette.textMuted}
                  />
                  <View
                    accessibilityLabel="Deviation severity"
                    accessibilityRole="radiogroup"
                    style={styles.buttonRow}
                  >
                    {DEVIATION_SEVERITIES.map((severity) => (
                      <Pressable
                        key={severity}
                        accessibilityLabel={`Set deviation severity ${severity}`}
                        accessibilityRole="radio"
                        disabled={saving}
                        accessibilityState={{
                          checked: deviationSeverity === severity,
                          disabled: saving
                        }}
                        onPress={() => setDeviationSeverity(severity)}
                        style={[
                          styles.severityOption,
                          deviationSeverity === severity && styles.severityOptionSelected
                        ]}
                      >
                        <Text
                          style={[
                            styles.severityText,
                            deviationSeverity === severity && styles.severityTextSelected
                          ]}
                        >
                          {severity[0].toUpperCase() + severity.slice(1)}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                  <TextInput
                    accessibilityLabel="Deviation description"
                    value={deviationDescription}
                    editable={!saving}
                    onChangeText={setDeviationDescription}
                    style={[styles.input, styles.multiline]}
                    multiline
                    placeholder="Description"
                    placeholderTextColor={palette.textMuted}
                  />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Create compliance deviation"
                    accessibilityState={{
                      busy: saving,
                      disabled: actionDisabled || !deviationTitle.trim()
                    }}
                    onPress={addDeviation}
                    disabled={actionDisabled || !deviationTitle.trim()}
                    style={[
                      styles.primaryBtn,
                      (actionDisabled || !deviationTitle.trim()) && styles.disabled
                    ]}
                  >
                    <Text style={styles.primaryText}>Create Deviation</Text>
                  </Pressable>
                </View>
              )}
            </View>

            <View style={styles.card}>
              <Text accessibilityRole="header" aria-level={2} style={styles.cardTitle}>
                Open Deviations
              </Text>
              {openDeviations.length ? (
                openDeviations.map((item) => {
                  const id = rowId(item);
                  return (
                    <View key={id || item.title} style={styles.row}>
                      <Text style={styles.rowTitle}>
                        {item.title || item.description || "Deviation"}
                      </Text>
                      <Text style={styles.rowMeta}>
                        {item.severity || "severity n/a"} | {item.status || "open"}
                      </Text>
                      {canResolveCompliance && id ? (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Resolve deviation ${item.title || id}`}
                          accessibilityState={{ busy: saving, disabled: actionDisabled }}
                          onPress={() => resolve(id)}
                          disabled={actionDisabled}
                          style={styles.secondaryBtn}
                        >
                          <Text style={styles.secondaryText}>Resolve</Text>
                        </Pressable>
                      ) : null}
                    </View>
                  );
                })
              ) : readable ? (
                <Text style={styles.muted}>No open deviations.</Text>
              ) : null}
            </View>

            <View style={styles.card}>
              <Text accessibilityRole="header" aria-level={2} style={styles.cardTitle}>
                Verification Queue
              </Text>
              {pendingVerifications.length ? (
                <>
                  <TextInput
                    accessibilityLabel="Verification reject reason"
                    value={rejectReason}
                    editable={!saving}
                    onChangeText={setRejectReason}
                    style={styles.input}
                    placeholder="Reject reason, optional"
                    placeholderTextColor={palette.textMuted}
                  />
                  {pendingVerifications.map((record) => {
                    const id = rowId(record);
                    return (
                      <View key={id || record.name} style={styles.row}>
                        <Text style={styles.rowTitle}>
                          {record.name || record.description || "Verification record"}
                        </Text>
                        <Text style={styles.rowMeta}>{record.status || "pending"}</Text>
                        {canWriteCompliance && id ? (
                          <View style={styles.buttonRow}>
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={`Approve verification ${record.name || id}`}
                              accessibilityState={{
                                busy: saving,
                                disabled: actionDisabled
                              }}
                              onPress={() => verify(id)}
                              disabled={actionDisabled}
                              style={styles.primaryBtn}
                            >
                              <Text style={styles.primaryText}>Approve</Text>
                            </Pressable>
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={`Reject verification ${record.name || id}`}
                              accessibilityState={{
                                busy: saving,
                                disabled: actionDisabled
                              }}
                              onPress={() => reject(id)}
                              disabled={actionDisabled}
                              style={styles.dangerBtn}
                            >
                              <Text style={styles.dangerText}>Reject</Text>
                            </Pressable>
                          </View>
                        ) : null}
                      </View>
                    );
                  })}
                </>
              ) : readable ? (
                <Text style={styles.muted}>No pending verification records.</Text>
              ) : null}
            </View>

            <View style={styles.card}>
              <Text accessibilityRole="header" aria-level={2} style={styles.cardTitle}>
                SOP Templates
              </Text>
              {canWriteCompliance ? (
                <View style={styles.form}>
                  <Text style={styles.muted}>
                    Create and revise SOPs in the Library so every active version has an
                    executable checklist, explicit review, and Facility-scoped supporting
                    documents.
                  </Text>
                  <Pressable
                    accessibilityRole="link"
                    accessibilityLabel="Open SOP Library"
                    onPress={() => router.push("/home/facility/sop-runs/presets" as any)}
                    style={styles.primaryBtn}
                  >
                    <Text style={styles.primaryText}>Open SOP Library</Text>
                  </Pressable>
                </View>
              ) : null}
              {sops.length ? (
                sops.slice(0, 8).map((sop) => {
                  const id = rowId(sop);
                  const title = sop.title || "SOP";
                  return (
                    <View key={id || title} style={styles.row}>
                      <Text style={styles.rowTitle}>{title}</Text>
                      <Text style={styles.rowMeta}>Version {sop.version || 1}</Text>
                      {canWriteCompliance && id ? (
                        <Pressable
                          accessibilityRole="link"
                          accessibilityLabel={`Start SOP run from ${title}`}
                          disabled={actionDisabled}
                          accessibilityState={{ disabled: actionDisabled }}
                          onPress={() =>
                            router.push({
                              pathname: "/home/facility/sop-runs/start",
                              params: { templateId: id, templateTitle: title }
                            } as any)
                          }
                          style={styles.secondaryBtn}
                        >
                          <Text style={styles.secondaryText}>Start run</Text>
                        </Pressable>
                      ) : null}
                    </View>
                  );
                })
              ) : readable ? (
                <Text style={styles.muted}>No SOP templates yet.</Text>
              ) : null}
            </View>

            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <Text accessibilityRole="header" aria-level={2} style={styles.cardTitle}>
                  Audit Events
                </Text>
                <Pressable
                  accessibilityRole="link"
                  accessibilityLabel="Open audit logs"
                  onPress={() => router.push("/home/facility/audit-logs" as any)}
                >
                  <Text style={styles.link}>Open audit logs</Text>
                </Pressable>
              </View>
              {canReadAudit ? (
                auditLogs.slice(0, 5).map((log, index) => (
                  <View
                    key={`${log.timestamp || index}-${log.action}`}
                    style={styles.row}
                  >
                    <Text style={styles.rowTitle}>
                      {formatFacilityAuditAction(log.action)}
                    </Text>
                    <Text style={styles.rowMeta}>
                      {formatFacilityAuditDetails(log.action, log.details) ||
                        log.timestamp ||
                        ""}
                    </Text>
                  </View>
                ))
              ) : (
                <Text style={styles.muted}>Audit visibility requires `AUDIT_READ`.</Text>
              )}
            </View>
          </>
        ) : null}
      </ScrollView>
    </ScreenBoundary>
  );
}

const createStyles = (palette: ThemePalette) =>
  StyleSheet.create({
    container: { padding: 16, paddingBottom: 120, gap: 12 },
    headerRow: { flexDirection: "row", justifyContent: "space-between", gap: 12 },
    headerText: { flex: 1, minWidth: 0 },
    loading: { alignItems: "center", gap: 4 },
    loadingText: { color: palette.textMuted, fontSize: 11, fontWeight: "700" },
    h1: { color: palette.text, fontSize: 22, fontWeight: "900" },
    muted: { color: palette.textMuted, flexShrink: 1, lineHeight: 19 },
    ownerLine: { color: palette.link, fontWeight: "800", marginTop: 4 },
    grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
    tile: {
      flexBasis: "47%",
      flexGrow: 1,
      borderWidth: 1,
      borderColor: palette.border,
      borderRadius: radius.card,
      padding: 12,
      backgroundColor: palette.surface
    },
    tileValue: { color: palette.text, fontSize: 22, fontWeight: "900" },
    tileLabel: { color: palette.textMuted, fontWeight: "800" },
    card: {
      borderWidth: 1,
      borderColor: palette.border,
      borderRadius: radius.card,
      padding: 14,
      backgroundColor: palette.surface,
      gap: 10
    },
    cardHeader: { flexDirection: "row", justifyContent: "space-between", gap: 12 },
    cardTitle: { color: palette.text, fontSize: 16, fontWeight: "900" },
    actionGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    actionBtn: {
      backgroundColor: palette.accent,
      borderRadius: radius.card,
      paddingHorizontal: 12,
      paddingVertical: 10
    },
    actionText: { color: palette.accentText, fontWeight: "900" },
    form: { gap: 8 },
    input: {
      borderWidth: 1,
      borderColor: palette.border,
      borderRadius: radius.card,
      padding: 10,
      backgroundColor: palette.surface,
      color: palette.text
    },
    multiline: { minHeight: 74, textAlignVertical: "top" },
    row: {
      borderTopWidth: 1,
      borderTopColor: palette.borderSoft,
      paddingTop: 10,
      gap: 4
    },
    rowTitle: { color: palette.text, fontWeight: "900" },
    rowMeta: { color: palette.textMuted },
    buttonRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 6 },
    severityOption: {
      borderColor: palette.border,
      borderRadius: radius.card,
      borderWidth: 1,
      paddingHorizontal: 12,
      paddingVertical: 9
    },
    severityOptionSelected: { backgroundColor: palette.accent },
    severityText: { color: palette.text, fontWeight: "800" },
    severityTextSelected: { color: palette.accentText },
    primaryBtn: {
      alignSelf: "flex-start",
      backgroundColor: palette.accent,
      borderRadius: radius.card,
      paddingHorizontal: 12,
      paddingVertical: 9
    },
    primaryText: { color: palette.accentText, fontWeight: "800" },
    secondaryBtn: {
      alignSelf: "flex-start",
      borderWidth: 1,
      borderColor: palette.border,
      borderRadius: radius.card,
      paddingHorizontal: 12,
      paddingVertical: 9
    },
    secondaryText: { color: palette.text, fontWeight: "800" },
    dangerBtn: {
      alignSelf: "flex-start",
      borderWidth: 1,
      borderColor: palette.danger,
      borderRadius: radius.card,
      paddingHorizontal: 12,
      paddingVertical: 9
    },
    dangerText: { color: palette.danger, fontWeight: "800" },
    disabled: { opacity: 0.55 },
    link: { color: palette.link, fontWeight: "800" },
    feedback: {
      color: palette.text,
      backgroundColor: palette.surfaceMuted,
      borderRadius: radius.card,
      padding: 9,
      fontWeight: "700"
    }
  });
