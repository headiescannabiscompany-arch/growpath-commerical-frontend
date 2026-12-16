import React from "react";
jest.mock("@/auth/AuthContext", () => ({
  useAuth: () => ({ user: { id: "qa-user" }, token: "qa-session" })
}));
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";

import FacilityTasksRoute from "@/app/home/facility/(tabs)/tasks";

const mockCreateTask = jest.fn();
const mockGetFacilityTasks = jest.fn();
const mockListTeamMembers = jest.fn();
const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockClearError = jest.fn();
const mockHandleApiError = jest.fn();
const mockRouter = { push: mockPush, replace: mockReplace };
let mockFacilityRole = "MANAGER";
let mockCanWrite = true;
let mockScreenBoundaryProps: any = null;
let mockRouteParams: Record<string, string> = {};

function addDaysKey(days: number) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
}

jest.mock("expo-router", () => ({
  Link: ({ children, href }: any) => {
    const React = require("react");
    return React.cloneElement(children, { onPress: () => mockPush(href) });
  },
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockRouteParams
}));

jest.mock("@/api/tasks", () => ({
  createTask: (...args: any[]) => mockCreateTask(...args),
  getFacilityTasks: (...args: any[]) => mockGetFacilityTasks(...args)
}));

jest.mock("@/api/team", () => ({
  listTeamMembers: (...args: any[]) => mockListTeamMembers(...args)
}));

jest.mock("@/components/InlineError", () => ({
  InlineError: () => null
}));

jest.mock("@/components/ScreenBoundary", () => {
  const React = require("react");
  const { View } = require("react-native");
  return {
    ScreenBoundary: (props: any) => {
      mockScreenBoundaryProps = props;
      return React.createElement(View, null, props.children);
    }
  };
});

jest.mock("@/entitlements", () => ({
  useEntitlements: () => ({
    facilityRole: mockFacilityRole,
    can: () => mockCanWrite
  })
}));

jest.mock("@/hooks/useApiErrorHandler", () => ({
  useApiErrorHandler: () => ({
    error: null,
    clearError: mockClearError,
    handleApiError: mockHandleApiError
  })
}));

jest.mock("@/state/useFacility", () => ({
  useFacility: () => ({ selectedId: "facility-1" })
}));

jest.mock("@/features/facility/useFacilityRooms", () => ({
  useFacilityRooms: () => ({
    rooms: [
      { id: "clone-room", name: "Clone room" },
      { id: "flower-1", name: "Flower room" },
      { id: "flower-2", name: "Flower room 2" },
      { id: "mix-room", name: "Mix room" },
      { id: "media-room", name: "Media room" },
      { id: "training-room", name: "Training room" }
    ],
    loading: false,
    error: null
  })
}));

jest.mock("@/features/facility/useFacilityGrows", () => ({
  useFacilityGrows: () => ({ grows: [], loading: false, error: null })
}));

describe("FacilityTasksRoute", () => {
  it("returns a grow-scoped queue to its grow instead of unrelated tab history", async () => {
    mockRouteParams = { growId: "grow-1", name: "QA grow" };
    await render(<FacilityTasksRoute />);
    await waitFor(() => expect(mockScreenBoundaryProps).toBeTruthy());
    expect(mockScreenBoundaryProps.backFallbackHref).toBe("/home/facility/grows/grow-1");
    expect(mockScreenBoundaryProps.preferBackFallback).toBe(true);
  });

  beforeEach(() => {
    jest.resetAllMocks();
    mockFacilityRole = "MANAGER";
    mockCanWrite = true;
    mockScreenBoundaryProps = null;
    mockRouteParams = {};
    mockGetFacilityTasks.mockResolvedValue([
      {
        id: "task-1",
        title: "Scout Flower Room",
        dueDate: "2026-07-08",
        status: "OPEN",
        sourceType: "sensor_alert",
        sourceObjectId: "alert-1",
        roomId: "flower-1",
        requiresProof: true,
        requiresApproval: true,
        assignedToUserId: "user-1"
      },
      {
        id: "task-linked-batch",
        title: "Review production batch",
        dueDate: "2026-07-09",
        status: "OPEN",
        sourceType: "product_batch",
        linkedProductBatchId: "batch-linked-1",
        linkedRoomId: "mix-room"
      },
      {
        id: "task-linked-sensor-alert",
        title: "Inspect linked sensor alert",
        dueDate: "2026-07-10",
        status: "OPEN",
        sourceType: "sensor_alert",
        linkedSensorAlertId: "sensor-alert-linked-1",
        linkedRoomId: "flower-2"
      },
      {
        id: "task-linked-campaign",
        title: "Prepare facility outreach campaign",
        dueDate: "2026-07-11",
        status: "OPEN",
        sourceType: "feed_campaign",
        linkedFeedCampaignId: "campaign-linked-1"
      }
    ]);
    mockListTeamMembers.mockResolvedValue([
      { id: "member-1", userId: "user-1", name: "Alex Grower", role: "STAFF" }
    ]);
    mockCreateTask.mockResolvedValue({ id: "task-created" });
  });

  it("filters the facility queue by assignment, status, and source", async () => {
    const screen = await render(<FacilityTasksRoute />);

    await waitFor(() => expect(screen.getByText("Scout Flower Room")).toBeTruthy());

    await fireEvent.press(screen.getByLabelText("Facility task queue filter assigned"));
    expect(screen.getByText("Scout Flower Room")).toBeTruthy();
    expect(screen.queryByText("Review production batch")).toBeNull();

    await fireEvent.press(screen.getByLabelText("Facility task queue filter all"));
    await fireEvent.press(screen.getByLabelText("Facility task source filter product_batch"));
    expect(screen.getByText("Review production batch")).toBeTruthy();
    expect(screen.queryByText("Scout Flower Room")).toBeNull();

    await fireEvent.press(screen.getByLabelText("Facility task queue filter overdue"));
    expect(screen.getByText("Review production batch")).toBeTruthy();
  });

  it("keeps a Back control on the top-level Facility task queue", async () => {
    await render(<FacilityTasksRoute />);

    await waitFor(() => expect(mockGetFacilityTasks).toHaveBeenCalled());
    expect(mockScreenBoundaryProps).toMatchObject({
      showBack: true,
      backFallbackHref: "/home/facility/dashboard"
    });
  });

  it("owns a clear heading hierarchy and stays read-only for a Viewer", async () => {
    mockFacilityRole = "VIEWER";
    mockCanWrite = false;
    const screen = await render(<FacilityTasksRoute />);

    await waitFor(() => expect(screen.getByText("Scout Flower Room")).toBeTruthy());
    expect(
      screen.getByRole("header", { name: "Facility Tasks" }).props["aria-level"]
    ).toBe(1);
    expect(screen.getByRole("header", { name: "Task access" }).props["aria-level"]).toBe(
      2
    );
    expect(screen.getByRole("header", { name: "Task queue" }).props["aria-level"]).toBe(
      2
    );
    expect(screen.getByRole("header", { name: "Status" }).props["aria-level"]).toBe(3);
    expect(screen.getByRole("header", { name: "Source" }).props["aria-level"]).toBe(3);
    expect(
      screen.getByRole("header", { name: "Scout Flower Room" }).props["aria-level"]
    ).toBe(3);
    expect(screen.getByText("You do not have permission to create tasks.")).toBeTruthy();
    expect(screen.queryByLabelText("Toggle facility task creator")).toBeNull();
    expect(screen.queryByLabelText("Create facility task")).toBeNull();
  });

  it("gives a Viewer accurate guidance when the task queue is empty", async () => {
    mockFacilityRole = "VIEWER";
    mockCanWrite = false;
    mockGetFacilityTasks.mockResolvedValue([]);
    const screen = await render(<FacilityTasksRoute />);

    await waitFor(() => expect(screen.getByText("No tasks yet")).toBeTruthy());
    expect(screen.getByRole("header", { name: "No tasks yet" }).props["aria-level"]).toBe(
      3
    );
    expect(
      screen.getByText(
        "Tasks will appear here when an authorized team member creates one or a linked workflow generates one."
      )
    ).toBeTruthy();
    expect(screen.queryByText(/Create a task above/)).toBeNull();
  });

  it("exposes task choices, filters, toggles, loading, and submit state", async () => {
    let finishInitialRead!: () => void;
    mockGetFacilityTasks.mockResolvedValue([]).mockImplementationOnce(() => new Promise((resolve) => {
      finishInitialRead = () => resolve([]);
    }));
    const screen = await render(<FacilityTasksRoute />);

    expect(screen.getByLabelText("Loading facility tasks").props.accessibilityRole).toBe(
      "progressbar"
    );
    await act(async () => finishInitialRead());
    await waitFor(() => expect(screen.getByText("No tasks yet")).toBeTruthy());

    const creatorToggle = screen.getByLabelText("Toggle facility task creator");
    expect(creatorToggle.props.accessibilityState).toEqual({ expanded: false });
    await fireEvent.press(creatorToggle);
    expect(
      screen.getByLabelText("Toggle facility task creator").props.accessibilityState
    ).toEqual({ expanded: true });

    const roomChoice = screen.getByLabelText("Set facility task room Clone room");
    expect(roomChoice.props.accessibilityRole).toBe("radio");
    expect(roomChoice.props.accessibilityState).toEqual({ checked: false });
    await fireEvent.press(roomChoice);
    expect(
      screen.getByLabelText("Set facility task room Clone room").props.accessibilityState
    ).toEqual({ checked: true });

    const assigneeChoice = screen.getByLabelText("Assign facility task to Alex Grower");
    expect(assigneeChoice.props.accessibilityRole).toBe("radio");
    await fireEvent.press(assigneeChoice);
    expect(
      screen.getByLabelText("Assign facility task to Alex Grower").props
        .accessibilityState
    ).toEqual({ checked: true });

    const advancedToggle = screen.getByLabelText("Toggle advanced facility task linkage");
    expect(advancedToggle.props.accessibilityState).toEqual({ expanded: false });
    await fireEvent.press(advancedToggle);
    expect(
      screen.getByLabelText("Toggle advanced facility task linkage").props
        .accessibilityState
    ).toEqual({ expanded: true });

    const sourceChoice = screen.getByLabelText("Set facility task source sop");
    expect(sourceChoice.props.accessibilityRole).toBe("radio");
    await fireEvent.press(sourceChoice);
    expect(
      screen.getByLabelText("Set facility task source sop").props.accessibilityState
    ).toEqual({ checked: true });

    const proofToggle = screen.getByLabelText("Toggle proof required");
    expect(proofToggle.props.accessibilityRole).toBe("checkbox");
    expect(proofToggle.props.accessibilityState).toEqual({ checked: false });
    await fireEvent.press(proofToggle);
    expect(
      screen.getByLabelText("Toggle proof required").props.accessibilityState
    ).toEqual({ checked: true });

    const createButton = screen.getByLabelText("Create facility task");
    expect(createButton.props.accessibilityState).toEqual({ disabled: true });
    await fireEvent.changeText(screen.getByLabelText("Facility task title"), "Check room");
    expect(
      screen.getByLabelText("Create facility task").props.accessibilityState
    ).toEqual({ disabled: false });

    expect(
      screen.getByLabelText("Facility task queue filter all").props.accessibilityState
    ).toEqual({ checked: true });
    await fireEvent.press(screen.getByLabelText("Facility task queue filter assigned"));
    expect(
      screen.getByLabelText("Facility task queue filter assigned").props
        .accessibilityState
    ).toEqual({ checked: true });
    expect(
      screen.getByLabelText("Facility task source filter all").props.accessibilityState
    ).toEqual({ checked: true });
  });

  it("opens the selected task detail with a concrete web-safe route", async () => {
    const screen = await render(<FacilityTasksRoute />);

    await waitFor(() => expect(screen.getByText("Scout Flower Room")).toBeTruthy());
    await fireEvent.press(screen.getByLabelText("Open task Scout Flower Room"));

    expect(mockPush).toHaveBeenCalledWith({
      pathname: "/home/facility/tasks/[id]",
      params: { id: "task-1" }
    });
  });

  it("creates source-linked facility tasks with room, proof, and approval context", async () => {
    const screen = await render(<FacilityTasksRoute />);

    await waitFor(() => expect(screen.getByText("Scout Flower Room")).toBeTruthy());
    await fireEvent.press(screen.getByLabelText("Toggle facility task creator"));
    expect(screen.getAllByText(/Source: sensor alert/)).toHaveLength(2);
    expect(screen.queryByText(/alert-1/)).toBeNull();
    expect(screen.getByText(/Assignee: Alex Grower/)).toBeTruthy();
    expect(screen.queryByText(/user-1/)).toBeNull();
    expect(screen.getAllByText(/Room: Flower room/)).toHaveLength(2);
    expect(screen.getByText("Review production batch")).toBeTruthy();
    expect(screen.getByText(/Source: product batch/)).toBeTruthy();
    expect(screen.queryByText(/batch-linked-1/)).toBeNull();
    expect(screen.getByText(/Room: Mix room/)).toBeTruthy();
    expect(screen.getByText("Inspect linked sensor alert")).toBeTruthy();
    expect(screen.queryByText(/sensor-alert-linked-1/)).toBeNull();
    expect(screen.getByText(/Room: Flower room 2/)).toBeTruthy();
    expect(screen.getByText("Prepare facility outreach campaign")).toBeTruthy();
    expect(screen.getByText(/Source: feed campaign/)).toBeTruthy();
    expect(screen.queryByText(/campaign-linked-1/)).toBeNull();
    expect(screen.getAllByText(/Proof required/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Approval required/).length).toBeGreaterThan(0);

    await fireEvent.changeText(
      screen.getByLabelText("Facility task title"),
      "Sanitize clone trays"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Facility task notes"),
      "After clone pull."
    );
    await fireEvent.press(screen.getByLabelText("Facility task quick date In 7 days"));
    await fireEvent.press(
      screen.getByLabelText("Facility task reminder preset 24 hours before")
    );
    await fireEvent.press(screen.getByLabelText("Facility task recurrence preset weekly"));
    await fireEvent.press(screen.getByLabelText("Assign facility task to Alex Grower"));
    await fireEvent.press(screen.getByLabelText("Set facility task room Clone room"));
    await fireEvent.press(screen.getByLabelText("Toggle advanced facility task linkage"));
    await fireEvent.press(screen.getByLabelText("Set facility task source sop"));
    await fireEvent.changeText(screen.getByLabelText("Facility task source object"), "sop-7");
    await fireEvent.press(screen.getByLabelText("Toggle proof required"));
    await fireEvent.press(screen.getByLabelText("Toggle approval required"));
    await fireEvent.press(screen.getByLabelText("Create facility task"));

    await waitFor(() =>
      expect(mockCreateTask).toHaveBeenCalledWith("facility-1", {
        title: "Sanitize clone trays",
        notes: "After clone pull.",
        dueDate: addDaysKey(7),
        assignedTo: "user-1",
        assignedToUserId: "user-1",
        sourceType: "sop",
        sourceObjectId: "sop-7",
        roomId: "clone-room",
        growId: undefined,
        allDay: true,
        calendarType: "sop_facility_task",
        sourceStage: "sop_work",
        linkedSopId: "sop-7",
        linkedRoomId: "clone-room",
        reminderPlan: { label: "24 hours before", channels: ["in_app"] },
        recurrence: { rule: "weekly" },
        requiresProof: true,
        requiresApproval: true,
        scope: "facility"
      })
    );
  });

  it("keeps a created facility task visible when the immediate list response is stale", async () => {
    mockGetFacilityTasks.mockResolvedValue([]);
    mockCreateTask.mockResolvedValueOnce({
      id: "task-created",
      title: "Verify room persistence",
      status: "OPEN"
    });
    const screen = await render(<FacilityTasksRoute />);

    await waitFor(() => expect(mockGetFacilityTasks).toHaveBeenCalledTimes(1));
    await fireEvent.press(screen.getByLabelText("Toggle facility task creator"));
    await fireEvent.changeText(
      screen.getByLabelText("Facility task title"),
      "Verify room persistence"
    );
    await fireEvent.press(screen.getByLabelText("Create facility task"));

    await waitFor(() => expect(mockGetFacilityTasks).toHaveBeenCalledTimes(2));
    expect(screen.getByText("Verify room persistence")).toBeTruthy();
  });

  it("creates facility tasks linked to feed campaigns", async () => {
    const screen = await render(<FacilityTasksRoute />);

    await waitFor(() => expect(screen.getByText("Scout Flower Room")).toBeTruthy());
    await fireEvent.press(screen.getByLabelText("Toggle facility task creator"));

    await fireEvent.changeText(
      screen.getByLabelText("Facility task title"),
      "Publish facility outreach"
    );
    await fireEvent.press(screen.getByLabelText("Set facility task room Media room"));
    await fireEvent.press(screen.getByLabelText("Toggle advanced facility task linkage"));
    await fireEvent.press(screen.getByLabelText("Set facility task source feed_campaign"));
    await fireEvent.changeText(
      screen.getByLabelText("Facility task source object"),
      "campaign-7"
    );
    await fireEvent.press(screen.getByLabelText("Create facility task"));

    await waitFor(() =>
      expect(mockCreateTask).toHaveBeenCalledWith(
        "facility-1",
        expect.objectContaining({
          title: "Publish facility outreach",
          sourceType: "feed_campaign",
          sourceObjectId: "campaign-7",
          allDay: true,
          calendarType: "feed_campaign_facility_task",
          sourceStage: "facility_outreach_review",
          linkedFeedCampaignId: "campaign-7",
          linkedRoomId: "media-room",
          scope: "facility"
        })
      )
    );
  });

  it("creates facility tasks linked to course assignments", async () => {
    const screen = await render(<FacilityTasksRoute />);

    await waitFor(() => expect(screen.getByText("Scout Flower Room")).toBeTruthy());
    await fireEvent.press(screen.getByLabelText("Toggle facility task creator"));

    await fireEvent.changeText(
      screen.getByLabelText("Facility task title"),
      "Review SOP assignment"
    );
    await fireEvent.press(screen.getByLabelText("Set facility task room Training room"));
    await fireEvent.press(screen.getByLabelText("Toggle advanced facility task linkage"));
    await fireEvent.press(screen.getByLabelText("Set facility task source course_assignment"));
    await fireEvent.changeText(
      screen.getByLabelText("Facility task source object"),
      "assignment-7"
    );
    await fireEvent.press(screen.getByLabelText("Create facility task"));

    await waitFor(() =>
      expect(mockCreateTask).toHaveBeenCalledWith(
        "facility-1",
        expect.objectContaining({
          title: "Review SOP assignment",
          sourceType: "course_assignment",
          sourceObjectId: "assignment-7",
          allDay: true,
          calendarType: "course_assignment_facility_task",
          sourceStage: "training_assignment_review",
          linkedCourseAssignmentId: "assignment-7",
          linkedRoomId: "training-room",
          scope: "facility"
        })
      )
    );
  });
});
