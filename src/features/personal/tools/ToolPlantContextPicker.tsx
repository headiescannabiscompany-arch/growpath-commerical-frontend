import React, { useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { type PersonalPlant } from "@/api/plants";
import { listWorkspacePlants, type GrowWorkspace } from "@/features/grows/workspaceData";
import { useAppTheme, type ThemePalette } from "@/theme/appTheme";

export function buildToolPlantContext(plant?: PersonalPlant | null) {
  if (!plant) return null;
  return {
    id: String(plant.id || (plant as any)._id || ""),
    name: plant.name || "",
    cropCommonName: plant.cropCommonName || "",
    scientificName: plant.scientificName || "",
    cultivarOrStrain: plant.cultivar || plant.strain || "",
    cropProfileId: plant.cropProfileId || null,
    stage: plant.stage || plant.status || "",
    medium: plant.medium || "",
    growthProfile: plant.growthProfile || null
  };
}

export function buildToolPlantContextSummary(plant?: PersonalPlant | null) {
  if (!plant) return "";
  const profile = plant.growthProfile || {};
  const size = profile.sizeMetrics || {};
  const timing = profile.timingAdjustments || {};
  const water = profile.waterUseProfile || {};
  const canopyWidth = size.canopyWidthCm || size.canopyCm;
  const height = size.heightCm || size.plantHeightCm;
  const fruitingOffset = timing.fruitingDaysOffset;
  const floweringOffset = timing.floweringDaysOffset;
  const observedDemand = water.observedDemand || water.waterDemand || water.demand;
  return [
    plant.cropCommonName || plant.scientificName,
    plant.cultivar || plant.strain,
    canopyWidth ? `canopy ${canopyWidth} cm` : "",
    height ? `height ${height} cm` : "",
    fruitingOffset != null
      ? `fruiting ${Number(fruitingOffset) >= 0 ? "+" : ""}${fruitingOffset}d`
      : "",
    floweringOffset != null
      ? `flowering ${Number(floweringOffset) >= 0 ? "+" : ""}${floweringOffset}d`
      : "",
    observedDemand ? `water ${observedDemand}` : "",
    profile.phenoLabel ? `pheno ${profile.phenoLabel}` : ""
  ]
    .filter(Boolean)
    .join(" | ");
}

export function useToolPlantContext(
  growId?: string,
  initialPlantId = "",
  enabled = true,
  workspace: GrowWorkspace = "personal"
) {
  const [plants, setPlants] = useState<PersonalPlant[]>([]);
  const [plantId, setPlantId] = useState(enabled ? initialPlantId : "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!enabled || !growId) {
      setPlants([]);
      setPlantId("");
      setLoading(false);
      setError("");
      return;
    }
    let active = true;
    setPlants([]);
    setLoading(true);
    setError("");
    listWorkspacePlants(workspace, growId, { throwOnError: true })
      .then((nextPlants) => {
        if (active) setPlants(nextPlants);
      })
      .catch(() => {
        if (active) {
          setPlants([]);
          setError("Could not load plants. Retry or continue with Whole grow.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [enabled, growId, workspace, attempt]);

  useEffect(() => {
    setPlantId(enabled ? initialPlantId : "");
  }, [enabled, growId, initialPlantId, workspace]);

  const selectedPlant = useMemo(
    () => plants.find((plant) => String(plant.id || (plant as any)._id) === plantId),
    [plantId, plants]
  );
  const selectedPlantContext = useMemo(
    () => buildToolPlantContext(selectedPlant),
    [selectedPlant]
  );
  const toolRunContext = useMemo(
    () => ({
      plantId: plantId || undefined,
      cropProfileId: selectedPlant?.cropProfileId || undefined,
      cropIdentity: selectedPlantContext || undefined,
      selectedPlantContext: selectedPlantContext || undefined,
      plantGrowthProfile: selectedPlant?.growthProfile || undefined
    }),
    [plantId, selectedPlant, selectedPlantContext]
  );

  return {
    plants,
    loading,
    error,
    retry: () => setAttempt((value) => value + 1),
    plantId,
    setPlantId,
    selectedPlant,
    selectedPlantContext,
    toolRunContext
  };
}

export function ToolPlantContextPicker({
  plants,
  plantId,
  selectedPlant,
  onSelect,
  loading = false,
  error = "",
  onRetry,
  showWhenEmpty = false,
  description = "Tool runs save the selected plant, crop, cultivar, size, pheno, and timing context when available."
}: {
  plants: PersonalPlant[];
  plantId: string;
  selectedPlant?: PersonalPlant;
  onSelect: (plantId: string) => void;
  loading?: boolean;
  error?: string;
  onRetry?: () => void;
  showWhenEmpty?: boolean;
  description?: string;
}) {
  const { palette } = useAppTheme();
  const styles = useMemo(() => createToolPlantContextPickerStyles(palette), [palette]);

  if (!showWhenEmpty && !plants.length) return null;

  return (
    <View style={styles.section}>
      <Text style={styles.label}>Plant context</Text>
      <Text style={styles.subtitle}>{description}</Text>
      {loading ? <Text style={styles.subtitle}>Loading plants...</Text> : null}
      {error ? (
        <Text accessibilityRole="alert" style={styles.subtitle}>
          {error}
        </Text>
      ) : null}
      {error && onRetry ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Retry plant list"
          onPress={onRetry}
        >
          <Text style={styles.context}>Retry plants</Text>
        </Pressable>
      ) : null}
      {!loading && !error && !plants.length ? (
        <Text style={styles.subtitle}>
          No plants are linked to this grow. Whole grow is available.
        </Text>
      ) : null}
      {plantId && !selectedPlant ? (
        <Text style={styles.subtitle}>
          The requested plant is not available. Choose a plant below or Whole grow.
        </Text>
      ) : null}
      <View style={styles.row}>
        <Pressable
          style={[styles.pill, !plantId && styles.pillOn]}
          onPress={() => onSelect("")}
          accessibilityRole="button"
          accessibilityLabel="Run tool for whole grow"
          accessibilityState={{ selected: !plantId }}
        >
          <Text style={[styles.pillText, !plantId && styles.pillTextOn]}>Whole grow</Text>
        </Pressable>
        {plants.map((plant, index) => {
          const id = String(plant.id || (plant as any)._id || `plant-${index}`);
          return (
            <Pressable
              key={id}
              style={[styles.pill, plantId === id && styles.pillOn]}
              onPress={() => onSelect(id)}
              accessibilityRole="button"
              accessibilityLabel={`Run tool for ${plant.name || `Plant ${index + 1}`}`}
              accessibilityState={{ selected: plantId === id }}
            >
              <Text style={[styles.pillText, plantId === id && styles.pillTextOn]}>
                {plant.name || `Plant ${index + 1}`}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {selectedPlant ? (
        <Text style={styles.context}>{buildToolPlantContextSummary(selectedPlant)}</Text>
      ) : null}
    </View>
  );
}

export function createToolPlantContextPickerStyles(palette: ThemePalette) {
  return StyleSheet.create({
    section: { gap: 7 },
    label: { color: palette.text, fontWeight: "800" },
    subtitle: { color: palette.textMuted, fontSize: 13, lineHeight: 19 },
    context: { color: palette.link, fontWeight: "700" },
    row: { flexDirection: "row", gap: 10, alignItems: "center", flexWrap: "wrap" },
    pill: {
      backgroundColor: palette.surface,
      paddingVertical: 8,
      paddingHorizontal: 12,
      borderRadius: 999,
      borderWidth: 1,
      borderColor: palette.border
    },
    pillOn: { backgroundColor: palette.accent, borderColor: palette.accent },
    pillText: { color: palette.text, fontWeight: "800" },
    pillTextOn: { color: palette.accentText }
  });
}
