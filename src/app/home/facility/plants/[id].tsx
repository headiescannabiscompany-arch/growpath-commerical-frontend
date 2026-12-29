import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";

import { ScreenBoundary } from "@/components/ScreenBoundary";
import { InlineError } from "@/components/InlineError";
import FacilityContextualTools from "@/components/facility/FacilityContextualTools";
import { useFacility } from "@/state/useFacility";
import { apiRequest } from "@/api/apiRequest";
import { endpoints } from "@/api/endpoints";
import { saveFacilityPlantExternalLabel } from "@/api/plants";
import { CAPABILITY_KEYS, useEntitlements } from "@/entitlements";
import {
  useFacilityRecordRead,
  useFacilityRecordScope
} from "@/features/facility/useFacilityRecordRead";
import FacilityPlantRoomMove from "@/features/facility/FacilityPlantRoomMove";
import { plantReviews } from "@/features/facility/marylandPlantReviews";
import { radius } from "@/theme/theme";
import { useAppTheme, type ThemePalette } from "@/theme/appTheme";

type AnyRec = Record<string, any>;

function pickTitle(x: AnyRec): string {
  return String(
    x?.name ?? x?.label ?? x?.tag ?? x?.strain ?? x?.cultivar ?? x?.code ?? "Plant Detail"
  );
}

function renderKV(obj: AnyRec, key: string, styles: AnyRec) {
  const v = obj?.[key];
  if (v === undefined || v === null || v === "") return null;
  return (
    <View style={styles.kv} key={key}>
      <Text style={styles.k}>{key}</Text>
      <Text style={styles.v}>{typeof v === "string" ? v : JSON.stringify(v)}</Text>
    </View>
  );
}

function unwrapPlant(res: AnyRec | null | undefined): AnyRec | null {
  if (!res) return null;
  return res.plant ?? res.data?.plant ?? res.data ?? res;
}

function rowId(row: AnyRec | null) {
  return row?._id ?? row?.id ?? row?.plantId;
}

export default function FacilityPlantDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const plantId = typeof id === "string" ? id : "";
  const { selectedId: facilityId, selected: facility } = useFacility();
  const entitlements = useEntitlements();
  const canWritePlant =
    Boolean(facilityId && facility?.id === facilityId) &&
    Boolean(entitlements.can?.(CAPABILITY_KEYS.PLANTS_WRITE)) &&
    ["OWNER", "MANAGER"].includes(entitlements.facilityRole ?? "");
  const canReviewPlantCsv =
    Platform.OS === "web" &&
    canWritePlant &&
    Boolean(entitlements.can?.(CAPABILITY_KEYS.EXPORT_COMPLIANCE)) &&
    Boolean(
      entitlements.facilityId &&
        (entitlements.facilityId === facilityId ||
          entitlements.facilityId === facility?.canonicalFacilityId)
    );
  const canonicalFacilityId =
    typeof facility?.canonicalFacilityId === "string" ? facility.canonicalFacilityId : undefined;
  const scope = useFacilityRecordScope([
    "plant-detail", plantId, canWritePlant, canonicalFacilityId, entitlements.facilityId
  ]);
  return (
    <FacilityPlantDetailContent
      key={scope}
      canonicalFacilityId={canonicalFacilityId}
      facilityId={facilityId}
      id={plantId}
      canWritePlant={canWritePlant}
      canReviewPlantCsv={canReviewPlantCsv}
    />
  );
}

function FacilityPlantDetailContent({
  canonicalFacilityId,
  facilityId,
  id,
  canWritePlant,
  canReviewPlantCsv
}: {
  canonicalFacilityId?: string;
  facilityId: string | null;
  id: string;
  canWritePlant: boolean;
  canReviewPlantCsv: boolean;
}) {
  const router = useRouter();
  const { palette } = useAppTheme();
  const styles = useMemo(() => createFacilityPlantDetailStyles(palette), [palette]);
  const { mounted, error, handleApiError, clearError, readFailed, setReadFailed } =
    useFacilityRecordRead();

  const [item, setItem] = useState<AnyRec | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);
  const [feedback, setFeedback] = useState("");
  const [inputError, setInputError] = useState("");
  const [saving, setSaving] = useState(false);
  const [moveEpoch, setMoveEpoch] = useState(0);
  const [checkingMove, setCheckingMove] = useState(false);
  const loadInFlightRef = useRef(false);
  const saveInFlightRef = useRef(false);

  const load = useCallback(
    async (opts?: { refresh?: boolean; afterSave?: boolean }) => {
      if (
        !mounted.current ||
        !facilityId ||
        !id ||
        loadInFlightRef.current ||
        (saveInFlightRef.current && !opts?.afterSave)
      ) {
        return;
      }
      loadInFlightRef.current = true;

      if (opts?.refresh) setRefreshing(true);
      else setLoading(true);

      try {
        clearError();
        let result: AnyRec | null = null;
        try {
          const detail = unwrapPlant(
            await apiRequest(endpoints.plant(facilityId, id), {
              ...(opts?.refresh ? { cache: "no-store" } : {})
            })
          );
          if (
            detail &&
            rowId(detail) === id &&
            (detail.facilityId === undefined || detail.facilityId === facilityId)
          ) {
            result = detail;
          }
        } catch {
          // The mounted Facility plant reader is the list on older API versions.
        }
        if (!mounted.current) return;
        if (!result) {
          const listRes = await apiRequest(endpoints.plants(facilityId), {
            ...(opts?.refresh ? { cache: "no-store" } : {})
          });
          const rows = Array.isArray(listRes)
            ? listRes
            : (listRes?.plants ??
              listRes?.items ??
              listRes?.data?.plants ??
              listRes?.data);
          if (!Array.isArray(rows))
            throw new Error("Facility plant records are unavailable.");
          result =
            rows.find(
              (row: AnyRec) => rowId(row) === id && row.facilityId === facilityId
            ) ??
            rows.find(
              (row: AnyRec) => rowId(row) === id && row.facilityId === undefined
            ) ??
            null;
        }
        if (!mounted.current) return;
        setItem(result);
        setReadFailed(false);
        return result;
      } catch (e) {
        if (!mounted.current) return;
        setReadFailed(true);
        handleApiError(e);
      } finally {
        loadInFlightRef.current = false;
        if (mounted.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [facilityId, id, clearError, handleApiError, mounted, setReadFailed]
  );

  useEffect(() => {
    if (!facilityId) {
      router.replace("/home/facility/select");
      return;
    }
    if (!id) {
      router.back();
      return;
    }
    load();
  }, [facilityId, id, load, router]);

  const savedLabel =
    typeof item?.externalPlantLabel === "string" ? item.externalPlantLabel : "";
  const editLabel =
    canWritePlant && item?.facilityId === facilityId && rowId(item) === id;
  const inputEnabled = editLabel && !loading && !refreshing && !readFailed && !saving;
  const canSave = inputEnabled && draft !== null && draft !== savedLabel;

  const canOpenMove =
    Platform.OS === "web" && inputEnabled && !canSave &&
    item?.isActive !== false && !item?.deletedAt &&
    (item?.lifecycleStatus == null || item.lifecycleStatus === "active") &&
    typeof item?.roomId === "string" && item.roomId.trim() !== "";

  async function reloadMovedPlant(currentRoomId?: string) {
    setMoveEpoch((value) => value + 1);
    setCheckingMove(false);
    setDraft(null);
    setFeedback("");
    const current = await load({ refresh: true });
    if (!mounted.current || currentRoomId === undefined) return;
    if (!current || current.facilityId !== facilityId || rowId(current) !== id || current?.roomId !== currentRoomId) {
      setReadFailed(true);
      setFeedback("Room move recorded. Refresh to verify the latest plant details.");
      return;
    }
    setFeedback("Room move recorded.");
  }

  async function saveLabel() {
    if (
      !facilityId ||
      !canSave ||
      draft === null ||
      !mounted.current ||
      loadInFlightRef.current ||
      saveInFlightRef.current
    )
      return;
    if (
      draft !== "" &&
      (draft.trim() === "" || draft.length > 256 || /[\p{Cc}\u2028\u2029]/u.test(draft))
    ) {
      setInputError(
        "Use 1 to 256 characters on one line, or leave the field empty to clear it."
      );
      return;
    }
    saveInFlightRef.current = true;
    setSaving(true);
    setFeedback("");
    setInputError("");
    clearError();
    try {
      const wantedLabel = draft || null;
      const saved = await saveFacilityPlantExternalLabel(facilityId, id, wantedLabel);
      if (!saved || !mounted.current) return;
      setItem((previous) =>
        previous
          ? { ...previous, externalPlantLabel: saved.externalPlantLabel }
          : previous
      );
      setDraft(null);
      const confirmed =
        wantedLabel === null ? "External label cleared." : "External label saved.";
      setFeedback(confirmed);
      const refreshed = await load({ refresh: true, afterSave: true });
      if (!mounted.current) return;
      if (!refreshed || refreshed.facilityId !== facilityId) {
        setReadFailed(true);
        setFeedback(`${confirmed} Retry to reopen the current plant.`);
      } else if ((refreshed.externalPlantLabel ?? null) !== wantedLabel) {
        setFeedback("The external label changed after saving. Review the current plant.");
      }
    } catch (err) {
      if (!mounted.current) return;
      setReadFailed(true);
      handleApiError(err);
    } finally {
      saveInFlightRef.current = false;
      if (mounted.current) setSaving(false);
    }
  }

  const title = useMemo(() => (item ? pickTitle(item) : "Plant Detail"), [item]);

  const keys = useMemo(() => {
    if (!item) return [];
    const preferred = [
      "id",
      "_id",
      "name",
      "label",
      "tag",
      "stage",
      "roomId",
      "roomName",
      "batch",
      "batchId",
      "batchCycleId",
      "growId",
      "createdAt",
      "updatedAt"
    ];
    const rest = Object.keys(item)
      .filter((k) => k !== "externalPlantLabel" && !preferred.includes(k))
      .sort();
    return [...preferred.filter((k) => k in item), ...rest];
  }, [item]);

  return (
    <ScreenBoundary title={title} showBack backFallbackHref="/home/facility/plants">
      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => !checkingMove && load({ refresh: true })}
            tintColor={palette.accent}
            colors={[palette.accent]}
            progressBackgroundColor={palette.surface}
          />
        }
      >
        {error ? <InlineError error={error} /> : null}
        {feedback ? (
          <Text accessibilityLiveRegion="polite" style={styles.muted}>
            {feedback}
          </Text>
        ) : null}
        {readFailed ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Retry plant details"
            disabled={saving || refreshing}
            accessibilityState={{ disabled: saving || refreshing }}
            style={styles.secondaryButton}
            onPress={() => void load({ refresh: true })}
          >
            <Text style={styles.hint}>Retry</Text>
          </Pressable>
        ) : null}

        {loading ? (
          <View
            accessibilityLabel="Loading facility plant details"
            accessibilityLiveRegion="polite"
            accessibilityRole="progressbar"
            style={styles.loading}
          >
            <ActivityIndicator color={palette.accent} />
            <Text style={styles.muted}>Loading plant...</Text>
          </View>
        ) : null}

        {!loading && !item && !readFailed ? (
          <View style={styles.empty}>
            <Text accessibilityRole="header" aria-level={1} style={styles.emptyTitle}>
              Plant not found
            </Text>
            <Text style={styles.muted}>This plant could not be loaded.</Text>
          </View>
        ) : null}

        {item ? (
          <>
            <FacilityContextualTools
              title="Plant tools"
              tools={["ask-ai", "diagnose", "environment", "harvest-readiness"]}
              source="facility-plant-detail"
              facilityId={facilityId ?? undefined}
              plantId={String(id)}
              growId={String(item.growId ?? "")}
              roomId={String(item.roomId ?? "")}
              prompt={`Review ${pickTitle(item)} and recommend the next facility action.`}
            />
            <View style={styles.card}>
              <Text accessibilityRole="header" aria-level={1} style={styles.h1}>
                {pickTitle(item)}
              </Text>
              <Text style={styles.muted}>ID: {String(id)}</Text>

              <View style={styles.kvWrap}>
                {keys.map((k) => renderKV(item, k, styles))}
              </View>
              {editLabel ? (
                <View style={styles.labelEditor}>
                  <Text accessibilityRole="header" aria-level={2} style={styles.h1}>
                    External plant label
                  </Text>
                  <Text style={styles.hint}>
                    Optional. Leave blank to clear this label.
                  </Text>
                  <TextInput
                    accessibilityLabel="External plant label"
                    autoCapitalize="none"
                    autoCorrect={false}
                    editable={inputEnabled && !checkingMove}
                    multiline
                    numberOfLines={1}
                    onChangeText={(value) => {
                      if (checkingMove) return;
                      setDraft(value);
                      setInputError("");
                      setFeedback("");
                    }}
                    spellCheck={false}
                    style={styles.input}
                    value={draft ?? savedLabel}
                  />
                  {inputError ? (
                    <Text accessibilityRole="alert" style={styles.fieldError}>
                      {inputError}
                    </Text>
                  ) : null}
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Save external plant label"
                    accessibilityState={{ disabled: !canSave, busy: saving }}
                    disabled={!canSave}
                    style={[styles.primaryButton, !canSave && styles.disabled]}
                    onPress={() => void saveLabel()}
                  >
                    <Text style={styles.primaryText}>
                      {saving ? "Saving…" : "Save label"}
                    </Text>
                  </Pressable>
                </View>
              ) : null}
              {canOpenMove && facilityId ? (
                <FacilityPlantRoomMove
                  key={moveEpoch}
                  canonicalFacilityId={canonicalFacilityId}
                  facilityId={facilityId}
                  plantId={id}
                  plantName={title}
                  plantTag={typeof item.tag === "string" ? item.tag : ""}
                  plantLabel={savedLabel}
                  roomId={item.roomId}
                  styles={styles}
                  onChecking={(locked) => {
                    setCheckingMove(locked);
                    if (locked) setFeedback("");
                  }}
                  onRecorded={reloadMovedPlant}
                  onReload={() => reloadMovedPlant()}
                />
              ) : null}
              {canReviewPlantCsv && inputEnabled ? (
                <View style={styles.labelEditor}>
                  <Text accessibilityRole="header" aria-level={2} style={styles.h1}>
                    Maryland plant reports
                  </Text>
                  <Text style={styles.hint}>
                    Choose a manual CSV to review in Reports. Enter the official plant details
                    there and check any existing rows. Opening a form leaves this plant unchanged.
                  </Text>
                  <Text style={styles.hint}>
                    Use manicure for a partial harvest. Choose whole-plant harvest when the
                    plant is finished. Direct Metrc submission is unavailable. You review
                    and upload the file yourself.
                  </Text>
                  {canSave ? (
                    <Text style={styles.hint}>
                      Save your label edit or restore the saved value before opening the review.
                    </Text>
                  ) : null}
                  {plantReviews.map(({ action, label }) => (
                    <Pressable
                      key={action}
                      accessibilityRole="button"
                      accessibilityState={{ disabled: canSave || checkingMove }}
                      disabled={canSave || checkingMove}
                      style={[styles.secondaryButton, (canSave || checkingMove) && styles.disabled]}
                      onPress={() => {
                        if (canSave || checkingMove) return;
                        router.push({
                          pathname: "/home/facility/reports",
                          params: { manualCsv: action }
                        });
                      }}
                    >
                      <Text style={styles.hint}>{label}</Text>
                    </Pressable>
                  ))}
                </View>
              ) : null}
            </View>
          </>
        ) : null}
      </ScrollView>
    </ScreenBoundary>
  );
}

export const createFacilityPlantDetailStyles = (palette: ThemePalette) =>
  StyleSheet.create({
    container: { backgroundColor: palette.page, padding: 16, gap: 12 },
    loading: { paddingVertical: 18, alignItems: "center", gap: 10 },
    muted: { color: palette.textMuted },

    card: {
      borderWidth: 1,
      borderColor: palette.border,
      borderRadius: radius.card,
      padding: 14,
      backgroundColor: palette.card,
      gap: 10
    },
    h1: { color: palette.text, fontSize: 18, fontWeight: "900" },

    kvWrap: { gap: 10, marginTop: 8 },
    kv: { gap: 4 },
    k: { color: palette.textMuted, fontSize: 12 },
    v: { color: palette.text, fontSize: 14 },

    labelEditor: {
      borderTopColor: palette.border,
      borderTopWidth: 1,
      gap: 8,
      marginTop: 4,
      paddingTop: 12
    },
    hint: { color: palette.textMuted, fontSize: 14 },
    input: {
      borderColor: palette.border,
      borderRadius: radius.card,
      borderWidth: 1,
      color: palette.text,
      minHeight: 44,
      padding: 10
    },
    primaryButton: {
      alignSelf: "flex-start",
      backgroundColor: palette.accent,
      borderRadius: radius.card,
      justifyContent: "center",
      minHeight: 44,
      paddingHorizontal: 12
    },
    primaryText: { color: palette.accentText, fontWeight: "700" },
    secondaryButton: {
      alignSelf: "flex-start",
      borderColor: palette.border,
      borderRadius: radius.card,
      borderWidth: 1,
      justifyContent: "center",
      minHeight: 44,
      paddingHorizontal: 12
    },
    fieldError: { color: palette.danger },
    disabled: { opacity: 0.6 },
    empty: { paddingVertical: 26, alignItems: "center", gap: 8 },
    emptyTitle: { color: palette.text, fontSize: 16, fontWeight: "800" }
  });
