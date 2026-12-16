import React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import { Platform } from "react-native";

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
const mockApiRequest = jest.fn();
const browserStorage = new Map<string, string>();
const runId = "000000000000000000000001";
const taskId = "000000000000000000000002";
const protocol = "personal-task-create-v1";
const platformDescriptor = Object.getOwnPropertyDescriptor(Platform, "OS")!;
const windowDescriptor = Object.getOwnPropertyDescriptor(globalThis, "window");
let mockPathname = "/home/personal/tools/feeding-schedule";
let mockAuth = { user: { id: "account" }, token: "qa-feeding-token" };

jest.mock("@/api/apiRequest", () => ({
  apiRequest: (...args: any[]) => mockApiRequest(...args)
}));
jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: {
    getItem: () => { throw new Error("Web task references belong to the browser tab."); },
    setItem: () => { throw new Error("Web task references belong to the browser tab."); }
  }
}));

function taskReply() {
  return {
    success: true,
    receiptVersion: protocol,
    task: { id: taskId, growId: "grow-1", plantId: null, sourceToolRunId: runId }
  };
}

jest.mock("@/api/logs", () => ({
  checkJournalSave: (...args: any[]) => mockCheckJournalSave(...args)
}));
jest.mock("@/auth/AuthContext", () => ({
  useOptionalAuth: () => mockAuth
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
  usePathname: () => mockPathname,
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
    browserStorage.clear();
    mockPathname = "/home/personal/tools/feeding-schedule";
    mockAuth = { user: { id: "account" }, token: "qa-feeding-token" };
    Object.defineProperty(Platform, "OS", { configurable: true, value: "web" });
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: {
        sessionStorage: {
          getItem: (key: string) => browserStorage.get(key) ?? null,
          setItem: (key: string, value: string) => { browserStorage.set(key, value); },
          removeItem: (key: string) => { browserStorage.delete(key); }
        }
      }
    });
    const reactNavigation = require("@react-navigation/native");
    const navigation = { isFocused: () => true, addListener: () => () => undefined };
    jest.spyOn(reactNavigation, "useNavigation").mockReturnValue(navigation);
    mockSearchParams = { growId: "grow-1" };
    mockSaveToolRunResult.mockResolvedValue({ ok: true, toolRunId: "reviewed-run" });
    mockApiRequest.mockImplementation(async (path) =>
      path === "/api/personal/tasks/keyed" ? taskReply() :
        { receiptVersion: protocol, status: "unconfirmed" }
    );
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

  afterEach(() => {
    jest.restoreAllMocks();
    Object.defineProperty(Platform, "OS", platformDescriptor);
    if (windowDescriptor) Object.defineProperty(globalThis, "window", windowDescriptor);
    else Reflect.deleteProperty(globalThis, "window");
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

  it("keeps shared result follow-up inside Facility AI", async () => {
    const screen = await render(<FeedingScheduleToolScreen />);

    expect(screen.getByText("AI destination: /home/facility/ai-ask")).toBeTruthy();
  });

  it("creates feeding review tasks with shared Schedule metadata", async () => {
    mockSaveToolRunResult.mockResolvedValue({ ok: true, toolRunId: runId });
    const screen = await render(<FeedingScheduleToolScreen />);

    await fireEvent.press(screen.getByLabelText("Generate feeding schedule"));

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

    await fireEvent.press(screen.getByText("Create Feeding Review Task"));

    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith(
        "/api/personal/tasks/keyed",
        expect.objectContaining({ method: "POST", retries: 0, redirect: "error", body: expect.objectContaining({
          growId: "grow-1",
          sourceToolRunId: runId,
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
        }) })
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
    const screen = await render(<FeedingScheduleToolScreen />);
    expect(screen.getByLabelText("Reviewed feeding plan").props.value).toBe(
      "Tentative feeding draft"
    );
    expect(screen.getByLabelText("Planned flowering start").props.value).toBe("");
    await fireEvent.changeText(
      screen.getByLabelText("Reviewed feeding plan"),
      "Owner corrected plan"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Feeding journal entry date"),
      "2026-11-28"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Next planned feeding date"),
      "2026-12-03"
    );
    await fireEvent.changeText(screen.getByLabelText("Planned flowering start"), "2026-11-02");
    await fireEvent.changeText(screen.getByLabelText("Planned flowering end"), "2026-12-28");
    await fireEvent.press(screen.getByLabelText("Generate feeding schedule"));
    await screen.findByText("Save to Grow Log");
    expect(mockSaveToolRunAndCreateLog).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByText("Save to Grow Log"));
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
    mockSaveToolRunResult.mockResolvedValue({ ok: true, toolRunId: runId });
    const screen = await render(<FeedingScheduleToolScreen />);
    await fireEvent.changeText(screen.getByLabelText("Feeding review due date"), "2026-12-04");
    await fireEvent.changeText(
      screen.getByLabelText("Reviewed feeding plan"),
      "Check dryback before feeding"
    );
    await fireEvent.press(screen.getByLabelText("Generate feeding schedule"));
    await screen.findByText("Create Feeding Review Task");
    await fireEvent.press(screen.getByText("Create Feeding Review Task"));
    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith(
        "/api/personal/tasks/keyed",
        expect.objectContaining({ body: expect.objectContaining({
          dueDate: "2026-12-04",
          description: expect.stringContaining("Check dryback before feeding")
        }) })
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
      const screen = await render(<FeedingScheduleToolScreen />);
      await fireEvent.changeText(
        screen.getByLabelText("Feeding journal entry date"),
        "2026-11-29"
      );
      await fireEvent.press(screen.getByLabelText("Generate feeding schedule"));
      await fireEvent.press(await screen.findByText("Save to Grow Log"));
      await screen.findByLabelText("Check earlier save");
      await fireEvent.changeText(
        screen.getByLabelText("Reviewed feeding plan"),
        "Edited after uncertain save"
      );
      await fireEvent.changeText(
        screen.getByLabelText("Feeding journal entry date"),
        "2026-11-30"
      );
      await fireEvent.press(screen.getByText("Save to Grow Log"));
      await fireEvent.press(await screen.findByLabelText("Open saved entry"));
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
    const screen = await render(<FeedingScheduleToolScreen />);
    await fireEvent.press(screen.getByLabelText("Generate feeding schedule"));
    await screen.findByText("Create Feeding Review Task");
    await fireEvent.changeText(screen.getByLabelText("Feeding current stage"), "flower");
    await fireEvent.press(screen.getByText("Create Feeding Review Task"));
    expect(mockSaveToolRunAndCreateTask).not.toHaveBeenCalled();
    expect(mockApiRequest).not.toHaveBeenCalled();
  });

  it("uses only a tab receipt to check and retry the original immutable reviewed task", async () => {
    mockSaveToolRunResult.mockResolvedValue({ ok: true, toolRunId: runId });
    const posted: any[] = [];
    mockApiRequest.mockImplementation(async (path, options) => {
      if (path === "/api/personal/tasks/keyed") {
        posted.push(options);
        if (posted.length === 1) {
          const [savedReceipt] = browserStorage.values();
          expect(JSON.parse(savedReceipt)).toEqual({
            key: options.headers["Idempotency-Key"], toolRunId: runId
          });
          throw new Error("Response lost");
        }
        return taskReply();
      }
      if (path === `/api/tools/runs/${runId}`) {
        return {
          toolRun: {
            id: runId, toolName: "feeding-schedule", workspaceType: "personal",
            growId: "grow-1", plantId: null,
            input: { reviewedFeedingTask: { description: "Later mutable edit" } },
            immutableSnapshotStored: true,
            immutableSnapshot: {
              workspaceType: "personal", workspaceId: "account",
              growId: "grow-1", plantId: null, inputs: mockSaveToolRunResult.mock.calls[0][0].input
            }
          }
        };
      }
      return { receiptVersion: protocol, status: "unconfirmed" };
    });
    const screen = await render(<FeedingScheduleToolScreen />);
    await fireEvent.press(screen.getByLabelText("Generate feeding schedule"));
    await fireEvent.press(await screen.findByText("Create Feeding Review Task"));
    await screen.findByText("We couldn’t confirm the task. Check the earlier save before retrying.");
    await screen.unmount();

    const reopened = await render(<FeedingScheduleToolScreen />);
    await fireEvent.press(await reopened.findByText("Check earlier task"));
    expect(posted).toHaveLength(1);
    await fireEvent.press(await reopened.findByText("Retry original task"));
    await reopened.findByText("Your earlier review task is saved.");
    expect(posted).toHaveLength(2);
    expect(posted[1].headers).toEqual(posted[0].headers);
    expect(posted[1].body).toEqual(posted[0].body);
    expect(mockSaveToolRunResult).toHaveBeenCalledTimes(1);
  });

  it("preserves the shared Facility task action without a Personal receipt", async () => {
    mockPathname = "/home/facility/tools/feeding-schedule";
    const screen = await render(<FeedingScheduleToolScreen />);
    await fireEvent.press(screen.getByLabelText("Generate feeding schedule"));
    await fireEvent.press(await screen.findByText("Create Feeding Review Task"));
    await waitFor(() => expect(mockSaveToolRunAndCreateTask).toHaveBeenCalledWith(
      expect.objectContaining({ growId: "grow-1", toolRunId: "reviewed-run", calendarType: "feeding_schedule_review" })
    ));
    expect(mockApiRequest).not.toHaveBeenCalled();
    expect(browserStorage.size).toBe(0);
  });
});
