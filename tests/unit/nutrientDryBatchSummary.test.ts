import { nutrientDryBatchSummary } from "@/features/personal/tools/nutrientDryBatchSummary";
test("copy/share summary preserves exact weights, practical measures and density provenance", () => {
  const summary = nutrientDryBatchSummary({
    dryBatch: {
      totalGrams: 907.18474,
      totalLb: 2,
      targetWeight: 2,
      targetUnit: "lb",
      measurementNote: "Approximate nearest ¼ tsp; use weight.",
      analysisNote: "Estimate only"
    },
    rows: [
      {
        name: "Synthetic A",
        grams: 226.796185,
        kitchenMeasure: {
          text: "1 cup 4 tbsp 2 tsp",
          density: {
            densityGml: 0.5,
            source: "measured",
            reference: "Synthetic measurement"
          }
        }
      },
      { name: "Synthetic B", grams: 680.388555, kitchenMeasure: null }
    ]
  });
  expect(summary).toContain("907.2 g (2 lb)");
  expect(summary).toContain("NIOSH-approved N95");
  expect(summary).toContain("Follow each product label and safety data sheet.");
  expect(summary).toContain("Rounded kitchen recipe total: incomplete");
  expect(summary).toContain("226.8 g; approx. 1 cup 4 tbsp 2 tsp");
  expect(summary).toContain("0.5 g/ml (measured)");
  expect(summary).toContain("Synthetic B: 680.4 g; kitchen measure unavailable");
  expect(summary).toContain("Application/dilution water volume is separate");
});
test("ordinary liquid results retain their existing summary", () =>
  expect(nutrientDryBatchSummary({})).toBeUndefined());

import {
  recipeNumber,
  signedGap
} from "@/features/personal/tools/nutrientQuantityDisplay";
test("weights use practical decimals while tiny signed gaps never vanish", () => {
  expect(recipeNumber(233.27628428)).toBe("233.3");
  expect(signedGap(0.7836)).toBe("+0.8");
  expect(signedGap(0.00000014)).toBe("+1.4e-7");
  expect(signedGap(-0.0012)).toBe("-0.0012");
});
