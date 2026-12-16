import React from "react";
import { render } from "@testing-library/react-native";
import NutrientDryBatchResult from "@/features/personal/tools/NutrientDryBatchResult";
const result = {
  dryBatch: {
    totalGrams: 907.18474,
    totalLb: 2,
    targetWeight: 2,
    targetUnit: "lb",
    targetGrams: 907.18474,
    kitchenComplete: true,
    kitchenTotalGrams: 908,
    kitchenGapGrams: 0.81526,
    kitchenGapPercent: 0.089867,
    labelAnalysis: { N: 4, P: 5, K: 6 },
    targetLabelAnalysis: { N: 3, P: 3, K: 3 },
    measurementNote: "Approximate; weigh for exact mass",
    analysisNote: "Estimate, not verification"
  },
  rows: [
    {
      name: "Synthetic A",
      grams: 907.18474,
      kitchenMeasure: {
        text: "1 cup 4 tbsp 2 tsp",
        density: { densityGml: 0.5, source: "measured", reference: "Synthetic only" }
      }
    }
  ]
};
test("three-column recipe shows target, positive spoon gap, analysis differences and safety", async () => {
  const screen = await render(<NutrientDryBatchResult result={result} />);
  for (const label of [
    "Ingredient",
    "Weigh (g)",
    "Approximate kitchen measure",
    "1 cup 4 tbsp 2 tsp"
  ])
    expect(screen.getByText(label)).toBeTruthy();
  expect(screen.getByText(/Gap from calculated batch: \+0.8 g/)).toBeTruthy();
  expect(screen.getByText(/N: 3 \/ \+1/)).toBeTruthy();
  expect(screen.getByText(/NIOSH-approved N95/)).toBeTruthy();
});
test("missing density preserves the weight cell and marks spoon total incomplete", async () => {
  const screen = await render(
    <NutrientDryBatchResult
      result={{
        ...result,
        dryBatch: {
          ...result.dryBatch,
          kitchenComplete: false,
          kitchenTotalGrams: null,
          kitchenGapGrams: null
        },
        rows: [{ name: "Synthetic unknown", grams: 907.18474, kitchenMeasure: null }]
      }}
    />
  );
  expect(screen.getByText("907.2")).toBeTruthy();
  expect(screen.getByText("Unavailable — use weight")).toBeTruthy();
  expect(screen.getByText(/total: incomplete/)).toBeTruthy();
});
