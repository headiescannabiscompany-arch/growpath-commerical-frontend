import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import * as ImagePicker from "expo-image-picker";
import { createVideo, uploadVideoFile } from "@/api/videos";

const mockListVideoLibrary = jest.fn();
const mockSearchVideos = jest.fn();
const mockDeleteVideo = jest.fn();
const mockSetParams = jest.fn();
let mockMode = "personal";
let mockFacilityId: string | null = null;
let mockUserId = "user-1";
let mockReady = true;
let mockHydrating = false;
let mockBootstrapError: any = null;
let mockTab = "library";
const mockRetryMe = jest.fn();
let mockFrom: string | undefined;
const mockAppPage = jest.fn();
let mockUseRealMediaSourceEditor = false;

jest.mock("expo-router", () => ({
  useLocalSearchParams: () => ({ tab: mockTab, from: mockFrom }),
  useRouter: () => ({
    back: jest.fn(),
    push: jest.fn(),
    setParams: mockSetParams
  })
}));

jest.mock("expo-image-picker", () => ({
  requestMediaLibraryPermissionsAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
  MediaTypeOptions: { Videos: "videos" }
}));

jest.mock("@/auth/AuthContext", () => ({
  useAuth: () => ({
    isAuthed: true,
    isHydrating: mockHydrating,
    retryMe: mockRetryMe,
    user: { id: mockUserId, email: "member@example.com" }
  })
}));

jest.mock("@/entitlements", () => ({
  useEntitlements: () => ({
    mode: mockMode,
    plan: mockMode === "facility" ? "facility" : "free",
    facilityId: mockFacilityId,
    ready: mockReady,
    bootstrapError: mockBootstrapError,
    can: () => true
  })
}));

jest.mock("@/api/videos", () => ({
  abortVideoUpload: jest.fn(),
  createVideo: jest.fn(),
  deleteVideo: (...args: any[]) => mockDeleteVideo(...args),
  updateVideo: jest.fn(),
  searchVideos: (...args: any[]) => mockSearchVideos(...args),
  listVideoLibrary: (...args: any[]) => mockListVideoLibrary(...args),
  uploadVideoFile: jest.fn()
}));

jest.mock("@/components/layout/AppPage", () => ({
  __esModule: true,
  default: (props: any) => {
    mockAppPage(props);
    const { header, children } = props;
    const MockView = require("react-native").View;
    return (
      <MockView>
        {header}
        {children}
      </MockView>
    );
  }
}));
jest.mock("@/components/layout/AppCard", () => ({
  __esModule: true,
  default: ({ children }: any) => {
    const MockView = require("react-native").View;
    return <MockView>{children}</MockView>;
  }
}));
jest.mock("@/components/InlineError", () => ({
  InlineError: () => null
}));
jest.mock("@/components/learning/LessonMediaSourceEditor", () => ({
  __esModule: true,
  default: (props: any) => {
    if (mockUseRealMediaSourceEditor) {
      const SourceEditor = jest.requireActual("@/components/learning/LessonMediaSourceEditor").default;
      return <SourceEditor {...props} />;
    }
    const MockText = require("react-native").Text;
    return <MockText>Video source editor</MockText>;
  }
}));
jest.mock("@/components/videos/VideoCard", () => ({
  __esModule: true,
  default: ({ video, onDelete }: any) => {
    const {
      Pressable: MockPressable,
      Text: MockText,
      View: MockView
    } = require("react-native");
    return (
      <MockView>
        <MockText>{video.title}</MockText>
        {onDelete ? (
          <MockPressable
            accessibilityLabel={`Remove ${video.title}`}
            onPress={() => onDelete(video)}
          >
            <MockText>Remove</MockText>
          </MockPressable>
        ) : null}
      </MockView>
    );
  }
}));

import VideosRoute, { createVideosRouteStyles } from "@/app/videos";
import { getThemePalette } from "@/theme/appTheme";

jest.setTimeout(15000);

describe("universal Videos route", () => {
  beforeEach(() => {
    mockMode = "personal";
    mockFacilityId = null;
    mockUserId = "user-1";
    mockReady = true;
    mockHydrating = false;
    mockBootstrapError = null;
    mockTab = "library";
    mockFrom = undefined;
    mockAppPage.mockClear();
    mockUseRealMediaSourceEditor = false;
    jest.mocked(ImagePicker.requestMediaLibraryPermissionsAsync).mockReset();
    jest.mocked(ImagePicker.launchImageLibraryAsync).mockReset();
    jest.mocked(uploadVideoFile).mockReset();
    jest.mocked(createVideo).mockReset();
    mockRetryMe.mockReset();
    mockListVideoLibrary.mockReset();
    mockSearchVideos.mockReset();
    mockDeleteVideo.mockReset();
    mockDeleteVideo.mockResolvedValue({ deleted: true });
  });

  async function createdVideo(
    input: Parameters<typeof createVideo>[0]
  ): ReturnType<typeof createVideo> {
    const workspaceType = input.workspaceType ?? "personal";
    return {
      video: {
        ...input,
        id: "new-video",
        workspaceType,
        owner: { id: mockUserId, displayName: "Video author", workspaceType },
        description: input.description ?? "",
        visibility: input.visibility ?? "private",
        status: input.status ?? "draft",
        thumbnailUrl: input.thumbnailUrl ?? "",
        durationSeconds: input.durationSeconds ?? 0,
        tags: input.tags ?? [],
        growInterests: input.growInterests ?? [],
        cannabisSpecific: input.cannabisSpecific ?? false
      },
      quota: undefined,
      storageCleanupWarning: ""
    };
  }

  function libraryResult(title = "Current video") {
    return {
      videos: [{ id: title, title, uploaderUserId: mockUserId, status: "draft" }],
      quota: { usedBytes: 1024, limitBytes: 2048, remainingBytes: 1024 },
      permissions: { canUpload: true, canPublish: true, canManage: true }
    };
  }

  it("saves a replacement video URL instead of a superseded Video Studio upload", async () => {
    mockUseRealMediaSourceEditor = true;
    mockListVideoLibrary.mockResolvedValue(libraryResult());
    jest.mocked(ImagePicker.requestMediaLibraryPermissionsAsync).mockResolvedValueOnce({
      granted: true
    } as ImagePicker.MediaLibraryPermissionResponse);
    jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValueOnce({
      canceled: false,
      assets: [{ uri: "file:///old-video.mp4", fileName: "old-video.mp4", width: 160, height: 90 }]
    });
    jest.mocked(uploadVideoFile).mockResolvedValueOnce({
      assetId: "old-video-asset", url: "/uploads/old-video.mp4"
    } as Awaited<ReturnType<typeof uploadVideoFile>>);
    jest.mocked(createVideo).mockImplementationOnce(createdVideo);
    await render(<VideosRoute />);
    await screen.findByText("Current video");

    await fireEvent.changeText(screen.getByLabelText("Video title"), "Replacement video");
    await fireEvent.press(screen.getByLabelText("Video provider: GrowPath upload"));
    await fireEvent.press(screen.getByLabelText("Choose GrowPath lesson video upload"));
    await screen.findByText("Selected: old-video.mp4");
    await fireEvent.press(screen.getByLabelText("Video provider: YouTube"));
    await fireEvent.changeText(
      screen.getByLabelText("Lesson video page URL"),
      "https://www.youtube.com/watch?v=abcdefghijk"
    );
    await fireEvent.press(screen.getByText("Add Draft"));

    await waitFor(() => expect(createVideo).toHaveBeenCalledWith(
      expect.objectContaining({
        mediaSource: expect.objectContaining({ sourceType: "youtube", providerVideoId: "abcdefghijk" }),
        storageBytes: 0
      })
    ));
    expect(uploadVideoFile).not.toHaveBeenCalled();
  });

  it("keeps the Video Studio upload key when retrying the same pending file", async () => {
    mockUseRealMediaSourceEditor = true;
    mockListVideoLibrary.mockResolvedValue(libraryResult());
    const file = { uri: "file:///pending.mp4", fileName: "pending.mp4", width: 160, height: 90 };
    jest.mocked(ImagePicker.requestMediaLibraryPermissionsAsync).mockResolvedValueOnce({
      granted: true
    } as ImagePicker.MediaLibraryPermissionResponse);
    jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValueOnce({
      canceled: false,
      assets: [file]
    });
    jest.mocked(uploadVideoFile)
      .mockRejectedValueOnce(new Error("Temporary upload failure"))
      .mockResolvedValueOnce({
        assetId: "stored-file", url: "/uploads/pending.mp4"
      } as Awaited<ReturnType<typeof uploadVideoFile>>);
    jest.mocked(createVideo).mockImplementationOnce(createdVideo);
    await render(<VideosRoute />);
    await screen.findByText("Current video");

    await fireEvent.changeText(screen.getByLabelText("Video title"), "First title");
    await fireEvent.press(screen.getByLabelText("Video provider: GrowPath upload"));
    await fireEvent.press(screen.getByLabelText("Choose GrowPath lesson video upload"));
    await screen.findByText("Selected: pending.mp4");
    await fireEvent.press(screen.getByText("Add Draft"));
    await screen.findByText("Add Draft");
    await fireEvent.changeText(screen.getByLabelText("Lesson video display title"), "Updated title");
    await fireEvent.press(screen.getByText("Add Draft"));
    await waitFor(() => expect(createVideo).toHaveBeenCalledTimes(1));

    const [initial, retry] = jest.mocked(uploadVideoFile).mock.calls;
    expect(initial?.[3]?.clientUploadKey).toMatch(/^video_/);
    expect(retry?.[3]?.clientUploadKey).toBe(initial?.[3]?.clientUploadKey);
    expect(initial?.[0]).toEqual(file);
    expect(retry?.[0]).toEqual(file);
  });

  it.each(["personal-more", "https://example.com", undefined])(
    "keeps explicit More entry separate from ordinary library history for %j",
    async (from) => {
      mockFrom = from;
      mockListVideoLibrary.mockResolvedValue(libraryResult());
      await render(<VideosRoute />);
      await screen.findByText("Current video");
      expect(mockAppPage).toHaveBeenCalledWith(
        expect.objectContaining({
          backFallbackHref: from === "personal-more" ? "/home/personal/more" : undefined,
          preferBackFallback: from === "personal-more"
        })
      );
      expect(mockListVideoLibrary).toHaveBeenCalled();
    }
  );

  it("does not claim an empty library or expose the writer after a failed read; retry recovers", async () => {
    mockListVideoLibrary.mockRejectedValueOnce(new Error("offline"));
    mockListVideoLibrary.mockResolvedValueOnce(libraryResult());
    await render(<VideosRoute />);
    await screen.findByText("Video library unavailable");
    expect(screen.queryByText("This workspace has no videos yet.")).toBeNull();
    expect(screen.queryByText(/0 B used/)).toBeNull();
    expect(screen.queryByText("Add a video")).toBeNull();
    await fireEvent.press(screen.getByLabelText("Retry video library"));
    await screen.findByText("Current video");
    expect(screen.getByText("1 KB used of 2 KB")).toBeTruthy();
  });

  it.each([false, true])(
    "retains the More return while access is unresolved (failed=%s)",
    async (failed) => {
      mockFrom = "personal-more";
      mockReady = false;
      mockHydrating = !failed;
      mockBootstrapError = failed ? new Error("offline") : null;
      await render(<VideosRoute />);
      expect(mockAppPage).toHaveBeenCalledWith(
        expect.objectContaining({
          backFallbackHref: "/home/personal/more",
          preferBackFallback: true
        })
      );
      expect(mockListVideoLibrary).not.toHaveBeenCalled();
      expect(screen.queryByText("Add a video")).toBeNull();
    }
  );

  it("waits for access readiness without requesting a library or rendering unknown quota", async () => {
    mockHydrating = true;
    mockReady = false;
    mockListVideoLibrary.mockResolvedValue(libraryResult());
    const view = await render(<VideosRoute />);
    expect(mockListVideoLibrary).not.toHaveBeenCalled();
    expect(screen.queryByText(/0 B used/)).toBeNull();
    mockHydrating = false;
    mockReady = true;
    await view.rerender(<VideosRoute />);
    await screen.findByText("Current video");
  });

  it("offers a single-flight retry for unresolved access instead of a library read", async () => {
    mockReady = false;
    mockBootstrapError = new Error("offline");
    mockRetryMe.mockReturnValue(new Promise(() => {}));
    await render(<VideosRoute />);
    await fireEvent.press(screen.getByLabelText("Retry video access"));
    await fireEvent.press(screen.getByLabelText("Retry video access"));
    expect(mockRetryMe).toHaveBeenCalledTimes(1);
    expect(mockListVideoLibrary).not.toHaveBeenCalled();
  });

  it.each(["account", "facility"])(
    "clears the previous library and unfinished form on %s change",
    async (change) => {
      mockListVideoLibrary.mockResolvedValueOnce(libraryResult("Previous private video"));
      let finish: (value: any) => void = () => {};
      mockListVideoLibrary.mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finish = resolve;
          })
      );
      const view = await render(<VideosRoute />);
      await screen.findByText("Previous private video");
      await fireEvent.changeText(
        screen.getByLabelText("Video title"),
        "Unsubmitted private draft"
      );
      if (change === "account") mockUserId = "user-2";
      else {
        mockMode = "facility";
        mockFacilityId = "facility-2";
      }
      await view.rerender(<VideosRoute />);
      expect(screen.queryByText("Previous private video")).toBeNull();
      expect(screen.queryByDisplayValue("Unsubmitted private draft")).toBeNull();
      await act(async () => finish(libraryResult("New workspace video")));
      await screen.findByText("New workspace video");
      expect(screen.getByLabelText("Video title").props.value).toBe("");
    }
  );

  it("ignores a late previous-account library response", async () => {
    let finishOld: (value: any) => void = () => {};
    mockListVideoLibrary.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishOld = resolve;
        })
    );
    mockListVideoLibrary.mockResolvedValueOnce(libraryResult("New account video"));
    const view = await render(<VideosRoute />);
    mockUserId = "user-2";
    await view.rerender(<VideosRoute />);
    await screen.findByText("New account video");
    await act(async () => finishOld(libraryResult("Old account video")));
    expect(screen.queryByText("Old account video")).toBeNull();
  });

  it("does not replace newer discovery results with a late search", async () => {
    mockTab = "discover";
    let finishOld: (value: any) => void = () => {};
    mockSearchVideos.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishOld = resolve;
        })
    );
    mockSearchVideos.mockResolvedValueOnce([{ id: "new", title: "New search result" }]);
    await render(<VideosRoute />);
    await fireEvent.changeText(screen.getByLabelText("Search videos"), "new");
    await screen.findByText("New search result");
    await act(async () => finishOld([{ id: "old", title: "Old search result" }]));
    expect(screen.queryByText("Old search result")).toBeNull();
    expect(screen.getByText("New search result")).toBeTruthy();
  });

  it("rejects missing storage information instead of displaying plan-default zero usage", async () => {
    mockListVideoLibrary.mockResolvedValue({
      videos: [],
      permissions: { canUpload: true }
    });
    await render(<VideosRoute />);
    await screen.findByText("Video library unavailable");
    expect(screen.queryByText(/0 B used/)).toBeNull();
    expect(screen.queryByText("Add a video")).toBeNull();
  });

  it("keeps an unfinished same-workspace draft through a tab change and read retry", async () => {
    mockListVideoLibrary.mockResolvedValueOnce(libraryResult());
    mockListVideoLibrary.mockRejectedValueOnce(new Error("offline"));
    let finishRetry: (value: any) => void = () => {};
    mockListVideoLibrary.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishRetry = resolve;
        })
    );
    mockSearchVideos.mockResolvedValue([]);
    await render(<VideosRoute />);
    await screen.findByText("Current video");
    await fireEvent.changeText(screen.getByLabelText("Video title"), "Keep this draft");
    await fireEvent.press(screen.getByText("Discover Videos"));
    await screen.findByText("No accessible videos match this search.");
    await fireEvent.press(screen.getByText("My / Workspace Library"));
    await screen.findByText("Video library unavailable");
    const retry = screen.getByLabelText("Retry video library");
    await fireEvent.press(retry);
    await fireEvent.press(retry);
    expect(mockListVideoLibrary).toHaveBeenCalledTimes(3);
    await act(async () => finishRetry(libraryResult()));
    await screen.findByDisplayValue("Keep this draft");
  });

  it("ignores a late library failure after switching to discovery", async () => {
    let failOld: (value: any) => void = () => {};
    mockListVideoLibrary.mockImplementationOnce(
      () =>
        new Promise((_resolve, reject) => {
          failOld = reject;
        })
    );
    mockSearchVideos.mockResolvedValue([{ id: "public", title: "Published result" }]);
    await render(<VideosRoute />);
    await fireEvent.press(screen.getByText("Discover Videos"));
    await screen.findByText("Published result");
    await act(async () => failOld(new Error("late failure")));
    expect(screen.queryByText("Video search unavailable")).toBeNull();
    expect(screen.getByText("Published result")).toBeTruthy();
  });

  it("uses the active Night palette for the shared library and writer surfaces", () => {
    const palette = getThemePalette("night", "dark");
    const styles = createVideosRouteStyles(palette);

    expect(styles.pageTitle.color).toBe(palette.text);
    expect(styles.libraryMetric.backgroundColor).toBe(palette.card);
    expect(styles.libraryMetricValue.color).toBe(palette.text);
    expect(styles.input.backgroundColor).toBe(palette.surface);
    expect(styles.choice.borderColor).toBe(palette.border);
    expect(styles.primaryButton.backgroundColor).toBe(palette.accent);
  });

  it("gives a Free personal account its library and truthful storage", async () => {
    mockListVideoLibrary.mockResolvedValue({
      videos: [
        {
          id: "video-1",
          title: "My garden video",
          status: "draft",
          visibility: "public"
        }
      ],
      quota: {
        plan: "free",
        usedBytes: 100 * 1024 * 1024,
        limitBytes: 500 * 1024 * 1024,
        remainingBytes: 400 * 1024 * 1024
      },
      permissions: { canUpload: true, canPublish: true, canManage: true }
    });

    await render(<VideosRoute />);

    await waitFor(() => {
      expect(screen.getByText("My garden video")).toBeTruthy();
    });
    expect(screen.getByText("100 MB used of 500 MB")).toBeTruthy();
    expect(screen.getByText("Add a video")).toBeTruthy();
    expect(screen.getByText("Video grow interests")).toBeTruthy();
    expect(screen.getByLabelText("Toggle grow interest Cannabis")).toBeTruthy();
    expect(mockListVideoLibrary).toHaveBeenCalledWith("personal", undefined);
  });

  it("does not send a Facility ID when the user switches to Commercial", async () => {
    mockMode = "commercial";
    mockFacilityId = "facility-1";
    mockListVideoLibrary.mockResolvedValue({
      videos: [],
      quota: {
        plan: "commercial",
        usedBytes: 0,
        limitBytes: 100 * 1024 * 1024 * 1024,
        remainingBytes: 100 * 1024 * 1024 * 1024
      },
      permissions: { canUpload: true, canPublish: true, canManage: true }
    });

    await render(<VideosRoute />);

    await waitFor(() => {
      expect(screen.getByText("Commercial video storage")).toBeTruthy();
    });
    expect(mockListVideoLibrary).toHaveBeenCalledWith("commercial", undefined);
  });

  it("lets the library switch between the full workspace and the user's uploads", async () => {
    mockListVideoLibrary.mockResolvedValue({
      videos: [
        {
          id: "mine-1",
          uploaderUserId: "user-1",
          title: "My garden video",
          status: "draft",
          visibility: "public"
        },
        {
          id: "team-1",
          uploaderUserId: "user-2",
          title: "Team update",
          status: "published",
          visibility: "followers"
        }
      ],
      quota: {
        plan: "free",
        usedBytes: 100 * 1024 * 1024,
        limitBytes: 500 * 1024 * 1024,
        remainingBytes: 400 * 1024 * 1024
      },
      permissions: { canUpload: true, canPublish: true, canManage: true }
    });

    await render(<VideosRoute />);

    await waitFor(() => {
      expect(screen.getByText("My garden video")).toBeTruthy();
    });
    expect(screen.getByText("Team update")).toBeTruthy();

    await fireEvent.press(screen.getByText("My uploads"));

    await waitFor(() => {
      expect(screen.getByText("My garden video")).toBeTruthy();
      expect(screen.queryByText("Team update")).toBeNull();
    });
  });

  it("keeps a Facility viewer read-only in the shared library", async () => {
    mockMode = "facility";
    mockFacilityId = "facility-1";
    mockListVideoLibrary.mockResolvedValue({
      videos: [],
      quota: {
        plan: "facility",
        usedBytes: 0,
        limitBytes: 100 * 1024 * 1024 * 1024,
        remainingBytes: 100 * 1024 * 1024 * 1024
      },
      permissions: { canUpload: false, canPublish: false, canManage: false }
    });

    await render(<VideosRoute />);

    await waitFor(() => {
      expect(
        screen.getByText(/Your Facility role can watch and follow videos/)
      ).toBeTruthy();
    });
    expect(screen.queryByText("Add a video")).toBeNull();
    expect(mockListVideoLibrary).toHaveBeenCalledWith("facility", "facility-1");
  });

  it("lets Facility staff remove their own unpublished draft", async () => {
    mockMode = "facility";
    mockFacilityId = "facility-1";
    mockListVideoLibrary.mockResolvedValue({
      videos: [
        {
          id: "staff-draft",
          uploaderUserId: "user-1",
          title: "Staff training draft",
          status: "draft",
          visibility: "facility_internal"
        }
      ],
      quota: {
        plan: "facility",
        usedBytes: 0,
        limitBytes: 100 * 1024 * 1024 * 1024,
        remainingBytes: 100 * 1024 * 1024 * 1024
      },
      permissions: { canUpload: true, canPublish: false, canManage: false }
    });

    await render(<VideosRoute />);

    await waitFor(() => {
      expect(screen.getByText("Staff training draft")).toBeTruthy();
    });
    await fireEvent.press(screen.getByLabelText("Remove Staff training draft"));
    await waitFor(() => {
      expect(
        screen.getByLabelText("Confirm removal of Staff training draft")
      ).toBeTruthy();
    });
    await fireEvent.press(screen.getByLabelText("Confirm removal of Staff training draft"));
    await waitFor(() => {
      expect(mockDeleteVideo).toHaveBeenCalledWith(
        "staff-draft",
        "facility",
        "facility-1"
      );
    });
  });
});
