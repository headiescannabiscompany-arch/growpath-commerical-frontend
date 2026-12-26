import React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";

import TopdressToolScreen from "@/app/home/personal/(tabs)/tools/topdress";

const mockRunCalculator = jest.fn();
const mockCreateGrowpathModuleRecord = jest.fn();
const mockSaveToolRunAndCreateTasks = jest.fn();

function chooseApplyDate(screen: ReturnType<typeof render>) {
  const label = "Topdress Planner Planned apply date";
  fireEvent.press(screen.getByLabelText(label));
  fireEvent(screen.getByLabelText(`${label} year`), "valueChange", 2026);
  fireEvent(screen.getByLabelText(`${label} month`), "valueChange", 7);
  fireEvent.press(screen.getByLabelText(`${label} day 2026-07-10`));
  fireEvent.press(screen.getByLabelText(`${label} use selected date`));
}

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

jest.mock("@/features/personal/tools/saveToolRunAndOpenJournal", () => ({
  saveToolRunAndCreateLog: jest.fn(),
  saveToolRunAndCreateTask: jest.fn(),
  saveToolRunAndCreateTasks: (...args: any[]) => mockSaveToolRunAndCreateTasks(...args)
}));

describe("TopdressToolScreen", () => {
  beforeEach(() => {
    jest.resetAllMocks();
    mockRunCalculator.mockResolvedValue({
      outputs: {
        productName: "Bloom topdress",
        amountPerPlant: 20,
        amountUnit: "tbsp",
        totalAmount: 80,
        plantCount: 4,
        plannedApplyDate: "2026-07-10",
        releaseWindowDays: { min: 7, max: 21 },
        purposeFit: "flower",
        taskToCreate: {
          title: "Apply Bloom topdress",
          priority: "high"
        },
        logSummary: "Apply bloom topdress and monitor response."
      },
      toolRun: { id: "toolrun-1", _id: "toolrun-1" }
    });
    mockCreateGrowpathModuleRecord.mockResolvedValue({ id: "module-record-1" });
    mockSaveToolRunAndCreateTasks.mockResolvedValue({
      ok: true,
      toolRunId: "toolrun-1",
      taskIds: ["task-1", "task-2", "task-3", "task-4", "task-5"]
    });
  });

  it("creates a topdress application and follow-up task schedule", async () => {
    const screen = render(<TopdressToolScreen />);

    fireEvent.changeText(
      screen.getByLabelText("Topdress Planner Product or recipe name"),
      "Bloom topdress"
    );
    chooseApplyDate(screen);
    fireEvent.press(screen.getByLabelText("Run Topdress Planner"));

    await waitFor(() =>
      expect(mockRunCalculator).toHaveBeenCalledWith(
        "topdress-plan",
        expect.objectContaining({
          growId: "grow-1",
          productName: "Bloom topdress",
          targetType: "plant",
          plantCount: 4,
          plannedApplyDate: "2026-07-10",
          waterInAfterApply: true
        })
      )
    );
    await waitFor(() => expect(screen.getByText("Topdress Planner result")).toBeTruthy());

    fireEvent.press(screen.getByText("Create Topdress Follow-up Tasks"));

    await waitFor(() =>
      expect(mockSaveToolRunAndCreateTasks).toHaveBeenCalledWith(
        expect.objectContaining({
          growId: "grow-1",
          toolKey: "topdress-plan",
          toolRunId: "toolrun-1",
          input: expect.objectContaining({
            productName: "Bloom topdress",
            plannedApplyDate: "2026-07-10"
          }),
          output: expect.objectContaining({
            amountPerPlant: 20,
            releaseWindowDays: { min: 7, max: 21 }
          }),
          tasks: [
            expect.objectContaining({
              title: "Apply Bloom topdress",
              priority: "high",
              dueDate: "2026-07-10",
              allDay: true,
              calendarType: "topdress_followup",
              sourceStage: "topdress_application",
              reminderPlan: expect.objectContaining({
                channels: ["in_app"],
                reminders: [expect.objectContaining({ offsetMinutes: -720 })]
              })
            }),
            expect.objectContaining({
              title: "Water in Bloom topdress",
              priority: "high",
              dueDate: "2026-07-10",
              sourceStage: "topdress_water_in"
            }),
            expect.objectContaining({
              title: "Check Bloom topdress response after 3 days",
              dueDate: "2026-07-13",
              sourceStage: "topdress_response_3_day"
            }),
            expect.objectContaining({
              title: "Recheck Bloom topdress response after 7 days",
              dueDate: "2026-07-17",
              sourceStage: "topdress_response_7_day"
            }),
            expect.objectContaining({
              title: "Review next re-amend timing for Bloom topdress",
              dueDate: "2026-07-31",
              sourceStage: "topdress_reamend_review"
            })
          ]
        })
      )
    );
  });

  it("keeps follow-up days across the March clock change", async () => {
    mockRunCalculator.mockResolvedValueOnce({
      outputs: {
        productName: "Bloom topdress",
        amountPerPlant: 20,
        amountUnit: "tbsp",
        totalAmount: 80,
        plantCount: 4,
        plannedApplyDate: "2026-03-06",
        releaseWindowDays: { min: 7, max: 21 },
        purposeFit: "flower",
        taskToCreate: { title: "Apply Bloom topdress", priority: "high" }
      },
      toolRun: { id: "toolrun-1", _id: "toolrun-1" }
    });
    const screen = render(<TopdressToolScreen />);

    fireEvent.changeText(
      screen.getByLabelText("Topdress Planner Product or recipe name"),
      "Bloom topdress"
    );
    const label = "Topdress Planner Planned apply date";
    fireEvent.press(screen.getByLabelText(label));
    fireEvent(screen.getByLabelText(label + " year"), "valueChange", 2026);
    fireEvent(screen.getByLabelText(label + " month"), "valueChange", 3);
    fireEvent.press(screen.getByLabelText(label + " day 2026-03-06"));
    fireEvent.press(screen.getByLabelText(label + " use selected date"));
    fireEvent.press(screen.getByLabelText("Run Topdress Planner"));

    await waitFor(() => expect(screen.getByText("Topdress Planner result")).toBeTruthy());
    fireEvent.press(screen.getByText("Create Topdress Follow-up Tasks"));
    await waitFor(() => expect(mockSaveToolRunAndCreateTasks).toHaveBeenCalledTimes(1));
    const { tasks } = mockSaveToolRunAndCreateTasks.mock.calls[0][0];
    expect(tasks.map((task: { dueDate: string }) => task.dueDate)).toEqual([
      "2026-03-06", "2026-03-06", "2026-03-09", "2026-03-13", "2026-03-27"
    ]);
  });

  it("builds an AI topdress brief without replacing rate and task math", () => {
    const screen = render(<TopdressToolScreen />);

    fireEvent.changeText(
      screen.getByLabelText("Topdress Planner Product or recipe name"),
      "Bloom topdress"
    );
    fireEvent.changeText(screen.getByLabelText("Topdress Planner Stage"), "flower");
    fireEvent.changeText(
      screen.getByLabelText("Topdress Planner Days until harvest"),
      "42"
    );
    chooseApplyDate(screen);

    fireEvent.press(screen.getByLabelText("Ask AI to build topdress plan"));

    expect(screen.getByText("AI topdress plan brief")).toBeTruthy();
    expect(screen.getByText(/Product\/recipe: Bloom topdress/)).toBeTruthy();
    expect(screen.getByText(/Stage: flower/)).toBeTruthy();
    expect(screen.getByText(/Days until harvest: 42/)).toBeTruthy();
    expect(
      screen.getByText(/call the Topdress Planner for final rate, total amount/)
    ).toBeTruthy();
  });
});
