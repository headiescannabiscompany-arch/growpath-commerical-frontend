import React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";

import FeedingScheduleToolScreen, {
  createFeedingScheduleStyles
} from "@/app/home/personal/(tabs)/tools/feeding-schedule";
import { getThemePalette } from "@/theme/appTheme";

const mockGenerateSchedule = jest.fn();
const mockSaveToolRunAndCreateLog = jest.fn();
const mockSaveToolRunAndCreateTask = jest.fn();
const mockSaveToolRunResult = jest.fn();
const mockCheckJournalSave = jest.fn();
const mockRouterPush = jest.fn();
jest.mock("@/api/logs", () => ({
  checkJournalSave: (...args: any[]) => mockCheckJournalSave(...args)
}));
jest.mock("@/auth/AuthContext", () => ({
  useOptionalAuth: () => ({ user: { id: "account" } })
}));
let mockSearchParams: Record<string, string> = { growId: "grow-1" };

jest.mock("@/components/forms/CalendarDateField", () => {
  const { TextInput } = require("react-native");
  return ({ value, onChange, accessibilityLabel }: any) => (
    <TextInput
      accessibilityLabel={accessibilityLabel}
      value={value}
      onChangeText={onChange}
    />
  );
});

jest.mock("expo-router", () => ({
  useLocalSearchParams: () => mockSearchParams,
  useRouter: () => ({
    back: jest.fn(),
    canGoBack: jest.fn(() => true),
    push: mockRouterPush,
    replace: jest.fn()
  })
}));

jest.mock("@/entitlements", () => ({
  CAPABILITY_KEYS: {
    FEEDING_SCHEDULE: "FEEDING_SCHEDULE"
  },
  useEntitlements: () => ({
    can: () => true,
    mode: "facility"
  })
}));

jest.mock("@/api/feeding", () => ({
  generateSchedule: (...args: any[]) => mockGenerateSchedule(...args)
}));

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

jest.mock("@/components/feed/PersonalFeedPlacement", () => {
  const React = require("react");
  const { View } = require("react-native");
  return () => React.createElement(View, { testID: "personal-feed-placement" });
});

jest.mock("@/features/personal/tools/LockedToolCard", () => {
  const React = require("react");
  const { Text } = require("react-native");
  return ({ title }: { title: string }) => React.createElement(Text, null, title);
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
  return ({
    title,
    actions = [],
    askAiBaseHref
  }: {
    title: string;
    actions?: any[];
    askAiBaseHref?: string;
  }) =>
    React.createElement(
      View,
      null,
      React.createElement(Text, null, title),
      React.createElement(Text, null, `AI destination: ${askAiBaseHref}`),
      ...actions.map((action) =>
        React.createElement(
          Pressable,
          { key: action.key, onPress: action.onPress, disabled: action.disabled },
          React.createElement(Text, null, action.label)
        )
      )
    );
});

jest.mock("@/features/personal/tools/saveToolRunAndOpenJournal", () => ({
  saveToolRunResult: (...args: any[]) => mockSaveToolRunResult(...args),
  saveToolRunAndCreateLog: (...args: any[]) => mockSaveToolRunAndCreateLog(...args),
  saveToolRunAndCreateTask: (...args: any[]) => mockSaveToolRunAndCreateTask(...args)
}));

describe("FeedingScheduleToolScreen", () => {
  beforeEach(() => {
    jest.resetAllMocks();
    mockSearchParams = { growId: "grow-1" };
    mockSaveToolRunResult.mockResolvedValue({ ok: true, toolRunId: "reviewed-run" });
    mockCheckJournalSave.mockResolvedValue({ status: "unconfirmed" });
    mockGenerateSchedule.mockResolvedValue({
      data: {
        schedule: {
          schedule: [
            {
              week: 1,
              stage: "veg",
              feed: { amountPerGallon: "5 ml/gal" }
            }
          ],
          notes: "Start low and watch runoff."
        }
      }
    });
    mockSaveToolRunAndCreateLog.mockResolvedValue({
      ok: true,
      toolRunId: "toolrun-1",
      logId: "log-1"
    });
    mockSaveToolRunAndCreateTask.mockResolvedValue({
      ok: true,
      toolRunId: "toolrun-1",
      taskId: "task-1"
    });
  });

  it("uses the active Night palette for the planner", () => {
    const palette = getThemePalette("night", "dark");
    const screenStyles = createFeedingScheduleStyles(palette);

    expect(screenStyles.container.backgroundColor).toBe(palette.page);
    expect(screenStyles.title.color).toBe(palette.text);
    expect(screenStyles.input.backgroundColor).toBe(palette.surface);
    expect(screenStyles.input.color).toBe(palette.text);
    expect(screenStyles.aiCard.backgroundColor).toBe(palette.surfaceMuted);
  });

  it("keeps shared result follow-up inside Facility AI", () => {
    const screen = render(<FeedingScheduleToolScreen />);

    expect(screen.getByText("AI destination: /home/facility/ai-ask")).toBeTruthy();
  });

  it("creates feeding review tasks with shared Schedule metadata", async () => {
    const screen = render(<FeedingScheduleToolScreen />);

    fireEvent.press(screen.getByLabelText("Generate feeding schedule"));

    await waitFor(() =>
      expect(mockGenerateSchedule).toHaveBeenCalledWith(
        expect.objectContaining({
          growId: "grow-1",
          growMedium: "Soil",
          stage: "veg",
          inputEC: undefined,
          runoffEC: undefined,
          inputPH: undefined,
          runoffPH: undefined
        })
      )
    );
    await waitFor(() =>
      expect(screen.getByText("Create Feeding Review Task")).toBeTruthy()
    );

    fireEvent.press(screen.getByText("Create Feeding Review Task"));

    await waitFor(() =>
      expect(mockSaveToolRunAndCreateTask).toHaveBeenCalledWith(
        expect.objectContaining({
          growId: "grow-1",
          toolKey: "feeding-schedule",
          title: "Review generated feeding schedule",
          priority: "medium",
          dueDate: undefined,
          allDay: true,
          calendarType: "feeding_schedule_review",
          sourceStage: "feeding_schedule_review",
          reminderPlan: expect.objectContaining({
            channels: ["in_app"],
            reminders: [expect.objectContaining({ offsetMinutes: -720 })]
          }),
          description: expect.stringContaining("Product: Base nutrient")
        })
      )
    );
  });

  it("carries the Assistant draft, keeps record dates separate, and saves corrected dates as a plan", async () => {
    const {
      putFeedingScheduleDraft
    } = require("@/features/personal/tools/feedingScheduleDraft");
    mockSearchParams.assistantDraftId = putFeedingScheduleDraft(
      {
        growId: "grow-1",
        question: "Review my feeding plan",
        notes: "Tentative feeding draft",
        references: [],
        recordedDates: [
          { label: "Recorded grow start", date: "2026-09-01", sourceId: "grow-1" }
        ]
      },
      "account"
    );
    const screen = render(<FeedingScheduleToolScreen />);
    expect(screen.getByLabelText("Reviewed feeding plan").props.value).toBe(
      "Tentative feeding draft"
    );
    expect(screen.getByLabelText("Planned flowering start").props.value).toBe("");
    fireEvent.changeText(
      screen.getByLabelText("Reviewed feeding plan"),
      "Owner corrected plan"
    );
    fireEvent.changeText(
      screen.getByLabelText("Feeding journal entry date"),
      "2026-11-28"
    );
    fireEvent.changeText(
      screen.getByLabelText("Next planned feeding date"),
      "2026-12-03"
    );
    fireEvent.changeText(screen.getByLabelText("Planned flowering start"), "2026-11-02");
    fireEvent.changeText(screen.getByLabelText("Planned flowering end"), "2026-12-28");
    fireEvent.press(screen.getByLabelText("Generate feeding schedule"));
    await screen.findByText("Save to Grow Log");
    expect(mockSaveToolRunAndCreateLog).not.toHaveBeenCalled();
    fireEvent.press(screen.getByText("Save to Grow Log"));
    await waitFor(() =>
      expect(mockSaveToolRunAndCreateLog).toHaveBeenCalledWith(
        expect.objectContaining({
          growId: "grow-1",
          date: "2026-11-28",
          type: "note",
          notes: expect.stringContaining("Owner corrected plan"),
          input: expect.objectContaining({
            reviewedDraft: expect.objectContaining({
              plannedFloweringStart: "2026-11-02",
              plannedFloweringEnd: "2026-12-28",
              nextPlannedFeedDate: "2026-12-03"
            })
          })
        })
      )
    );
    expect(mockSaveToolRunAndCreateLog.mock.calls[0][0].toolRunId).toBe("reviewed-run");
  });

  it("saves the chosen review due date and preserves corrected notes", async () => {
    const screen = render(<FeedingScheduleToolScreen />);
    fireEvent.changeText(screen.getByLabelText("Feeding review due date"), "2026-12-04");
    fireEvent.changeText(
      screen.getByLabelText("Reviewed feeding plan"),
      "Check dryback before feeding"
    );
    fireEvent.press(screen.getByLabelText("Generate feeding schedule"));
    await screen.findByText("Create Feeding Review Task");
    fireEvent.press(screen.getByText("Create Feeding Review Task"));
    await waitFor(() =>
      expect(mockSaveToolRunAndCreateTask).toHaveBeenCalledWith(
        expect.objectContaining({
          dueDate: "2026-12-04",
          description: expect.stringContaining("Check dryback before feeding")
        })
      )
    );
  });

  it.each(["lookup", "conflict"])(
    "recovers an earlier feeding-plan log after a lost response and edited retry via %s",
    async (path) => {
      const logId = "bbbbbbbbbbbbbbbbbbbbbbbb";
      mockSaveToolRunAndCreateLog.mockRejectedValueOnce(new Error("Response lost"));
      if (path === "lookup")
        mockCheckJournalSave.mockResolvedValue({ status: "saved", logId });
      else
        mockSaveToolRunAndCreateLog.mockRejectedValueOnce(
          Object.assign(new Error("An earlier version was saved"), {
            code: "PERSONAL_LOG_SAVE_CONFLICT",
            data: { logId }
          })
        );
      const screen = render(<FeedingScheduleToolScreen />);
      fireEvent.changeText(
        screen.getByLabelText("Feeding journal entry date"),
        "2026-11-29"
      );
      fireEvent.press(screen.getByLabelText("Generate feeding schedule"));
      fireEvent.press(await screen.findByText("Save to Grow Log"));
      await screen.findByLabelText("Check earlier save");
      fireEvent.changeText(
        screen.getByLabelText("Reviewed feeding plan"),
        "Edited after uncertain save"
      );
      fireEvent.changeText(
        screen.getByLabelText("Feeding journal entry date"),
        "2026-11-30"
      );
      fireEvent.press(screen.getByText("Save to Grow Log"));
      fireEvent.press(await screen.findByLabelText("Open saved entry"));
      expect(mockRouterPush).toHaveBeenLastCalledWith(`/home/personal/logs/${logId}`);
      expect(screen.getByLabelText("Reviewed feeding plan").props.value).toBe(
        "Edited after uncertain save"
      );
      expect(screen.getByLabelText("Feeding journal entry date").props.value).toBe(
        "2026-11-30"
      );
      expect(mockSaveToolRunAndCreateLog).toHaveBeenCalledTimes(
        path === "lookup" ? 1 : 2
      );
      expect(mockSaveToolRunResult).toHaveBeenCalledTimes(path === "lookup" ? 1 : 2);
      expect(mockCheckJournalSave).toHaveBeenCalledWith(
        "grow-1",
        mockSaveToolRunAndCreateLog.mock.calls[0][0].clientSaveKey
      );
      if (path === "conflict")
        expect(mockSaveToolRunAndCreateLog.mock.calls[1][0].clientSaveKey).toBe(
          mockSaveToolRunAndCreateLog.mock.calls[0][0].clientSaveKey
        );
    }
  );

  it("requires regeneration after changing calculation inputs", async () => {
    const screen = render(<FeedingScheduleToolScreen />);
    fireEvent.press(screen.getByLabelText("Generate feeding schedule"));
    await screen.findByText("Create Feeding Review Task");
    fireEvent.changeText(screen.getByLabelText("Feeding current stage"), "flower");
    fireEvent.press(screen.getByText("Create Feeding Review Task"));
    expect(mockSaveToolRunAndCreateTask).not.toHaveBeenCalled();
  });
});
