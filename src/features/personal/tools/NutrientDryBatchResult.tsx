import React from "react";
import { DRY_NUTRIENT_SAFETY } from "./dryNutrientSafety";
import { Text, View } from "react-native";
import { useAppTheme } from "@/theme/appTheme";

import { recipeNumber, signedGap } from "./nutrientQuantityDisplay";

export default function NutrientDryBatchResult({ result }: { result: any }) {
  const { palette } = useAppTheme();
  const batch = result.dryBatch;
  if (!batch) return null;
  const text = { color: palette.text, fontSize: 14, lineHeight: 21 };
  const cell = { padding: 6, minWidth: 0 };
  return (
    <View style={{ gap: 10 }} testID="dry-batch-recipe">
      <Text
        accessibilityRole="header"
        aria-level={3}
        style={{ ...text, fontSize: 18, fontWeight: "700" }}
      >
        Your dry batch recipe
      </Text>
      <Text style={text}>
        Calculated batch: {recipeNumber(batch.totalGrams)} g ({batch.totalLb} lb)
      </Text>
      <Text style={text}>
        {batch.targetGrams == null
          ? "No dry mass target supplied; using entered weights."
          : `Target: ${batch.targetWeight} ${batch.targetUnit} (${recipeNumber(batch.targetGrams)} g). Mass gap: ${signedGap(batch.totalGrams - batch.targetGrams)} g.`}
      </Text>
      <Text style={text}>{DRY_NUTRIENT_SAFETY}</Text>
      <View style={{ borderWidth: 1, borderColor: palette.border, borderRadius: 8 }}>
        <View style={{ flexDirection: "row", backgroundColor: palette.surfaceMuted }}>
          <Text style={{ ...text, ...cell, flex: 1, fontWeight: "700" }}>Ingredient</Text>
          <Text style={{ ...text, ...cell, flex: 1, fontWeight: "700" }}>Weigh (g)</Text>
          <Text style={{ ...text, ...cell, flex: 1.25, fontWeight: "700" }}>
            Approximate kitchen measure
          </Text>
        </View>
        {(result.rows || [])
          .filter((row: any) => row.grams > 0)
          .map((row: any, index: number) => (
            <View key={index} style={{ borderTopWidth: 1, borderColor: palette.border }}>
              <View style={{ flexDirection: "row", alignItems: "flex-start" }}>
                <Text style={{ ...text, ...cell, flex: 1 }}>{row.name}</Text>
                <Text style={{ ...text, ...cell, flex: 1 }}>
                  {recipeNumber(row.grams)}
                </Text>
                <Text style={{ ...text, ...cell, flex: 1.25 }}>
                  {row.kitchenMeasure?.text || "Unavailable — use weight"}
                </Text>
              </View>
              <Text
                style={{ ...text, padding: 6, fontSize: 12, color: palette.textMuted }}
              >
                {row.kitchenMeasure
                  ? `Density: ${row.kitchenMeasure.density.densityGml} g/ml; ${row.kitchenMeasure.density.source === "preset_estimate" ? "GrowPath preset density estimate (not verified)" : `${row.kitchenMeasure.density.source}: ${row.kitchenMeasure.density.reference}`}`
                  : "Ingredient-specific density and source needed for kitchen measures."}
              </Text>
            </View>
          ))}
      </View>
      <Text style={text}>
        {batch.kitchenComplete
          ? `Rounded kitchen recipe: ${recipeNumber(batch.kitchenTotalGrams)} g. Gap from calculated batch: ${signedGap(batch.kitchenGapGrams)} g (${signedGap(batch.kitchenGapPercent, 3)}%).`
          : "Rounded kitchen recipe total: incomplete — one or more ingredient densities are unavailable."}
      </Text>
      <Text style={{ ...text, color: palette.textMuted }}>{batch.measurementNote}</Text>
      <Text style={text}>
        Estimated label N–P₂O₅–K₂O (% by weight):{" "}
        {(["N", "P", "K"] as const)
          .map((key) => Number(batch.labelAnalysis[key].toFixed(3)))
          .join("–")}
      </Text>
      <Text style={text}>
        Target / difference (percentage points):{" "}
        {(["N", "P", "K"] as const)
          .map((key) => {
            const target = batch.targetLabelAnalysis?.[key];
            return target == null
              ? `${key}: no target`
              : `${key}: ${target} / ${signedGap(batch.labelAnalysis[key] - target, 3)}`;
          })
          .join("; ")}
      </Text>
      <Text style={{ ...text, color: palette.textMuted }}>{batch.analysisNote}</Text>
    </View>
  );
}
