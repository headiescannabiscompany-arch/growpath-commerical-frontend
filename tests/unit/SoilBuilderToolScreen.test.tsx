import React from "react";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";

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

describe("SoilBuilderToolScreen", () => {
  beforeEach(() => {
    jest.resetAllMocks();
    mockRunCalculator.mockResolvedValue({
      outputs: {
        mixName: "Living soil mix",
        totalGallons: 30,
        totalCubicFeet: 4.01,
        bagCountEstimate: 0,
        purposeFit: "veg",
        recipe: { recipeType: "soil" },
        restCookDays: 21,
        releaseCurve: { summary: "fast N plus slow P base" }
      },
      toolRun: { id: "toolrun-1", _id: "toolrun-1" }
    });
    mockCreateGrowpathModuleRecord.mockResolvedValue({ id: "module-record-1" });
    mockCreateProduct.mockResolvedValue({ id: "product-1", status: "draft" });
    mockCreateSoilNutrientBatch.mockResolvedValue({ id: "batch-1", status: "planned" });
    mockSaveToolRunAndCreateTasks.mockResolvedValue({
      ok: true,
      toolRunId: "toolrun-1",
      taskIds: ["task-1", "task-2", "task-3", "task-4"]
    });
  });

  it("shows the canonical soil mix builder and its evidence limits", async () => {
    const screen = await render(<SoilBuilderToolScreen />);
    await act(async () => {});

    expect(screen.getAllByText("Soil Mix Builder").length).toBeGreaterThan(0);
    expect(screen.getByRole("header", { name: "Soil Mix Builder" })).toHaveProp(
      "aria-level",
      1
    );
    expect(
      screen.getByRole("header", { name: "Soil mix science and evidence" })
    ).toHaveProp("aria-level", 2);
    expect(screen.getByText("Soil mix science and evidence")).toBeTruthy();
    expect(screen.getByText(/soil\/substrate lab tests/)).toBeTruthy();
    expect(screen.getByText(/remain uncertain without testing/)).toBeTruthy();
  });

  it("converts the calculated soil formula into a production batch", async () => {
    const screen = await render(<SoilBuilderToolScreen />);
    await fireEvent.press(screen.getByLabelText("Run Soil Mix Builder"));
    await waitFor(() => expect(screen.getByText("Soil Mix Builder result")).toBeTruthy());

    await fireEvent.press(screen.getByText("Create Production Batch"));

    await waitFor(() =>
      expect(mockCreateSoilNutrientBatch).toHaveBeenCalledWith(
        expect.objectContaining({
          batchName: "Living soil mix batch",
          trialGrowId: "grow-1",
          linkedToolRunId: "toolrun-1",
          status: "planned"
        })
      )
    );
  });

  it("sends target profile, release timing, and rest/cook assumptions to the soil calculator", async () => {
    const screen = await render(<SoilBuilderToolScreen />);

    await fireEvent.changeText(
      screen.getByLabelText("Soil Mix Builder Target label N-P2O5-K2O"),
      "3-1-1"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Soil Mix Builder Target release curve"),
      "1-1-1 slow base plus fast nitrogen"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Soil Mix Builder Compost uncertainty"),
      "high - compost only estimated"
    );
    await fireEvent.changeText(screen.getByLabelText("Soil Mix Builder Rest/cook days"), "28");

    await fireEvent.press(screen.getByLabelText("Run Soil Mix Builder"));

    await waitFor(() =>
      expect(mockRunCalculator).toHaveBeenCalledWith(
        "soil-builder",
        expect.objectContaining({
          growId: "grow-1",
          goal: "medium veg soil",
          targetNpk: "3-1-1",
          targetReleaseCurve: "1-1-1 slow base plus fast nitrogen",
          compostUncertainty: "high - compost only estimated",
          restCookDays: 28,
          mineralSupport: "gypsum, basalt, oyster shell",
          biologySupport: "worm castings, microbial inoculant, moisture activation",
          universalSoilScience: expect.stringContaining(
            "not intended to replace agronomists"
          ),
          soilRecipeReference: expect.stringMatching(
            /Cannabis Living Soil Standard[\s\S]*Penny Saver Soil[\s\S]*Biochar is not part[\s\S]*Living Soil[\s\S]*No-Till Soil/
          ),
          scientificNotes: expect.stringContaining("reference material"),
          nutrientPhilosophy: expect.stringContaining("not intended to mimic soluble"),
          soilHealthScoreModel: expect.stringContaining("Biological Diversity"),
          amendments: expect.arrayContaining([
            expect.objectContaining({
              name: "Alfalfa meal",
              releaseClass: "fast",
              guaranteedAnalysis: { N: 3, P2O5: 1, K2O: 2 }
            }),
            expect.objectContaining({
              name: "Fish bone meal",
              releaseClass: "slow",
              guaranteedAnalysis: { N: 3, P2O5: 16, K2O: 0 }
            })
          ])
        })
      )
    );

    await waitFor(() => expect(screen.getByText("Soil Mix Builder result")).toBeTruthy());
    expect(
      screen.getByText(
        "Soil nutrient availability is an estimate until lab-tested; compost/castings add uncertainty."
      )
    ).toBeTruthy();

    await fireEvent.press(screen.getByText("Convert to Product Draft"));

    await waitFor(() =>
      expect(mockCreateProduct).toHaveBeenCalledWith(
        expect.objectContaining({
          name: "Living soil mix",
          category: "soil_mix",
          status: "draft",
          linkedToolRunId: "toolrun-1",
          growInterests: ["living soil", "soil builder", "dry amendments"],
          specs: expect.objectContaining({
            sourceTool: "soil-builder",
            recipe: { recipeType: "soil" },
            targetNpk: "3-1-1",
            releaseCurve: { summary: "fast N plus slow P base" },
            restCookDays: 21,
            compostUncertainty: "high - compost only estimated",
            universalSoilScience: expect.stringContaining("different soil ecosystems"),
            soilRecipeReference: expect.stringContaining("Penny Saver Soil"),
            scientificNotes: expect.stringContaining("Basalt rock dust"),
            nutrientPhilosophy: expect.stringContaining("preserve the recipe first"),
            soilHealthScoreModel: expect.stringContaining("Reuse Readiness"),
            directions: expect.arrayContaining([
              expect.stringContaining("Confirm base media"),
              expect.stringContaining("complete rest/cook review")
            ]),
            warnings: expect.arrayContaining([
              expect.stringContaining("Draft product requires image")
            ]),
            ingredients: expect.arrayContaining([
              expect.objectContaining({ name: "Alfalfa meal" }),
              expect.objectContaining({ name: "Fish bone meal" })
            ])
          })
        })
      )
    );
  });

  it("creates a soil recipe task timeline from the saved ToolRun", async () => {
    const screen = await render(<SoilBuilderToolScreen />);

    await fireEvent.changeText(
      screen.getByLabelText("Soil Mix Builder Target label N-P2O5-K2O"),
      "3-1-1"
    );
    await fireEvent.changeText(screen.getByLabelText("Soil Mix Builder Rest/cook days"), "28");
    await fireEvent.press(screen.getByLabelText("Run Soil Mix Builder"));

    await waitFor(() => expect(screen.getByText("Soil Mix Builder result")).toBeTruthy());

    await fireEvent.press(screen.getByText("Create Recipe Timeline Tasks"));

    await waitFor(() =>
      expect(mockSaveToolRunAndCreateTasks).toHaveBeenCalledWith(
        expect.objectContaining({
          growId: "grow-1",
          toolKey: "soil-builder",
          toolRunId: "toolrun-1",
          input: expect.objectContaining({
            mixName: "Living soil mix",
            targetNpk: "3-1-1",
            restCookDays: 28
          }),
          output: expect.objectContaining({
            releaseCurve: { summary: "fast N plus slow P base" }
          }),
          tasks: expect.arrayContaining([
            expect.objectContaining({
              title: "Mix Living soil mix",
              allDay: true,
              calendarType: "soil_recipe_timeline",
              sourceStage: "soil_mix",
              reminderPlan: expect.objectContaining({
                channels: ["in_app"],
                reminders: [expect.objectContaining({ offsetMinutes: -1440 })]
              })
            }),
            expect.objectContaining({
              title: "Moisten and activate Living soil mix",
              sourceStage: "soil_activation"
            }),
            expect.objectContaining({
              title: "Check soil cook for Living soil mix",
              sourceStage: "soil_cook_check"
            }),
            expect.objectContaining({
              title: "Living soil mix ready/transplant review",
              priority: "high",
              sourceStage: "soil_ready_review"
            })
          ])
        })
      )
    );
  });

  it("builds an AI soil recipe brief without replacing calculator math", async () => {
    const screen = await render(<SoilBuilderToolScreen />);
    await act(async () => {});

    await fireEvent.changeText(
      screen.getByLabelText("Soil Mix Builder Target label N-P2O5-K2O"),
      "3-1-1"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Soil Mix Builder Target release curve"),
      "1-1-1 slow base plus fast nitrogen"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Soil Mix Builder Compost uncertainty"),
      "high - lab test missing"
    );

    await fireEvent.press(screen.getByLabelText("Ask AI to build soil mix"));

    expect(screen.getByText("AI soil mix brief")).toBeTruthy();
    expect(screen.getByText(/Target label N-P2O5-K2O: 3-1-1/)).toBeTruthy();
    expect(
      screen.getByText(/Target release logic: 1-1-1 slow base plus fast nitrogen/)
    ).toBeTruthy();
    expect(screen.getByText(/Compost uncertainty: high - lab test missing/)).toBeTruthy();
    expect(screen.getByText(/Universal Soil Science/)).toBeTruthy();
    expect(screen.getByText(/Cannabis Living Soil Standard v1/)).toBeTruthy();
    expect(screen.getByText(/Penny Saver Soil/)).toBeTruthy();
    expect(screen.getByText(/Soil Health Score Model/)).toBeTruthy();
    expect(screen.getByText(/Do not redesign locked formulas/)).toBeTruthy();
    expect(
      screen.getByText(
        /call the Soil Mix Builder calculator for final nutrient estimates/
      )
    ).toBeTruthy();
  });
});
