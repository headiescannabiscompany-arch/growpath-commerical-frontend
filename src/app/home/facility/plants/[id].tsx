import MarylandSandboxReview from "@/features/facility/MarylandSandboxReview";
import { CAPABILITY_KEYS, useEntitlements } from "@/entitlements";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";

import { ScreenBoundary } from "@/components/ScreenBoundary";
import { InlineError } from "@/components/InlineError";
import FacilityContextualTools from "@/components/facility/FacilityContextualTools";
import { useFacility } from "@/state/useFacility";
import { apiRequest } from "@/api/apiRequest";
import { endpoints } from "@/api/endpoints";
import { useApiErrorHandler } from "@/hooks/useApiErrorHandler";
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

export default function FacilityPlantDetail() {
  const ent = useEntitlements();
  const router = useRouter();
  const { palette } = useAppTheme();
  const styles = useMemo(() => createFacilityPlantDetailStyles(palette), [palette]);
  const { id } = useLocalSearchParams<{ id: string }>();
  const { selectedId: facilityId } = useFacility();

  const apiErr: any = useApiErrorHandler();
  const error = apiErr?.error ?? apiErr?.[0] ?? null;
  const handleApiError = useMemo(
    () => apiErr?.handleApiError ?? apiErr?.[1] ?? ((_: any) => {}),
    [apiErr]
  );
  const clearError = useMemo(
    () => apiErr?.clearError ?? apiErr?.[2] ?? (() => {}),
    [apiErr]
  );

  const [item, setItem] = useState<AnyRec | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const loadInFlightRef = useRef(false);

  const load = useCallback(
    async (opts?: { refresh?: boolean }) => {
      if (!facilityId || !id || loadInFlightRef.current) return;
      loadInFlightRef.current = true;

      if (opts?.refresh) setRefreshing(true);
      else setLoading(true);

      try {
        clearError();
        try {
          const res = await apiRequest(endpoints.plant(facilityId, String(id)));
          setItem(unwrapPlant(res));
        } catch {
          const listRes = await apiRequest(endpoints.plants(facilityId));
          const rows = Array.isArray(listRes)
            ? listRes
            : (listRes?.plants ?? listRes?.items ?? listRes?.data ?? []);
          const found = Array.isArray(rows)
            ? rows.find((row: AnyRec) => {
                const rowId = String(row?._id ?? row?.id ?? row?.plantId ?? "");
                return rowId === String(id);
              })
            : null;
          setItem(found ?? null);
        }
      } catch (e) {
        handleApiError(e);
      } finally {
        loadInFlightRef.current = false;
        setLoading(false);
        setRefreshing(false);
      }
    },
    [facilityId, id, clearError, handleApiError]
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
      .filter((k) => !preferred.includes(k))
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
            onRefresh={() => load({ refresh: true })}
            tintColor={palette.accent}
            colors={[palette.accent]}
            progressBackgroundColor={palette.surface}
          />
        }
      >
        {error ? <InlineError error={error} /> : null}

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

        {!loading && !item ? (
          <View style={styles.empty}>
            <Text accessibilityRole="header" aria-level={1} style={styles.emptyTitle}>
              Plant not found
            </Text>
            <Text style={styles.muted}>This plant could not be loaded.</Text>
          </View>
        ) : null}

        {item ? (
          <>
            {facilityId && typeof id === "string" && item.facilityId === facilityId &&
            (item._id ?? item.id) === id && !loading && !refreshing && !error &&
            item.isActive !== false && !item.deletedAt && !item.terminalAt && !item.destroyedAt &&
            !item.harvestedAt && (!item.lifecycleStatus || item.lifecycleStatus === "active") &&
            typeof item.externalPlantLabel === "string" && item.externalPlantLabel.trim() &&
            typeof item.updatedAt === "string" && Date.parse(item.updatedAt) > 0 &&
            ent.can?.(CAPABILITY_KEYS.PLANTS_WRITE) && ent.can?.(CAPABILITY_KEYS.EXPORT_COMPLIANCE) ? (
              <MarylandSandboxReview key={facilityId + id} facilityId={facilityId}
                plant={{ id, revision: Date.parse(item.updatedAt) }} />
            ) : null}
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

    empty: { paddingVertical: 26, alignItems: "center", gap: 8 },
    emptyTitle: { color: palette.text, fontSize: 16, fontWeight: "800" }
  });
