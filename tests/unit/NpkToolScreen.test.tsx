import React from "react";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";

import NpkToolScreen, { createNpkStyles } from "@/app/home/personal/(tabs)/tools/npk";
import { createMixBuilderScienceBasisStyles } from "@/features/personal/tools/MixBuilderScienceBasis";
import { getThemePalette } from "@/theme/appTheme";

const mockRunCalculator = jest.fn();
const mockListNutrientRecipes = jest.fn();
const mockCompareNutrientRecipes = jest.fn();
const mockConvertRecipeToProductDraft = jest.fn();
const mockConvertRecipeToProductionBatch = jest.fn();
const mockSaveToolRunAndCreateTasks = jest.fn();
const mockRouterPush = jest.fn();
const mockWorkspaceMode = { value: "personal" };

jest.mock("expo-router", () => ({
  useLocalSearchParams: () => ({ growId: "grow-1" }),
  useRouter: () => ({
    back: jest.fn(),
    canGoBack: jest.fn(() => true),
    push: (...args: any[]) => mockRouterPush(...args),
    replace: jest.fn()
  })
}));

jest.mock("@/entitlements", () => ({
  CAPABILITY_KEYS: { TOOL_NPK: "tool_npk" },
  useEntitlements: () => ({
    plan: "pro",
    mode: mockWorkspaceMode.value,
    can: () => true
  })
}));

jest.mock("@/components/feed/PersonalFeedPlacement", () => {
  const React = require("react");
  const { View } = require("react-native");
  return () => React.createElement(View, { testID: "personal-feed-placement" });
});

jest.mock("@/components/ScreenBoundary", () => {
  const React = require("react");
  const { Text, View } = require("react-native");
  return {
    ScreenBoundary: ({ children, showBack, backFallbackHref }: any) =>
      React.createElement(
        View,
        null,
        showBack
          ? React.createElement(Text, null, `Shared Back ${backFallbackHref}`)
          : null,
        children
      )
  };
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
      selectedPlantContext: null,
      setPlantId: jest.fn(),
      toolRunContext: { selectedPlantContext: null }
    })
  };
});

jest.mock("@/features/personal/tools/ToolResultSurface", () => {
  const React = require("react");
  const { Pressable, Text, View } = require("react-native");
  return ({ title, actions = [] }: { title: string; actions?: any[] }) =>
    React.createElement(
      View,
      null,
      React.createElement(Text, null, title),
      ...actions.map((action) =>
        React.createElement(
          Pressable,
          { key: action.key, onPress: action.onPress },
          React.createElement(Text, null, action.label)
        )
      )
    );
});

jest.mock("@/features/personal/tools/nutrientContext", () => ({
  buildNutrientContextAssumption: () => null,
  buildNutrientContextNotices: () => []
}));

jest.mock("@/features/personal/tools/saveToolRunAndOpenJournal", () => ({
  saveToolRunAndCreateTask: jest.fn(),
  saveToolRunAndCreateTasks: (...args: any[]) => mockSaveToolRunAndCreateTasks(...args)
}));

jest.mock("@/api/toolRuns", () => ({
  runCalculator: (...args: any[]) => mockRunCalculator(...args),
  saveToolRunToLog: jest.fn()
}));

jest.mock("@/api/nutrientRecipes", () => ({
  listNutrientRecipes: (...args: any[]) => mockListNutrientRecipes(...args),
  createNutrientRecipe: jest.fn(),
  reviseNutrientRecipe: jest.fn(),
  updateNutrientRecipe: jest.fn(),
  archiveNutrientRecipe: jest.fn(),
  cloneNutrientRecipe: jest.fn(),
  recordNutrientRecipeUse: jest.fn(),
  compareNutrientRecipes: (...args: any[]) => mockCompareNutrientRecipes(...args),
  convertRecipeToProductDraft: (...args: any[]) =>
    mockConvertRecipeToProductDraft(...args),
  convertRecipeToProductionBatch: (...args: any[]) =>
    mockConvertRecipeToProductionBatch(...args)
}));

async function renderNpkToolScreen() {
  const screen = await render(<NpkToolScreen />);
  await act(async () => {});
  return screen;
}

describe("NpkToolScreen", () => {
  it("uses the active Night palette across inputs, cards, results, and saved recipes", () => {
    const palette = getThemePalette("night", "dark");
    const styles = createNpkStyles(palette);
    const scienceStyles = createMixBuilderScienceBasisStyles(palette);

    expect(styles.container.backgroundColor).toBe(palette.page);
    expect(styles.guidanceCard.backgroundColor).toBe(palette.surfaceMuted);
    expect(styles.input.backgroundColor).toBe(palette.surface);
    expect(styles.resultCard.backgroundColor).toBe(palette.card);
    expect(styles.savedRecipeOn.backgroundColor).toBe(palette.accentSoft);
    expect(scienceStyles.card.backgroundColor).toBe(palette.surfaceMuted);
    expect(scienceStyles.title.color).toBe(palette.text);
  });

  beforeEach(() => {
    jest.resetAllMocks();
    mockWorkspaceMode.value = "personal";
    mockListNutrientRecipes.mockResolvedValue([]);
    mockRunCalculator.mockResolvedValue({
      outputs: {
        formula: "Kelp meal recipe",
        totals: { Nppm: 20, Pppm: 4.36, Kppm: 8.3 },
        warnings: ["Verify source labels before publishing."],
        releaseTimeline: {
          days_7_21: [{ name: "Kelp meal", form: "meal", confidence: "medium" }]
        },
        sourceConfidence: { overall: "medium", counts: { high: 0, medium: 1, low: 0 } }
      },
      toolRun: {
        id: "toolrun-1",
        _id: "toolrun-1",
        inputs: {
          products: [
            {
              name: "Kelp meal",
              amount: 100,
              unit: "g",
              N: 3,
              P2O5: 1,
              K2O: 2
            }
          ]
        },
        outputs: {}
      }
    });
    mockSaveToolRunAndCreateTasks.mockResolvedValue({
      ok: true,
      toolRunId: "toolrun-1",
      taskIds: ["task-1", "task-2", "task-3", "task-4", "task-5"]
    });
    mockConvertRecipeToProductDraft.mockResolvedValue({ _id: "product-draft-1" });
    mockConvertRecipeToProductionBatch.mockResolvedValue({ _id: "batch-1" });
    mockCompareNutrientRecipes.mockResolvedValue({
      leftRecipeId: "recipe-1",
      rightRecipeId: "recipe-2",
      sameRecipeFamily: false,
      versionChange: 1,
      fieldChanges: [{ field: "stage", left: "veg", right: "flower" }],
      ingredientChanges: [],
      calculationChanges: { left: {}, right: {} }
    });
  });

  it("uses governed saved-recipe handoffs in Commercial mode", async () => {
    mockWorkspaceMode.value = "commercial";
    mockListNutrientRecipes.mockResolvedValue([
      {
        _id: "recipe-1",
        name: "Living mix",
        version: 1,
        stage: "veg",
        medium: "living_soil",
        batchVolume: 10,
        batchUnit: "gal",
        products: []
      },
      {
        _id: "recipe-2",
        name: "Flower mix",
        version: 2,
        stage: "flower",
        medium: "living_soil",
        batchVolume: 10,
        batchUnit: "gal",
        products: []
      }
    ]);
    const screen = await renderNpkToolScreen();

    await fireEvent.press(screen.getByText("Living mix v1"));
    await fireEvent(
      screen.getByLabelText("Recipe to compare"),
      "valueChange",
      "recipe-2"
    );
    await fireEvent.press(screen.getByRole("button", { name: "Compare saved recipes" }));
    await waitFor(() =>
      expect(mockCompareNutrientRecipes).toHaveBeenCalledWith("recipe-1", "recipe-2")
    );
    expect(screen.getByRole("header", { name: "Recipe differences" })).toBeTruthy();

    await fireEvent.press(
      screen.getByRole("button", {
        name: "Create zero-stock not-for-sale product draft"
      })
    );
    await waitFor(() =>
      expect(mockConvertRecipeToProductDraft).toHaveBeenCalledWith(
        "recipe-1",
        expect.objectContaining({ name: "Living mix" })
      )
    );

    await fireEvent.press(
      screen.getByRole("button", {
        name: "Create planned production batch without changing inventory"
      })
    );
    await waitFor(() =>
      expect(mockConvertRecipeToProductionBatch).toHaveBeenCalledWith(
        "recipe-1",
        expect.objectContaining({ batchVolume: 10, batchUnit: "gal" })
      )
    );
  });

  it("shows the canonical nutrient mix builder and its evidence limits", async () => {
    const screen = await renderNpkToolScreen();

    expect(screen.getByText("Nutrient Mix Builder")).toBeTruthy();
    expect(screen.getByRole("header", { name: "Nutrient Mix Builder" })).toHaveProp(
      "aria-level",
      1
    );
    [
      "NPK batch volume",
      "NPK recipe name",
      "NPK recipe mode",
      "NPK growth stage",
      "NPK growing medium",
      "NPK days until harvest",
      "NPK soil temperature Celsius",
      "NPK dry mix weight pounds",
      "NPK Target N",
      "NPK Target P",
      "NPK Target K",
      "NPK desired release profile",
      "NPK Source EC",
      "NPK Source pH",
      "NPK Alkalinity ppm",
      "NPK Water Ca ppm",
      "NPK Water Mg ppm",
      "NPK Measured EC",
      "NPK Measured pH",
      "NPK ingredient 1 name",
      "NPK ingredient 1 chemical form",
      "NPK ingredient 1 evidence source",
      "NPK ingredient 1 release speed",
      "NPK ingredient 1 release window",
      "NPK ingredient 1 amount",
      "NPK ingredient 1 Fe percent",
      "NPK ingredient 1 Mn percent",
      "NPK ingredient 1 Zn percent",
      "NPK ingredient 1 Cu percent",
      "NPK ingredient 1 B percent",
      "NPK ingredient 1 Mo percent",
      "NPK ingredient 1 Si percent"
    ].forEach((name) => expect(screen.getByLabelText(name)).toBeTruthy());
    [
      "Nutrient mix science and evidence",
      "AI-guided, calculator-verified",
      "GrowPath cooked amendment presets",
      "Recipe context",
      "Target profile",
      "Water baseline and measured feed",
      "Product 1"
    ].forEach((name) => {
      expect(screen.getByRole("header", { name })).toHaveProp("aria-level", 2);
    });
    ["Micronutrient percentages", "Guaranteed analysis percentages"].forEach((name) => {
      expect(screen.getByRole("header", { name })).toHaveProp("aria-level", 3);
    });
    expect(screen.getByText("Nutrient mix science and evidence")).toBeTruthy();
    expect(screen.getByText(/verified product labels/)).toBeTruthy();
    expect(screen.getByText(/does not prove product superiority/)).toBeTruthy();
  });

  it("sends label P2O5/K2O and elemental P/K values to the NPK calculator", async () => {
    const screen = await renderNpkToolScreen();

    expect(screen.getByText("Shared Back /home/personal/tools")).toBeTruthy();
    expect(screen.getByText(/Build up to 20 product rows/)).toBeTruthy();
    expect(screen.getByText(/Label N-P2O5-K2O uses elemental N/)).toBeTruthy();

    await fireEvent.changeText(screen.getByPlaceholderText("Product name"), "Kelp meal");
    await fireEvent.changeText(screen.getByPlaceholderText("Amount"), "100");
    await fireEvent.press(screen.getByText("ml"));
    expect(
      screen.getByText(/1 g\/ml is an assumption unless the label provides density/i)
    ).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText("NPK ingredient 1 N percent"), "3");
    await fireEvent.changeText(
      screen.getByLabelText("NPK ingredient 1 P2O5 percent"),
      "1"
    );
    await fireEvent.changeText(
      screen.getByLabelText("NPK ingredient 1 K2O percent"),
      "2"
    );

    await fireEvent.press(screen.getByText("Calculate recipe"));

    await waitFor(() =>
      expect(mockRunCalculator).toHaveBeenCalledWith(
        "npk-recipe",
        expect.objectContaining({
          growId: "grow-1",
          products: [
            expect.objectContaining({
              name: "Kelp meal",
              amount: 100,
              N: 3,
              P: 1,
              K: 2,
              P2O5: 1,
              K2O: 2,
              elementalP: 0.4364,
              elementalK: 1.6602,
              densityGml: undefined,
              densityAssumption:
                "Liquid density is assumed at 1 g/ml unless label density is supplied.",
              guaranteedAnalysis: expect.objectContaining({
                N: 3,
                P2O5: 1,
                K2O: 2
              }),
              elementalAnalysis: expect.objectContaining({
                N: 3,
                P: 0.4364,
                K: 1.6602
              })
            })
          ]
        })
      )
    );

    await waitFor(() => expect(screen.getByText("NPK recipe result")).toBeTruthy());
  });

  it("opens grow-aware Ask AI with current labels and deterministic calculator instructions", async () => {
    const screen = await renderNpkToolScreen();

    await fireEvent.changeText(
      screen.getByPlaceholderText("e.g. Veg base"),
      "Kelp veg feed"
    );
    await fireEvent.changeText(screen.getByPlaceholderText("Product name"), "Kelp meal");
    await fireEvent.changeText(screen.getByPlaceholderText("Amount"), "100");
    await fireEvent.changeText(screen.getByLabelText("NPK ingredient 1 N percent"), "3");
    await fireEvent.changeText(
      screen.getByLabelText("NPK ingredient 1 P2O5 percent"),
      "1"
    );
    await fireEvent.changeText(
      screen.getByLabelText("NPK ingredient 1 K2O percent"),
      "2"
    );

    await fireEvent.press(screen.getByLabelText("Ask AI to build nutrient mix"));

    expect(mockRouterPush).toHaveBeenCalledWith(
      expect.stringMatching(/^\/home\/personal\/ai\?prompt=/)
    );
    const href = String(mockRouterPush.mock.calls[0][0]);
    const prompt = decodeURIComponent(href.split("prompt=")[1].split("&growId=")[0]);
    expect(prompt).toContain("Recipe: Kelp veg feed");
    expect(prompt).toContain("1. Kelp meal | 100g | label 3-1-2");
    expect(prompt).toContain("nutrients.computeDeliveredNPK");
    expect(href).toContain("growId=grow-1");
  });

  it("submits a synthetic dry target, pound row and traceable density, then invalidates stale results", async () => {
    const screen = await renderNpkToolScreen();
    await fireEvent(screen.getByLabelText("NPK recipe mode"), "valueChange", "build_dry_blend");
    expect(screen.getByText(/Dry nutrients can create dust/)).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText("NPK dry mix weight pounds"), "2");
    await fireEvent.changeText(screen.getByLabelText("NPK ingredient 1 name"), "Synthetic A");
    await fireEvent.changeText(screen.getByLabelText("NPK ingredient 1 amount"), "1");
    await fireEvent.press(screen.getByLabelText("NPK ingredient 1 unit lb"));
    await fireEvent.changeText(screen.getByLabelText("NPK ingredient 1 density g/ml"), "0.5");
    await fireEvent(
      screen.getByLabelText("NPK ingredient 1 density source"),
      "valueChange",
      "measured"
    );
    await fireEvent.changeText(
      screen.getByLabelText("NPK ingredient 1 density reference"),
      "Synthetic measurement only"
    );
    await fireEvent.press(screen.getByText("Calculate recipe"));
    await waitFor(() =>
      expect(mockRunCalculator).toHaveBeenCalledWith(
        "npk-recipe",
        expect.objectContaining({
          dryBatchWeight: 2,
          dryBatchUnit: "lb",
          recipeMode: "build_dry_blend",
          batchVolume: 5,
          batchUnit: "gal",
          products: [
            expect.objectContaining({
              name: "Synthetic A",
              amount: 1,
              unit: "lb",
              densityGml: 0.5,
              densitySource: "measured",
              densityReference: "Synthetic measurement only"
            })
          ]
        })
      )
    );
    await waitFor(() => expect(screen.getByText("NPK recipe result")).toBeTruthy());
    await fireEvent.changeText(screen.getByLabelText("NPK dry mix weight pounds"), "3");
    await waitFor(() => expect(screen.queryByText("NPK recipe result")).toBeNull());
  });

  it("reloads the saved dry target unit and density without modifying ingredient proportions", async () => {
    mockListNutrientRecipes.mockResolvedValue([
      {
        _id: "synthetic-recipe",
        name: "Synthetic dry batch",
        version: 1,
        batchVolume: 5,
        batchUnit: "gal",
        recipeMode: "build_dry_blend",
        dryBatchWeight: 32,
        dryBatchUnit: "oz",
        products: [
          {
            name: "Synthetic A",
            amount: 100,
            unit: "g",
            densityGml: 0.5,
            densitySource: "measured",
            densityReference: "Synthetic measurement only"
          }
        ]
      }
    ]);
    const screen = await renderNpkToolScreen();
    await fireEvent.press(screen.getByText(/Synthetic dry batch.*v1/));
    expect(screen.getByLabelText("NPK dry batch weight").props.value).toBe("32");
    await fireEvent.press(screen.getByText("Calculate recipe"));
    await waitFor(() =>
      expect(mockRunCalculator).toHaveBeenCalledWith(
        "npk-recipe",
        expect.objectContaining({ dryBatchWeight: 32, dryBatchUnit: "oz" })
      )
    );
    expect(screen.getByLabelText("NPK ingredient 1 amount").props.value).toBe("100");
    expect(screen.getByLabelText("NPK ingredient 1 density reference").props.value).toBe(
      "Synthetic measurement only"
    );
  });

  it("creates a source-linked NPK recipe task plan from the saved ToolRun", async () => {
    const screen = await renderNpkToolScreen();

    await fireEvent.changeText(
      screen.getByPlaceholderText("e.g. Veg base"),
      "Kelp veg feed"
    );
    await fireEvent.changeText(screen.getByPlaceholderText("Product name"), "Kelp meal");
    await fireEvent.changeText(screen.getByPlaceholderText("Amount"), "100");
    await fireEvent.changeText(screen.getByLabelText("NPK ingredient 1 N percent"), "3");
    await fireEvent.changeText(
      screen.getByLabelText("NPK ingredient 1 P2O5 percent"),
      "1"
    );
    await fireEvent.changeText(
      screen.getByLabelText("NPK ingredient 1 K2O percent"),
      "2"
    );

    await fireEvent.press(screen.getByText("Calculate recipe"));

    await waitFor(() => expect(screen.getByText("NPK recipe result")).toBeTruthy());

    await fireEvent.press(screen.getByText("Create Recipe Task Plan"));

    await waitFor(() =>
      expect(mockSaveToolRunAndCreateTasks).toHaveBeenCalledWith(
        expect.objectContaining({
          growId: "grow-1",
          toolKey: "npk-recipe",
          toolRunId: "toolrun-1",
          tasks: expect.arrayContaining([
            expect.objectContaining({
              title: "Verify labels for Kelp veg feed",
              allDay: true,
              calendarType: "npk_recipe_followup",
              sourceStage: "npk_label_verification",
              reminderPlan: expect.objectContaining({
                channels: ["in_app"],
                reminders: [expect.objectContaining({ offsetMinutes: -720 })]
              })
            }),
            expect.objectContaining({
              title: "Mix Kelp veg feed",
              priority: "high",
              sourceStage: "npk_recipe_mixing"
            }),
            expect.objectContaining({
              title: "Apply Kelp veg feed",
              priority: "high",
              sourceStage: "npk_recipe_application"
            }),
            expect.objectContaining({
              title: "Check response to Kelp veg feed",
              sourceStage: "npk_recipe_response_check"
            }),
            expect.objectContaining({
              title: "Review next adjustment for Kelp veg feed",
              sourceStage: "npk_recipe_adjustment_review"
            })
          ])
        })
      )
    );
  });

  it("does not expose a storefront handoff for an unsaved Personal calculation", async () => {
    const screen = await renderNpkToolScreen();

    await fireEvent.changeText(
      screen.getByPlaceholderText("e.g. Veg base"),
      "Kelp veg feed"
    );
    await fireEvent.changeText(screen.getByPlaceholderText("Product name"), "Kelp meal");
    await fireEvent.changeText(screen.getByPlaceholderText("Amount"), "100");
    await fireEvent.changeText(screen.getByLabelText("NPK ingredient 1 N percent"), "3");
    await fireEvent.changeText(
      screen.getByLabelText("NPK ingredient 1 P2O5 percent"),
      "1"
    );
    await fireEvent.changeText(
      screen.getByLabelText("NPK ingredient 1 K2O percent"),
      "2"
    );

    await fireEvent.press(screen.getByText("Calculate recipe"));

    await waitFor(() => expect(screen.getByText("NPK recipe result")).toBeTruthy());

    expect(screen.queryByText("Convert to Product Draft")).toBeNull();
    expect(
      screen.queryByRole("button", {
        name: "Create zero-stock not-for-sale product draft"
      })
    ).toBeNull();
  });
  it("opens legacy nullable density/name and submits explicit clearing", async () => {
    mockListNutrientRecipes.mockResolvedValue([
      {
        _id: "legacy",
        name: "Legacy liquid",
        version: 1,
        batchVolume: 5,
        batchUnit: "gal",
        products: [{ name: null, amount: 100, unit: "ml", densityGml: null }]
      }
    ]);
    const screen = await renderNpkToolScreen();
    await fireEvent.press(screen.getByText(/Legacy liquid.*v1/));
    expect(screen.getByLabelText("NPK ingredient 1 density g/ml").props.value).toBe("");
    await fireEvent.press(screen.getByText("Calculate recipe"));
    await waitFor(() =>
      expect(mockRunCalculator).toHaveBeenCalledWith(
        "npk-recipe",
        expect.objectContaining({
          dryBatchWeight: null,
          dryMixWeightLb: null,
          products: [
            expect.objectContaining({ name: "", amount: 100, densityGml: undefined })
          ]
        })
      )
    );
  });
});
