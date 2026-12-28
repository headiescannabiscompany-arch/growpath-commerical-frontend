import React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import StartGrowWizard from "@/features/grows/screens/StartGrowWizard";
import EnvironmentAnalysis from "@/app/home/personal/(tabs)/tools/environment-analysis";

const mockGrow = jest.fn();
const mockLog = jest.fn();
const mockTask = jest.fn();
const mockReplace = jest.fn();

jest.mock("expo-router", () => ({
  useRouter: () => ({ replace: mockReplace, back: jest.fn(), canGoBack: () => true }),
  useLocalSearchParams: () => ({ growId: "grow-1", roomId: "room-1", roomName: "Flower Room" })
}));
jest.mock("@/entitlements", () => ({
  CAPABILITY_KEYS: { AI_ASSISTANT: "AI_ASSISTANT" },
  useEntitlements: () => ({ ready: true, facilityRole: "OWNER", can: () => true })
}));
jest.mock("@/features/rooms/hooks", () => ({
  useRooms: () => ({ data: [{ id: "room-1", name: "Flower Room" }], isLoading: false })
}));
jest.mock("@/features/grows/hooks", () => ({
  useCreateGrow: () => ({ isPending: false, mutateAsync: (...args: any[]) => mockGrow(...args) })
}));
jest.mock("@/api/environment", () => ({
  analyzeEnvironment: async () => ({ data: { currentAssessment: { status: "risk" } } })
}));
jest.mock("@/api/personalAssistant", () => ({ askPersonalAssistant: jest.fn() }));
jest.mock("@/components/ScreenBoundary", () => ({
  ScreenBoundary: ({ children }: any) => children
}));
jest.mock("@/components/feed/PersonalFeedPlacement", () => () => null);
jest.mock("@/features/personal/tools/ToolPlantContextPicker", () => ({
  ToolPlantContextPicker: () => null,
  useToolPlantContext: () => ({
    plants: [], plantId: "", setPlantId: jest.fn(), selectedPlant: null,
    selectedPlantContext: null, toolRunContext: {}
  })
}));
jest.mock("@/features/personal/tools/ToolResultSurface", () => {
  const React = require("react");
  const { Pressable, Text, View } = require("react-native");
  return ({ actions = [] }: any) => React.createElement(
    View, null, ...actions.map((action: any) => React.createElement(
      Pressable, { key: action.key, onPress: action.onPress, disabled: action.disabled },
      React.createElement(Text, null, action.label)
    ))
  );
});
jest.mock("@/features/personal/tools/saveToolRunAndOpenJournal", () => ({
  saveToolRunAndCreateLog: (...args: any[]) => mockLog(...args),
  saveToolRunAndCreateTask: (...args: any[]) => mockTask(...args)
}));

const dates = [
  { label: "late December 31", clock: new Date(2026, 11, 31, 23, 30), day: "2026-12-31", next: "2027-01-01" },
  { label: "early January 1", clock: new Date(2027, 0, 1, 0, 30), day: "2027-01-01", next: "2027-01-02" }
];

describe("Local calendar defaults", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGrow.mockResolvedValue({ id: "grow-1" });
    mockLog.mockResolvedValue({ ok: true, toolRunId: "run-1", logId: "log-1" });
    mockTask.mockResolvedValue({ ok: true, toolRunId: "run-1", taskId: "task-1" });
  });
  afterEach(() => { jest.useRealTimers(); });

  it.each(dates)("submits the local Facility start date on $label", async ({ clock, day }) => {
    jest.useFakeTimers({ now: clock });
    const screen = await render(<StartGrowWizard />);
    await screen.findByText("1 room selected");
    await fireEvent.press(screen.getByLabelText("Select crop Cannabis"));
    await fireEvent.press(screen.getByLabelText("Start grow"));
    await waitFor(() => expect(mockGrow).toHaveBeenCalledTimes(1));
    expect(mockGrow).toHaveBeenCalledWith(expect.objectContaining({
      startDate: day, rooms: ["room-1"], roomIds: ["room-1"]
    }));
  });

  it.each(dates)("keeps Personal review day and next all-day task on $label", async ({ clock, day, next }) => {
    jest.useFakeTimers({ now: clock });
    const screen = await render(<EnvironmentAnalysis />);
    await fireEvent.press(screen.getByLabelText("Analyze environment"));
    await fireEvent.press(await screen.findByText("Save to Grow Log"));
    await waitFor(() => expect(mockLog).toHaveBeenCalledTimes(1));
    expect(mockLog).toHaveBeenCalledWith(expect.objectContaining({
      date: day, type: "environment", growId: "grow-1", workspaceType: "personal"
    }));
    await fireEvent.press(screen.getByText("Create Environment Task"));
    await waitFor(() => expect(mockTask).toHaveBeenCalledTimes(1));
    expect(mockTask).toHaveBeenCalledWith(expect.objectContaining({
      dueDate: next, allDay: true, growId: "grow-1", workspaceType: "personal",
      calendarType: "environment_analysis_followup"
    }));
  });
});
