import React from "react";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import { NavigationContainer } from "@react-navigation/native";
import { Alert, Linking, Platform } from "react-native";

import NotificationCenterRoute from "@/app/home/notifications";

jest.mock("@/hooks/useFacilityCourseLiveEvents", () => ({
  useFacilityCourseLiveEvents: () => ({ liveEvents: [] })
}));
jest.mock("@/components/ScreenBoundary", () => ({
  ScreenBoundary: ({ children }) => children
}));

// Mocks
const mockUseAuth = jest.fn();
const mockUseEntitlements = jest.fn();
const mockApiRequest = jest.fn();
const mockListPersonalGrows = jest.fn();
const mockCreatePersonalTask = jest.fn();
const mockRecordCommercialAnalyticsEvent = jest.fn();
let mockReportProps = null;

jest.mock("@/auth/AuthContext", () => ({
  __esModule: true,
  useAuth: () => mockUseAuth()
}));

jest.mock("@/entitlements", () => ({
  __esModule: true,
  CAPABILITY_KEYS: { LIVE_SESSION_MODERATE: "LIVE_SESSION_MODERATE" },
  useEntitlements: () => mockUseEntitlements()
}));

jest.mock("../src/api/apiRequest", () => ({
  __esModule: true,
  apiRequest: (...args) => mockApiRequest(...args)
}));

jest.mock("../src/api/grows", () => ({
  __esModule: true,
  listPersonalGrows: (...args) => mockListPersonalGrows(...args)
}));

jest.mock("../src/api/tasks", () => ({
  __esModule: true,
  createPersonalTask: (...args) => mockCreatePersonalTask(...args)
}));

jest.mock("../src/api/commercialAnalytics", () => ({
  __esModule: true,
  recordCommercialAnalyticsEvent: (...args) => mockRecordCommercialAnalyticsEvent(...args)
}));

jest.mock("../src/components/ReportModal", () => ({
  __esModule: true,
  default: (props) => {
    if (props.visible) mockReportProps = props;
    return null;
  }
}));

jest.mock("../src/components/FollowButton", () => {
  const React = require("react");
  const { Text } = require("react-native");
  return function MockFollowButton({ userId }) {
    return React.createElement(
      Text,
      { accessibilityLabel: `Follow ${userId}` },
      "Follow"
    );
  };
});

// Avoid rendering the real embed in tests
jest.mock("../src/screens/LiveSessionTwitchEmbed", () => "LiveSessionTwitchEmbed");
jest.mock("../src/screens/GrowPathHostedLivePlayer", () => "GrowPathHostedLivePlayer");

jest.mock("expo-router", () => {
  const React = require("react");
  return {
    Link: ({ href, children }) =>
      React.cloneElement(React.Children.only(children), {
        testID: `live-link-${href}`,
        href
      }),
    useLocalSearchParams: () => ({})
  };
});

import LiveSessionScreen, {
  buildLiveShareTargets,
  createStyles
} from "../src/screens/LiveSessionScreen.js";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

function renderWithNav(params = { sessionId: "session-1" }) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false }
    }
  });
  const screen = (current) => (
    <QueryClientProvider client={queryClient}>
      <NavigationContainer>
        <LiveSessionScreen route={{ params: current }} />
      </NavigationContainer>
    </QueryClientProvider>
  );
  const view = render(screen(params));
  view.showLive = (next) => view.rerender(screen(next));
  return view;
}

describe("LiveSessionScreen QA", () => {
  it("builds social shares around the GrowPath session rather than the outside stream", () => {
    const targets = buildLiveShareTargets("Plant premiere", "session-1");

    expect(targets.url).toContain("growpathai.com/live-session?sessionId=session-1");
    expect(targets.facebook).toContain(encodeURIComponent(targets.url));
    expect(targets.bluesky).toContain("bsky.app/intent/compose");
    expect(targets.reddit).toContain("reddit.com/submit");
    expect(targets.linkedin).toContain("linkedin.com/sharing/share-offsite");
  });

  beforeEach(() => {
    mockUseAuth.mockReset();
    mockUseEntitlements.mockReset();
    mockApiRequest.mockReset();
    mockApiRequest.mockResolvedValue({ rsvped: false });
    mockListPersonalGrows.mockReset();
    mockCreatePersonalTask.mockReset();
    mockRecordCommercialAnalyticsEvent.mockReset();
    mockRecordCommercialAnalyticsEvent.mockResolvedValue({ recorded: true });
    jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    mockReportProps = null;
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("does not request a synthetic session when the route has no id", async () => {
    mockUseAuth.mockReturnValue({ user: { _id: "viewer-1" } });
    mockUseEntitlements.mockReturnValue({ can: () => false });

    const { getByTestId, getByText } = renderWithNav({});

    await waitFor(() =>
      expect(getByText("Choose a live session from Lives.")).toBeTruthy()
    );
    expect(getByTestId("live-link-/lives")).toBeTruthy();
    expect(mockApiRequest).not.toHaveBeenCalled();
  });

  it("uses the active palette for unavailable and loaded session states", () => {
    const palette = {
      page: "#0E141B",
      hero: "#101823",
      heroText: "#FFFFFF",
      heroMuted: "#E4ECF5",
      surface: "#151D27",
      surfaceMuted: "#1A2330",
      surfaceStrong: "#202B39",
      border: "#283545",
      text: "#F4F7FB",
      textMuted: "#C9D4DF",
      textSoft: "#DEE7F0",
      accent: "#78AAFF",
      accentSoft: "#16263A",
      accentText: "#FFFFFF",
      danger: "#E29B9B",
      info: "#78AAFF",
      link: "#78AAFF"
    };
    const styles = createStyles(palette);

    expect(styles.container.backgroundColor).toBe(palette.page);
    expect(styles.hero.backgroundColor).toBe(palette.hero);
    expect(styles.card.backgroundColor).toBe(palette.surface);
    expect(styles.errorCard).toEqual(
      expect.objectContaining({
        backgroundColor: palette.surface,
        borderColor: palette.danger
      })
    );
    expect(styles.secondaryBtn.backgroundColor).toBe(palette.surfaceMuted);
    expect(styles.cardTitle.color).toBe(palette.text);
  });

  it.each([
    ["former Twitch channel", { twitchChannel: "original", streamPlatform: "twitch" }],
    ["previous stream link", { externalWatchUrl: "https://example.invalid/live" }],
    ["missing watch link", {}]
  ])("opens the saved external replay instead of the %s", async (_, prior) => {
    mockUseAuth.mockReturnValue({ isAuthed: true, user: { id: "viewer-1" } });
    mockUseEntitlements.mockReturnValue({ can: () => false });
    const id = "000000000000000000000081";
    const replayUrl = "https://replay.example.invalid/show" +
      (prior.twitchChannel || prior.externalWatchUrl ? "?time=12" : "?from=twitch.tv/videos/123");
    mockApiRequest.mockResolvedValueOnce({
      _id: id,
      owner: { id: "host-1" },
      title: "Recorded visit",
      isPublished: true,
      sessionType: "live",
      broadcastMode: "external",
      status: "replay_available",
      chatEnabled: false,
      ...prior,
      replayUrl
    });

    const view = renderWithNav({ sessionId: id });
    const action = await view.findByText("Open Replay");
    expect(view.UNSAFE_queryByType("LiveSessionTwitchEmbed")).toBeNull();
    expect(view.queryByText(/^Watch on /)).toBeNull();
    expect(view.queryByText(/^Streaming on /)).toBeNull();
    expect(view.queryByText(/No video destination|watch button below/)).toBeNull();
    expect(Linking.openURL).not.toHaveBeenCalled();
    fireEvent.press(action);
    expect(Linking.openURL).toHaveBeenCalledTimes(1);
    expect(Linking.openURL).toHaveBeenCalledWith(replayUrl);
  });

  it("keeps the Twitch recording and its exact replay link instead of the live channel", async () => {
    mockUseAuth.mockReturnValue({ isAuthed: true, user: { id: "viewer-1" } });
    mockUseEntitlements.mockReturnValue({ can: () => false });
    const id = "000000000000000000000082";
    const replayUrl = "https://www.twitch.tv/videos/456?t=2m";
    mockApiRequest.mockResolvedValueOnce({
      _id: id,
      owner: { id: "host-1" },
      title: "Recorded visit",
      isPublished: true,
      sessionType: "live",
      broadcastMode: "external",
      status: "replay_available",
      twitchChannel: "original",
      streamPlatform: "twitch",
      chatEnabled: false,
      replayUrl
    });
    const view = renderWithNav({ sessionId: id });
    const action = await view.findByText("Open Replay");
    expect(view.UNSAFE_getByType("LiveSessionTwitchEmbed").props).toMatchObject({
      twitchChannel: "456",
      embedType: "vod",
      chatEnabled: false
    });
    expect(view.queryByText(/^Watch on /)).toBeNull();
    fireEvent.press(action);
    expect(Linking.openURL).toHaveBeenCalledTimes(1);
    expect(Linking.openURL).toHaveBeenCalledWith(replayUrl);
  });

  it("renders moderation UI for admin", async () => {
    mockUseAuth.mockReturnValue({ user: { _id: "admin" } });
    mockUseEntitlements.mockReturnValue({
      can: (key) => key === "LIVE_SESSION_MODERATE"
    });

    mockApiRequest.mockResolvedValueOnce({
      twitchChannel: "mychannel",
      twitchModerationUrl: "https://twitch.tv/moderator/mychannel",
      title: "Session 1",
      description: "Live soil mix walkthrough.",
      status: "scheduled",
      visibility: "public",
      scheduledStart: "2026-07-17T21:00:00Z",
      storefrontSlug: "living-soil-labs",
      relatedProductId: "product-1",
      relatedCourseId: "course-1",
      linkedForumThreadId: "thread-1",
      linkedFeedCampaignId: "campaign-1",
      ownerType: "commercial",
      replayUrl: "https://www.twitch.tv/videos/123"
    });

    const { getByRole, getByTestId, getByText, queryByText } = renderWithNav({
      sessionId: "abc123"
    });

    await waitFor(() => {
      expect(queryByText(/Open Twitch Moderation/i)).toBeTruthy();
    });
    expect(mockApiRequest).toHaveBeenCalledWith("/api/lives/abc123", {
      method: "GET"
    });
    expect(getByText(/Watch on Twitch/i)).toBeTruthy();
    expect(getByRole("header", { name: "Live Session" })).toHaveProp("aria-level", 1);
    expect(getByRole("header", { name: "Session 1" })).toHaveProp("aria-level", 2);
    expect(getByText("Live soil mix walkthrough.")).toBeTruthy();
    expect(getByText("scheduled")).toBeTruthy();
    expect(getByText("public")).toBeTruthy();
    expect(getByText("Product product-1")).toBeTruthy();
    expect(getByText("Course course-1")).toBeTruthy();
    expect(getByText("Forum/Q&A thread-1")).toBeTruthy();
    expect(getByText("Feed Campaign campaign-1")).toBeTruthy();
    expect(getByText("Open Product")).toBeTruthy();
    expect(getByText("Open Course")).toBeTruthy();
    expect(getByText("Open Q&A")).toBeTruthy();
    expect(getByText("Open Campaign")).toBeTruthy();
    expect(
      getByTestId("live-link-/home/commercial/feed?campaignId=campaign-1")
    ).toBeTruthy();
    fireEvent.press(getByText("Open Replay"));
    expect(Linking.openURL).toHaveBeenCalledWith("https://www.twitch.tv/videos/123");
  });

  it("labels an unpublished session as a private draft and withholds sharing", async () => {
    mockUseAuth.mockReturnValue({ user: { _id: "host-1" } });
    mockUseEntitlements.mockReturnValue({ can: () => false });
    mockApiRequest.mockResolvedValueOnce({
      _id: "draft-1",
      title: "Private hosted-live check",
      status: "draft",
      visibility: "public",
      isPublished: false
    });

    const { getByText, queryByText } = renderWithNav({ sessionId: "draft-1" });

    await waitFor(() => expect(getByText("private draft")).toBeTruthy());
    expect(queryByText("public")).toBeNull();
    expect(queryByText("Share this stream")).toBeNull();
  });

  it.each([
    ["host connected draft", "host-1", "draft", false, "connected", true, true],
    ["host degraded draft", "host-1", "draft", false, "degraded", true, true],
    ["host ready replay draft", "host-1", "draft", false, "replay", true, true],
    ["unrelated viewer draft", "viewer-1", "draft", false, "connected", true, false],
    ["host not connected", "host-1", "draft", false, "ready", true, false],
    ["host denied playback", "host-1", "draft", false, "connected", false, false],
    ["published live viewer", "viewer-1", "live", true, "connected", true, true],
    ["published replay viewer", "viewer-1", "ended", true, "replay", true, true],
    [
      "canonical replay state",
      "viewer-1",
      "replay_available",
      true,
      "replay_available",
      true,
      true
    ]
  ])(
    "renders only authorized available hosted playback: %s",
    async (_label, userId, status, isPublished, lifecycle, hasGrant, expectedPlayer) => {
      mockUseAuth.mockReturnValue({ user: { _id: userId }, isAuthed: true });
      mockUseEntitlements.mockReturnValue({ can: () => false });
      mockApiRequest.mockImplementation((url) => {
        if (url === "/api/lives/preview-check")
          return Promise.resolve({
            _id: "preview-check",
            owner: { id: "host-1" },
            title: "Private preview",
            status,
            isPublished,
            broadcastMode: "growpath",
            chatEnabled: false
          });
        if (url.endsWith("/hosted-status"))
          return Promise.resolve({ lifecycle, sessionStatus: status });
        if (url.endsWith("/playback"))
          return hasGrant
            ? Promise.resolve({ playerUrl: "https://example.com/authorized-test-player" })
            : Promise.reject(new Error("Playback unavailable"));
        return Promise.resolve({});
      });
      const { queryByText, UNSAFE_queryByType } = renderWithNav({
        sessionId: "preview-check"
      });
      await act(async () => {});
      await waitFor(() =>
        expect(mockApiRequest).toHaveBeenCalledWith(
          "/api/lives/preview-check/hosted-status"
        )
      );
      expect(Boolean(UNSAFE_queryByType("GrowPathHostedLivePlayer"))).toBe(
        expectedPlayer
      );
      if (!isPublished) {
        expect(queryByText("private draft")).toBeTruthy();
        expect(queryByText("Share this stream")).toBeNull();
        expect(queryByText("End broadcast")).toBeNull();
      }
      expect(
        mockApiRequest.mock.calls.every(
          ([url, options]) =>
            !options?.method ||
            options.method === "GET" ||
            (url === "/api/lives/preview-check/playback" && options.method === "POST")
        )
      ).toBe(true);
    }
  );

  it("shows an attached premiere video without claiming its destination is missing", async () => {
    mockUseAuth.mockReturnValue({ user: { _id: "host-1" } });
    mockUseEntitlements.mockReturnValue({ can: () => false });
    mockApiRequest.mockResolvedValueOnce({
      _id: "premiere-1",
      owner: { id: "host-1" },
      title: "Garden premiere",
      sessionType: "premiere",
      sourceVideoId: "video-1",
      status: "draft",
      visibility: "private",
      isPublished: false,
      chatEnabled: true
    });

    const { getByTestId, getByText, queryByText } = renderWithNav({
      sessionId: "premiere-1"
    });

    await waitFor(() => expect(getByText("GrowPath video premiere")).toBeTruthy());
    expect(getByTestId("live-link-/videos/video-1")).toBeTruthy();
    expect(queryByText("No video destination is attached to this live yet.")).toBeNull();
  });

  it("shows the saved Commercial clock on the recipient session", async () => {
    mockUseAuth.mockReturnValue({ user: { _id: "user1" } });
    mockUseEntitlements.mockReturnValue({ can: () => false });
    mockApiRequest.mockResolvedValueOnce({
      _id: "live-1", title: "Scheduled demo", status: "scheduled",
      isPublished: true, startsAt: null,
      scheduledStart: "2027-01-19T19:15", timezone: "Asia/Kathmandu"
    });
    const view = renderWithNav({ sessionId: "live-1" });
    expect(await view.findByText("Starts 2027-01-19 19:15 (Asia/Kathmandu)")).toBeTruthy();
  });

  it("creates a personal task at the configured live-stream date", async () => {
    mockUseAuth.mockReturnValue({ user: { _id: "user1" } });
    mockUseEntitlements.mockReturnValue({ can: () => false });
    mockApiRequest.mockResolvedValueOnce({
      _id: "live-1",
      title: "Fruit tree pruning clinic",
      description: "Bring your pruning questions.",
      scheduledStart: "2026-08-02T18:00:00Z"
    });
    mockListPersonalGrows.mockResolvedValueOnce([
      { _id: "grow-fruit", status: "active" }
    ]);
    mockCreatePersonalTask.mockResolvedValueOnce({ _id: "task-live" });

    const { getByText } = renderWithNav({ sessionId: "live-1" });
    await waitFor(() => expect(getByText("Add live reminder to My Tasks")).toBeTruthy());
    fireEvent.press(getByText("Add live reminder to My Tasks"));

    await waitFor(() => {
      expect(mockCreatePersonalTask).toHaveBeenCalledWith(
        expect.objectContaining({
          growId: "grow-fruit",
          linkedLiveId: "live-1",
          dueDate: "2026-08-02T18:00:00Z",
          sourceType: "live_reminder",
          reminderPlan: { label: "1 hour before", channels: ["in_app"] }
        })
      );
      expect(getByText("Reminder task created")).toBeTruthy();
    });
  });

  it("resolves simultaneous inbox links and recovers a lost cancellation by reading only that Live", async () => {
    mockUseEntitlements.mockReturnValue({ can: () => false, mode: "personal" });
    mockUseAuth.mockReturnValue({ user: { id: "viewer-a" }, token: "session-a" });
    const reminder = "000000000000000000000091";
    const replay = "000000000000000000000092";
    const scheduledStart = "2026-12-30T16:00:00Z";
    const alerts = [reminder, replay].map((id, index) => ({
      id: "inbox-" + id,
      type: index ? "replay_available" : "live_reminder",
      title: index ? "Second replay" : "First reminder",
      sourceType: "live",
      sourceId: id,
      linkedLiveId: id,
      scheduledFor: scheduledStart,
      channel: "in_app",
      workspaceType: "personal",
      createdFromIntent: true,
      actionUrl: "/live-session?sessionId=" + (index ? reminder : replay)
    }));
    const first = "/api/lives/" + reminder;
    const second = "/api/lives/" + replay;
    let resolveStatus;
    let canceled = false;
    const writes = [];
    const replayUrl = "https://replay.example.invalid/second";
    mockApiRequest.mockImplementation(async (url, { method }) => {
      if (method !== "GET") writes.push([method, url]);
      if (url === "/api/notifications") return { items: alerts };
      if (url === "/api/courses/mine/live-events") return [];
      if (url === first) return { _id: reminder, title: "First Live", scheduledStart };
      if (url === second) return {
        _id: replay, title: "Second Live", scheduledStart, replayUrl,
        isPublished: true, status: "replay_available", broadcastMode: "external"
      };
      if (url === first + "/rsvp" && method === "GET") {
        if (canceled) return { rsvped: false };
        return new Promise((resolve) => { resolveStatus = resolve; });
      }
      if (url === first + "/rsvp" && method === "DELETE") {
        canceled = true;
        throw new Error("Reply lost");
      }
      if (url === second + "/rsvp" && method === "GET") return { rsvped: true };
      throw new Error("Unexpected request");
    });

    const inbox = render(<NotificationCenterRoute />);
    await inbox.findByText("First reminder");
    const links = inbox.getAllByTestId(/^live-link-\/live-session\?/);
    const params = links.map((link) => ({
      sessionId: link.props.href.split("?sessionId=")[1]
    }));
    expect(params).toEqual([{ sessionId: reminder }, { sessionId: replay }]);
    inbox.unmount();

    const detail = renderWithNav(params[0]);
    await detail.findByText("First Live");
    expect(detail.queryByLabelText("RSVP to live")).toBeNull();
    expect(detail.getByText("Checking RSVP...")).toBeTruthy();
    await act(async () => resolveStatus({ rsvped: true }));
    fireEvent.press(await detail.findByLabelText("Cancel live RSVP"));
    const check = await detail.findByText("Check RSVP again");
    expect(detail.queryByLabelText("Cancel live RSVP")).toBeNull();
    fireEvent.press(check);
    await detail.findByLabelText("RSVP to live");
    detail.showLive(params[1]);
    fireEvent.press(await detail.findByText("Open Replay"));
    expect(Linking.openURL).toHaveBeenCalledWith(replayUrl);
    expect(detail.getByLabelText("Cancel live RSVP")).toBeTruthy();
    expect(writes).toEqual([["DELETE", first + "/rsvp"]]);
  });

  it("keeps a failed or incomplete RSVP lookup read-only until a valid reply", async () => {
    mockUseEntitlements.mockReturnValue({ can: () => false });
    mockUseAuth.mockReturnValue({ user: { id: "viewer-a" }, token: "session-a" });
    mockApiRequest
      .mockResolvedValueOnce({ _id: "episode", title: "Episode" })
      .mockRejectedValueOnce(new Error("Offline"))
      .mockResolvedValueOnce({ rsvped: "false" })
      .mockResolvedValueOnce({ rsvped: true });
    const detail = renderWithNav({ sessionId: "episode" });
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const check = await detail.findByText("Check RSVP again");
      expect(detail.queryByLabelText("RSVP to live")).toBeNull();
      expect(detail.queryByLabelText("Cancel live RSVP")).toBeNull();
      fireEvent.press(check);
    }
    await detail.findByLabelText("Cancel live RSVP");
    expect(mockApiRequest.mock.calls.map(([url, options]) => [url, options.method])).toEqual([
      ["/api/lives/episode", "GET"],
      ...Array(3).fill(["/api/lives/episode/rsvp", "GET"])
    ]);
  });

  it("ignores a retained cancellation after another viewer opens the same episode", async () => {
    mockUseEntitlements.mockReturnValue({ can: () => false });
    mockUseAuth.mockReturnValue({ user: { id: "viewer-a" }, token: "session-a" });
    mockApiRequest
      .mockResolvedValueOnce({ _id: "episode", title: "First viewer" })
      .mockResolvedValueOnce({ rsvped: true })
      .mockResolvedValueOnce({ _id: "episode", title: "Second viewer" })
      .mockResolvedValueOnce({ rsvped: false });
    const detail = renderWithNav({ sessionId: "episode" });
    let oldAction = await detail.findByLabelText("Cancel live RSVP");
    while (oldAction && typeof oldAction.props.onPress !== "function") oldAction = oldAction.parent;
    const cancel = oldAction.props.onPress;
    expect(typeof cancel).toBe("function");
    mockUseAuth.mockReturnValue({ user: { id: "viewer-b" }, token: "session-b" });
    detail.showLive({ sessionId: "episode" });
    await detail.findByText("Second viewer");
    await act(async () => cancel());
    expect(mockApiRequest.mock.calls.map(([, options]) => options.method)).toEqual([
      "GET", "GET", "GET", "GET"
    ]);
    expect(detail.getByLabelText("RSVP to live")).toBeTruthy();
  });

  it("does not request an RSVP for an anonymous replay viewer", async () => {
    mockUseEntitlements.mockReturnValue({ can: () => false });
    mockUseAuth.mockReturnValue({ user: null, token: null });
    mockApiRequest.mockResolvedValueOnce({
      _id: "episode", title: "Replay", isPublished: true,
      status: "replay_available", broadcastMode: "external",
      replayUrl: "https://replay.example.invalid/public"
    });
    const detail = renderWithNav({ sessionId: "episode" });
    await detail.findByText("Open Replay");
    expect(detail.getByText("Sign in to RSVP.")).toBeTruthy();
    expect(mockApiRequest).toHaveBeenCalledTimes(1);
  });

  it("blocks a double cancellation and verifies an inconsistent response before another change", async () => {
    mockUseEntitlements.mockReturnValue({ can: () => false });
    mockUseAuth.mockReturnValue({ user: { id: "viewer-a" }, token: "session-a" });
    mockApiRequest
      .mockResolvedValueOnce({ _id: "episode", title: "Episode" })
      .mockResolvedValueOnce({ rsvped: true })
      .mockResolvedValueOnce({ rsvped: true })
      .mockResolvedValueOnce({ rsvped: false });
    const detail = renderWithNav({ sessionId: "episode" });
    let action = await detail.findByLabelText("Cancel live RSVP");
    while (action && typeof action.props.onPress !== "function") action = action.parent;
    const cancel = action.props.onPress;
    await act(async () => { await Promise.all([cancel(), cancel()]); });
    fireEvent.press(await detail.findByText("Check RSVP again"));
    await detail.findByLabelText("RSVP to live");
    expect(mockApiRequest.mock.calls.map(([, options]) => options.method)).toEqual([
      "GET", "GET", "DELETE", "GET"
    ]);
  });

  it("persists an RSVP and exposes the reminder-backed going state", async () => {
    mockUseAuth.mockReturnValue({ user: { _id: "user1" } });
    mockUseEntitlements.mockReturnValue({ can: () => false });
    mockApiRequest
      .mockResolvedValueOnce({
        _id: "live-rsvp",
        title: "Living Soil Q&A",
        scheduledStart: "2026-08-02T18:00:00Z"
      })
      .mockResolvedValueOnce({ rsvped: false })
      .mockResolvedValueOnce({ rsvped: true, rsvpCount: 1 });

    const { getByText } = renderWithNav({ sessionId: "live-rsvp" });
    await waitFor(() => expect(getByText("RSVP / Remind Me")).toBeTruthy());
    fireEvent.press(getByText("RSVP / Remind Me"));

    await waitFor(() => expect(getByText("Going · Cancel RSVP")).toBeTruthy());
    expect(mockApiRequest).toHaveBeenCalledWith("/api/lives/live-rsvp/rsvp", {
      method: "POST",
      body: {}
    });
  });

  it("ignores late detail and RSVP reads after another viewer opens the same Live", async () => {
    mockUseEntitlements.mockReturnValue({ can: () => false });
    mockUseAuth.mockReturnValue({ user: { id: "viewer-a" } });
    const params = { sessionId: "same-live" };
    let detail, status;
    mockApiRequest
      .mockImplementationOnce(() => new Promise((resolve) => { detail = resolve; }))
      .mockImplementationOnce(() => new Promise((resolve) => { status = resolve; }))
      .mockResolvedValueOnce({ _id: "same-live", title: "Current details" })
      .mockResolvedValueOnce({ rsvped: false });
    const view = renderWithNav(params);
    await waitFor(() => expect(mockApiRequest).toHaveBeenCalledTimes(2));
    mockUseAuth.mockReturnValue({ user: { id: "viewer-b" } });
    view.showLive(params);
    await waitFor(() => expect(view.getByText("Current details")).toBeTruthy());
    await act(async () => {
      status({ rsvped: true });
      detail({ _id: "same-live", title: "Earlier details" });
    });
    expect(view.queryByText("Earlier details")).toBeNull();
    expect(view.getByText("Current details")).toBeTruthy();
    expect(view.getByText("RSVP / Remind Me")).toBeTruthy();
    expect(mockApiRequest).toHaveBeenCalledTimes(4);
  });

  it.each([
    ["account", "viewer-b", "session-a", "live-a"],
    ["sign-in", "viewer-a", "session-b", "live-a"],
    ["episode", "viewer-a", "session-a", "live-b"]
  ])("stops old Live reminder and RSVP follow-ups after a change of %s", async (_, id, token, sessionId) => {
    mockUseEntitlements.mockReturnValue({ can: () => false });
    mockUseAuth.mockReturnValue({ user: { id: "viewer-a" }, token: "session-a" });
    const scheduledStart = "2026-08-02T18:00:00Z";
    let grows, rsvp;
    mockListPersonalGrows.mockImplementationOnce(() => new Promise((resolve) => { grows = resolve; }));
    mockCreatePersonalTask.mockResolvedValue({ _id: "current-task" });
    mockApiRequest
      .mockResolvedValueOnce({ _id: "live-a", title: "Earlier", scheduledStart, storefrontSlug: "garden" })
      .mockResolvedValueOnce({ rsvped: false })
      .mockImplementationOnce(() => new Promise((resolve) => { rsvp = resolve; }))
      .mockResolvedValueOnce({ _id: sessionId, title: "Current", scheduledStart })
      .mockResolvedValueOnce({ rsvped: false });
    const view = renderWithNav({ sessionId: "live-a" });
    await waitFor(() => expect(view.getByText("Earlier")).toBeTruthy());
    fireEvent.press(view.getByText("Add live reminder to My Tasks"));
    fireEvent.press(view.getByText("RSVP / Remind Me"));
    expect(mockListPersonalGrows).toHaveBeenCalledTimes(1);
    expect(mockApiRequest).toHaveBeenCalledWith("/api/lives/live-a/rsvp", { method: "POST", body: {} });
    mockUseAuth.mockReturnValue({ user: { id }, token });
    view.showLive({ sessionId });
    await waitFor(() => expect(view.getByText("Current")).toBeTruthy());
    await act(async () => {
      grows([{ id: "old-grow", status: "active" }]);
      rsvp({ rsvped: true });
    });
    expect(mockApiRequest).toHaveBeenCalledTimes(5);
    expect(mockCreatePersonalTask).not.toHaveBeenCalled();
    expect(mockRecordCommercialAnalyticsEvent).not.toHaveBeenCalledWith(
      expect.objectContaining({ eventType: "live_rsvp" })
    );
    expect(view.getByText("RSVP / Remind Me")).toBeTruthy();
    mockListPersonalGrows.mockResolvedValueOnce([{ id: "current-grow", status: "active" }]);
    fireEvent.press(view.getByText("Add live reminder to My Tasks"));
    await waitFor(() => expect(view.getByText("Reminder task created")).toBeTruthy());
    expect(mockCreatePersonalTask).toHaveBeenCalledTimes(1);
    expect(mockCreatePersonalTask).toHaveBeenCalledWith(
      expect.objectContaining({ growId: "current-grow", linkedLiveId: sessionId })
    );
  });

  it("keeps public campaign links on the public feed placement route", async () => {
    mockUseAuth.mockReturnValue({ user: { _id: "user1" } });
    mockUseEntitlements.mockReturnValue({ can: () => false });

    mockApiRequest.mockResolvedValueOnce({
      twitchChannel: "mychannel",
      title: "Public Session",
      linkedFeedCampaignId: "campaign-public"
    });

    const { getByTestId, queryByText } = renderWithNav();

    await waitFor(() => {
      expect(queryByText(/Public Session/i)).toBeTruthy();
    });

    expect(getByTestId("live-link-/feed?campaignId=campaign-public")).toBeTruthy();
  });

  it("hides moderation UI for non-admin", async () => {
    mockUseAuth.mockReturnValue({ user: { _id: "user1" } });
    mockUseEntitlements.mockReturnValue({ can: () => false });

    mockApiRequest.mockResolvedValueOnce({
      twitchChannel: "mychannel",
      title: "Session 1"
    });

    const { queryByText } = renderWithNav();

    await waitFor(() => {
      expect(queryByText(/Open Twitch Moderation/i)).toBeNull();
    });
  });

  it("hides moderation UI when no moderation URL is available", async () => {
    mockUseAuth.mockReturnValue({ user: { _id: "admin" } });
    mockUseEntitlements.mockReturnValue({
      can: (key) => key === "LIVE_SESSION_MODERATE"
    });

    mockApiRequest.mockResolvedValueOnce({
      twitchChannel: "mychannel",
      title: "Session 1"
    });

    const { queryByText } = renderWithNav();

    await waitFor(() => {
      expect(queryByText(/Session 1/i)).toBeTruthy();
      expect(queryByText(/Open Twitch Moderation/i)).toBeNull();
    });
  });

  it("lets a hosted-live owner rotate and save replacement OBS credentials", async () => {
    mockUseAuth.mockReturnValue({ user: { _id: "host-1" }, isAuthed: true });
    mockUseEntitlements.mockReturnValue({ can: () => false });
    mockApiRequest.mockImplementation((url, options = {}) => {
      if (url === "/api/lives/hosted-1" && options.method === "GET") {
        return Promise.resolve({
          _id: "hosted-1",
          owner: { id: "host-1" },
          title: "Garden walk",
          broadcastMode: "growpath",
          chatEnabled: false
        });
      }
      if (url === "/api/lives/hosted-1/rsvp") {
        return Promise.resolve({ rsvped: false });
      }
      if (url === "/api/lives/hosted-1/hosted-status") {
        return Promise.resolve({ lifecycle: "ready" });
      }
      if (url === "/api/lives/hosted-1/hosted-input/rotate") {
        return Promise.resolve({
          credentials: {
            rtmpsUrl: "rtmps://live.example.test/input",
            streamKey: "replacement-secret"
          },
          shownOnce: true
        });
      }
      return Promise.resolve({});
    });
    const alertSpy = jest.spyOn(Alert, "alert").mockImplementation(() => {});

    const { getByText } = renderWithNav({ sessionId: "hosted-1" });
    await waitFor(() => expect(getByText("Rotate OBS Stream Key")).toBeTruthy());
    fireEvent.press(getByText("Rotate OBS Stream Key"));

    expect(alertSpy).toHaveBeenCalledWith(
      "Rotate OBS stream key?",
      expect.stringContaining("stop working immediately"),
      expect.any(Array)
    );
    const actions = alertSpy.mock.calls.at(-1)[2];
    await act(async () => {
      await actions.find((action) => action.text === "Rotate key").onPress();
    });

    await waitFor(() => {
      expect(mockApiRequest).toHaveBeenCalledWith(
        "/api/lives/hosted-1/hosted-input/rotate",
        { method: "POST", body: {} }
      );
      expect(getByText("rtmps://live.example.test/input")).toBeTruthy();
      expect(getByText("replacement-secret")).toBeTruthy();
      expect(getByText("Copy replacement key")).toBeTruthy();
    });
  });

  it("uses a working browser confirmation before rotating hosted OBS credentials", async () => {
    mockUseAuth.mockReturnValue({ user: { _id: "host-1" }, isAuthed: true });
    mockUseEntitlements.mockReturnValue({ can: () => false });
    mockApiRequest.mockImplementation((url, options = {}) => {
      if (url === "/api/lives/hosted-1" && options.method === "GET") {
        return Promise.resolve({
          _id: "hosted-1",
          owner: { id: "host-1" },
          title: "Garden walk",
          broadcastMode: "growpath",
          chatEnabled: false
        });
      }
      if (url === "/api/lives/hosted-1/rsvp") {
        return Promise.resolve({ rsvped: false });
      }
      if (url === "/api/lives/hosted-1/hosted-status") {
        return Promise.resolve({ lifecycle: "ready" });
      }
      if (url === "/api/lives/hosted-1/hosted-input/rotate") {
        return Promise.resolve({
          credentials: {
            rtmpsUrl: "rtmps://live.example.test/input",
            streamKey: "replacement-secret"
          },
          shownOnce: true
        });
      }
      return Promise.resolve({});
    });

    const platformDescriptor = Object.getOwnPropertyDescriptor(Platform, "OS");
    const originalConfirm = globalThis.confirm;
    const confirmSpy = jest.fn(() => true);
    Object.defineProperty(Platform, "OS", { configurable: true, value: "web" });
    globalThis.confirm = confirmSpy;

    try {
      const { getByText } = renderWithNav({ sessionId: "hosted-1" });
      await waitFor(() => expect(getByText("Rotate OBS Stream Key")).toBeTruthy());
      fireEvent.press(getByText("Rotate OBS Stream Key"));

      expect(confirmSpy).toHaveBeenCalledWith(
        expect.stringContaining("current key will stop working immediately")
      );
      await waitFor(() => {
        expect(mockApiRequest).toHaveBeenCalledWith(
          "/api/lives/hosted-1/hosted-input/rotate",
          { method: "POST", body: {} }
        );
        expect(getByText("Copy replacement key")).toBeTruthy();
      });
    } finally {
      if (platformDescriptor) Object.defineProperty(Platform, "OS", platformDescriptor);
      else delete Platform.OS;
      globalThis.confirm = originalConfirm;
    }
  });

  it("ends a hosted broadcast through the atomic endpoint without unbinding first", async () => {
    mockUseAuth.mockReturnValue({ user: { _id: "host-1" }, isAuthed: true });
    mockUseEntitlements.mockReturnValue({ can: () => false });
    mockApiRequest.mockImplementation((url, options = {}) => {
      if (url === "/api/lives/hosted-end" && options.method === "GET") {
        return Promise.resolve({
          _id: "hosted-end",
          owner: { id: "host-1", displayName: "Host" },
          title: "Live garden walk",
          status: "live",
          isPublished: true,
          broadcastMode: "growpath",
          chatEnabled: false
        });
      }
      if (url === "/api/lives/hosted-end/rsvp") {
        return Promise.resolve({ rsvped: false });
      }
      if (url === "/api/lives/hosted-end/hosted-status") {
        return Promise.resolve({ lifecycle: "connected" });
      }
      if (url === "/api/lives/hosted-end/playback") return Promise.resolve({});
      if (url === "/api/lives/hosted-end/end" && options.method === "POST") {
        return Promise.resolve({
          ended: true,
          session: {
            _id: "hosted-end",
            owner: { id: "host-1", displayName: "Host" },
            title: "Live garden walk",
            status: "ended",
            isPublished: true,
            broadcastMode: "growpath",
            chatEnabled: false
          }
        });
      }
      return Promise.resolve({});
    });

    const { getByText } = renderWithNav({ sessionId: "hosted-end" });
    fireEvent.press(await waitFor(() => getByText("End broadcast")));

    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith("/api/lives/hosted-end/end", {
        method: "POST",
        body: {}
      })
    );
    expect(
      mockApiRequest.mock.calls.some(
        ([url, options]) =>
          url === "/api/lives/hosted-end/hosted-input" || options?.method === "DELETE"
      )
    ).toBe(false);
    expect(getByText("ended")).toBeTruthy();
  });

  it("keeps provider-stop recovery visible until the hosted input is confirmed stopped", async () => {
    mockUseAuth.mockReturnValue({ user: { _id: "host-1" }, isAuthed: true });
    mockUseEntitlements.mockReturnValue({ can: () => false });
    let endAttempts = 0;
    mockApiRequest.mockImplementation((url, options = {}) => {
      if (url === "/api/lives/hosted-retry" && options.method === "GET") {
        return Promise.resolve({
          _id: "hosted-retry",
          owner: { id: "host-1", displayName: "Host" },
          title: "Provider retry check",
          status: "live",
          isPublished: true,
          broadcastMode: "growpath",
          chatEnabled: false
        });
      }
      if (url === "/api/lives/hosted-retry/rsvp") {
        return Promise.resolve({ rsvped: false });
      }
      if (url === "/api/lives/hosted-retry/hosted-status") {
        return Promise.resolve({
          lifecycle: endAttempts ? "degraded" : "connected",
          providerStopPending: endAttempts === 1
        });
      }
      if (url === "/api/lives/hosted-retry/playback") return Promise.resolve({});
      if (url === "/api/lives/hosted-retry/end" && options.method === "POST") {
        endAttempts += 1;
        return Promise.resolve({
          session: {
            _id: "hosted-retry",
            owner: { id: "host-1", displayName: "Host" },
            title: "Provider retry check",
            status: "ended",
            isPublished: true,
            broadcastMode: "growpath",
            chatEnabled: false
          },
          providerStopPending: endAttempts === 1
        });
      }
      return Promise.resolve({});
    });

    const { getByText, queryByText } = renderWithNav({
      sessionId: "hosted-retry"
    });
    fireEvent.press(await waitFor(() => getByText("End broadcast")));

    await waitFor(() => expect(getByText("Retry provider stop")).toBeTruthy());
    expect(getByText("Video provider stop pending")).toBeTruthy();
    fireEvent.press(getByText("Retry provider stop"));

    await waitFor(() => expect(endAttempts).toBe(2));
    await waitFor(() => expect(queryByText("Video provider stop pending")).toBeNull());
  });

  it("lets the host explicitly start and end a scheduled outside-provider session", async () => {
    mockUseAuth.mockReturnValue({ user: { _id: "host-1" }, isAuthed: true });
    mockUseEntitlements.mockReturnValue({ can: () => false });
    mockApiRequest.mockImplementation((url, options = {}) => {
      if (url === "/api/lives/external-scheduled" && options.method === "GET") {
        return Promise.resolve({
          _id: "external-scheduled",
          owner: { id: "host-1", displayName: "Host" },
          title: "YouTube garden clinic",
          status: "scheduled",
          isPublished: true,
          broadcastMode: "external",
          streamPlatform: "youtube",
          externalWatchUrl: "https://youtube.example/live",
          chatEnabled: false
        });
      }
      if (url === "/api/lives/external-scheduled/rsvp") {
        return Promise.resolve({ rsvped: false });
      }
      if (url === "/api/lives/external-scheduled/start" && options.method === "POST") {
        return Promise.resolve({
          session: {
            _id: "external-scheduled",
            owner: { id: "host-1", displayName: "Host" },
            title: "YouTube garden clinic",
            status: "live",
            isPublished: true,
            broadcastMode: "external",
            streamPlatform: "youtube",
            externalWatchUrl: "https://youtube.example/live",
            chatEnabled: false
          }
        });
      }
      return Promise.resolve({});
    });

    const { getByText } = renderWithNav({ sessionId: "external-scheduled" });
    fireEvent.press(await waitFor(() => getByText("Start live session")));

    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith("/api/lives/external-scheduled/start", {
        method: "POST",
        body: {}
      })
    );
    expect(getByText("live")).toBeTruthy();
    expect(getByText("End broadcast")).toBeTruthy();
  });

  it("does not offer a manual start action for scheduled Twitch sessions", async () => {
    mockUseAuth.mockReturnValue({ user: { _id: "host-1" }, isAuthed: true });
    mockUseEntitlements.mockReturnValue({ can: () => false });
    mockApiRequest.mockImplementation((url, options = {}) => {
      if (url === "/api/lives/twitch-scheduled" && options.method === "GET") {
        return Promise.resolve({
          _id: "twitch-scheduled",
          owner: { id: "host-1", displayName: "Host" },
          title: "Scheduled Twitch clinic",
          status: "scheduled",
          isPublished: true,
          broadcastMode: "external",
          streamPlatform: "twitch",
          twitchChannel: "growpath",
          chatEnabled: false
        });
      }
      if (url === "/api/lives/twitch-scheduled/rsvp") {
        return Promise.resolve({ rsvped: false });
      }
      return Promise.resolve({});
    });

    const { getByText, queryByText } = renderWithNav({
      sessionId: "twitch-scheduled"
    });

    await waitFor(() => expect(getByText("End scheduled session")).toBeTruthy());
    expect(queryByText("Start live session")).toBeNull();
  });

  it("serializes start and end actions so their responses cannot race", async () => {
    mockUseAuth.mockReturnValue({ user: { _id: "host-1" }, isAuthed: true });
    mockUseEntitlements.mockReturnValue({ can: () => false });
    let resolveStart;
    let endCalls = 0;
    const startPromise = new Promise((resolve) => {
      resolveStart = resolve;
    });
    mockApiRequest.mockImplementation((url, options = {}) => {
      if (url === "/api/lives/external-race" && options.method === "GET") {
        return Promise.resolve({
          _id: "external-race",
          owner: { id: "host-1", displayName: "Host" },
          title: "Outside stream race check",
          status: "scheduled",
          isPublished: true,
          broadcastMode: "external",
          streamPlatform: "youtube",
          chatEnabled: false
        });
      }
      if (url === "/api/lives/external-race/rsvp") {
        return Promise.resolve({ rsvped: false });
      }
      if (url === "/api/lives/external-race/start" && options.method === "POST") {
        return startPromise;
      }
      if (url === "/api/lives/external-race/end" && options.method === "POST") {
        endCalls += 1;
        return Promise.resolve({ session: { status: "ended" } });
      }
      return Promise.resolve({});
    });

    const { getByText } = renderWithNav({ sessionId: "external-race" });
    fireEvent.press(await waitFor(() => getByText("Start live session")));
    fireEvent.press(getByText("End scheduled session"));

    expect(endCalls).toBe(0);
    await act(async () => {
      resolveStart({
        session: {
          _id: "external-race",
          owner: { id: "host-1", displayName: "Host" },
          title: "Outside stream race check",
          status: "live",
          isPublished: true,
          broadcastMode: "external",
          streamPlatform: "youtube",
          chatEnabled: false
        }
      });
    });
    await waitFor(() => expect(getByText("live")).toBeTruthy());
  });

  it("ignores a hosted-status poll that began before provider-stop recovery", async () => {
    mockUseAuth.mockReturnValue({ user: { _id: "host-1" }, isAuthed: true });
    mockUseEntitlements.mockReturnValue({ can: () => false });
    let resolveHostedStatus;
    let hostedStatusRequested = false;
    const hostedStatusPromise = new Promise((resolve) => {
      resolveHostedStatus = resolve;
    });
    mockApiRequest.mockImplementation((url, options = {}) => {
      if (url === "/api/lives/hosted-stale" && options.method === "GET") {
        return Promise.resolve({
          _id: "hosted-stale",
          owner: { id: "host-1", displayName: "Host" },
          title: "Stale poll check",
          status: "live",
          isPublished: true,
          broadcastMode: "growpath",
          chatEnabled: false
        });
      }
      if (url === "/api/lives/hosted-stale/rsvp") {
        return Promise.resolve({ rsvped: false });
      }
      if (url === "/api/lives/hosted-stale/hosted-status") {
        hostedStatusRequested = true;
        return hostedStatusPromise;
      }
      if (url === "/api/lives/hosted-stale/end" && options.method === "POST") {
        return Promise.resolve({
          session: {
            _id: "hosted-stale",
            owner: { id: "host-1", displayName: "Host" },
            title: "Stale poll check",
            status: "ended",
            isPublished: true,
            broadcastMode: "growpath",
            chatEnabled: false
          },
          providerStopPending: true
        });
      }
      return Promise.resolve({});
    });

    const { getByText } = renderWithNav({ sessionId: "hosted-stale" });
    await waitFor(() => expect(hostedStatusRequested).toBe(true));
    fireEvent.press(getByText("End broadcast"));
    await waitFor(() => expect(getByText("Retry provider stop")).toBeTruthy());

    await act(async () => {
      resolveHostedStatus({
        lifecycle: "connected",
        sessionStatus: "live",
        providerStopPending: false
      });
    });

    expect(getByText("Retry provider stop")).toBeTruthy();
  });

  it("uses hosted polling to refresh the canonical session status", async () => {
    mockUseAuth.mockReturnValue({ user: { _id: "host-1" }, isAuthed: true });
    mockUseEntitlements.mockReturnValue({ can: () => false });
    mockApiRequest.mockImplementation((url, options = {}) => {
      if (url === "/api/lives/hosted-promoted" && options.method === "GET") {
        return Promise.resolve({
          _id: "hosted-promoted",
          owner: { id: "host-1", displayName: "Host" },
          title: "Hosted status promotion",
          status: "scheduled",
          isPublished: true,
          broadcastMode: "growpath",
          chatEnabled: false
        });
      }
      if (url === "/api/lives/hosted-promoted/rsvp") {
        return Promise.resolve({ rsvped: false });
      }
      if (url === "/api/lives/hosted-promoted/hosted-status") {
        return Promise.resolve({
          lifecycle: "connected",
          sessionStatus: "live",
          providerStopPending: false
        });
      }
      if (url === "/api/lives/hosted-promoted/playback") return Promise.resolve({});
      return Promise.resolve({});
    });

    const { getByText, queryByText } = renderWithNav({
      sessionId: "hosted-promoted"
    });

    await waitFor(() => expect(getByText("live")).toBeTruthy());
    expect(queryByText("scheduled")).toBeNull();
    expect(getByText("End broadcast")).toBeTruthy();
  });

  it("shows the public creator identity and follow control", async () => {
    mockUseAuth.mockReturnValue({ user: { _id: "viewer-1" }, isAuthed: true });
    mockUseEntitlements.mockReturnValue({ can: () => false });
    mockApiRequest.mockResolvedValueOnce({
      _id: "creator-live",
      owner: {
        id: "creator-1",
        displayName: "Living Soil Labs",
        avatarUrl: "https://example.com/avatar.jpg"
      },
      title: "Soil clinic",
      status: "scheduled",
      isPublished: true
    });

    const { getByLabelText, getByText } = renderWithNav({ sessionId: "creator-live" });

    await waitFor(() => expect(getByText("Hosted by Living Soil Labs")).toBeTruthy());
    expect(getByLabelText("Follow creator-1")).toBeTruthy();
  });

  it("lets a signed-in non-owner open an exact live-session report", async () => {
    mockUseAuth.mockReturnValue({ user: { _id: "viewer-1" } });
    mockUseEntitlements.mockReturnValue({ can: () => false });
    mockApiRequest.mockResolvedValueOnce({
      _id: "live-report-1",
      ownerId: "owner-1",
      title: "Live soil questions"
    });

    const { getByLabelText } = renderWithNav({
      sessionId: "live-report-1"
    });

    await waitFor(() =>
      expect(getByLabelText("Report Live soil questions")).toBeTruthy()
    );
    fireEvent.press(getByLabelText("Report Live soil questions"));

    await waitFor(() =>
      expect(mockReportProps).toEqual(
        expect.objectContaining({
          visible: true,
          contentType: "liveSession",
          contentId: "live-report-1",
          contentTitle: "Live soil questions",
          targetUrl: "/live-session?sessionId=live-report-1"
        })
      )
    );
  });

  it("uses public Store search fallback for product links without a storefront slug", async () => {
    mockUseAuth.mockReturnValue({ user: { _id: "user1" } });
    mockUseEntitlements.mockReturnValue({ can: () => false });

    mockApiRequest.mockResolvedValueOnce({
      twitchChannel: "mychannel",
      title: "Session 1",
      relatedProductId: "product-1"
    });

    const { getByTestId, queryByText } = renderWithNav();

    await waitFor(() => {
      expect(queryByText(/Session 1/i)).toBeTruthy();
    });

    expect(getByTestId("live-link-/store?q=product-1")).toBeTruthy();
  });

  it("routes live product and course CTAs through storefront slug aliases", async () => {
    mockUseAuth.mockReturnValue({ user: { _id: "user1" } });
    mockUseEntitlements.mockReturnValue({ can: () => false });

    mockApiRequest.mockResolvedValueOnce({
      twitchChannel: "mychannel",
      title: "Session 1",
      linkedStorefrontSlug: "living-soil-labs",
      relatedProductId: "product-1",
      relatedCourseId: "course-1"
    });

    const { getByTestId, queryByText } = renderWithNav();

    await waitFor(() => {
      expect(queryByText(/Session 1/i)).toBeTruthy();
    });

    expect(
      getByTestId("live-link-/store/living-soil-labs/products/product-1")
    ).toBeTruthy();
    expect(
      getByTestId("live-link-/store/living-soil-labs/courses/course-1")
    ).toBeTruthy();
  });

  it("shows error if session not found", async () => {
    mockUseAuth.mockReturnValue({ user: { _id: "user1" } });
    mockUseEntitlements.mockReturnValue({ can: () => false });

    mockApiRequest.mockRejectedValueOnce(new Error("No session found"));

    const { getByRole, queryByText } = renderWithNav();

    await waitFor(() => {
      expect(queryByText("This live session is unavailable.")).toBeTruthy();
    });
    expect(getByRole("header", { name: "Live session unavailable" })).toHaveProp(
      "aria-level",
      2
    );
  });

  it("does not expose backend cast errors", async () => {
    mockUseAuth.mockReturnValue({ user: { _id: "user1" } });
    mockUseEntitlements.mockReturnValue({ can: () => false });
    mockApiRequest.mockRejectedValueOnce(
      new Error('Cast to ObjectId failed for value "session-1" at path "_id"')
    );

    const { queryByText } = renderWithNav({ sessionId: "bad-id" });

    await waitFor(() =>
      expect(queryByText("This live session is unavailable.")).toBeTruthy()
    );
    expect(queryByText(/Cast to ObjectId/i)).toBeNull();
  });
});
