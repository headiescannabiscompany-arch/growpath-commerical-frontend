import React from "react";
import { findEventHandler } from "@testing-library/react-native/dist/events/propagation";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";

import HomeScheduleRoute from "@/app/home/schedule";

const mockApiRequest = jest.fn();
let mockScheduleParams: { from?: string | string[] } = {};
let mockFacilityEvents: any;
const mockRefreshFacilityEvents = jest.fn();
jest.mock("@/hooks/useFacilityCourseLiveEvents", () => ({
  useFacilityCourseLiveEvents: () => mockFacilityEvents
}));

jest.mock("@/api/apiRequest", () => ({
  apiRequest: (...args: any[]) => mockApiRequest(...args)
}));

jest.mock("expo-router", () => {
  const React = require("react");
  return {
    useLocalSearchParams: () => mockScheduleParams,
    Link: ({ children, href }: any) =>
      React.isValidElement(children)
        ? React.cloneElement(children, { testID: `link-${href}` })
        : React.createElement(React.Fragment, null, children)
  };
});

jest.mock("@/components/nav/BackButton", () => {
  const React = require("react");
  const { Text } = require("react-native");
  return ({ fallbackHref, preferFallback }: any) =>
    React.createElement(
      Text,
      { testID: "schedule-back", fallbackHref, preferFallback },
      `Shared Back ${fallbackHref}`
    );
});

describe("HomeScheduleRoute", () => {
  beforeEach(() => {
    jest.resetAllMocks();
    mockScheduleParams = {};
    mockFacilityEvents = {
      liveEvents: [],
      loading: false,
      error: "",
      refresh: mockRefreshFacilityEvents
    };
    mockApiRequest.mockImplementation((path: string) => {
      if (path === "/api/tasks") {
        return Promise.resolve({
          tasks: [
            {
              id: "task-1",
              title: "Connect Stripe price",
              dueAt: "2020-01-01T10:00:00Z",
              status: "open",
              priority: "high",
              workspaceType: "commercial",
              sourceType: "product",
              sourceId: "product-1",
              reminderPlan: { label: "24 hours before" },
              recurrence: { rule: "weekly" }
            },
            {
              id: "task-2",
              title: "Review personal grow task",
              dueAt: "2099-07-16T10:00:00Z",
              status: "open",
              priority: "normal"
            },
            {
              id: "task-3",
              title: "Check saved recipe release curve",
              dueAt: "2099-07-16T11:00:00Z",
              status: "open",
              workspaceType: "personal",
              sourceType: "recipe",
              sourceId: "recipe-1"
            },
            {
              id: "task-4",
              title: "Review product trial evidence",
              dueAt: "2099-07-16T12:00:00Z",
              status: "open",
              workspaceType: "commercial",
              sourceType: "product_trial",
              sourceId: "trial-1"
            },
            {
              id: "task-5",
              title: "Fulfill storefront order",
              dueAt: "2099-07-16T13:00:00Z",
              status: "open",
              workspaceType: "commercial",
              sourceType: "order",
              sourceId: "order-1"
            },
            {
              id: "task-6",
              title: "Inspect sensor alert",
              dueAt: "2099-07-16T14:00:00Z",
              status: "open",
              workspaceType: "facility",
              sourceType: "sensor_alert",
              sourceId: "sensor-alert-1"
            },
            {
              id: "task-7",
              title: "Review linked product batch",
              dueAt: "2099-07-16T15:00:00Z",
              status: "open",
              workspaceType: "personal",
              sourceType: "product_batch",
              linkedProductBatchId: "batch-linked-1"
            },
            {
              id: "task-8",
              title: "Investigate linked sensor alert",
              dueAt: "2099-07-16T16:00:00Z",
              status: "open",
              workspaceType: "facility",
              linkedSensorAlertId: "sensor-alert-linked-1"
            },
            {
              id: "task-9",
              title: "Launch linked campaign follow-up",
              dueAt: "2099-07-16T17:00:00Z",
              status: "open",
              workspaceType: "commercial",
              linkedFeedCampaignId: "campaign-linked-1"
            },
            {
              id: "task-10",
              title: "Review linked trial evidence",
              dueAt: "2099-07-16T18:00:00Z",
              status: "open",
              workspaceType: "commercial",
              linkedTrialId: "trial-linked-1"
            },
            {
              id: "task-11",
              title: "Complete linked course assignment",
              dueAt: "2099-07-16T19:00:00Z",
              status: "open",
              workspaceType: "personal",
              linkedCourseId: "course-assignment-parent",
              linkedCourseAssignmentId: "assignment-linked-1"
            },
            {
              id: "task-12",
              title: "Review public storefront launch",
              dueAt: "2099-07-16T20:00:00Z",
              status: "open",
              workspaceType: "personal",
              linkedStorefrontSlug: "living-soil-labs"
            },
            {
              id: "task-13",
              title: "Flip to flower",
              dueAt: "2099-07-16T21:00:00Z",
              status: "open",
              priority: "high",
              workspaceType: "personal",
              growId: "grow-1",
              linkedGrowId: "grow-1",
              sourceType: "tool_run",
              sourceObjectId: "toolrun-calendar-1",
              linkedToolRunId: "toolrun-calendar-1",
              allDay: true,
              calendarType: "grow_milestone",
              sourceStage: "transition",
              reminderPlan: { label: "24 hours before", channels: ["in_app"] }
            },
            {
              id: "task-14",
              title: "Follow up on notification",
              dueAt: "2099-07-16T22:00:00Z",
              status: "open",
              workspaceType: "commercial",
              linkedNotificationId: "notification-1",
              calendarType: "live_notification_followup",
              sourceStage: "live_notification_followup"
            },
            {
              id: "task-15",
              title: "Living soil batch ready",
              dueAt: "2099-07-24T09:00:00Z",
              status: "open",
              workspaceType: "personal",
              sourceType: "recipe",
              linkedRecipeId: "recipe-ready-1",
              calendarType: "soil_recipe_timeline",
              sourceStage: "soil_ready"
            },
            {
              id: "task-16",
              title: "Complete sanitation SOP",
              dueAt: "2099-07-25T09:00:00Z",
              status: "open",
              workspaceType: "facility",
              sourceType: "sop",
              linkedSopId: "sop-1",
              linkedRoomId: "room-1",
              calendarType: "sop_facility_task"
            }
          ]
        });
      }
      if (path === "/api/commercial/lives") {
        return Promise.resolve({
          lives: [
            {
              id: "live-1",
              title: "Live Soil Demo",
              scheduledStart: "2099-07-17T20:00:00Z",
              scheduledEnd: "2099-07-17T21:00:00Z",
              reminderPreference: "1 hour before",
              recurrenceRule: "monthly",
              status: "scheduled"
            },
            {
              id: "live-public-1",
              title: "Public Harvest Q&A",
              scheduledStart: "2099-07-21T20:00:00Z",
              scheduledEnd: "2099-07-21T21:00:00Z",
              status: "scheduled",
              workspaceType: "personal"
            }
          ]
        });
      }
      if (path === "/api/commercial/courses") {
        return Promise.resolve({
          courses: [
            {
              id: "course-1",
              title: "Living Soil Basics",
              publishedAt: "2099-07-18T12:00:00Z",
              status: "published"
            },
            {
              id: "course-personal-1",
              title: "Personal IPM Lesson",
              publishedAt: "2099-07-22T12:00:00Z",
              status: "published",
              workspaceType: "personal",
              storefrontSlug: "living-soil-labs"
            }
          ]
        });
      }
      if (path === "/api/commercial/feed") {
        return Promise.resolve({
          items: [
            {
              id: "campaign-1",
              title: "Veg Mix Launch",
              startsAt: "2099-07-19T12:00:00Z",
              endsAt: "2099-07-26T12:00:00Z",
              reminderPreference: "24 hours before",
              recurrenceRule: "weekly",
              status: "scheduled",
              workspaceType: "commercial"
            },
            {
              id: "facility-campaign-1",
              title: "Facility IPM Training",
              startsAt: "2099-07-20T12:00:00Z",
              endsAt: "2099-07-20T13:00:00Z",
              status: "scheduled",
              workspaceType: "facility"
            }
          ]
        });
      }
      if (path === "/api/commercial/campaigns") {
        return Promise.resolve({
          campaigns: [
            {
              id: "launch-1",
              name: "Bloom Mix Product Launch",
              launchDate: "2099-07-23",
              reminderPreference: "24 hours before",
              recurrenceRule: "weekly",
              linkedProductId: "product-bloom-1",
              status: "scheduled"
            }
          ]
        });
      }
      return Promise.resolve({});
    });
  });

  it.each([{ from: "personal-more" }, { from: ["personal-more", "/admin"] }])(
    "returns an explicit Personal More visit to its existing menu for %j",
    async ({ from }) => {
      mockScheduleParams = { from };
      const screen = await render(<HomeScheduleRoute />);

      await waitFor(() => expect(screen.getByText("Connect Stripe price")).toBeTruthy());
      expect(screen.getByTestId("schedule-back")).toHaveProp(
        "fallbackHref",
        "/home/personal/more"
      );
      expect(screen.getByTestId("schedule-back")).toHaveProp("preferFallback", true);
      expect(screen.getByLabelText("Schedule workspace filter all")).toBeTruthy();
    }
  );

  it.each([{ from: "facility-more" }, { from: ["facility-more", "/admin"] }])(
    "returns an explicit Facility More visit to its existing menu for %j",
    async ({ from }) => {
      mockScheduleParams = { from };
      const screen = await render(<HomeScheduleRoute />);

      await waitFor(() => expect(screen.getByText("Connect Stripe price")).toBeTruthy());
      expect(screen.getByTestId("schedule-back")).toHaveProp(
        "fallbackHref",
        "/home/facility/more"
      );
      expect(screen.getByTestId("schedule-back")).toHaveProp("preferFallback", true);
      // The entry marker is navigation only, not a workspace filter or authority.
      expect(screen.getByText("Review personal grow task")).toBeTruthy();
      expect(screen.getByText("Inspect sensor alert")).toBeTruthy();
    }
  );

  it.each([
    { from: undefined },
    { from: "" },
    { from: [] },
    { from: "/admin" },
    { from: "https://example.com" },
    { from: ["/admin", "personal-more"] },
    { from: ["/admin", "facility-more"] },
    { from: "facility-more/../../admin" }
  ])("preserves ordinary Schedule history and fallback for %j", async ({ from }) => {
    mockScheduleParams = { from };
    const screen = await render(<HomeScheduleRoute />);

    await waitFor(() => expect(screen.getByText("Connect Stripe price")).toBeTruthy());
    expect(screen.getByTestId("schedule-back")).toHaveProp(
      "fallbackHref",
      "/account/workspace"
    );
    expect(screen.getByTestId("schedule-back")).toHaveProp("preferFallback", false);
  });

  it.each([
    ["2027-01-31", "next", "2027-02-28"],
    ["2028-03-31", "previous", "2028-02-29"],
    ["2028-05-31", "previous", "2028-04-30"],
    ["2027-12-31", "next", "2028-01-31"]
  ])("moves the Schedule month from %s to the %s period at %s", async (from, direction, to) => {
    mockApiRequest.mockImplementation(async (path: string) =>
      path === "/api/tasks"
        ? {
            tasks: [
              { id: "a", title: "First month", dueAt: from },
              { id: "b", title: "Target month", dueAt: to }
            ]
          }
        : { items: [] }
    );
    const screen = await render(<HomeScheduleRoute />);
    await waitFor(() => expect(screen.getByText("Target month")).toBeTruthy());
    const [year, month] = from.split("-").map(Number);
    await fireEvent.press(screen.getByLabelText("Schedule view month"));
    await fireEvent.press(screen.getByLabelText("Schedule anchor date"));
    await fireEvent(screen.getByLabelText("Schedule anchor date year"), "valueChange", year, 0);
    await fireEvent(screen.getByLabelText("Schedule anchor date month"), "valueChange", month, month - 1);
    await fireEvent.press(screen.getByLabelText(`Schedule anchor date day ${from}`));
    await fireEvent.press(screen.getByLabelText("Schedule anchor date use selected date"));
    expect(screen.getByText("First month")).toBeTruthy();
    expect(screen.queryByText("Target month")).toBeNull();
    await fireEvent.press(screen.getByLabelText(`Schedule ${direction} period`));
    expect(screen.getByText("Target month")).toBeTruthy();
    expect(screen.queryByText("First month")).toBeNull();
    await fireEvent.press(screen.getByLabelText("Schedule view day"));
    expect(screen.getByText("Target month")).toBeTruthy();
  });

  it("filters the Schedule by the date printed on the card across UTC midnight", async () => {
    mockApiRequest.mockImplementation(async (path: string) =>
      path === "/api/tasks"
        ? {
            tasks: [
              { id: "a", title: "Evening", dueAt: "2028-01-31T23:45:00-05:00" },
              { id: "b", title: "Morning", dueAt: "2028-02-01T01:00:00+09:00" },
              { id: "c", title: "Calendar date", dueAt: "2028-01-31", allDay: true }
            ]
          }
        : { items: [] }
    );
    const screen = await render(<HomeScheduleRoute />);
    await waitFor(() => expect(screen.getByText("Evening")).toBeTruthy());
    await fireEvent.press(screen.getByLabelText("Schedule view day"));
    await fireEvent.press(screen.getByLabelText("Schedule anchor date"));
    await fireEvent(screen.getByLabelText("Schedule anchor date year"), "valueChange", 2028, 0);
    await fireEvent(screen.getByLabelText("Schedule anchor date month"), "valueChange", 1, 0);
    await fireEvent.press(screen.getByLabelText("Schedule anchor date day 2028-01-31"));
    await fireEvent.press(screen.getByLabelText("Schedule anchor date use selected date"));
    expect(screen.getByText("Evening")).toBeTruthy();
    expect(screen.getByText("Calendar date")).toBeTruthy();
    expect(screen.queryByText("Morning")).toBeNull();
    await fireEvent.press(screen.getByLabelText("Schedule next period"));
    expect(screen.queryByText("Evening")).toBeNull();
    expect(screen.queryByText("Calendar date")).toBeNull();
    expect(screen.getByText("Morning")).toBeTruthy();
  });

  it("jumps to the device calendar day on Schedule late in the evening", async () => {
    jest.useFakeTimers();
    try {
      jest.setSystemTime(new Date(2028, 0, 31, 23, 55));
      mockApiRequest.mockImplementation(async (path: string) =>
        path === "/api/tasks"
          ? {
              tasks: [
                { id: "a", title: "Tonight", dueAt: "2028-01-31" },
                { id: "b", title: "Tomorrow", dueAt: "2028-02-01" }
              ]
            }
          : { items: [] }
      );
      const screen = await render(<HomeScheduleRoute />);
      await waitFor(() => expect(screen.getByText("Tonight")).toBeTruthy());
      await fireEvent.press(screen.getByLabelText("Schedule view day"));
      await fireEvent.press(screen.getByLabelText("Schedule next period"));
      await fireEvent.press(screen.getByLabelText("Schedule jump to today"));
      expect(screen.getByText("Tonight")).toBeTruthy();
      expect(screen.queryByText("Tomorrow")).toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });

  it("prevents a delayed schedule read from replacing a newer task after rapid refresh", async () => {
    let finish!: (result: unknown) => void;
    const slow = new Promise((resolve) => { finish = resolve; });
    const snapshot = (title: string) => ({
      tasks: [{ id: "watering", title, status: "open", dueAt: "2027-02-28" }]
    });
    let reads = 0;
    mockApiRequest.mockImplementation(async (path: string) => {
      if (path !== "/api/tasks") return {};
      reads += 1;
      if (reads === 1) return snapshot("Initial task");
      return reads === 2 ? slow : snapshot("Updated task");
    });
    const screen = await render(<HomeScheduleRoute />);
    await waitFor(() => expect(screen.getByText("Initial task")).toBeTruthy());
    const refresh = screen.getByRole("button", { name: "Refresh" });
    // Capture the same enabled Pressable twice before React can paint its disabled state.
    const { handler } = findEventHandler(refresh, "press", { bubbles: true });
    if (!handler) throw new Error("Missing Schedule refresh action");
    await act(async () => {
      handler();
      handler();
    });
    const overlapping = screen.queryByText("Updated task") ? "Updated task" : null;
    await act(async () => { finish(snapshot("Earlier task")); });
    const visibleAfter = screen.queryByText("Updated task") ? "Updated task" : "Earlier task";
    expect({ overlapping, reads, visibleAfter }).toEqual({
      overlapping: null, reads: 2, visibleAfter: "Earlier task"
    });
    expect(reads).toBe(2);
    expect(mockRefreshFacilityEvents).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Earlier task")).toBeTruthy();
    await act(async () => {
      await fireEvent.press(screen.getByRole("button", { name: "Refresh" }));
    });
    expect(reads).toBe(3);
    expect(screen.getByText("Updated task")).toBeTruthy();
    expect(screen.queryByText("Earlier task")).toBeNull();
    expect(mockRefreshFacilityEvents).toHaveBeenCalledTimes(2);
  });

  it("locks Schedule Refresh during the opening read and unlocks after a failure", async () => {
    let fail!: (reason: Error) => void;
    const initial = new Promise((_, reject) => { fail = reject; });
    let reads = 0;
    mockApiRequest.mockImplementation(async (path: string) => {
      if (path === "/api/tasks") {
        reads += 1;
        if (reads === 1) return initial;
        return { tasks: [{ id: "recovery", title: "Recovered task", dueAt: "2027-01-31" }] };
      }
      if (path === "/api/personal/tasks") throw new Error("fallback unavailable");
      return {};
    });
    const screen = await render(<HomeScheduleRoute />);
    const button = () => screen.getByRole("button", { name: "Refresh" });
    expect(button()).toBeDisabled();
    expect(button().props.accessibilityState.busy).toBe(true);
    await fireEvent.press(button());
    expect(reads).toBe(1);
    expect(mockRefreshFacilityEvents).not.toHaveBeenCalled();
    await act(async () => { fail(new Error("No connection")); });
    expect(button()).toBeEnabled();
    expect(button().props.accessibilityState.busy).toBe(false);
    await act(async () => { await fireEvent.press(button()); });
    expect(screen.getByText("Recovered task")).toBeTruthy();
    expect(reads).toBe(2);
    expect(mockRefreshFacilityEvents).toHaveBeenCalledTimes(1);
  });

  it("waits for Facility sessions before enabling another Schedule refresh", async () => {
    mockFacilityEvents.loading = true;
    const screen = await render(<HomeScheduleRoute />);
    const button = () => screen.getByRole("button", { name: "Refresh" });
    const before = mockApiRequest.mock.calls.length;
    expect(before).toBeGreaterThan(0);
    expect(button()).toBeDisabled();
    await fireEvent.press(button());
    expect(mockApiRequest).toHaveBeenCalledTimes(before);
    expect(mockRefreshFacilityEvents).not.toHaveBeenCalled();
    mockFacilityEvents = { ...mockFacilityEvents, loading: false };
    await screen.rerender(<HomeScheduleRoute />);
    expect(screen.getByText("Connect Stripe price")).toBeTruthy();
    expect(button()).toBeEnabled();
  });

  it("aggregates tasks, lives, course releases, and feed campaigns", async () => {
    const screen = await render(<HomeScheduleRoute />);

    expect(screen.getByText("Shared Back /account/workspace")).toBeTruthy();
    await waitFor(() => expect(screen.getByText("Schedule / Agenda")).toBeTruthy());
    expect(screen.getByRole("header", { name: "Schedule / Agenda" })).toBeTruthy();
    ["Overdue", "Today", "Upcoming", "Completed"].forEach((name) => {
      expect(screen.getByRole("header", { name })).toHaveProp("aria-level", 2);
    });
    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith("/api/tasks", {
        method: "GET"
      })
    );
    expect(screen.getByText("Connect Stripe price")).toBeTruthy();
    expect(screen.getByText("Review personal grow task")).toBeTruthy();
    expect(screen.getByText("Check saved recipe release curve")).toBeTruthy();
    expect(screen.getByText("Review product trial evidence")).toBeTruthy();
    expect(screen.getByText("Fulfill storefront order")).toBeTruthy();
    expect(screen.getByText("Inspect sensor alert")).toBeTruthy();
    expect(screen.getByText("Review linked product batch")).toBeTruthy();
    expect(screen.getByText("Investigate linked sensor alert")).toBeTruthy();
    expect(screen.getByText("Launch linked campaign follow-up")).toBeTruthy();
    expect(screen.getByText("Review linked trial evidence")).toBeTruthy();
    expect(screen.getByText("Complete linked course assignment")).toBeTruthy();
    expect(screen.getByText("Review public storefront launch")).toBeTruthy();
    expect(screen.getByText("Flip to flower")).toBeTruthy();
    expect(screen.getByText("Follow up on notification")).toBeTruthy();
    expect(screen.getByText("Living soil batch ready")).toBeTruthy();
    expect(screen.getByText("Complete sanitation SOP")).toBeTruthy();
    expect(screen.getByText("Live Soil Demo")).toBeTruthy();
    expect(screen.getByText("Public Harvest Q&A")).toBeTruthy();
    expect(screen.getByText("Living Soil Basics")).toBeTruthy();
    expect(screen.getByText("Personal IPM Lesson")).toBeTruthy();
    expect(screen.getByText("Veg Mix Launch")).toBeTruthy();
    expect(screen.getByText("Facility IPM Training")).toBeTruthy();
    expect(screen.getByText("Bloom Mix Product Launch")).toBeTruthy();
    expect(screen.getByText("product launch")).toBeTruthy();
    expect(screen.getAllByText("feed campaign").length).toBeGreaterThan(0);
    expect(screen.getByText(/Ends 2099-07-17T21:00/)).toBeTruthy();
    expect(screen.getByText(/Ends 2099-07-26T12:00/)).toBeTruthy();
    expect(screen.getByText(/Reminder 1 hour before/)).toBeTruthy();
    expect(screen.getAllByText(/Reminder 24 hours before/).length).toBeGreaterThan(0);
    expect(screen.getByText(/All day/)).toBeTruthy();
    expect(screen.getByText(/Calendar grow milestone/)).toBeTruthy();
    expect(screen.getByText(/Stage transition/)).toBeTruthy();
    expect(screen.getByText(/Repeats monthly/)).toBeTruthy();
    expect(screen.getAllByText(/Repeats weekly/).length).toBeGreaterThan(0);
    expect(screen.getAllByText("Open Source").length).toBeGreaterThan(0);
    expect(screen.getByTestId("link-/home/commercial/products/product-1")).toBeTruthy();
    expect(
      screen.getByTestId("link-/home/personal/tools/saved-runs?toolRunId=recipe-1")
    ).toBeTruthy();
    expect(
      screen.getByTestId("link-/home/commercial/evidence-runs/trial-1")
    ).toBeTruthy();
    expect(
      screen.getByTestId("link-/home/commercial/orders?orderId=order-1")
    ).toBeTruthy();
    expect(screen.getByTestId("link-/home/alerts?alertId=sensor-alert-1")).toBeTruthy();
    expect(screen.getByTestId("link-/store?q=batch-linked-1")).toBeTruthy();
    expect(
      screen.getByTestId("link-/home/alerts?alertId=sensor-alert-linked-1")
    ).toBeTruthy();
    expect(
      screen.getByTestId("link-/home/commercial/feed?campaignId=campaign-linked-1")
    ).toBeTruthy();
    expect(
      screen.getByTestId("link-/home/commercial/evidence-runs/trial-linked-1")
    ).toBeTruthy();
    expect(
      screen.getByTestId(
        "link-/home/personal/courses?courseId=course-assignment-parent&assignmentId=assignment-linked-1"
      )
    ).toBeTruthy();
    expect(screen.getByTestId("link-/store/living-soil-labs")).toBeTruthy();
    expect(
      screen.getByTestId(
        "link-/home/personal/tools/saved-runs?toolRunId=toolrun-calendar-1"
      )
    ).toBeTruthy();
    expect(screen.getByTestId("link-/home/commercial/lives?liveId=live-1")).toBeTruthy();
    expect(screen.getByTestId("link-/live-session?sessionId=live-public-1")).toBeTruthy();
    expect(screen.getByTestId("link-/home/commercial/courses/course-1")).toBeTruthy();
    expect(
      screen.getByTestId("link-/store/living-soil-labs/courses/course-personal-1")
    ).toBeTruthy();
    expect(screen.getByTestId("link-/home/personal/tasks")).toBeTruthy();
    expect(
      screen.getByTestId("link-/home/commercial/feed?campaignId=campaign-1")
    ).toBeTruthy();
    expect(
      screen.getByTestId("link-/home/facility/feed?campaignId=facility-campaign-1")
    ).toBeTruthy();
    expect(
      screen.getByTestId("link-/home/commercial/marketing?campaignId=launch-1")
    ).toBeTruthy();

    await fireEvent.press(screen.getByLabelText("Schedule workspace filter commercial"));
    expect(screen.getByText("Connect Stripe price")).toBeTruthy();
    expect(screen.getByText("Live Soil Demo")).toBeTruthy();
    expect(screen.getByText("Veg Mix Launch")).toBeTruthy();
    expect(screen.queryByText("Personal IPM Lesson")).toBeNull();
    expect(screen.queryByText("Facility IPM Training")).toBeNull();

    await fireEvent.press(screen.getByLabelText("Schedule workspace filter all"));
    await fireEvent.press(screen.getByLabelText("Schedule source filter feed_campaign"));
    expect(screen.getByText("Launch linked campaign follow-up")).toBeTruthy();
    expect(screen.getByText("Veg Mix Launch")).toBeTruthy();
    expect(screen.getByText("Facility IPM Training")).toBeTruthy();
    expect(screen.queryByText("Live Soil Demo")).toBeNull();
    expect(screen.queryByText("Connect Stripe price")).toBeNull();

    await fireEvent.press(screen.getByLabelText("Schedule source filter storefront"));
    expect(screen.getByText("Review public storefront launch")).toBeTruthy();
    expect(screen.queryByText("Veg Mix Launch")).toBeNull();

    await fireEvent.press(screen.getByLabelText("Schedule source filter notification"));
    expect(screen.getByText("Follow up on notification")).toBeTruthy();
    expect(screen.queryByText("Review public storefront launch")).toBeNull();

    await fireEvent.press(screen.getByLabelText("Schedule source filter product"));
    expect(screen.getByText("Connect Stripe price")).toBeTruthy();
    expect(screen.getByText("Review linked product batch")).toBeTruthy();
    expect(screen.getByText("Review linked trial evidence")).toBeTruthy();
    expect(screen.queryByText("Follow up on notification")).toBeNull();

    await fireEvent.press(screen.getByLabelText("Schedule source filter facility"));
    expect(screen.getByText("Facility IPM Training")).toBeTruthy();
    expect(screen.getByText("Investigate linked sensor alert")).toBeTruthy();
    expect(screen.queryByText("Review public storefront launch")).toBeNull();

    await fireEvent.press(screen.getByLabelText("Schedule source filter all"));
    await fireEvent.press(screen.getByLabelText("Schedule view day"));
    await fireEvent.press(screen.getByLabelText("Schedule anchor date"));
    await fireEvent(screen.getByLabelText("Schedule anchor date year"), "valueChange", 2099, 0);
    await fireEvent(screen.getByLabelText("Schedule anchor date month"), "valueChange", 7, 6);
    await fireEvent.press(screen.getByLabelText("Schedule anchor date day 2099-07-16"));
    await fireEvent.press(screen.getByLabelText("Schedule anchor date use selected date"));
    expect(screen.getByText("Flip to flower")).toBeTruthy();
    expect(screen.queryByText("Live Soil Demo")).toBeNull();

    await fireEvent.press(screen.getByLabelText("Schedule view week"));
    expect(screen.getByText("Live Soil Demo")).toBeTruthy();
    expect(screen.getByText("Living Soil Basics")).toBeTruthy();
    expect(screen.queryByText("Bloom Mix Product Launch")).toBeNull();

    await fireEvent.press(screen.getByLabelText("Schedule view month"));
    expect(screen.getByText("Bloom Mix Product Launch")).toBeTruthy();

    await fireEvent.press(screen.getByLabelText("Schedule previous period"));
    expect(screen.queryByText("Bloom Mix Product Launch")).toBeNull();
    await fireEvent.press(screen.getByLabelText("Schedule next period"));
    expect(screen.getByText("Bloom Mix Product Launch")).toBeTruthy();
  });

  it("keeps distinct Facility sessions and the event when an RSVP is canceled", async () => {
    const event = {
      facilityId: "facility-1",
      workspaceType: "facility",
      courseId: "course-qa",
      sessionId: "session-1",
      title: "Facility course first session",
      scheduledStart: "2099-07-17T20:00:00Z",
      rsvped: true
    };
    mockFacilityEvents.liveEvents = [
      event,
      {
        ...event,
        sessionId: "session-2",
        title: "Facility course second session",
        rsvped: false
      }
    ];
    const screen = await render(<HomeScheduleRoute />);
    await waitFor(() => expect(screen.getByText(event.title)).toBeTruthy());
    expect(screen.getByText("Facility course second session")).toBeTruthy();
    expect(screen.getByText(/Going · RSVP confirmed/)).toBeTruthy();
    expect(
      screen.getAllByTestId("link-/home/facility/courses?courseId=course-qa")
    ).toHaveLength(2);
    await fireEvent.press(screen.getByLabelText("Schedule workspace filter personal"));
    expect(screen.queryByText(event.title)).toBeNull();
    await fireEvent.press(screen.getByLabelText("Schedule workspace filter facility"));
    expect(screen.getByText(event.title)).toBeTruthy();
    mockFacilityEvents = {
      ...mockFacilityEvents,
      liveEvents: [{ ...event, rsvped: false }]
    };
    await screen.rerender(<HomeScheduleRoute />);
    expect(screen.getByText(event.title)).toBeTruthy();
    expect(screen.queryByText(/Going · RSVP confirmed/)).toBeNull();
    expect(screen.getByText(/Course event · RSVP available/)).toBeTruthy();
    await act(async () => {
      await fireEvent.press(screen.getByText("Refresh"));
    });
    expect(mockRefreshFacilityEvents).toHaveBeenCalledTimes(1);
  });

  it("shows Facility verification failure without losing other schedule sources", async () => {
    mockFacilityEvents.error =
      "Facility course events could not be verified. Refresh to retry.";
    const screen = await render(<HomeScheduleRoute />);
    await waitFor(() => expect(screen.getByText("Connect Stripe price")).toBeTruthy());
    expect(screen.getByText(mockFacilityEvents.error)).toBeTruthy();
  });

  it("falls back to personal tasks when the global task feed is unavailable", async () => {
    mockApiRequest.mockImplementation((path: string) => {
      if (path === "/api/tasks")
        return Promise.reject(new Error("global tasks unavailable"));
      if (path === "/api/personal/tasks") {
        return Promise.resolve({
          tasks: [
            {
              id: "personal-fallback-task",
              title: "Water the fallback grow",
              dueAt: "2099-07-16T10:00:00Z",
              status: "open",
              workspaceType: "personal"
            }
          ]
        });
      }
      return Promise.resolve({});
    });

    const screen = await render(<HomeScheduleRoute />);

    await waitFor(() => expect(screen.getByText("Water the fallback grow")).toBeTruthy());
    expect(screen.queryByText("Unable to load schedule.")).toBeNull();
  });
});
