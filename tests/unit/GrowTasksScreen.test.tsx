import React from "react";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";

import GrowTasksScreen from "@/app/home/personal/(tabs)/grows/[growId]/tasks";

const mockCreatePersonalTask = jest.fn();
const mockDeletePersonalTask = jest.fn();
const mockListPersonalTasks = jest.fn();
const mockUpdatePersonalTask = jest.fn();
let mockCanUseTaskReminders = true;
let mockTaskId = "";
let mockGrowId = "grow-task-1";

jest.mock("@/api/tasks", () => ({
  createPersonalTask: (...args: any[]) => mockCreatePersonalTask(...args),
  deletePersonalTask: (...args: any[]) => mockDeletePersonalTask(...args),
  listPersonalTasks: (...args: any[]) => mockListPersonalTasks(...args),
  updatePersonalTask: (...args: any[]) => mockUpdatePersonalTask(...args)
}));

jest.mock("@/entitlements", () => ({
  CAPABILITY_KEYS: {
    TASK_REMINDERS: "TASK_REMINDERS"
  },
  useEntitlements: () => ({
    can: (capability: string) =>
      capability === "TASK_REMINDERS" ? mockCanUseTaskReminders : false
  })
}));

jest.mock("expo-router", () => {
  const React = require("react");
  const { Text } = require("react-native");
  return {
    useLocalSearchParams: () => ({ growId: mockGrowId, taskId: mockTaskId }),
    Link: ({ children, href }: any) =>
      React.createElement(
        React.Fragment,
        null,
        children,
        React.createElement(Text, { accessibilityLabel: `Grow task link ${href}` })
      )
  };
});

jest.mock("@react-navigation/native", () => {
  const React = require("react");
  return {
    useFocusEffect: (callback: any) => {
      React.useEffect(() => callback(), [callback]);
    }
  };
});

jest.mock("@/components/personal/GrowWorkspaceNav", () => {
  const { Text } = require("react-native");
  return function MockGrowWorkspaceNav({ active }: { active: string }) {
    return <Text>Workspace nav: {active}</Text>;
  };
});

describe("GrowTasksScreen", () => {
  beforeEach(() => {
    jest.resetAllMocks();
    mockCanUseTaskReminders = true;
    mockTaskId = "";
    mockGrowId = "grow-task-1";
    mockListPersonalTasks.mockResolvedValue([
      {
        id: "task-open-1",
        growId: "grow-task-1",
        title: "Inspect leaf spots",
        description: "Check underside of leaves.",
        dueDate: "2026-07-02T08:00:00.000Z",
        completed: false,
        priority: "high",
        sourceType: "ai_diagnosis",
        sourceObjectId: "diag-1",
        createdAt: "2026-07-01T08:00:00.000Z"
      },
      {
        id: "task-done-1",
        growId: "grow-task-1",
        title: "Review VPD result",
        description: "Already reviewed.",
        dueDate: "2026-07-01T08:00:00.000Z",
        completed: true,
        priority: "medium",
        sourceToolRunId: "run-1",
        createdAt: "2026-07-01T08:00:00.000Z"
      },
      {
        id: "task-linked-batch",
        growId: "grow-task-1",
        title: "Review linked batch",
        description: "Linked-only batch context.",
        dueDate: "2026-07-04T08:00:00.000Z",
        completed: false,
        priority: "medium",
        sourceType: "product_batch",
        linkedProductBatchId: "batch-linked-1",
        linkedToolRunId: "run-linked-1",
        createdAt: "2026-07-01T08:00:00.000Z"
      },
      {
        id: "task-linked-sensor-alert",
        growId: "grow-task-1",
        title: "Inspect linked sensor alert",
        description: "Linked-only sensor alert context.",
        dueDate: "2026-07-05T08:00:00.000Z",
        completed: false,
        priority: "high",
        sourceType: "sensor_alert",
        linkedSensorAlertId: "sensor-alert-linked-1",
        createdAt: "2026-07-01T08:00:00.000Z"
      },
      {
        id: "task-course-assignment",
        growId: "grow-task-1",
        title: "Upload course worksheet",
        description: "Complete the course assignment.",
        dueDate: "2026-07-05T12:00:00.000Z",
        completed: false,
        priority: "medium",
        sourceType: "course_assignment",
        sourceObjectId: "assignment-1",
        linkedCourseId: "course-1",
        linkedLessonId: "lesson-1",
        linkedCourseAssignmentId: "assignment-1",
        createdAt: "2026-07-01T08:00:00.000Z"
      },
      {
        id: "task-alert-linked-product",
        growId: "grow-task-1",
        title: "Review alert-linked product",
        description: "Alert-generated grow task should open the exact product.",
        dueDate: "2026-07-06T08:00:00.000Z",
        completed: false,
        priority: "medium",
        sourceType: "alert",
        sourceObjectId: "alert-product-1",
        linkedProductId: "veg-mix-1",
        publicSlug: "living-soil-labs",
        createdAt: "2026-07-01T08:00:00.000Z"
      }
    ]);
    mockUpdatePersonalTask.mockResolvedValue({ id: "task-open-1" });
    mockCreatePersonalTask.mockResolvedValue({ id: "task-created-1" });
    mockDeletePersonalTask.mockResolvedValue(true);
  });

  it("renders source labels and patches complete, reopen, and snooze actions", async () => {
    const screen = render(<GrowTasksScreen />);

    await waitFor(() =>
      expect(mockListPersonalTasks).toHaveBeenCalledWith({
        growId: "grow-task-1",
        throwOnError: true
      })
    );
    expect(screen.getByText("Source: ai diagnosis")).toBeTruthy();
    expect(screen.getByText("AI Diagnosis: diag-1")).toBeTruthy();
    expect(screen.getByText("Source: tool run")).toBeTruthy();
    expect(screen.getByText("Review linked batch")).toBeTruthy();
    expect(screen.getByText(/Product Batch: batch-linked-1/)).toBeTruthy();
    expect(screen.getByText("Inspect linked sensor alert")).toBeTruthy();
    expect(screen.getByText(/Sensor Alert: sensor-alert-linked-1/)).toBeTruthy();
    expect(screen.getByText("Upload course worksheet")).toBeTruthy();
    expect(screen.getByText(/Course Assignment: assignment-1/)).toBeTruthy();
    expect(screen.getByText(/ToolRun: run-linked-1/)).toBeTruthy();
    expect(screen.getByText("Review alert-linked product")).toBeTruthy();
    expect(screen.getByText(/Product: veg-mix-1/)).toBeTruthy();
    expect(screen.getAllByLabelText("View grow task source")).toHaveLength(6);
    expect(
      screen.getByLabelText("Grow task link /home/personal/diagnose?growId=grow-task-1")
    ).toBeTruthy();
    expect(
      screen.getByLabelText(
        "Grow task link /home/personal/tools/saved-runs?toolRunId=run-1&growId=grow-task-1&sourceContext=task&sourceTaskId=task-done-1"
      )
    ).toBeTruthy();
    expect(screen.getByLabelText("Grow task link /store?q=batch-linked-1")).toBeTruthy();
    expect(
      screen.getByLabelText("Grow task link /home/alerts?alertId=sensor-alert-linked-1")
    ).toBeTruthy();
    expect(
      screen.getByLabelText(
        "Grow task link /home/personal/courses?courseId=course-1&lessonId=lesson-1&assignmentId=assignment-1"
      )
    ).toBeTruthy();
    expect(
      screen.getByLabelText("Grow task link /home/alerts?alertId=alert-product-1")
    ).toBeTruthy();
    expect(
      screen.getByLabelText("Grow task link /store/living-soil-labs/products/veg-mix-1")
    ).toBeTruthy();
    expect(screen.getAllByLabelText("View grow task linked object")).toHaveLength(1);

    fireEvent.press(screen.getAllByLabelText("Complete task")[0]);
    await waitFor(() =>
      expect(mockUpdatePersonalTask).toHaveBeenCalledWith("task-open-1", {
        completed: true
      })
    );

    fireEvent.press(screen.getByLabelText("Reopen task"));
    await waitFor(() =>
      expect(mockUpdatePersonalTask).toHaveBeenCalledWith("task-done-1", {
        completed: false
      })
    );

    fireEvent.press(screen.getAllByLabelText("Snooze task one day")[0]);
    await waitFor(() =>
      expect(mockUpdatePersonalTask).toHaveBeenCalledWith(
        "task-open-1",
        expect.objectContaining({ snoozeUntil: expect.any(String) })
      )
    );
  });

  it("creates grow tasks linked to sensor alerts with sensor alert ids", async () => {
    const screen = render(<GrowTasksScreen />);

    await waitFor(() => expect(screen.getByText("Tasks")).toBeTruthy());
    expect(screen.getByText("Task planning tools")).toBeTruthy();
    expect(screen.getByLabelText("Topdress Planner from grow_tasks")).toBeTruthy();
    fireEvent.changeText(screen.getByLabelText("Task title"), "Inspect sensor alert");
    fireEvent.press(screen.getByLabelText("Set task source sensor_alert"));
    fireEvent.changeText(screen.getByLabelText("Task source object"), "sensor-alert-2");
    fireEvent.press(screen.getByLabelText("Add task"));

    await waitFor(() =>
      expect(mockCreatePersonalTask).toHaveBeenCalledWith(
        expect.objectContaining({
          growId: "grow-task-1",
          linkedGrowId: "grow-task-1",
          title: "Inspect sensor alert",
          sourceType: "sensor_alert",
          sourceObjectId: "sensor-alert-2",
          linkedSensorAlertId: "sensor-alert-2",
          allDay: true,
          calendarType: "sensor_alert_task",
          sourceStage: "sensor_alert_followup"
        })
      )
    );
  });

  it("creates grow tasks linked to course assignments", async () => {
    const screen = render(<GrowTasksScreen />);

    await waitFor(() => expect(screen.getByText("Tasks")).toBeTruthy());
    fireEvent.changeText(screen.getByLabelText("Task title"), "Upload assignment");
    fireEvent.press(screen.getByLabelText("Set task source course_assignment"));
    fireEvent.changeText(screen.getByLabelText("Task source object"), "assignment-2");
    fireEvent.press(screen.getByLabelText("Add task"));

    await waitFor(() =>
      expect(mockCreatePersonalTask).toHaveBeenCalledWith(
        expect.objectContaining({
          growId: "grow-task-1",
          linkedGrowId: "grow-task-1",
          title: "Upload assignment",
          sourceType: "course_assignment",
          sourceObjectId: "assignment-2",
          linkedCourseAssignmentId: "assignment-2",
          allDay: true,
          calendarType: "course_assignment_task",
          sourceStage: "course_assignment_due"
        })
      )
    );
  });

  it("creates manual grow tasks with due date and priority", async () => {
    const screen = render(<GrowTasksScreen />);

    await waitFor(() => expect(screen.getByText("Tasks")).toBeTruthy());
    expect(screen.queryByLabelText("Set task source product_trial")).toBeNull();
    expect(screen.queryByLabelText("Set task source storefront")).toBeNull();
    expect(screen.queryByLabelText("Set task source order")).toBeNull();
    expect(screen.queryByLabelText("Set task source facility")).toBeNull();
    expect(screen.queryByLabelText("Set task source room")).toBeNull();
    expect(screen.queryByLabelText("Set task source facility_run")).toBeNull();
    expect(screen.queryByLabelText("Set task source sop")).toBeNull();
    fireEvent.changeText(screen.getByLabelText("Task title"), "Check soil moisture");
    fireEvent.changeText(screen.getByLabelText("Task description"), "Before watering.");
    fireEvent.press(screen.getByLabelText("Task due date"));
    fireEvent(screen.getByLabelText("Task due date year"), "valueChange", 2026);
    fireEvent(screen.getByLabelText("Task due date month"), "valueChange", 7);
    fireEvent.press(screen.getByLabelText("Task due date day 2026-07-03"));
    fireEvent.press(screen.getByLabelText("Task due date use selected date"));
    fireEvent.press(screen.getByLabelText("Set task priority high"));
    fireEvent.press(screen.getByLabelText("Set task source product_batch"));
    fireEvent.changeText(screen.getByLabelText("Task source object"), "batch-1");
    fireEvent.changeText(screen.getByLabelText("Task ToolRun"), "toolrun-1");
    fireEvent.changeText(screen.getByLabelText("Task diagnosis"), "diag-2");
    fireEvent.changeText(screen.getByLabelText("Task linked log"), "log-3");
    fireEvent.changeText(screen.getByLabelText("Task reminder note"), "24 hours before");
    fireEvent.changeText(screen.getByLabelText("Task recurrence rule"), "every 7 days");
    fireEvent.press(screen.getByLabelText("Add task"));

    await waitFor(() =>
      expect(mockCreatePersonalTask).toHaveBeenCalledWith({
        growId: "grow-task-1",
        title: "Check soil moisture",
        description: "Before watering.",
        dueDate: "2026-07-03",
        priority: "high",
        allDay: true,
        calendarType: "product_batch_task",
        sourceStage: "product_batch_review",
        sourceType: "product_batch",
        sourceObjectId: "batch-1",
        sourceToolRunId: "toolrun-1",
        sourceDiagnosisId: "diag-2",
        linkedGrowId: "grow-task-1",
        linkedProductBatchId: "batch-1",
        linkedToolRunId: "toolrun-1",
        linkedLogId: "log-3",
        reminderPlan: { label: "24 hours before", channels: ["in_app"] },
        recurrence: { rule: "every 7 days" }
      })
    );
  });

  it("shows an upgrade prompt instead of write controls without task entitlement", async () => {
    mockCanUseTaskReminders = false;

    const screen = render(<GrowTasksScreen />);

    await waitFor(() =>
      expect(mockListPersonalTasks).toHaveBeenCalledWith({
        growId: "grow-task-1",
        throwOnError: true
      })
    );
    expect(screen.getByText("Task reminders are Pro")).toBeTruthy();
    expect(screen.queryByLabelText("Task title")).toBeNull();
    expect(screen.queryByLabelText("Complete task")).toBeNull();
  });

  it("focuses the exact task opened from a source link", async () => {
    mockTaskId = "task-done-1";

    const screen = render(<GrowTasksScreen />);

    await waitFor(() => expect(screen.getByText("Opened from Journal")).toBeTruthy());
    expect(
      screen.getByLabelText("Focused task Review VPD result. Opened from Journal")
    ).toBeTruthy();
    expect(screen.getAllByText(/Review VPD result/)[0]).toBeTruthy();
  });

  it("does not call a failed read empty or a linked task removed, and retries without writes", async () => {
    mockTaskId = "task-missing";
    mockListPersonalTasks.mockRejectedValueOnce(new Error("private transport details"));
    const screen = render(<GrowTasksScreen />);
    await screen.findByText("Couldn't load grow tasks.");
    expect(screen.queryByText("No tasks yet.")).toBeNull();
    expect(screen.queryByText("Linked task unavailable")).toBeNull();
    expect(screen.queryByText("private transport details")).toBeNull();
    fireEvent.changeText(screen.getByLabelText("Task title"), "Keep my draft");
    fireEvent.press(screen.getByLabelText("Retry grow tasks"));
    await screen.findByText("Inspect leaf spots");
    expect(screen.getByLabelText("Task title").props.value).toBe("Keep my draft");
    expect(screen.queryByText("Couldn't load grow tasks.")).toBeNull();
    expect(mockCreatePersonalTask).not.toHaveBeenCalled();
    expect(mockUpdatePersonalTask).not.toHaveBeenCalled();
    expect(mockDeletePersonalTask).not.toHaveBeenCalled();
  });

  it("only shows empty after a successful empty response", async () => {
    let finish!: (rows: any[]) => void;
    mockListPersonalTasks.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      })
    );
    const screen = render(<GrowTasksScreen />);
    expect(screen.queryByText("No tasks yet.")).toBeNull();
    await act(async () => finish([]));
    expect(screen.getByText("No tasks yet.")).toBeTruthy();
    expect(screen.queryByLabelText("Retry grow tasks")).toBeNull();
  });

  it("keeps retry single-flight even if its handler is called twice", async () => {
    mockListPersonalTasks.mockRejectedValueOnce(new Error("offline"));
    const screen = render(<GrowTasksScreen />);
    const retry = await screen.findByLabelText("Retry grow tasks");
    let finish!: (rows: any[]) => void;
    mockListPersonalTasks.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      })
    );
    act(() => {
      fireEvent.press(retry);
      fireEvent.press(retry);
    });
    expect(mockListPersonalTasks).toHaveBeenCalledTimes(2);
    await act(async () => finish([]));
    expect(screen.getByText("No tasks yet.")).toBeTruthy();
  });

  it("retains labeled records and successful write feedback when the post-write read fails", async () => {
    const screen = render(<GrowTasksScreen />);
    await screen.findByText("Inspect leaf spots");
    mockListPersonalTasks.mockRejectedValueOnce(new Error("offline"));
    fireEvent.press(screen.getAllByLabelText("Complete task")[0]);
    await screen.findByText("Couldn't load grow tasks.");
    expect(screen.getByText("Task completed.")).toBeTruthy();
    expect(screen.getByText("Inspect leaf spots")).toBeTruthy();
    expect(
      screen.getByText("Showing previously loaded tasks. Retry to check for changes.")
    ).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Retry grow tasks"));
    await waitFor(() =>
      expect(screen.queryByText("Couldn't load grow tasks.")).toBeNull()
    );
    expect(mockUpdatePersonalTask).toHaveBeenCalledTimes(1);
  });

  it("does not reuse a previous grow's pending or loaded records after navigation", async () => {
    let finish!: (rows: any[]) => void;
    mockListPersonalTasks.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      })
    );
    const screen = render(<GrowTasksScreen />);
    mockGrowId = "grow-task-2";
    mockListPersonalTasks.mockResolvedValueOnce([]);
    screen.rerender(<GrowTasksScreen />);
    await screen.findByText("No tasks yet.");
    await act(async () => finish([{ id: "old-task", title: "Wrong grow task" }]));
    expect(screen.queryByText("Wrong grow task")).toBeNull();
    expect(mockListPersonalTasks).toHaveBeenLastCalledWith({
      growId: "grow-task-2",
      throwOnError: true
    });
  });

  it("lets Free users retry without revealing paid task actions", async () => {
    mockCanUseTaskReminders = false;
    mockListPersonalTasks.mockRejectedValueOnce(new Error("offline"));
    const screen = render(<GrowTasksScreen />);
    fireEvent.press(await screen.findByLabelText("Retry grow tasks"));
    await screen.findByText("Inspect leaf spots");
    expect(screen.queryByLabelText("Complete task")).toBeNull();
    expect(screen.queryByLabelText("View grow task source")).toBeNull();
    expect(screen.queryByLabelText("Add task")).toBeNull();
  });

  it("Personal calendar day keeps the grow shortcut on the next local day", async () => {
    jest.useFakeTimers();
    try {
      const hour = new Date(2026, 11, 26).getTimezoneOffset() < 0 ? 0 : 23;
      jest.setSystemTime(new Date(2026, 11, 26, hour, 30));
      const ui = render(<GrowTasksScreen />);
      await waitFor(() => expect(ui.getByText("Tasks")).toBeTruthy());
      fireEvent.changeText(ui.getByLabelText("Task title"), "Grow tomorrow");
      fireEvent.press(ui.getByLabelText("Grow task quick date Tomorrow"));
      fireEvent.press(ui.getByLabelText("Add task"));
      await waitFor(() => expect(mockCreatePersonalTask).toHaveBeenCalledTimes(1));
      const sent = mockCreatePersonalTask.mock.calls[0][0];
      expect(sent.dueDate).toBe("2026-12-27");
      expect(sent.remindAt).toBeUndefined();
    } finally {
      jest.useRealTimers();
    }
  });
});
