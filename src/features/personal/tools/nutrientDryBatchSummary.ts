import { recipeNumber, signedGap } from "./nutrientQuantityDisplay";
import { DRY_NUTRIENT_SAFETY } from "./dryNutrientSafety";

// Shared by the visible result and the existing copy/device-share/forum draft summary.
export function nutrientDryBatchSummary(result: any): string | undefined {
  const batch = result?.dryBatch;
  if (!batch) return undefined;
  return [
    `Dry batch: ${recipeNumber(batch.totalGrams)} g (${batch.totalLb} lb).`,
    batch.targetWeight != null
      ? `Target: ${batch.targetWeight} ${batch.targetUnit}.`
      : "",
    DRY_NUTRIENT_SAFETY,
    batch.measurementNote,
    ...(result.rows || [])
      .filter((row: any) => row.grams > 0)
      .map((row: any) => {
        const measure = row.kitchenMeasure;
        return `${row.name}: ${recipeNumber(row.grams)} g; ${
          measure
            ? `approx. ${measure.text}; density ${measure.density.densityGml} g/ml (${measure.density.source === "preset_estimate" ? "GrowPath preset density estimate" : measure.density.source})`
            : "kitchen measure unavailable — use weight; density needs verification"
        }.`;
      }),
    batch.kitchenComplete
      ? `Rounded kitchen recipe: ${recipeNumber(batch.kitchenTotalGrams)} g. Signed gap: ${signedGap(batch.kitchenGapGrams)} g (${signedGap(batch.kitchenGapPercent, 3)}%).`
      : "Rounded kitchen recipe total: incomplete — missing density.",
    batch.labelAnalysis
      ? `Estimated label N-P2O5-K2O: ${["N", "P", "K"].map((key) => recipeNumber(batch.labelAnalysis[key], 3)).join("-")}.`
      : "",
    batch.labelAnalysis
      ? `Target / difference (percentage points): ${["N", "P", "K"]
          .map((key) => {
            const target = batch.targetLabelAnalysis?.[key];
            const difference = batch.labelAnalysis[key] - target;
            return target == null
              ? `${key}: no target`
              : `${key}: ${target} / ${signedGap(difference, 3)}`;
          })
          .join("; ")}.`
      : "",
    batch.analysisNote,
    "Application/dilution water volume is separate from dry batch mass."
  ]
    .filter(Boolean)
    .join("\n");
}
