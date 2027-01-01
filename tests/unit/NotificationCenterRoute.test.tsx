import React from "react";
import { Linking, Platform } from "react-native";
import { AppState, type AppStateStatus } from "react-native";
import {
  act,
  fireEvent,
  fireEventAsync,
  render,
  waitFor
} from "@testing-library/react-native";

import NotificationCenterRoute, {
  createNotificationCenterStyles
} from "@/app/home/notifications";
import { getThemePalette } from "@/theme/appTheme";

const mockApiRequest = jest.fn();
let mockFacilityEvents: any;
let mockInboxOwner: string | null;
let mockInboxToken: string | null;
const mockRefreshFacilityEvents = jest.fn();
jest.mock("@/hooks/useFacilityCourseLiveEvents", () => ({
  useFacilityCourseLiveEvents: () => mockFacilityEvents
}));
let mockWorkspaceMode = "personal";
let mockWorkspaceParam: string | undefined;
let mockNotificationPreferences: Record<string, boolean>;

jest.mock("@/api/apiRequest", () => ({
  apiRequest: (...args: any[]) => mockApiRequest(...args)
}));

jest.mock("@/components/ScreenBoundary", () => ({
  ScreenBoundary: ({ children, showBack, backFallbackHref }: any) => {
    const React = require("react");
    const { Text, View } = require("react-native");
    return (
      <View>
        {showBack ? (
          <Text accessibilityLabel={`Back to ${backFallbackHref}`}>Back</Text>
        ) : null}
        {children}
      </View>
    );
  }
}));

jest.mock("@/auth/AuthContext", () => ({
  useAuth: () => ({
    ctx: { mode: mockWorkspaceMode },
    token: mockInboxToken,
    isAuthed: !!mockInboxToken,
    isHydrating: false,
    meStatus: mockInboxToken ? "ready" : "idle",
    user: mockInboxOwner ? {
      id: mockInboxOwner,
      _id: mockInboxOwner,
      notificationPreferences: mockNotificationPreferences
    } : null
  })
}));

jest.mock("@/entitlements", () => ({
  useEntitlements: () => ({ mode: mockWorkspaceMode })
}));

jest.mock("expo-router", () => {
  const React = require("react");
  const { Text } = require("react-native");
  return {
    Link: ({ children, href }: any) =>
      React.createElement(
        React.Fragment,
        null,
        children,
        React.createElement(Text, { accessibilityLabel: `Notification link ${href}` })
      ),
    useLocalSearchParams: () => ({
      notificationId: "notification-1",
      workspace: mockWorkspaceParam
    })
  };
});

jest.setTimeout(15000);

describe("NotificationCenterRoute", () => {

  describe("Website inbox scope", () => {
    const initialPlatform = Object.getOwnPropertyDescriptor(Platform, "OS")!;
    const notifications = "/api/notifications";
    const lives = "/api/courses/mine/live-events";

    beforeEach(() => {
      Object.defineProperty(Platform, "OS", { ...initialPlatform, value: "web" });
    });
    afterEach(() => {
      Object.defineProperty(Platform, "OS", initialPlatform);
    });

    function notice(title: string) {
      return {
        items: [{
          id: "row-" + title,
          title,
          message: "Private inbox detail for " + title,
          sourceType: "course",
          sourceId: "course-" + title,
          workspaceType: "personal",
          channel: "in_app",
          read: false
        }]
      };
    }

    function pending() {
      let finish!: (value: unknown) => void;
      const promise = new Promise<unknown>((resolve) => { finish = resolve; });
      return { promise, finish };
    }

    function respond(firstList: unknown, firstLives: unknown, secondList: unknown) {
      mockApiRequest.mockImplementation(async (path: string, options?: any) => {
        if (!mockInboxToken || options?.method !== "GET") throw new Error("Unexpected inbox request");
        const first = mockInboxToken === "synthetic-first";
        if (path === notifications) return first ? firstList : secondList;
        if (path === lives) return first ? firstLives : [];
        throw new Error("Unexpected inbox read");
      });
    }

    function switchAccount(screen: ReturnType<typeof render>) {
      mockInboxOwner = "second";
      mockInboxToken = "synthetic-second";
      screen.rerender(<NotificationCenterRoute />);
    }

    function retainedPress(element: unknown): () => unknown {
      let button: any = element;
      while (button && typeof button.props.onPress !== "function") button = button.parent;
      expect(typeof button?.props.onPress).toBe("function");
      return button.props.onPress;
    }

    it("refreshes the open inbox for a new replay and keeps the chosen filter", async () => {
      const id = "507f191e810c19729de86604";
      const previous = { ...notice("Read reminder").items[0], read: true };
      const replay = {
        id: "replay-new", type: "replay_available", sourceType: "live", sourceId: id,
        linkedLiveId: id, workspaceType: "personal", title: "Replay ready", read: false
      };
      let calls = 0;
      const response = pending();
      mockApiRequest.mockImplementation(async (path: string) => {
        if (path === lives) return [];
        if (path !== notifications) throw new Error("Unexpected request");
        return ++calls === 1 ? { items: [previous] } : response.promise;
      });
      const screen = render(<NotificationCenterRoute />);
      await screen.findByText("No notifications");
      fireEvent.press(screen.getByLabelText("Notification filter all"));
      await screen.findByText("Read reminder");
      const refresh = retainedPress(screen.getByLabelText("Refresh notification inbox"));
      act(() => { refresh(); refresh(); });
      expect(calls).toBe(2);
      expect(screen.getByText("Read reminder")).toBeTruthy();
      await act(async () => { response.finish({ items: [replay, previous] }); });
      await screen.findByText("Replay ready");
      expect(screen.getByText("Read reminder")).toBeTruthy();
      expect(screen.getByLabelText("Notification link /live-session?sessionId=" + id)).toBeTruthy();
      expect(mockRefreshFacilityEvents).toHaveBeenCalledTimes(1);
      expect(mockApiRequest.mock.calls.every(([, opts]) => opts.method === "GET")).toBe(true);
    });

    it("keeps prior rows on refresh failure and retries without reviving a read course reminder", async () => {
      let calls = 0;
      mockApiRequest.mockImplementation(async (path: string) => {
        if (path === lives) return [{ courseId: "one", sessionId: "two", rsvped: true,
          title: "Office", scheduledStart: "2099-03-02T10:00:00Z" }];
        if (path !== notifications) throw new Error("Unexpected request");
        ++calls;
        if (calls === 2) throw new Error("Inbox unreachable");
        return notice(calls === 1 ? "Last good" : "New inbox");
      });
      const screen = render(<NotificationCenterRoute />);
      await screen.findByText("Upcoming live: Office");
      fireEvent.press(screen.getAllByLabelText("Mark notification read")[0]);
      expect(screen.queryByText("Upcoming live: Office")).toBeNull();
      fireEvent.press(screen.getByLabelText("Refresh notification inbox"));
      await screen.findByText("Inbox unreachable");
      expect(screen.getByText("Last good")).toBeTruthy();
      fireEvent.press(screen.getByLabelText("Refresh notification inbox"));
      await screen.findByText("New inbox");
      expect(screen.queryByText("Inbox unreachable")).toBeNull();
      expect(screen.queryByText("Last good")).toBeNull();
      expect(screen.queryByText("Upcoming live: Office")).toBeNull();
      fireEvent.press(screen.getByLabelText("Notification filter all"));
      expect(screen.getByText("Upcoming live: Office")).toBeTruthy();
      expect(mockApiRequest.mock.calls.every(([, opts]) => opts.method === "GET")).toBe(true);
    });

    it("discards a held refresh after a viewer switch and blocks a concurrent read change", async () => {
      const late = pending();
      let calls = 0;
      mockApiRequest.mockImplementation(async (path: string) => {
        if (path === lives) return [];
        if (path !== notifications) throw new Error("Unexpected write");
        if (mockInboxOwner === "second") return notice("Second inbox");
        return ++calls === 1 ? notice("First private reminder") : late.promise;
      });
      const screen = render(<NotificationCenterRoute />);
      await screen.findByText("First private reminder");
      const refresh = retainedPress(screen.getByLabelText("Refresh notification inbox"));
      const mark = retainedPress(screen.getByLabelText("Mark notification read"));
      act(() => { refresh(); void mark(); });
      expect(mockApiRequest.mock.calls.every(([, opts]) => opts.method === "GET")).toBe(true);
      switchAccount(screen);
      await screen.findByText("Second inbox");
      const count = mockApiRequest.mock.calls.length;
      await act(async () => { refresh(); late.finish(notice("Old viewer replay")); });
      expect(mockApiRequest.mock.calls).toHaveLength(count);
      expectFirstAbsent(screen);
      expect(screen.queryByText("Old viewer replay")).toBeNull();
      expect(screen.getByText("Second inbox")).toBeTruthy();
    });

    function expectFirstAbsent(screen: ReturnType<typeof render>) {
      expect(screen.queryByText("First private reminder")).toBeNull();
      expect(screen.queryByText(/Private inbox detail for First private reminder/)).toBeNull();
      expect(screen.queryByText("Upcoming live: First live")).toBeNull();
    }

    it("clears loaded rows before the next account resolves", async () => {
      const second = pending();
      respond(notice("First private reminder"), [], second.promise);
      const screen = render(<NotificationCenterRoute />);
      await screen.findByText("First private reminder");
      switchAccount(screen);
      expectFirstAbsent(screen);
      expect(screen.queryByLabelText("Mark notification read")).toBeNull();
      await act(async () => { second.finish(notice("Second inbox")); });
      await screen.findByText("Second inbox");
      expectFirstAbsent(screen);
    });

    it("ignores a late notification list after the new account loads", async () => {
      const first = pending();
      respond(first.promise, [], notice("Second inbox"));
      const screen = render(<NotificationCenterRoute />);
      expect(mockApiRequest.mock.calls.some(([path]) => path === notifications)).toBe(true);
      switchAccount(screen);
      await screen.findByText("Second inbox");
      await act(async () => { first.finish(notice("First private reminder")); });
      expectFirstAbsent(screen);
      expect(screen.getByText("Second inbox")).toBeTruthy();
    });

    it("ignores an earlier account waiting on live events", async () => {
      const first = pending();
      respond(notice("First private reminder"), first.promise, notice("Second inbox"));
      const screen = render(<NotificationCenterRoute />);
      expect(mockApiRequest.mock.calls.some(([path]) => path === lives)).toBe(true);
      await act(async () => { await Promise.resolve(); });
      switchAccount(screen);
      await screen.findByText("Second inbox");
      await act(async () => {
        first.finish([{
          courseId: "first-course",
          sessionId: "first-session",
          title: "First live",
          scheduledStart: "2099-01-01T10:00:00Z",
          rsvped: true
        }]);
      });
      expectFirstAbsent(screen);
      expect(screen.getByText("Second inbox")).toBeTruthy();
    });

    it("refreshes after token replacement for the same account", async () => {
      const refreshed = pending();
      respond(notice("First private reminder"), [], refreshed.promise);
      const screen = render(<NotificationCenterRoute />);
      await screen.findByText("First private reminder");
      mockInboxToken = "synthetic-replaced";
      screen.rerender(<NotificationCenterRoute />);
      expectFirstAbsent(screen);
      await act(async () => { refreshed.finish(notice("Refreshed inbox")); });
      await screen.findByText("Refreshed inbox");
      expectFirstAbsent(screen);
      expect(mockApiRequest.mock.calls.filter(([path]) => path === notifications)).toHaveLength(2);
    });

    it("drops the prior account on logout without another request", async () => {
      respond(notice("First private reminder"), [], []);
      const screen = render(<NotificationCenterRoute />);
      await screen.findByText("First private reminder");
      const before = mockApiRequest.mock.calls.length;
      mockInboxOwner = null;
      mockInboxToken = null;
      screen.rerender(<NotificationCenterRoute />);
      await act(async () => { await Promise.resolve(); });
      expectFirstAbsent(screen);
      expect(screen.queryByLabelText("Mark notification read")).toBeNull();
      expect(mockApiRequest).toHaveBeenCalledTimes(before);
    });

    it("refuses retained mark-read and create-task callbacks after an account change", async () => {
      respond(notice("First private reminder"), [], notice("Second inbox"));
      const screen = render(<NotificationCenterRoute />);
      await screen.findByText("First private reminder");
      function retain(label: string): () => unknown {
        let button: any = screen.getByLabelText(label);
        while (button && typeof button.props.onPress !== "function") button = button.parent;
        expect(typeof button?.props.onPress).toBe("function");
        return button.props.onPress;
      }
      const mark = retain("Mark notification read");
      const create = retain("Create task from notification");
      switchAccount(screen);
      await act(async () => { await mark(); await create(); });
      expect(mockApiRequest.mock.calls.filter(([, opts]) => opts?.method !== "GET")).toEqual([]);
      await screen.findByText("Second inbox");
      expectFirstAbsent(screen);
      expect(screen.queryByText("Notification marked read.")).toBeNull();
      expect(screen.queryByText("Task created from notification.")).toBeNull();
    });
  });

  it.each([
    ["web", "personal", "6b2fe884db852603f2b46d1d", true],
    ["web", "facility", "6b2fe884db852603f2b46d1d", false],
    ["web", "personal", "unverified?id=other", false],
    ["ios", "personal", "6b2fe884db852603f2b46d1d", false],
    ["android", "personal", "6b2fe884db852603f2b46d1d", false]
  ] as const)("keeps task history scoped to %s %s %s", async (platform, workspaceType, sourceId, browserTask) => {
    const original = Object.getOwnPropertyDescriptor(Platform, "OS")!;
    Object.defineProperty(Platform, "OS", { ...original, value: platform });
    try {
      mockApiRequest.mockImplementation(async (path: string) => {
        if (path === "/api/courses/mine/live-events") return [];
        if (path !== "/api/notifications") throw new Error("Unexpected request");
        return { items: [{ id: "test-link", title: "Check soil", sourceType: "task",
          sourceId, workspaceType, channel: "in_app", read: false }] };
      });
      const screen = render(<NotificationCenterRoute />);
      const text = await screen.findByText("View Source");
      let element: any = text;
      while (element && !element.props.href) element = element.parent;
      const root = workspaceType === "facility" ? "/home/facility/tasks/" : "/home/personal/tasks?taskId=";
      const expected = root + encodeURIComponent(sourceId);
      if (browserTask) {
        expect(element.props.href).toBe(expected);
        expect(screen.queryByLabelText("Notification link " + expected)).toBeNull();
      } else {
        expect(element?.props.accessibilityRole).not.toBe("link");
        expect(screen.getByLabelText("Notification link " + expected)).toBeTruthy();
      }
      expect(mockApiRequest.mock.calls.some(([, options]) => options?.method === "PATCH")).toBe(false);
      screen.unmount();
    } finally {
      Object.defineProperty(Platform, "OS", original);
    }
  });

  describe("Personal reminder time", () => {
    // At America/New_York these two instants are already on December 27 in UTC.
    const scheduledFor = new Date(2026, 11, 26, 23, 30).toISOString();
    const sentAt = new Date(2026, 11, 26, 23, 35).toISOString();
    const workerRow = {
      id: "scheduled-personal",
      type: "task_reminder",
      title: "Task reminder",
      body: "Check the lights",
      channel: "in_app",
      workspaceType: "personal",
      createdFromIntent: "000000000000000000000001",
      sourceType: "task",
      sourceId: "000000000000000000000002",
      linkedTaskId: "000000000000000000000002",
      dueAt: "2026-12-28T03:24:57.879Z",
      scheduledFor,
      sentAt,
      read: false
    };

    async function mountReminder(changes: Record<string, unknown> = {}) {
      mockApiRequest.mockImplementation(async (path: string) => {
        if (path === "/api/courses/mine/live-events") return [];
        if (path !== "/api/notifications") throw new Error("Unexpected request");
        return { items: [{ ...workerRow, ...changes }], nextCursor: null };
      });
      const screen = render(<NotificationCenterRoute />);
      await waitFor(() => expect(screen.getByText("Check the lights")).toBeTruthy());
      return screen;
    }

    it("shows the local day and time of a late Personal reminder", async () => {
      const screen = await mountReminder();
      expect(screen.getByText(
        /Delivery in-app only \| Channel in_app \| Sent 2026-12-26 23:35 \| Scheduled 2026-12-26 23:30$/
      )).toBeTruthy();
      expect(screen.getByLabelText("Mark notification read")).toBeTruthy();
      expect(screen.getByText("View Source")).toBeTruthy();
      expect(screen.queryByLabelText("Create task from notification")).toBeNull();
    });

    it("keeps calendar dates literal and never infers a schedule from dueAt", async () => {
      const dates = await mountReminder({ sentAt: "2026-12-27", scheduledFor: "2026-12-26" });
      expect(dates.getByText(/Sent 2026-12-27 \| Scheduled 2026-12-26$/)).toBeTruthy();
      dates.unmount();
      const unscheduled = await mountReminder({ scheduledFor: undefined });
      expect(unscheduled.getByText(/Delivery in-app only/)).toBeTruthy();
      expect(unscheduled.queryByText(/Scheduled /)).toBeNull();
    });

    it.each([
      { label: "Facility", changes: { workspaceType: "facility" } },
      { label: "course", changes: { sourceType: "course" } },
      { label: "direct", changes: { createdFromIntent: undefined } },
      { label: "other-channel", changes: { channel: "push" } },
      { label: "other-type", changes: { type: "task_created" } }
    ])("keeps $label notifications on their existing date labels", async ({ changes }) => {
      const screen = await mountReminder(changes);
      const status = screen.getByText(/Sent /);
      expect(status.props.children).toContain(
        "Sent " + sentAt.slice(0, 10) + " | Scheduled " + scheduledFor.slice(0, 10)
      );
      expect(status.props.children).not.toContain("23:30");
    });
  });

  it("labels a scheduled task from the worker as inbox only", async () => {
    mockApiRequest.mockImplementation(async (path: string) => {
      if (path === "/api/courses/mine/live-events") return [];
      if (path !== "/api/notifications") throw new Error("Unexpected request");
      return {
        items: [{
          id: "scheduled-task",
          sourceType: "task",
          title: "Scheduled reminder",
          workspaceType: "personal",
          channel: "in_app",
          createdFromIntent: "000000000000000000000001",
          read: false
        }],
        nextCursor: null
      };
    });
    const screen = render(<NotificationCenterRoute />);
    await waitFor(() => expect(screen.getByText("Scheduled reminder")).toBeTruthy());
    expect(screen.getByText(/Category Task reminders \| Delivery in-app only/)).toBeTruthy();
    expect(screen.queryByText(/Delivery push eligible/)).toBeNull();
  });

  it("keeps direct Facility task alerts eligible despite an inbox copy", async () => {
    mockApiRequest.mockImplementation(async (path: string) => {
      if (path === "/api/courses/mine/live-events") return [];
      if (path !== "/api/notifications") throw new Error("Unexpected request");
      return {
        items: [{
          id: "direct-task",
          sourceType: "task",
          title: "Assigned to you",
          workspaceType: "facility",
          channel: "in_app",
          createdFromIntent: null,
          read: false
        }],
        nextCursor: null
      };
    });
    const screen = render(<NotificationCenterRoute />);
    await waitFor(() => expect(screen.getByText("Assigned to you")).toBeTruthy());
    expect(screen.getByText(/Category Task reminders \| Delivery push eligible/)).toBeTruthy();
  });

  it("labels an upcoming Personal course reminder as inbox only", async () => {
    mockApiRequest.mockImplementation(async (path: string) => {
      if (path === "/api/notifications") return { items: [], nextCursor: null };
      if (path !== "/api/courses/mine/live-events") throw new Error("Unexpected request");
      return [{
        courseId: "course",
        sessionId: "session",
        title: "Office hours",
        rsvped: true,
        status: "scheduled",
        scheduledStart: "2099-01-01T10:00:00Z"
      }];
    });
    const screen = render(<NotificationCenterRoute />);
    await waitFor(() => expect(screen.getByText("Upcoming live: Office hours")).toBeTruthy());
    expect(screen.getByText(/Category Courses and lives \| Delivery in-app only/)).toBeTruthy();
    expect(screen.queryByText(/Delivery push eligible/)).toBeNull();
  });
  it("uses the active app palette for night surfaces and text", () => {
    const palette = getThemePalette("night", "dark");
    const styles = createNotificationCenterStyles(palette);

    expect(styles.root.backgroundColor).toBe(palette.page);
    expect(styles.header.backgroundColor).toBe(palette.surface);
    expect(styles.card.backgroundColor).toBe(palette.card);
    expect(styles.title.color).toBe(palette.text);
    expect(styles.primaryButton.backgroundColor).toBe(palette.accent);
  });

  beforeEach(() => {
    jest.resetAllMocks();
    mockInboxOwner = "first";
    mockInboxToken = "synthetic-first";
    // resetAllMocks also removes the subscription returned by React Native.
    jest.mocked(AppState.addEventListener).mockReturnValue({ remove: jest.fn() });
    mockFacilityEvents = {
      liveEvents: [],
      loading: false,
      error: "",
      refresh: mockRefreshFacilityEvents
    };
    mockWorkspaceMode = "personal";
    mockWorkspaceParam = undefined;
    mockNotificationPreferences = {
      pushEnabled: true,
      taskReminders: true,
      forumReplies: true,
      forumMentions: true,
      videoActivity: true,
      courseAndLiveUpdates: true,
      commerceUpdates: true,
      facilityAlerts: true
    };
    mockApiRequest.mockImplementation((path: string, options?: any) => {
      if (path === "/api/notifications" && options?.method === "GET") {
        return Promise.resolve({
          notifications: [
            {
              id: "notification-1",
              title: "Live starts in 15 minutes",
              message: "Join the soil mixing demo.",
              sourceType: "live",
              sourceId: "live-1",
              workspaceType: "commercial",
              channel: "in_app",
              read: false
            },
            {
              id: "notification-2",
              title: "Task overdue",
              message: "Check Flower Room 1.",
              sourceType: "task",
              sourceId: "task-1",
              workspaceType: "facility",
              readAt: "2026-07-07T12:00:00.000Z"
            },
            {
              id: "notification-3",
              title: "Course update",
              message: "A new lesson is ready.",
              sourceType: "course",
              sourceId: "course-1",
              workspaceType: "personal",
              readAt: "2026-07-07T12:00:00.000Z"
            },
            {
              id: "notification-4",
              title: "Room alert resolved",
              message: "Flower Room 1 is back in range.",
              sourceType: "room",
              workspaceType: "facility",
              readAt: "2026-07-07T12:00:00.000Z"
            },
            {
              id: "notification-5",
              title: "Forum reply",
              message: "Someone answered your product question.",
              sourceType: "forum",
              sourceId: "thread-product",
              workspaceType: "personal",
              readAt: "2026-07-07T12:00:00.000Z"
            },
            {
              id: "notification-6",
              title: "Facility run review",
              message: "Batch review is ready.",
              sourceType: "facility_run",
              sourceId: "run-1",
              workspaceType: "facility",
              readAt: "2026-07-07T12:00:00.000Z"
            },
            {
              id: "notification-7",
              title: "SOP task",
              message: "Review retraining.",
              sourceType: "sop",
              sourceId: "sop-1",
              workspaceType: "facility",
              readAt: "2026-07-07T12:00:00.000Z"
            },
            {
              id: "notification-8",
              title: "Public product update",
              message: "A followed product has an update.",
              sourceType: "product",
              sourceId: "veg-mix-1",
              workspaceType: "personal",
              storefrontSlug: "living-soil-labs",
              readAt: "2026-07-07T12:00:00.000Z"
            },
            {
              id: "notification-9",
              title: "Facility inventory alert",
              message: "Input stock needs review.",
              sourceType: "product",
              sourceId: "input-1",
              workspaceType: "facility",
              readAt: "2026-07-07T12:00:00.000Z"
            },
            {
              id: "notification-10",
              title: "Personal live reminder",
              message: "A followed live starts soon.",
              sourceType: "live",
              sourceId: "live-public-1",
              workspaceType: "personal",
              readAt: "2026-07-07T12:00:00.000Z"
            },
            {
              id: "notification-11",
              title: "Recipe task created",
              message: "Review the saved soil recipe.",
              sourceType: "recipe",
              sourceId: "recipe-1",
              workspaceType: "personal",
              readAt: "2026-07-07T12:00:00.000Z"
            },
            {
              id: "notification-12",
              title: "Campaign scheduled",
              message: "The feed campaign is ready.",
              sourceType: "feed_campaign",
              sourceId: "campaign-1",
              workspaceType: "commercial",
              readAt: "2026-07-07T12:00:00.000Z"
            },
            {
              id: "notification-13",
              title: "Trial evidence ready",
              message: "Review the product trial.",
              sourceType: "product_trial",
              sourceId: "trial-1",
              workspaceType: "commercial",
              readAt: "2026-07-07T12:00:00.000Z"
            },
            {
              id: "notification-14",
              title: "Order paid",
              message: "Fulfillment can start.",
              sourceType: "order",
              sourceId: "order-1",
              workspaceType: "commercial",
              readAt: "2026-07-07T12:00:00.000Z"
            },
            {
              id: "notification-15",
              title: "Facility tool run summary",
              message: "AI tool output is ready.",
              sourceType: "toolrun",
              sourceId: "toolrun-1",
              workspaceType: "facility",
              readAt: "2026-07-07T12:00:00.000Z"
            },
            {
              id: "notification-16",
              title: "Linked batch notification",
              message: "A product batch needs review.",
              sourceType: "product_batch",
              linkedProductBatchId: "batch-linked-1",
              workspaceType: "personal",
              readAt: "2026-07-07T12:00:00.000Z"
            },
            {
              id: "notification-17",
              title: "Linked campaign notification",
              message: "A feed campaign needs review.",
              sourceType: "feed_campaign",
              linkedFeedCampaignId: "campaign-linked-1",
              workspaceType: "commercial",
              readAt: "2026-07-07T12:00:00.000Z"
            },
            {
              id: "notification-18",
              title: "Linked trial notification",
              message: "A product trial evidence run needs review.",
              sourceType: "product_trial",
              linkedTrialId: "trial-linked-1",
              workspaceType: "commercial",
              readAt: "2026-07-07T12:00:00.000Z"
            },
            {
              id: "notification-19",
              title: "Lesson assignment reminder",
              message: "Finish the worksheet for lesson two.",
              sourceType: "lesson",
              sourceId: "lesson-2",
              linkedCourseId: "course-2",
              workspaceType: "personal",
              readAt: "2026-07-07T12:00:00.000Z"
            },
            {
              id: "notification-20",
              title: "Course assignment due",
              message: "Upload the dry amendment worksheet.",
              sourceType: "course_assignment",
              sourceId: "assignment-1",
              linkedCourseId: "course-3",
              linkedLessonId: "lesson-3",
              workspaceType: "personal",
              readAt: "2026-07-07T12:00:00.000Z"
            },
            {
              id: "notification-21",
              title: "Storefront launch reminder",
              message: "Review the storefront before publishing.",
              sourceType: "storefront",
              linkedStorefrontSlug: "living-soil-labs",
              workspaceType: "personal",
              readAt: "2026-07-07T12:00:00.000Z"
            },
            {
              id: "notification-task-nested",
              title: "Task assigned from Facility",
              body: "Assigned: Inspect the north bench",
              source: { model: "Task", id: "task-nested" },
              data: { event: "assigned", taskId: "task-nested", facilityId: "fac-1" },
              channel: "in_app",
              readAt: "2026-07-07T12:00:00.000Z"
            },
            {
              id: "notification-task-personal",
              title: "Personal task assigned",
              body: "Assigned: Review the personal grow notes",
              sourceType: "task",
              sourceId: "task-personal-1",
              workspaceType: "personal",
              channel: "in_app",
              readAt: "2026-07-07T12:00:00.000Z"
            }
          ]
        });
      }
      if (
        path === "/api/notifications/notification-1/read" &&
        options?.method === "POST"
      ) {
        return Promise.resolve({ ok: true });
      }
      if (path === "/api/notifications/read-all" && options?.method === "POST") {
        return Promise.resolve({ ok: true });
      }
      if (path === "/api/tasks" && options?.method === "POST") {
        return Promise.resolve({ task: { id: "task-notification", ...options.body } });
      }
      return Promise.resolve({});
    });
  });

  it("opens profile settings in the active workspace", async () => {
    mockWorkspaceParam = "facility";
    const screen = render(<NotificationCenterRoute />);

    await waitFor(() => expect(screen.getByText("Notification Center")).toBeTruthy());
    expect(
      screen.getByRole("header", { name: "Notification Center" }).props["aria-level"]
    ).toBe(1);
    expect(
      screen.getByRole("header", { name: "Delivery status" }).props["aria-level"]
    ).toBe(2);
    expect(
      screen.getByRole("header", { name: "Notification inbox" }).props["aria-level"]
    ).toBe(2);
    expect(
      screen.getByRole("header", { name: "Facility alerts" }).props["aria-level"]
    ).toBe(3);
    expect(
      screen.getByLabelText("Notification link /home/facility/profile")
    ).toBeTruthy();
    expect(screen.getAllByLabelText("Back to /home/facility/profile")).toHaveLength(1);
  });

  it("opens Commercial profile settings when Commercial is the active workspace", async () => {
    mockWorkspaceMode = "commercial";
    const screen = render(<NotificationCenterRoute />);

    await waitFor(() => expect(screen.getByText("Notification Center")).toBeTruthy());
    expect(
      screen.getByLabelText("Notification link /home/commercial/profile")
    ).toBeTruthy();
    expect(screen.getAllByLabelText("Back to /home/commercial/profile")).toHaveLength(1);
  });

  it("lets facility users change and save notification types", async () => {
    mockWorkspaceParam = "facility";
    const screen = render(<NotificationCenterRoute />);

    await waitFor(() => expect(screen.getByText("Notification Center")).toBeTruthy());
    fireEvent(screen.getByLabelText("Toggle Facility alerts"), "valueChange", false);
    fireEvent.press(screen.getByLabelText("Save notification settings"));

    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          method: "POST",
          body: expect.objectContaining({ facilityAlerts: false })
        })
      )
    );
  });

  it("rehydrates saved preferences when the authenticated user finishes loading", async () => {
    const screen = render(<NotificationCenterRoute />);

    await waitFor(() =>
      expect(screen.getByLabelText("Toggle Facility alerts").props.value).toBe(true)
    );
    mockNotificationPreferences = {
      ...mockNotificationPreferences,
      facilityAlerts: false
    };
    screen.rerender(<NotificationCenterRoute />);

    await waitFor(() =>
      expect(screen.getByLabelText("Toggle Facility alerts").props.value).toBe(false)
    );
  });

  it("lets users control forum replies and forum mentions independently", async () => {
    const screen = render(<NotificationCenterRoute />);

    await waitFor(() => expect(screen.getByText("Notification Center")).toBeTruthy());
    fireEvent(screen.getByLabelText("Toggle Forum replies"), "valueChange", false);
    fireEvent(screen.getByLabelText("Toggle Forum mentions"), "valueChange", false);
    fireEvent.press(screen.getByLabelText("Save notification settings"));

    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          method: "POST",
          body: expect.objectContaining({
            forumReplies: false,
            forumMentions: false
          })
        })
      )
    );
  });

  it("loads notifications, filters by source, and marks one read", async () => {
    const screen = render(<NotificationCenterRoute />);

    await waitFor(() =>
      expect(screen.getByText("Live starts in 15 minutes")).toBeTruthy()
    );
    expect(
      screen.getByText(
        "Device push preference is on. Delivery requires a registered app device."
      )
    ).toBeTruthy();
    expect(screen.getByText(/Join the soil mixing demo/)).toBeTruthy();
    expect(screen.getByLabelText("Focused notification notification-1")).toBeTruthy();
    expect(screen.getByText(/Source live/)).toBeTruthy();
    expect(screen.queryByText("Task overdue")).toBeNull();

    fireEvent.press(screen.getByLabelText("Notification filter taskReminders"));
    expect(screen.getByText("Task overdue")).toBeTruthy();
    expect(screen.getByText("Task assigned from Facility")).toBeTruthy();
    expect(
      screen.getAllByText(/Category Task reminders \| Delivery push eligible/).length
    ).toBeGreaterThan(0);

    fireEvent.press(screen.getByLabelText("Notification filter all"));
    expect(
      screen.getByLabelText("Notification link /home/commercial/lives?liveId=live-1")
    ).toBeTruthy();
    expect(
      screen.getByLabelText("Notification link /home/facility/tasks/task-1")
    ).toBeTruthy();
    expect(
      screen.getByLabelText("Notification link /home/facility/tasks/task-nested")
    ).toBeTruthy();
    expect(
      screen.getByLabelText(
        "Notification link /home/personal/tasks?taskId=task-personal-1"
      )
    ).toBeTruthy();
    expect(
      screen.getByLabelText("Notification link /home/personal/courses?courseId=course-1")
    ).toBeTruthy();
    expect(screen.getByLabelText("Notification link /home/facility/rooms")).toBeTruthy();
    expect(
      screen.getByLabelText("Notification link /forum/post?id=thread-product")
    ).toBeTruthy();
    expect(
      screen.getByLabelText("Notification link /home/facility/grows/run-1")
    ).toBeTruthy();
    expect(
      screen.getByLabelText("Notification link /home/facility/sop-runs/sop-1")
    ).toBeTruthy();
    expect(
      screen.getByLabelText(
        "Notification link /store/living-soil-labs/products/veg-mix-1"
      )
    ).toBeTruthy();
    expect(
      screen.getByLabelText("Notification link /home/facility/inventory/input-1")
    ).toBeTruthy();
    expect(
      screen.getByLabelText("Notification link /live-session?sessionId=live-public-1")
    ).toBeTruthy();
    expect(
      screen.getByLabelText(
        "Notification link /home/personal/tools/saved-runs?toolRunId=recipe-1"
      )
    ).toBeTruthy();
    expect(
      screen.getByLabelText(
        "Notification link /home/commercial/feed?campaignId=campaign-1"
      )
    ).toBeTruthy();
    expect(
      screen.getByLabelText("Notification link /home/commercial/evidence-runs/trial-1")
    ).toBeTruthy();
    expect(
      screen.getByLabelText(
        "Notification link /home/commercial/evidence-runs/trial-linked-1"
      )
    ).toBeTruthy();
    expect(
      screen.getByLabelText("Notification link /home/commercial/orders?orderId=order-1")
    ).toBeTruthy();
    expect(
      screen.getByLabelText(
        "Notification link /home/facility/ai-tools?toolRunId=toolrun-1"
      )
    ).toBeTruthy();
    expect(
      screen.getByLabelText("Notification link /store?q=batch-linked-1")
    ).toBeTruthy();
    expect(
      screen.getByLabelText(
        "Notification link /home/commercial/feed?campaignId=campaign-linked-1"
      )
    ).toBeTruthy();
    expect(
      screen.getByLabelText("Notification link /store/living-soil-labs")
    ).toBeTruthy();

    fireEvent.press(screen.getAllByLabelText("Create task from notification")[0]);
    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith(
        "/api/tasks",
        expect.objectContaining({
          method: "POST",
          body: expect.objectContaining({
            workspaceType: "commercial",
            title: "Follow up: Live starts in 15 minutes",
            sourceType: "notification",
            sourceId: "notification-1",
            linkedNotificationId: "notification-1",
            notificationSourceType: "live",
            notificationSourceId: "live-1",
            linkedLiveId: "live-1",
            allDay: true,
            calendarType: "live_notification_followup",
            sourceStage: "live_notification_followup",
            reminderPlan: { label: "24 hours before", channels: ["in_app"] },
            priority: "normal",
            status: "open"
          })
        })
      )
    );
    expect(screen.getByText("Task created from notification.")).toBeTruthy();

    const createButtons = screen.getAllByLabelText("Create task from notification");
    expect(createButtons).toHaveLength(20);
    await waitFor(() => expect(createButtons[6].props.disabled).toBeFalsy());
    fireEvent.press(createButtons[6]);
    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenLastCalledWith(
        "/api/tasks",
        expect.objectContaining({
          method: "POST",
          body: expect.objectContaining({
            workspaceType: "personal",
            title: "Follow up: Public product update",
            linkedProductId: "veg-mix-1",
            storefrontSlug: "living-soil-labs",
            linkedStorefrontSlug: "living-soil-labs"
          })
        })
      )
    );
    await waitFor(() => expect(createButtons[14].props.disabled).toBeFalsy());
    fireEvent.press(createButtons[14]);
    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenLastCalledWith(
        "/api/tasks",
        expect.objectContaining({
          method: "POST",
          body: expect.objectContaining({
            workspaceType: "personal",
            title: "Follow up: Linked batch notification",
            sourceType: "notification",
            sourceId: "notification-16",
            linkedNotificationId: "notification-16",
            notificationSourceType: "product_batch",
            notificationSourceId: "batch-linked-1",
            linkedProductBatchId: "batch-linked-1",
            priority: "normal",
            status: "open"
          })
        })
      )
    );
    await waitFor(() =>
      expect(
        screen.getAllByLabelText("Create task from notification")[15].props.disabled
      ).toBeFalsy()
    );
    fireEvent.press(screen.getAllByLabelText("Create task from notification")[15]);
    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenLastCalledWith(
        "/api/tasks",
        expect.objectContaining({
          method: "POST",
          body: expect.objectContaining({
            workspaceType: "commercial",
            title: "Follow up: Linked campaign notification",
            sourceType: "notification",
            sourceId: "notification-17",
            linkedNotificationId: "notification-17",
            notificationSourceType: "feed_campaign",
            notificationSourceId: "campaign-linked-1",
            linkedFeedCampaignId: "campaign-linked-1",
            allDay: true,
            calendarType: "feed_campaign_notification_followup",
            sourceStage: "campaign_notification_followup",
            reminderPlan: { label: "24 hours before", channels: ["in_app"] },
            priority: "normal",
            status: "open"
          })
        })
      )
    );
    await waitFor(() =>
      expect(
        screen.getAllByLabelText("Create task from notification")[16].props.disabled
      ).toBeFalsy()
    );
    fireEvent.press(screen.getAllByLabelText("Create task from notification")[16]);
    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenLastCalledWith(
        "/api/tasks",
        expect.objectContaining({
          method: "POST",
          body: expect.objectContaining({
            workspaceType: "commercial",
            title: "Follow up: Linked trial notification",
            sourceType: "notification",
            sourceId: "notification-18",
            linkedNotificationId: "notification-18",
            notificationSourceType: "product_trial",
            notificationSourceId: "trial-linked-1",
            linkedProductTrialId: "trial-linked-1",
            linkedTrialId: "trial-linked-1",
            priority: "normal",
            status: "open"
          })
        })
      )
    );
    await waitFor(() =>
      expect(
        screen.getAllByLabelText("Create task from notification")[17].props.disabled
      ).toBeFalsy()
    );
    fireEvent.press(screen.getAllByLabelText("Create task from notification")[17]);
    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenLastCalledWith(
        "/api/tasks",
        expect.objectContaining({
          method: "POST",
          body: expect.objectContaining({
            workspaceType: "personal",
            title: "Follow up: Lesson assignment reminder",
            sourceType: "notification",
            sourceId: "notification-19",
            linkedNotificationId: "notification-19",
            notificationSourceType: "lesson",
            notificationSourceId: "lesson-2",
            linkedCourseId: "course-2",
            linkedLessonId: "lesson-2",
            allDay: true,
            calendarType: "lesson_notification_followup",
            sourceStage: "lesson_notification_followup",
            reminderPlan: { label: "24 hours before", channels: ["in_app"] },
            priority: "normal",
            status: "open"
          })
        })
      )
    );
    await waitFor(() =>
      expect(
        screen.getAllByLabelText("Create task from notification")[18].props.disabled
      ).toBeFalsy()
    );
    fireEvent.press(screen.getAllByLabelText("Create task from notification")[18]);
    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenLastCalledWith(
        "/api/tasks",
        expect.objectContaining({
          method: "POST",
          body: expect.objectContaining({
            workspaceType: "personal",
            title: "Follow up: Course assignment due",
            sourceType: "notification",
            sourceId: "notification-20",
            linkedNotificationId: "notification-20",
            notificationSourceType: "course_assignment",
            notificationSourceId: "assignment-1",
            linkedCourseId: "course-3",
            linkedLessonId: "lesson-3",
            linkedCourseAssignmentId: "assignment-1",
            allDay: true,
            calendarType: "course_assignment_notification_followup",
            sourceStage: "course_assignment_followup",
            reminderPlan: { label: "24 hours before", channels: ["in_app"] },
            priority: "high",
            status: "open"
          })
        })
      )
    );
    await waitFor(() =>
      expect(
        screen.getAllByLabelText("Create task from notification")[19].props.disabled
      ).toBeFalsy()
    );
    fireEvent.press(screen.getAllByLabelText("Create task from notification")[19]);
    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenLastCalledWith(
        "/api/tasks",
        expect.objectContaining({
          method: "POST",
          body: expect.objectContaining({
            workspaceType: "personal",
            title: "Follow up: Storefront launch reminder",
            sourceType: "notification",
            sourceId: "notification-21",
            linkedNotificationId: "notification-21",
            notificationSourceType: "storefront",
            notificationSourceId: "living-soil-labs",
            linkedStorefrontId: "living-soil-labs",
            storefrontSlug: "living-soil-labs",
            linkedStorefrontSlug: "living-soil-labs",
            allDay: true,
            calendarType: "storefront_notification_followup",
            sourceStage: "storefront_notification_followup",
            reminderPlan: { label: "24 hours before", channels: ["in_app"] }
          })
        })
      )
    );

    fireEvent.press(screen.getByLabelText("Notification filter unread"));
    fireEvent.press(screen.getByLabelText("Mark notification read"));

    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith(
        "/api/notifications/notification-1/read",
        { method: "POST" }
      )
    );
    expect(screen.getByText("Notification marked read.")).toBeTruthy();
  });

  it("expires only the due RSVP cards in an open inbox without fetching again", async () => {
    jest.useFakeTimers({ now: Date.parse("2027-11-07T05:29:00Z") });
    try {
      const session = {
        facilityId: "facility-1",
        courseId: "course-1",
        timezone: "America/New_York",
        rsvped: true,
        status: "scheduled"
      };
      mockFacilityEvents.liveEvents = [
        { ...session, title: "First", sessionId: "a", scheduledStart: "2027-11-07T01:30-04:00" },
        { ...session, title: "Second", sessionId: "b", scheduledStart: "2027-11-07T01:30-05:00" },
        { ...session, title: "Later", sessionId: "c", scheduledStart: "2027-11-08T10:00" }
      ];
      mockApiRequest.mockImplementation(async (path: string) => {
        if (path === "/api/notifications")
          return [{ id: "original", title: "Task", status: "unread", sourceType: "task" }];
        if (path === "/api/courses/mine/live-events")
          return [{ ...session, sessionId: "d", title: "Personal", scheduledStart: "2027-11-07T06:30Z" }];
        throw new Error("Unexpected request");
      });
      const listeners = new Set<(state: AppStateStatus) => void>();
      jest.mocked(AppState.addEventListener).mockImplementation((_event, handler) => {
        const listener = handler as (state: AppStateStatus) => void;
        listeners.add(listener);
        return { remove: () => { listeners.delete(listener); } };
      });
      const screen = render(<NotificationCenterRoute />);
      await act(async () => {});
      expect(screen.getByText("Upcoming live: Personal")).toBeTruthy();
      expect(screen.getByText("Upcoming live: First")).toBeTruthy();
      await act(async () => { jest.advanceTimersByTime(60_000); });
      expect(screen.queryByText("Upcoming live: First")).toBeNull();
      expect(screen.getByText("Upcoming live: Second")).toBeTruthy();
      expect(screen.getByText("Upcoming live: Personal")).toBeTruthy();
      await act(async () => { jest.advanceTimersByTime(3_600_000); });
      expect(screen.queryByText("Upcoming live: Second")).toBeNull();
      expect(screen.queryByText("Upcoming live: Personal")).toBeNull();
      expect(screen.getByText("Upcoming live: Later")).toBeTruthy();
      expect(listeners.size).toBe(1);
      // Resume after sleep without letting background timers run.
      jest.setSystemTime(Date.parse("2027-11-08T15:00:00Z"));
      await act(async () => { listeners.forEach((listener) => listener("active")); });
      expect(screen.queryByText("Upcoming live: Later")).toBeNull();
      expect(listeners.size).toBe(0);
      expect(screen.getByText("Task")).toBeTruthy();
      expect(mockApiRequest).toHaveBeenCalledTimes(2);
      expect(mockRefreshFacilityEvents).not.toHaveBeenCalled();
      screen.unmount();
    } finally {
      jest.useRealTimers();
    }
  });

  it("shows only confirmed Facility RSVPs and returns to the Facility course", async () => {
    mockApiRequest.mockResolvedValue({ notifications: [] });
    const event = {
      facilityId: "facility-1",
      workspaceType: "facility",
      courseId: "course-qa",
      sessionId: "session-1",
      title: "Facility course first session",
      scheduledStart: "2099-07-17T20:00:00Z",
      timezone: "America/New_York",
      rsvped: true
    };
    mockFacilityEvents.liveEvents = [
      event,
      { ...event, sessionId: "session-2", title: "Not attending", rsvped: false }
    ];
    const screen = render(<NotificationCenterRoute />);
    await waitFor(() =>
      expect(screen.getByText(`Upcoming live: ${event.title}`)).toBeTruthy()
    );
    expect(screen.queryByText("Upcoming live: Not attending")).toBeNull();
    expect(
      screen.getByLabelText("Notification link /home/facility/courses?courseId=course-qa")
    ).toBeTruthy();
    expect(screen.queryByLabelText("Open live stream from reminder")).toBeNull();
    expect(screen.queryByLabelText("Create task from notification")).toBeNull();
    expect(screen.getByText(/Delivery in-app only/)).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Mark notification read"));
    expect(screen.queryByText(`Upcoming live: ${event.title}`)).toBeNull();
    expect(
      mockApiRequest.mock.calls.some(([path]) => String(path).endsWith("/read"))
    ).toBe(false);
    fireEvent.press(screen.getByLabelText("Notification filter all"));
    expect(screen.getByText(`Upcoming live: ${event.title}`)).toBeTruthy();
    mockFacilityEvents = {
      ...mockFacilityEvents,
      liveEvents: [{ ...event, rsvped: false }]
    };
    screen.rerender(<NotificationCenterRoute />);
    expect(screen.queryByText(`Upcoming live: ${event.title}`)).toBeNull();
  });

  it("marks Facility reminder cards read with the existing Mark All Read action", async () => {
    mockApiRequest.mockResolvedValue({ notifications: [] });
    mockFacilityEvents.liveEvents = [
      {
        facilityId: "facility-1",
        courseId: "course-qa",
        sessionId: "session-1",
        title: "Facility RSVP",
        scheduledStart: "2099-07-17T20:00:00Z",
        rsvped: true
      }
    ];
    const screen = render(<NotificationCenterRoute />);
    await waitFor(() =>
      expect(screen.getByText("Upcoming live: Facility RSVP")).toBeTruthy()
    );
    await fireEventAsync.press(screen.getByLabelText("Mark all notifications read"));
    await waitFor(() =>
      expect(screen.queryByText("Upcoming live: Facility RSVP")).toBeNull()
    );
    expect(mockApiRequest).toHaveBeenCalledWith("/api/notifications/read-all", {
      method: "POST"
    });
  });

  it("offers retry for Facility reminders while keeping existing notifications", async () => {
    mockFacilityEvents.error =
      "Facility course events could not be verified. Refresh to retry.";
    const screen = render(<NotificationCenterRoute />);
    await waitFor(() =>
      expect(screen.getByText("Live starts in 15 minutes")).toBeTruthy()
    );
    expect(screen.getByText(mockFacilityEvents.error)).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Retry Facility course reminders"));
    expect(mockRefreshFacilityEvents).toHaveBeenCalledTimes(1);
  });

  it("marks all unread notifications read", async () => {
    const screen = render(<NotificationCenterRoute />);

    await waitFor(() =>
      expect(screen.getByText("Live starts in 15 minutes")).toBeTruthy()
    );
    await fireEventAsync.press(screen.getByLabelText("Mark all notifications read"));

    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith("/api/notifications/read-all", {
        method: "POST"
      })
    );
    expect(screen.getByText("All notifications marked read.")).toBeTruthy();
  });
  it("opens Live and replay alerts in GrowPath without a duplicate streaming action", async () => {
    const sessionId = "507f191e810c19729de86604";
    const actionUrl = `/live-session?sessionId=${sessionId}`;
    const items = [
      { id: "one", title: "Live reminder: Community Q and A", type: "live_reminder" },
      { id: "two", title: "Replay available: Community Q and A", type: "replay_available" }
    ].map((row) => ({ ...row, actionUrl, sourceId: sessionId, sourceType: "live", read: false }));
    const responses = [{ items }];
    for (const response of responses) {
      mockApiRequest.mockImplementation(async (path: string) =>
        path === "/api/notifications" ? response : []
      );
      const screen = await render(<NotificationCenterRoute />);
      const unread = response.items.filter((row) => !row.read);
      await waitFor(() => {
        expect(screen.getAllByLabelText(`Notification link ${actionUrl}`)).toHaveLength(unread.length);
      });
      for (const row of response.items) {
        expect(Boolean(screen.queryByText(row.title))).toBe(!row.read);
      }
      expect(screen.queryByText("Watch on Twitch")).toBeNull();
      expect(screen.queryByText("Open session link")).toBeNull();
      expect(screen.queryByLabelText("Open live stream from reminder")).toBeNull();
      await screen.unmount();
    }
  });

  it("keeps a separate link for valid course meetings and labels only Twitch as Twitch", async () => {
    const open = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    try {
      const watchUrl = "https://www.twitch.tv/example";
      const meetingUrl = "https://meeting.example.invalid/room";
      const sessions = [watchUrl, meetingUrl, "/live-session?sessionId=local"].map((url, i) => ({
        sessionId: "meeting-" + i,
        title: "Meeting " + i,
        courseId: "course-" + i,
        rsvped: true,
        scheduledStart: new Date(Date.now() + 3600000).toISOString(),
        ...(i ? { meetingUrl: url } : { watchUrl: url })
      }));
      mockApiRequest.mockImplementation(async (path: string) =>
        path === "/api/notifications" ? { items: [] } : sessions
      );
      const screen = await render(<NotificationCenterRoute />);
      await waitFor(() => expect(screen.getByText("Upcoming live: Meeting 2")).toBeTruthy());
      await fireEventAsync.press(screen.getByText("Watch on Twitch"));
      await fireEventAsync.press(screen.getByText("Open session link"));
      expect(open.mock.calls).toEqual([[watchUrl], [meetingUrl]]);
      expect(screen.getByLabelText("Notification link /courses?courseId=course-2")).toBeTruthy();
    } finally {
      open.mockRestore();
    }
  });

  it("rejects invalid meeting links and keeps the course available if opening a meeting fails", async () => {
    const meeting = "https://twitch.tv.example.invalid/room";
    const urls = [
      "http://www.twitch.tv/example",
      "https://test:example@twitch.tv/example",
      "https://",
      "javascript:void(0)",
      meeting
    ];
    const sessions = urls.map((meetingUrl, i) => ({
      sessionId: "course-session-" + i,
      title: "Link test " + i,
      courseId: "class-" + i,
      rsvped: true,
      scheduledStart: new Date(Date.now() + 3600000).toISOString(),
      meetingUrl
    }));
    const open = jest.spyOn(Linking, "openURL").mockRejectedValue(new Error("offline"));
    try {
      mockApiRequest.mockImplementation(async (path: string) =>
        path === "/api/notifications" ? { items: [] } : sessions
      );
      const screen = await render(<NotificationCenterRoute />);
      await waitFor(() => expect(screen.getByText("Upcoming live: Link test 4")).toBeTruthy());
      expect(screen.queryByText("Watch on Twitch")).toBeNull();
      expect(screen.getAllByText("Open session link")).toHaveLength(1);
      await fireEventAsync.press(screen.getByText("Open session link"));
      await waitFor(() =>
        expect(screen.getByText("Could not open the session link. Try View Source.")).toBeTruthy()
      );
      expect(open.mock.calls).toEqual([[meeting]]);
      for (let i = 0; i < sessions.length; i++) {
        expect(screen.getByLabelText("Notification link /courses?courseId=class-" + i)).toBeTruthy();
      }
    } finally {
      open.mockRestore();
    }
  });

  it("keeps both simultaneous Live destinations in the inbox without a device or meeting action", async () => {
    const ids = ["507f191e810c19729de86604", "507f191e810c19729de86605"];
    const items = ids.flatMap((id, i) =>
      ["live_reminder", "replay_available"].map((type, j) => ({
        id: "notice-" + i + "-" + j,
        title: type + " " + i,
        type,
        workspaceType: "personal",
        channel: "in_app",
        createdFromIntent: "intent-" + i + "-" + j,
        read: false,
        sourceType: "live",
        sourceId: id,
        linkedLiveId: id,
        actionUrl: "/live-session?sessionId=" + id
      }))
    );
    // Neither an extra flag nor a URL from the inbox makes a course reminder.
    const spoof = {
      ...items[0],
      id: "untrusted",
      title: "Untrusted link",
      _courseLive: true,
      actionUrl: "https://www.twitch.tv/example"
    };
    mockApiRequest.mockImplementation(async (path: string) =>
      path === "/api/notifications" ? { items: [...items, spoof] } : []
    );
    const screen = render(<NotificationCenterRoute />);
    await screen.findByText("Untrusted link");
    for (const id of ids) {
      const links = screen.getAllByLabelText("Notification link /live-session?sessionId=" + id);
      expect(links).toHaveLength(id === ids[0] ? 3 : 2);
    }
    expect(screen.getAllByText(/Category Courses and lives \| Delivery in-app only/)).toHaveLength(5);
    expect(screen.queryByText(/Delivery push eligible/)).toBeNull();
    expect(screen.queryByText("Watch on Twitch")).toBeNull();
    expect(screen.queryByText("Open session link")).toBeNull();
    expect(screen.queryByLabelText("Open live stream from reminder")).toBeNull();
    expect(mockApiRequest.mock.calls.map(([path]) => path)).toEqual([
      "/api/notifications",
      "/api/courses/mine/live-events"
    ]);
    screen.unmount();
  });

  it("keeps Commercial Live destinations and ignores conflicting or invalid session identifiers", async () => {
    const id = "507f191e810c19729de86604";
    const base = {
      type: "replay_available",
      sourceType: "live",
      title: "Replay alert",
      read: false,
      sourceId: id,
      actionUrl: "https://example.invalid/old"
    };
    const items = [
      { ...base, id: "store", title: "Store replay", workspaceType: "commercial" },
      { ...base, id: "conflict", linkedLiveId: "507f191e810c19729de86605" },
      { ...base, id: "invalid", sourceId: "invalid" },
      { ...base, id: "linked", sourceId: undefined, linkedLiveId: id }
    ];
    mockApiRequest.mockImplementation(async (path: string) =>
      path === "/api/notifications" ? { items } : []
    );
    const screen = await render(<NotificationCenterRoute />);
    await screen.findByText("Store replay");
    expect(screen.getByLabelText("Notification link /home/commercial/lives?liveId=" + id)).toBeTruthy();
    expect(screen.getByLabelText("Notification link /live-session?sessionId=" + id)).toBeTruthy();
    expect(screen.getAllByLabelText("Notification link /home/schedule")).toHaveLength(2);
    expect(screen.queryByLabelText("Notification link " + base.actionUrl)).toBeNull();
    await screen.unmount();
  });
});
