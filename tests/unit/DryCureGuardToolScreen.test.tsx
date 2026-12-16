import React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";

import DryCureGuardToolScreen from "@/app/home/personal/(tabs)/tools/dry-cure-guard";

const mockRunCalculator = jest.fn();
const mockCreateGrowpathModuleRecord = jest.fn();
const mockSaveToolRunAndCreateTasks = jest.fn();
const mockGetHarvestBatch = jest.fn();
const mockUpdateHarvestBatch = jest.fn();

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

jest.mock("@/api/harvestBatches", () => ({
  getHarvestBatch: (...args: any[]) => mockGetHarvestBatch(...args),
  updateHarvestBatch: (...args: any[]) => mockUpdateHarvestBatch(...args)
}));

describe("DryCureGuardToolScreen", () => {
  beforeEach(() => {
    jest.resetAllMocks();
    mockRunCalculator.mockResolvedValue({
      outputs: {
        assessmentStatus: "measured_snapshot",
        moldRisk: "monitor",
        overdryRisk: "monitor",
        dewPointF: 53.2,
        dewPointSpreadC: 6.1,
        surfaceDewPointMarginC: 3.4,
        condensationRisk: "not_indicated_by_entered_surface_reading",
        nextAction: "Keep airflow gentle and verify jar RH before sealing.",
        taskSuggestions: [{ title: "Check dry room tomorrow", priority: "high" }]
      },
      toolRun: { id: "toolrun-1", _id: "toolrun-1" }
    });
    mockCreateGrowpathModuleRecord.mockResolvedValue({ id: "module-record-1" });
    mockSaveToolRunAndCreateTasks.mockResolvedValue({
      ok: true,
      toolRunId: "toolrun-1",
      taskIds: ["task-1", "task-2", "task-3", "task-4"]
    });
    mockGetHarvestBatch.mockResolvedValue({
      id: "harvest-1",
      growId: "grow-1",
      name: "Harvest 1",
      status: "drying",
      dryCureRecords: [
        {
          stage: "drying",
          rh: 58,
          linkedToolRunId: "toolrun-old"
        }
      ],
      linkedToolRunIds: ["toolrun-old"]
    });
    mockUpdateHarvestBatch.mockResolvedValue({
      id: "harvest-1",
      status: "curing"
    });
  });

  async function enterRequiredReadings(screen: Awaited<ReturnType<typeof render>>) {
    await fireEvent.changeText(screen.getByLabelText("Dry / Cure Guard Stage"), "curing");
    await fireEvent.changeText(
      screen.getByLabelText("Dry / Cure Guard Days in current stage"),
      "2"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Dry / Cure Guard Measured room temperature"),
      "68"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Dry / Cure Guard Measured room RH"),
      "60"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Dry / Cure Guard Light condition"),
      "dark"
    );
  }

  it("does not run with blank measurements or invent default readings", async () => {
    const screen = await render(<DryCureGuardToolScreen />);

    await fireEvent.press(screen.getByLabelText("Run Dry / Cure Guard"));

    await waitFor(() =>
      expect(
        screen.getByText(
          "Complete the required fields: Stage, Days in current stage, Measured room temperature, Measured room RH, Light condition."
        )
      ).toBeTruthy()
    );
    expect(mockRunCalculator).not.toHaveBeenCalled();
    expect(screen.queryByDisplayValue("68")).toBeNull();
    expect(screen.queryByDisplayValue("60")).toBeNull();
  });

  it("creates dry/cure monitoring tasks from the saved ToolRun", async () => {
    const screen = await render(<DryCureGuardToolScreen />);

    await enterRequiredReadings(screen);
    await fireEvent.changeText(
      screen.getByLabelText("Dry / Cure Guard Equilibrated jar or bag RH (during cure)"),
      "63"
    );
    await fireEvent.press(screen.getByLabelText("Run Dry / Cure Guard"));

    await waitFor(() =>
      expect(mockRunCalculator).toHaveBeenCalledWith(
        "dry-cure-guard",
        expect.objectContaining({
          growId: "grow-1",
          mode: "curing",
          daysInStage: 2,
          dryRoomTemp: 68,
          dryRoomRH: 60,
          jarRH: 63,
          lightExposure: "dark"
        })
      )
    );
    await waitFor(() => expect(screen.getByText("Dry / Cure Guard result")).toBeTruthy());

    await fireEvent.press(screen.getByText("Create Dry/Cure Monitoring Tasks"));

    await waitFor(() =>
      expect(mockSaveToolRunAndCreateTasks).toHaveBeenCalledWith(
        expect.objectContaining({
          growId: "grow-1",
          toolKey: "dry-cure-guard",
          toolRunId: "toolrun-1",
          input: expect.objectContaining({
            mode: "curing",
            daysInStage: 2,
            jarRH: 63,
            lightExposure: "dark"
          }),
          output: expect.objectContaining({
            moldRisk: "monitor",
            nextAction: "Keep airflow gentle and verify jar RH before sealing."
          }),
          tasks: [
            expect.objectContaining({
              title: "Check dry room tomorrow",
              priority: "high",
              allDay: true,
              calendarType: "dry_cure_monitoring",
              sourceStage: "dry_cure_condition_check",
              reminderPlan: expect.objectContaining({
                channels: ["in_app"],
                reminders: [expect.objectContaining({ offsetMinutes: -720 })]
              }),
              description: expect.stringContaining("Mold risk: monitor")
            }),
            expect.objectContaining({
              title: "Inspect buds for dry/cure quality",
              sourceStage: "dry_cure_bud_inspection"
            }),
            expect.objectContaining({
              title: "Check jar RH and burp response",
              sourceStage: "dry_cure_jar_rh_review"
            }),
            expect.objectContaining({
              title: "Record dry/cure outcome notes",
              sourceStage: "dry_cure_outcome_notes"
            })
          ]
        })
      )
    );
  });

  it("saves dry/cure readings to a harvest batch record", async () => {
    const screen = await render(<DryCureGuardToolScreen />);

    await enterRequiredReadings(screen);
    await fireEvent.changeText(
      screen.getByLabelText("Dry / Cure Guard Coldest surface temperature (recommended)"),
      "59"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Dry / Cure Guard Equilibrated jar or bag RH (during cure)"),
      "63"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Dry / Cure Guard Harvest batch ID (optional)"),
      "harvest-1"
    );
    await fireEvent.press(screen.getByLabelText("Run Dry / Cure Guard"));

    await waitFor(() => expect(screen.getByText("Dry / Cure Guard result")).toBeTruthy());

    await fireEvent.press(screen.getByText("Save to Harvest Batch"));

    await waitFor(() => expect(mockGetHarvestBatch).toHaveBeenCalledWith("harvest-1"));
    expect(mockUpdateHarvestBatch).toHaveBeenCalledWith(
      "harvest-1",
      expect.objectContaining({
        status: "curing",
        linkedToolRunIds: ["toolrun-old", "toolrun-1"],
        dryCureRecords: [
          expect.objectContaining({
            stage: "drying",
            rh: 58,
            linkedToolRunId: "toolrun-old"
          }),
          expect.objectContaining({
            stage: "curing",
            tempF: 68,
            rh: 60,
            jarRh: 63,
            dewPointF: 53.2,
            linkedToolRunId: "toolrun-1",
            qualityNotes: expect.stringContaining("Mold risk: monitor")
          })
        ]
      })
    );
    await waitFor(() =>
      expect(screen.getByText("Saved dry/cure record to harvest batch.")).toBeTruthy()
    );
  });

  it("explains darkness and stage timing without calling 24 hours completion", async () => {
    const screen = await render(<DryCureGuardToolScreen />);

    expect(screen.getByText(/Keep drying and curing material dark/i)).toBeTruthy();
    expect(screen.getByText(/Plan controlled drying around 10-14 days/i)).toBeTruthy();
    expect(screen.getByText(/Fast, hot, low-humidity drying/i)).toBeTruthy();
    expect(screen.getByText(/Longer than 14 days can occur/i)).toBeTruthy();
    expect(screen.getByText(/24-hour item is only a recheck/i)).toBeTruthy();
  });
});
