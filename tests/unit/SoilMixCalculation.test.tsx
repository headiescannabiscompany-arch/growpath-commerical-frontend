import React from "react";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import { buildTouchEvent } from "@testing-library/react-native/dist/events/builders/common";
import { findEventHandler } from "@testing-library/react-native/dist/events/propagation";

import SoilBuilderToolScreen from "@/app/home/personal/(tabs)/tools/soil-builder";

const mockRunCalculator = jest.fn();
const mockCreateGrowpathModuleRecord = jest.fn();
const mockCreateProduct = jest.fn();
const mockSaveToolRunAndCreateTasks = jest.fn();
const mockCreateSoilNutrientBatch = jest.fn();

jest.mock("expo-router", () => ({
  useLocalSearchParams: () => ({ growId: "grow-1" }),
  useRouter: () => ({
    back: jest.fn(),
    canGoBack: jest.fn(() => true),
    push: jest.fn(),
    replace: jest.fn()
  })
}));

jest.mock("@/entitlements", () => ({
  useEntitlements: () => ({
    plan: "pro",
    mode: "personal",
    can: () => true
  })
}));

jest.mock("@/components/feed/FeedBanner", () => {
  const React = require("react");
  const { View } = require("react-native");
  return () => React.createElement(View, { testID: "feed-banner" });
});

jest.mock("@/features/personal/tools/ToolPlantContextPicker", () => {
  const React = require("react");
  const { View } = require("react-native");
  return {
    ToolPlantContextPicker: () => React.createElement(View, { testID: "plant-picker" }),
    useToolPlantContext: () => ({
      plants: [],
      plantId: "",
      selectedPlant: null,
      setPlantId: jest.fn(),
      toolRunContext: { selectedPlantContext: null }
    })
  };
});

jest.mock("@/api/toolRuns", () => ({
  runCalculator: (...args: any[]) => mockRunCalculator(...args)
}));

jest.mock("@/api/growpathModules", () => ({
  createGrowpathModuleRecord: (...args: any[]) => mockCreateGrowpathModuleRecord(...args)
}));

jest.mock("@/api/products", () => ({
  createProduct: (...args: any[]) => mockCreateProduct(...args)
}));

jest.mock("@/api/commercialWorkflows", () => ({
  createSoilNutrientBatch: (...args: any[]) => mockCreateSoilNutrientBatch(...args)
}));

jest.mock("@/features/personal/tools/saveToolRunAndOpenJournal", () => ({
  saveToolRunAndCreateLog: jest.fn(),
  saveToolRunAndCreateTask: jest.fn(),
  saveToolRunAndCreateTasks: (...args: any[]) => mockSaveToolRunAndCreateTasks(...args)
}));

import { soilMeasure } from "@/features/personal/tools/SoilMixResult";

// Dispatch the enabled press without waiting for the deliberately held request.
function dispatchPendingPress(target: ReturnType<Awaited<ReturnType<typeof render>>["getByLabelText"]>) {
  const { handler } = findEventHandler(target, "press", { bubbles: true });
  if (!handler) throw new Error("Expected an enabled handler for the pending action");
  void handler(buildTouchEvent());
}

const example = {
  totalVolume: 30,
  volumeUnit: "gallons",
  bulkTotal: 30,
  quantityVersion: 1,
  ingredientBreakdown: [
    { name: "Coco", amount: 10, unit: "gallons", quantityType: "volume" }
  ],
  amendmentBreakdown: [
    { name: "Synthetic amendment", amount: 0.5, unit: "cup", quantityType: "volume" }
  ]
};
describe("Soil result recovery", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockCreateGrowpathModuleRecord.mockResolvedValue({ id: "synthetic-module" });
    mockRunCalculator.mockResolvedValue({
      outputs: example,
      toolRun: { id: "synthetic-run" }
    });
  });
  afterEach(() => jest.useRealTimers());
  it("ends a stalled calculation, ignores its late result, and allows a deliberate retry", async () => {
    jest.useFakeTimers();
    let late: any;
    mockRunCalculator.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          late = resolve;
        })
    );
    const screen = await render(<SoilBuilderToolScreen />);
    await act(() => dispatchPendingPress(screen.getByLabelText("Run Soil Mix Builder")));
    await act(async () => {
      jest.advanceTimersByTime(30001);
    });
    expect(
      screen.getByText(/Soil calculation did not finish within 30 seconds/)
    ).toBeTruthy();
    expect(screen.queryByText("Working...")).toBeNull();
    await act(async () =>
      late({ outputs: { mixName: "Late" }, toolRun: { id: "late" } })
    );
    expect(screen.queryByText("Soil Mix Builder result")).toBeNull();
    await fireEvent.press(screen.getByLabelText("Run Soil Mix Builder"));
    await act(async () => {});
    expect(screen.getByText("Measure for this batch")).toBeTruthy();
  });
  it("ends a stalled secondary save while preserving the successful measured result", async () => {
    jest.useFakeTimers();
    mockCreateGrowpathModuleRecord.mockImplementationOnce(() => new Promise(() => {}));
    const screen = await render(<SoilBuilderToolScreen />);
    await act(() => dispatchPendingPress(screen.getByLabelText("Run Soil Mix Builder")));
    await act(async () => {});
    expect(screen.getByText("Measure for this batch")).toBeTruthy();
    await act(async () => {
      jest.advanceTimersByTime(30001);
    });
    expect(screen.queryByText("Working...")).toBeNull();
    expect(screen.getByText(/recipe record could not be confirmed/)).toBeTruthy();
    expect(screen.getByText("Measure for this batch")).toBeTruthy();
  });
  it("keeps old saved shape readable and does not fabricate its missing measurements", async () => {
    mockRunCalculator.mockResolvedValueOnce({
      outputs: {
        totalVolume: 30,
        volumeUnit: "gal",
        ingredientBreakdown: [{ group: "base", amount: 10, unit: "gal" }]
      },
      toolRun: { id: "old" }
    });
    const screen = await render(<SoilBuilderToolScreen />);
    await fireEvent.press(screen.getByLabelText("Run Soil Mix Builder"));
    await waitFor(() =>
      expect(screen.getByText(/older result contains bulk groups only/)).toBeTruthy()
    );
    expect(screen.getByText("10 gal")).toBeTruthy();
  });
  it("formats fractions, carries whole units and preserves tiny positive amounts", () => {
    expect(soilMeasure(0.5, "cup")).toBe("½ cup");
    expect(soilMeasure(0.75, "tsp")).toBe("¾ tsp");
    expect(soilMeasure(0.01, "tsp")).toMatch(/less than ¼ tsp/);
    expect(soilMeasure(3, "tsp")).toBe("1 tbsp");
  });
});
