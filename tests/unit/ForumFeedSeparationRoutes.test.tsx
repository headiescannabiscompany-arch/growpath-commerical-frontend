import React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";

import CommunitiesDirectoryRoute, {
  createStyles as createCommunitiesStyles
} from "@/app/communities";
import CommunityTab from "@/app/home/personal/(tabs)/community";
import ForumRoute from "@/app/home/personal/(tabs)/forum";
import ForumCodeRoute from "@/app/home/personal/(tabs)/forum/code";
import ForumNewPostRoute, {
  createStyles as createForumNewPostStyles
} from "@/app/home/personal/(tabs)/forum/new-post";

const mockListForumPosts = jest.fn();
const mockListVideoLibrary = jest.fn();
const mockListGuilds = jest.fn();
const mockListNotifications = jest.fn();
const mockListForumComments = jest.fn();
const mockAddForumComment = jest.fn();
const mockCreateForumPost = jest.fn();
const mockCreateGuild = jest.fn();
const mockReplace = jest.fn();
const mockRouter = {
  back: jest.fn(),
  push: jest.fn(),
  replace: mockReplace
};
let mockGrowInterests: Record<string, string[]> = {};
let mockCanForumPost = true;
let mockAuthState: any = {
  isAuthed: true,
  user: {
    id: "user-1",
    email: "grower@growpathai.com",
    growInterests: mockGrowInterests
  }
};

jest.mock("expo-router", () => {
  const React = require("react");
  const { Text } = require("react-native");
  return {
    Link: ({ children, href }: { children: React.ReactNode; href: any }) => {
      const value =
        typeof href === "string"
          ? href
          : `${href.pathname}?${new URLSearchParams(href.params || {}).toString()}`;
      return React.createElement(
        Text,
        { testID: `link-${value}`, accessibilityLabel: `link-${value}` },
        children
      );
    },
    useRouter: () => mockRouter,
    usePathname: () => "/forum",
    useLocalSearchParams: () => ({})
  };
});

jest.mock("expo-image-picker", () => ({
  requestMediaLibraryPermissionsAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
  MediaTypeOptions: { Images: "Images" }
}));

jest.mock("@/api/communitySocial", () => ({
  listForumPosts: (...args: any[]) => mockListForumPosts(...args),
  listGuilds: (...args: any[]) => mockListGuilds(...args),
  listNotifications: (...args: any[]) => mockListNotifications(...args),
  listForumComments: (...args: any[]) => mockListForumComments(...args),
  addForumComment: (...args: any[]) => mockAddForumComment(...args),
  markAllNotificationsRead: jest.fn(),
  markNotificationRead: jest.fn(),
  joinGuild: jest.fn(),
  leaveGuild: jest.fn(),
  createGuild: (...args: any[]) => mockCreateGuild(...args),
  createForumPost: (...args: any[]) => mockCreateForumPost(...args),
  postId: (post: any) => post.id || post._id || post.title
}));

jest.mock("@/api/videos", () => ({
  listVideoLibrary: (...args: any[]) => mockListVideoLibrary(...args)
}));

jest.mock("@/auth/AuthContext", () => ({
  useAuth: () =>
    mockAuthState.isAuthed === false
      ? mockAuthState
      : {
          ...mockAuthState,
          user: { ...mockAuthState.user, growInterests: mockGrowInterests }
        }
}));

jest.mock("@/components/feed/PersonalFeedPlacement", () => {
  const React = require("react");
  const { View } = require("react-native");
  return () => React.createElement(View, { testID: "personal-feed-placement" });
});

jest.mock("@/components/ScreenBoundary", () => {
  const React = require("react");
  const { Text, View } = require("react-native");
  return {
    ScreenBoundary: ({ children, showBack, backFallbackHref, name }: any) =>
      React.createElement(
        View,
        { testID: `screen-boundary-${name || "unknown"}` },
        showBack
          ? React.createElement(
              Text,
              { accessibilityLabel: `Shared back ${backFallbackHref}` },
              `Shared Back ${backFallbackHref}`
            )
          : null,
        children
      )
  };
});

jest.mock("@/components/layout/AppPage", () => {
  const React = require("react");
  const { View } = require("react-native");
  return ({ children, header }: any) => React.createElement(View, null, header, children);
});

jest.mock("@/entitlements", () => ({
  CAPABILITY_KEYS: {
    FORUM_VIEW: "forum_view",
    FORUM_POST: "forum_post"
  },
  useEntitlements: () => ({
    mode: "personal",
    can: (capability: string) => (capability === "forum_post" ? mockCanForumPost : true)
  })
}));

describe("Forum and feed separation copy", () => {
  beforeEach(() => {
    jest.resetAllMocks();
    mockListForumPosts.mockResolvedValue([]);
    mockListVideoLibrary.mockResolvedValue({
      videos: [],
      quota: {
        plan: "personal",
        limitBytes: 1024 * 1024 * 2,
        usedBytes: 1024 * 1024,
        remainingBytes: 1024 * 1024,
        externalSourcesConsumeStorage: false,
        growPathUploadsConsumeStorage: true
      },
      permissions: {
        canUpload: true,
        canPublish: true,
        canManage: true
      }
    });
    mockListGuilds.mockResolvedValue([]);
    mockListNotifications.mockResolvedValue([]);
    mockListForumComments.mockResolvedValue([]);
    mockAddForumComment.mockResolvedValue({ id: "comment-new" });
    mockCreateForumPost.mockResolvedValue({ id: "thread-new" });
    mockCreateGuild.mockResolvedValue({ id: "group-new" });
    mockCanForumPost = true;
    mockGrowInterests = { crops: ["Cannabis"], environment: ["Indoor"] };
    mockAuthState = {
      isAuthed: true,
      user: {
        id: "user-1",
        email: "grower@growpathai.com",
        growInterests: mockGrowInterests
      }
    };
  });

  it("frames the forum as discussion while feed placements stay campaigns", async () => {
    const screen = await render(<ForumRoute />);

    await waitFor(() => expect(mockListForumPosts).toHaveBeenCalled());
    expect(mockListForumPosts).toHaveBeenCalledWith(1, ["Cannabis"]);
    expect(screen.getByText("Forum / Q&A")).toBeTruthy();
    expect(screen.getByText("New Discussion")).toBeTruthy();
    expect(screen.getByText("Ask for Diagnosis Help")).toBeTruthy();
    const diagnosisComposer = screen.getByLabelText("Ask forum for diagnosis help");
    expect(diagnosisComposer).toBeTruthy();
    expect(Array.isArray(diagnosisComposer.props.style)).toBe(false);
    expect(screen.getByText("Share a Grow Update")).toBeTruthy();
    const growUpdateComposer = screen.getByLabelText("Share a grow update to forum");
    expect(growUpdateComposer).toBeTruthy();
    expect(Array.isArray(growUpdateComposer.props.style)).toBe(false);
    expect(screen.getByText("Forum Feed")).toBeTruthy();
    expect(screen.getByText("Forum videos")).toBeTruthy();
    expect(screen.getByText("1.0 MB used")).toBeTruthy();
    expect(screen.getByText("of 2.0 MB total")).toBeTruthy();
    expect(screen.getByText("Browse Videos")).toBeTruthy();
    expect(screen.getByText(/tagged by grow interests/)).toBeTruthy();
    expect(screen.getByText(/Discussion, Q&A, grow help/)).toBeTruthy();
    expect(screen.getByText(/campaign ads, not forum threads/)).toBeTruthy();
  });

  it("loads a separate unfiltered page for All Discussions", async () => {
    const matched = {
      id: "cannabis-thread",
      title: "Matched grow question",
      tags: ["Cannabis"]
    };
    const other = {
      id: "tomato-thread",
      title: "Tomato grow question",
      tags: ["Vegetables"]
    };
    mockListForumPosts
      .mockResolvedValueOnce([matched])
      .mockResolvedValueOnce([matched, other]);

    const screen = await render(<ForumRoute />);

    await waitFor(() => expect(screen.getByText("Matched grow question")).toBeTruthy());
    expect(mockListForumPosts).toHaveBeenCalledWith(1, ["Cannabis"]);
    expect(screen.queryByText("Tomato grow question")).toBeNull();

    await fireEvent.press(screen.getByLabelText("Show all forum posts"));

    await waitFor(() => {
      expect(mockListForumPosts).toHaveBeenCalledWith(1);
      expect(screen.getByText("Tomato grow question")).toBeTruthy();
    });
  });

  it("shows a retryable forum error instead of an empty feed", async () => {
    mockListForumPosts.mockRejectedValueOnce(new Error("Network down"));
    const screen = await render(<ForumRoute />);

    await waitFor(() => expect(screen.getByText("Forum could not load")).toBeTruthy());
    expect(screen.getByText("Network down")).toBeTruthy();
    expect(screen.getByLabelText("Retry loading forum posts")).toBeTruthy();
    expect(screen.queryByText("No posts yet.")).toBeNull();
  });

  it("shows a truthful signed-out Forum gate without calling the protected feed", async () => {
    mockAuthState = { isAuthed: false, user: null };

    const screen = await render(<ForumRoute />);

    await waitFor(() =>
      expect(screen.getByText("Sign in to browse Forum / Q&A")).toBeTruthy()
    );
    expect(mockListForumPosts).not.toHaveBeenCalled();
    expect(screen.getByTestId("link-/login")).toBeTruthy();
    expect(screen.getByTestId("link-/register")).toBeTruthy();
    expect(screen.queryByText("Forum could not load")).toBeNull();
    expect(screen.queryByText("Not authenticated")).toBeNull();
    expect(screen.queryByLabelText("Show forum posts for my grow interests")).toBeNull();
  });

  it("keeps the new forum post composer out of Feed / Campaigns", async () => {
    const screen = await render(<ForumNewPostRoute />);

    expect(screen.getByText("Shared Back /forum")).toBeTruthy();
    expect(screen.getByText("New Discussion")).toBeTruthy();
    expect(screen.getByText("Posting as User")).toBeTruthy();
    expect(screen.getByText("Workspace: personal")).toBeTruthy();
    expect(screen.getByText("Post audience — Grow Interests")).toBeTruthy();
    expect(screen.getByText(/Tier 1: What You Grow/)).toBeTruthy();
    expect(screen.getByText(/Environment/)).toBeTruthy();
    expect(screen.getByText(/Create a forum discussion or Q&A post/)).toBeTruthy();
    expect(screen.getByText(/promotions belong in Feed \/ Campaigns/)).toBeTruthy();
    expect(
      screen.getByPlaceholderText("Write your question or discussion...")
    ).toBeTruthy();
    expect(screen.getByText("New Discussion").props).toEqual(
      expect.objectContaining({ accessibilityRole: "header", "aria-level": 1 })
    );
    expect(screen.getByText("Posting as User").props).toEqual(
      expect.objectContaining({ accessibilityRole: "header", "aria-level": 2 })
    );
    expect(screen.getByText("Post audience — Grow Interests").props).toEqual(
      expect.objectContaining({ accessibilityRole: "header", "aria-level": 2 })
    );
    expect(screen.getByText("Tier 1: What You Grow").props).toEqual(
      expect.objectContaining({ accessibilityRole: "header", "aria-level": 3 })
    );
  });

  it("uses the active palette throughout the forum composer", () => {
    const palette = {
      page: "#0E141B",
      surface: "#151D27",
      surfaceMuted: "#1A2330",
      border: "#283545",
      text: "#F4F7FB",
      textMuted: "#C9D4DF",
      heroText: "#FFFFFF",
      accent: "#78AAFF",
      accentSoft: "#16263A",
      accentText: "#FFFFFF",
      link: "#78AAFF",
      warning: "#E3BE63"
    } as any;

    const styles = createForumNewPostStyles(palette);

    expect(styles.container.backgroundColor).toBe(palette.page);
    expect(styles.input).toEqual(
      expect.objectContaining({
        backgroundColor: palette.surface,
        borderColor: palette.border,
        color: palette.text
      })
    );
    expect(styles.identityCard.backgroundColor).toBe(palette.surfaceMuted);
    expect(styles.primaryBtn.backgroundColor).toBe(palette.accent);
    expect(styles.secondaryText.color).toBe(palette.link);
  });

  it("replaces the Free write form with a truthful read-only recovery", async () => {
    mockCanForumPost = false;

    const screen = await render(<ForumNewPostRoute />);

    expect(screen.getByText("Forum posting unavailable")).toBeTruthy();
    expect(
      screen.getByText(
        "Free accounts can read discussions and replies. Upgrade to Pro to create posts and comments."
      )
    ).toBeTruthy();
    expect(screen.queryByLabelText("Forum post title")).toBeNull();
    expect(screen.queryByLabelText("Toggle grow interest Cannabis")).toBeNull();
    expect(screen.queryByLabelText("Publish forum post")).toBeNull();
    expect(screen.queryByText("Back to Forum")).toBeNull();
    expect(screen.getByLabelText("Shared back /home/personal/community")).toBeTruthy();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("stores personal forum posts with user author identity", async () => {
    const screen = await render(<ForumNewPostRoute />);

    await fireEvent.changeText(screen.getByLabelText("Forum post title"), "Leaf edges");
    await fireEvent.changeText(
      screen.getByLabelText("Forum post body"),
      "What changed before this issue?"
    );
    expect(screen.getByLabelText("Toggle grow interest Cannabis")).toBeTruthy();
    expect(screen.getByLabelText("Toggle grow interest Indoor")).toBeTruthy();
    await fireEvent.press(screen.getByLabelText("Publish forum post"));

    await waitFor(() =>
      expect(mockCreateForumPost).toHaveBeenCalledWith({
        title: "Leaf edges",
        body: "What changed before this issue?",
        authorType: "user",
        authorId: "user-1",
        workspaceContext: "personal",
        photos: [],
        tags: ["Cannabis"],
        growInterests: ["Cannabis"]
      })
    );
    expect(mockReplace).toHaveBeenCalledWith({
      pathname: "/forum/post",
      params: { id: "thread-new" }
    });
  });

  it("keeps forum guidelines as a nested forum page with shared back behavior", async () => {
    const screen = await render(<ForumCodeRoute />);

    expect(screen.getByText("Shared Back /forum")).toBeTruthy();
    expect(screen.getByText("Forum Guidelines")).toBeTruthy();
  });

  it("labels the legacy communities route as a Forum/Q&A directory", async () => {
    mockListGuilds.mockResolvedValue([
      {
        id: "soil-group",
        name: "Living Soil Q&A",
        description: "Discussion for soil recipes and amendment timing.",
        memberCount: 8
      }
    ]);

    const screen = await render(<CommunitiesDirectoryRoute />);

    await waitFor(() => expect(mockListGuilds).toHaveBeenCalled());
    expect(screen.getByText("Forum Directory")).toBeTruthy();
    expect(
      screen.getByText(/Browse discussion groups by crop and workflow/)
    ).toBeTruthy();
    expect(screen.getByLabelText("Search forum groups")).toBeTruthy();
    expect(screen.getByText("Groups")).toBeTruthy();
    expect(screen.getByText("Join Group")).toBeTruthy();
    expect(screen.queryByText("Communities")).toBeNull();
    expect(screen.queryByText("Search communities")).toBeNull();
    expect(screen.getByText("Forum Directory").props).toEqual(
      expect.objectContaining({ accessibilityRole: "header", "aria-level": 1 })
    );
    expect(screen.getByText("Start a Forum group").props).toEqual(
      expect.objectContaining({ accessibilityRole: "header", "aria-level": 2 })
    );
    expect(screen.getByText("Living Soil Q&A").props).toEqual(
      expect.objectContaining({ accessibilityRole: "header", "aria-level": 2 })
    );
  });

  it("uses the active palette throughout the Forum Directory", () => {
    const palette = {
      heroText: "#FFFFFF",
      text: "#F4F7FB",
      textMuted: "#C9D4DF",
      surface: "#151D27",
      surfaceMuted: "#1A2330",
      surfaceStrong: "#202B39",
      border: "#283545",
      accent: "#78AAFF",
      accentSoft: "#16263A",
      accentText: "#FFFFFF",
      success: "#4ADE80",
      info: "#78AAFF"
    } as any;

    const styles = createCommunitiesStyles(palette);

    expect(styles.input).toEqual(
      expect.objectContaining({
        backgroundColor: palette.surface,
        borderColor: palette.border,
        color: palette.text
      })
    );
    expect(styles.summaryCard.backgroundColor).toBe(palette.surfaceMuted);
    expect(styles.privacyOption.backgroundColor).toBe(palette.surface);
    expect(styles.actionButton.backgroundColor).toBe(palette.accent);
    expect(styles.cardDesc.color).toBe(palette.textMuted);
  });

  it("uses forum group fallback copy in the shared directory", async () => {
    mockListGuilds.mockResolvedValue([
      {
        id: "unnamed-group",
        name: "",
        description: "A sparse backend forum group row.",
        memberCount: 0
      }
    ]);

    const screen = await render(<CommunitiesDirectoryRoute />);

    await waitFor(() => expect(mockListGuilds).toHaveBeenCalled());
    expect(screen.getByText("Forum group")).toBeTruthy();
    expect(screen.queryByText("Guild")).toBeNull();
  });

  it("creates a forum group from the canonical directory", async () => {
    const screen = await render(<CommunitiesDirectoryRoute />);

    await waitFor(() => expect(mockListGuilds).toHaveBeenCalledTimes(1));
    await fireEvent.press(screen.getByLabelText("Create forum group"));
    await fireEvent.changeText(
      screen.getByLabelText("Forum group name"),
      "Living Soil Builders"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Forum group description"),
      "Compare soil-building methods and evidence."
    );
    await fireEvent.changeText(
      screen.getByLabelText("Forum group topics"),
      "living soil, compost, amendments"
    );
    await fireEvent.press(screen.getByLabelText("Private forum group"));
    await fireEvent.press(screen.getByLabelText("Save new forum group"));

    await waitFor(() =>
      expect(mockCreateGuild).toHaveBeenCalledWith({
        name: "Living Soil Builders",
        description: "Compare soil-building methods and evidence.",
        topics: ["living soil", "compost", "amendments"],
        isPublic: false
      })
    );
    expect(mockListGuilds.mock.calls.length).toBeGreaterThan(1);
    expect(screen.getByText(/Living Soil Builders was created/)).toBeTruthy();
  });

  it("opens personal forum list posts through the shared forum detail route", async () => {
    mockListForumPosts.mockResolvedValue([
      {
        id: "thread-grow-help",
        title: "Leaf help",
        body: "What changed?",
        growInterests: ["Cannabis", "Indoor"],
        commentCount: 2,
        attachments: [{ url: "/uploads/forum-leaf.jpg" }]
      }
    ]);
    mockListForumComments.mockResolvedValue([
      {
        id: "comment-leaf",
        text: "Check the leaf underside and compare again tomorrow.",
        author: { name: "Soil Helper" }
      }
    ]);

    const screen = await render(<ForumRoute />);

    await waitFor(() => expect(screen.getByText("Leaf help")).toBeTruthy());
    expect(screen.queryByTestId("link-/forum/post?id=thread-grow-help")).toBeNull();
    expect(screen.getByText("Cannabis")).toBeTruthy();
    expect(screen.getByText("Indoor")).toBeTruthy();
    const photo = screen.getByLabelText("Expand forum post photo 1");
    expect(photo).toBeTruthy();
    await fireEvent.press(photo);
    expect(screen.getByLabelText("Close expanded forum photo")).toBeTruthy();
    await fireEvent.press(screen.getByLabelText("Show 2 replies for Leaf help"));
    await waitFor(() =>
      expect(mockListForumComments).toHaveBeenCalledWith("thread-grow-help")
    );
    expect(
      screen.getByText("Check the leaf underside and compare again tomorrow.")
    ).toBeTruthy();
    expect(screen.getByTestId("link-/forum/post?id=thread-grow-help")).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText("Reply to Leaf help"), "I will compare.");
    await fireEvent.press(screen.getByLabelText("Post reply to Leaf help"));
    await waitFor(() =>
      expect(mockAddForumComment).toHaveBeenCalledWith(
        "thread-grow-help",
        "I will compare."
      )
    );
  });

  it("defaults to matching grow interests while keeping an all-discussions escape hatch", async () => {
    mockGrowInterests = { crops: ["Fruit Trees"], environment: ["Outdoor"] };
    mockListForumPosts.mockResolvedValue([
      {
        id: "orchard",
        title: "Apple pruning",
        growInterests: { crops: ["Fruit Trees"] }
      },
      { id: "cannabis", title: "Indoor cannabis", growInterests: { crops: ["Cannabis"] } }
    ]);

    const screen = await render(<ForumRoute />);
    await waitFor(() => expect(screen.getByText("Apple pruning")).toBeTruthy());
    expect(screen.queryByText("Indoor cannabis")).toBeNull();

    await fireEvent.press(screen.getByLabelText("Show all forum posts"));
    expect(screen.getByText("Indoor cannabis")).toBeTruthy();
  });

  it("opens community forum previews through the shared forum detail route", async () => {
    mockListForumPosts.mockResolvedValue([
      {
        id: "thread-community-help",
        title: "Community help",
        body: "Need advice",
        author: { displayName: "GrowPath Gardener" },
        createdAt: "2026-07-21T12:00:00Z",
        growInterests: ["Living Soil"],
        photoUrls: ["/uploads/community-help.jpg"],
        likeCount: 4,
        commentCount: 2
      }
    ]);
    mockListForumComments.mockResolvedValue([
      {
        id: "community-comment",
        text: "Add the latest environment readings.",
        author: { name: "GrowPath Helper" }
      }
    ]);

    const screen = await render(<CommunityTab />);

    await waitFor(() => expect(screen.getByText("Community help")).toBeTruthy());
    expect(screen.queryByTestId("link-/forum/post?id=thread-community-help")).toBeNull();
    expect(screen.getByText("Start a Discussion")).toBeTruthy();
    expect(screen.getByText("Ask for Diagnosis Help")).toBeTruthy();
    const communityDiagnosisComposer = screen.getByLabelText(
      "Ask forum for diagnosis help"
    );
    expect(communityDiagnosisComposer).toBeTruthy();
    expect(Array.isArray(communityDiagnosisComposer.props.style)).toBe(false);
    expect(screen.getByText("Share a Grow Update")).toBeTruthy();
    const communityGrowUpdateComposer = screen.getByLabelText(
      "Share a grow update to forum"
    );
    expect(communityGrowUpdateComposer).toBeTruthy();
    expect(Array.isArray(communityGrowUpdateComposer.props.style)).toBe(false);
    expect(screen.getByText("Forum videos")).toBeTruthy();
    expect(screen.getByText("Forum lives")).toBeTruthy();
    expect(screen.getByText("Open Video Library")).toBeTruthy();
    expect(screen.getByText("Browse Videos")).toBeTruthy();
    expect(screen.getByText("Open Lives")).toBeTruthy();
    expect(screen.getByText("Open Live Studio")).toBeTruthy();
    expect(screen.getByText("Latest discussions")).toBeTruthy();
    expect(screen.getByText("GrowPath Gardener")).toBeTruthy();
    expect(screen.getByText("Living Soil")).toBeTruthy();
    expect(screen.getByText("4 likes")).toBeTruthy();
    expect(screen.getByText("Show 2 replies")).toBeTruthy();
    expect(screen.getByLabelText("Community help photo 1")).toBeTruthy();
    expect(screen.getByText("Explore beyond the Forum")).toBeTruthy();
    expect(screen.getByLabelText("Public Storefronts")).toBeTruthy();
    expect(screen.getByLabelText("Chronological Feed")).toBeTruthy();
    expect(screen.getByLabelText("Marketplace & Offers")).toBeTruthy();
    expect(screen.getByLabelText("Browse Discovery Directory")).toBeTruthy();
    expect(screen.queryByText("Unread")).toBeNull();
    expect(screen.queryByText("Inbox notifications")).toBeNull();
    expect(screen.queryByLabelText("Open notification settings")).toBeNull();
    expect(mockListNotifications).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByLabelText("Show 2 replies for Community help"));
    await waitFor(() =>
      expect(mockListForumComments).toHaveBeenCalledWith("thread-community-help")
    );
    expect(screen.getByText("Add the latest environment readings.")).toBeTruthy();
    expect(screen.getByTestId("link-/forum/post?id=thread-community-help")).toBeTruthy();
  });

  it("uses forum group wording for personal membership fallbacks", async () => {
    const screen = await render(<CommunityTab />);

    await waitFor(() => expect(mockListGuilds).toHaveBeenCalled());
    expect(screen.getByText("No forum groups returned.")).toBeTruthy();
    expect(screen.queryByText("No guilds returned.")).toBeNull();
  });
});
