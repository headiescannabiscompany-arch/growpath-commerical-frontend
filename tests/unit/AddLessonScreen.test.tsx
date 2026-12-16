import React from "react";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import { buildTouchEvent } from "@testing-library/react-native/dist/events/builders/common";
import { findEventHandler } from "@testing-library/react-native/dist/events/propagation";

// Dispatch through RNTL's enabled target inside the caller's act scope.
// The deferred request must stay pending until this test explicitly settles it.
function dispatchPendingPress(target: ReturnType<Awaited<ReturnType<typeof render>>["getByLabelText"]>) {
  const { handler } = findEventHandler(target, "press", { bubbles: true });
  if (!handler) throw new Error("Expected an enabled handler for the pending action");
  void handler(buildTouchEvent());
}

const mockAddLesson = jest.fn();
const mockPersistImageUris = jest.fn();
const mockUploadCourseMedia = jest.fn();
const mockDeleteCourseMediaAsset = jest.fn();
const mockAttachPhotos = jest.fn();
const mockLaunchLibrary = jest.fn();
const mockGetDocumentAsync = jest.fn();
let mockDocumentProps: any;
let mockMediaProps: any;
let mockVideoLibraryProps: any;
jest.mock("@/components/learning/FacilityLessonDocument", () => {
  const { Text } = require("react-native");
  return (props: any) => {
    mockDocumentProps = props;
    return <Text>Facility document uploads are temporarily unavailable</Text>;
  };
});

jest.mock("@/api/courses", () => ({
  addLesson: (...args: any[]) => mockAddLesson(...args)
}));

jest.mock("@/api/uploads", () => ({
  deleteCourseMediaAsset: (...args: any[]) => mockDeleteCourseMediaAsset(...args),
  uploadCourseMedia: (...args: any[]) => mockUploadCourseMedia(...args)
}));

jest.mock("@/entitlements", () => ({
  useEntitlements: () => ({ can: () => true })
}));

jest.mock("@/features/learning/learningAccess", () => ({
  getLearningAccess: () => ({ canCreateCourses: true, maxLessonsPerCourse: null })
}));

jest.mock("@/utils/photoUploads", () => ({
  persistImageUris: (...args: any[]) => mockPersistImageUris(...args),
  resolveImageUri: (uri: string) => uri
}));

jest.mock("@/utils/growPhotoAttachment", () => ({
  maybePromptAttachPhotosToGrow: (...args: any[]) => mockAttachPhotos(...args)
}));

jest.mock("@/components/ScreenContainer", () => {
  const { ScrollView } = require("react-native");
  return ({ children }: any) => <ScrollView>{children}</ScrollView>;
});

jest.mock("@/components/GrowInterestPicker", () => {
  const { View } = require("react-native");
  return () => <View />;
});

jest.mock("@/components/learning/LessonMediaSourceEditor", () => {
  const { View } = require("react-native");
  return (props: any) => {
    mockMediaProps = props;
    return <View testID="lesson-media-source-editor" />;
  };
});

jest.mock("@/components/videos/VideoLibraryPicker", () => {
  const React = require("react");
  const { Pressable, Text } = require("react-native");
  return (props: any) => {
    mockVideoLibraryProps = props;
    const { onSelect } = props;
    return (
      <Pressable
        accessibilityRole="button"
        onPress={() =>
          onSelect({
            id: "64f000000000000000000701",
            title: "Protected library video",
            mediaSource: {
              sourceType: "growpath_upload",
              provider: "growpath",
              providerLabel: "GrowPath upload",
              canonicalUrl: "/api/videos/uploads/64f000000000000000000702/object",
              originalUrl: "/api/videos/uploads/64f000000000000000000702/object",
              availabilityStatus: "available",
              embedCapability: "native"
            }
          })
        }
      >
        <Text>Select protected library video</Text>
      </Pressable>
    );
  };
});

jest.mock("expo-image-picker", () => ({
  MediaTypeOptions: { Images: "Images", Videos: "Videos" },
  launchImageLibraryAsync: (...args: any[]) => mockLaunchLibrary(...args)
}));

jest.mock("expo-document-picker", () => ({
  getDocumentAsync: (...args: any[]) => mockGetDocumentAsync(...args)
}));

describe("AddLessonScreen image uploads", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockDocumentProps = null;
    mockLaunchLibrary.mockResolvedValue({
      canceled: false,
      assets: [
        {
          uri: "file:///tmp/lesson.jpg",
          fileName: "lesson.jpg",
          mimeType: "image/jpeg"
        }
      ]
    });
    mockPersistImageUris.mockResolvedValue(["/uploads/lesson.jpg"]);
    mockUploadCourseMedia.mockImplementation(async (asset: any) => {
      const name = String(asset?.name || asset?.fileName || asset?.uri || "");
      if (/\.jpg$/i.test(name)) {
        return { url: "/api/course-media/64f000000000000000000711/file" };
      }
      if (/\.pdf$/i.test(name)) {
        return { url: "/api/course-media/64f000000000000000000712/file" };
      }
      return { url: "/api/course-media/64f000000000000000000713/file" };
    });
    mockGetDocumentAsync
      .mockResolvedValueOnce({
        canceled: false,
        assets: [
          {
            uri: "file:///tmp/lesson.pdf",
            name: "lesson.pdf",
            mimeType: "application/pdf"
          }
        ]
      })
      .mockResolvedValueOnce({
        canceled: false,
        assets: [
          {
            uri: "file:///tmp/lesson.mp3",
            name: "lesson.mp3",
            mimeType: "audio/mpeg"
          }
        ]
      });
    mockAttachPhotos.mockResolvedValue({ prompted: true, attached: false });
    mockAddLesson.mockResolvedValue({ _id: "lesson-1" });
    mockDeleteCourseMediaAsset.mockResolvedValue({ cleanupStatus: "released" });
  });

  it.each(["upload", "library"])(
    "uses replacement lesson source after selecting %s",
    async (source) => {
      const AddLessonScreen = require("@/screens/AddLessonScreen").default;
      const screen = await render(
        <AddLessonScreen
          route={{ params: { courseId: "course-1" } }}
          navigation={{ goBack: jest.fn() }}
        />
      );
      await fireEvent.changeText(screen.getByPlaceholderText("Title"), "Replacement");
      if (source === "upload") {
        await act(async () => {
          await mockMediaProps.onPickUpload();
        });
      } else {
        await fireEvent.press(screen.getByText("Select protected library video"));
      }
      await act(() =>
        mockMediaProps.onChange({
          ...mockMediaProps.value,
          sourceType: "youtube",
          originalUrl: "https://www.youtube.com/watch?v=abcdefghijk"
        })
      );
      await fireEvent.press(screen.getByLabelText("Save lesson"));
      await waitFor(() => expect(mockAddLesson).toHaveBeenCalledTimes(1));
      expect(mockUploadCourseMedia).not.toHaveBeenCalled();
      expect(mockAddLesson.mock.calls[0][1]).toEqual(
        expect.objectContaining({
          videoAssetId: "",
          externalVideoUrl: "https://www.youtube.com/watch?v=abcdefghijk",
          mediaSource: expect.objectContaining({ sourceType: "youtube" })
        })
      );
    }
  );

  it.each(["upload", "library"])(
    "preserves selected lesson source during metadata edits: %s",
    async (source) => {
      const AddLessonScreen = require("@/screens/AddLessonScreen").default;
      const screen = await render(
        <AddLessonScreen
          route={{ params: { courseId: "course-1" } }}
          navigation={{ goBack: jest.fn() }}
        />
      );
      await fireEvent.changeText(screen.getByPlaceholderText("Title"), "Metadata");
      if (source === "upload") {
        await act(async () => {
          await mockMediaProps.onPickUpload();
        });
      } else {
        await fireEvent.press(screen.getByText("Select protected library video"));
      }
      await act(() =>
        mockMediaProps.onChange({
          ...mockMediaProps.value,
          textSummary: "Revised summary"
        })
      );
      await fireEvent.press(screen.getByLabelText("Save lesson"));
      await waitFor(() => expect(mockAddLesson).toHaveBeenCalledTimes(1));
      expect(mockAddLesson.mock.calls[0][1].videoAssetId).toBe(
        source === "library" ? "64f000000000000000000701" : ""
      );
      expect(mockUploadCourseMedia).toHaveBeenCalledTimes(source === "upload" ? 1 : 0);
      expect(mockAddLesson.mock.calls[0][1].mediaSource.textSummary).toBe(
        "Revised summary"
      );
    }
  );

  it.each(["blank", "alias"])(
    "clear-and-paste Add payload keeps only visible media: %s",
    async (finish) => {
      const Screen = require("@/screens/AddLessonScreen").default;
      const save = mockAddLesson;
      save.mockResolvedValue({});
      const screen = await render(
        <Screen
          route={{
            params: {
              courseId: "course-1",
              lessonId: "lesson-1",
              lesson: { title: "Linked lesson" }
            }
          }}
          navigation={{ goBack: jest.fn() }}
        />
      );
      await fireEvent.changeText(screen.getByPlaceholderText("Title"), "Linked lesson");
      await act(() =>
        mockVideoLibraryProps.onSelect({
          id: "library-alias",
          mediaSource: {
            sourceType: "youtube",
            originalUrl: "https://youtu.be/abcdefghijk",
            creatorRightsConfirmed: true,
            captionsStatus: "provided",
            textSummary: "Reviewed source"
          }
        })
      );
      const original = mockMediaProps.value;
      await act(() =>
        mockMediaProps.onChange(
          {
            ...original,
            originalUrl: "",
            creatorRightsConfirmed: false,
            textSummary: ""
          },
          { preserveSelection: true }
        )
      );
      if (finish === "alias")
        await act(() =>
          mockMediaProps.onChange(
            { ...original, originalUrl: "https://www.youtube.com/watch?v=abcdefghijk" },
            { preserveSelection: true }
          )
        );
      await fireEvent.press(screen.getByLabelText("Save lesson"));
      await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
      const payload = save.mock.calls[0][1];
      expect(payload.videoAssetId).toBe(finish === "alias" ? "library-alias" : "");
      expect(payload.videoUrl).toBe(
        finish === "alias" ? "https://www.youtube.com/watch?v=abcdefghijk" : ""
      );
      if (finish === "alias")
        expect(payload.mediaSource.textSummary).toBe("Reviewed source");
      else expect(payload.mediaSource).toBeFalsy();
    }
  );

  it("save boundary locks media callbacks until the pending save settles", async () => {
    const Screen = require("@/screens/AddLessonScreen").default;
    const save = mockAddLesson;
    const picker = mockLaunchLibrary;
    let finish!: (value: any) => void;
    save.mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        })
    );
    const navigation = { goBack: jest.fn() };
    const screen = await render(
      <Screen
        route={{
          params: {
            courseId: "course-1",
            lessonId: "lesson-1",
            lesson: { title: "Saved title" }
          }
        }}
        navigation={navigation}
      />
    );
    await fireEvent.changeText(screen.getByPlaceholderText("Title"), "Saved title");
    await act(() =>
      mockMediaProps.onChange({
        ...mockMediaProps.value,
        sourceType: "youtube",
        originalUrl: "https://youtu.be/abcdefghijk"
      })
    );
    const original = mockMediaProps.value;
    await act(() => dispatchPendingPress(screen.getByLabelText("Save lesson")));
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    try {
      expect(mockMediaProps.disabled).toBe(true);
      expect(mockVideoLibraryProps.disabled).toBe(true);
      await act(() => {
        mockMediaProps.onChange({
          ...original,
          originalUrl: "https://youtu.be/lmnopqrstuv"
        });
        mockMediaProps.onRemove();
        mockVideoLibraryProps.onSelect({
          id: "replacement",
          videoUrl: "/uploads/replacement.mp4"
        });
      });
      await act(async () => {
        await mockMediaProps.onPickUpload();
      });
      expect(picker).not.toHaveBeenCalled();
      expect(mockMediaProps.value).toEqual(original);
      expect(navigation.goBack).not.toHaveBeenCalled();
    } finally {
      await act(async () => {
        finish({});
      });
    }
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
  });

  it("save boundary discards an already-open picker result during save", async () => {
    const Screen = require("@/screens/AddLessonScreen").default;
    const save = mockAddLesson;
    const picker = mockLaunchLibrary;
    let finish!: (value: any) => void;
    let finishPicker!: (value: any) => void;
    save.mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        })
    );
    picker.mockImplementation(
      () =>
        new Promise((resolve) => {
          finishPicker = resolve;
        })
    );
    const screen = await render(
      <Screen
        route={{
          params: {
            courseId: "course-1",
            lessonId: "lesson-1",
            lesson: { title: "Saved title" }
          }
        }}
        navigation={{ goBack: jest.fn() }}
      />
    );
    await fireEvent.changeText(screen.getByPlaceholderText("Title"), "Saved title");
    await act(() =>
      mockMediaProps.onChange({
        ...mockMediaProps.value,
        sourceType: "youtube",
        originalUrl: "https://youtu.be/abcdefghijk"
      })
    );
    const original = mockMediaProps.value;
    let picking!: Promise<void>;
    await act(() => {
      picking = mockMediaProps.onPickUpload();
    });
    await act(() => dispatchPendingPress(screen.getByLabelText("Save lesson")));
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    try {
      await act(async () => {
        finishPicker({
          canceled: false,
          assets: [{ uri: "file:///late.mp4", fileName: "late.mp4" }]
        });
        await picking;
      });
      expect(mockMediaProps.value).toEqual(original);
      expect(mockMediaProps.pendingUploadName).toBe("");
    } finally {
      await act(async () => {
        finish({});
      });
    }
  });

  it("replacement evidence is cleared when Add Lesson picks a new upload", async () => {
    const AddLessonScreen = require("@/screens/AddLessonScreen").default;
    const { lessonMediaPublishIssues } = require("@/features/learning/lessonMedia");
    const screen = await render(
      <AddLessonScreen
        route={{ params: { courseId: "course-1" } }}
        navigation={{ goBack: jest.fn() }}
      />
    );
    await fireEvent.changeText(screen.getByPlaceholderText("Title"), "Keep lesson title");
    await act(() =>
      mockMediaProps.onChange({
        ...mockMediaProps.value,
        originalUrl: "https://youtu.be/abcdefghijk",
        sourceType: "youtube",
        creatorRightsConfirmed: true,
        captionsStatus: "provided",
        transcriptStatus: "provided",
        textSummary: "Old video summary",
        title: "Old video",
        thumbnailUrl: "https://example.test/a.jpg",
        availabilityStatus: "available",
        availabilityNote: "Old check",
        lastCheckedAt: "2026-12-01T00:00:00Z"
      })
    );
    await act(async () => {
      await mockMediaProps.onPickUpload();
    });
    await fireEvent.press(screen.getByLabelText("Save lesson"));
    await waitFor(() => expect(mockAddLesson).toHaveBeenCalledTimes(1));
    const saved = mockAddLesson.mock.calls[0][1];
    expect(saved.title).toBe("Keep lesson title");
    expect(saved.mediaSource).toEqual(
      expect.objectContaining({
        creatorRightsConfirmed: false,
        captionsStatus: "unknown",
        transcriptStatus: "unknown",
        textSummary: "",
        title: "",
        thumbnailUrl: "",
        availabilityNote: "",
        availabilityStatus: "available"
      })
    );
    expect(lessonMediaPublishIssues(saved.mediaSource)).toEqual(
      expect.arrayContaining([
        "confirm creator rights or permission",
        "record captions or transcript status",
        "add a learner-visible text summary"
      ])
    );
  });

  it("attaches only the verified PDF without a second upload and blocks save while checking", async () => {
    const AddLessonScreen = require("@/screens/AddLessonScreen").default;
    const screen = await render(
      <AddLessonScreen
        route={{ params: { courseId: "course-1" } }}
        navigation={{ goBack: jest.fn() }}
        facilityWorkspace={{
          facilityId: "facility-1",
          permissions: { canEditLessons: true },
          api: { addLesson: mockAddLesson }
        }}
      />
    );
    await fireEvent.changeText(screen.getByPlaceholderText("Title"), "Verified PDF lesson");
    await act(() => mockDocumentProps.onBusy(true));
    await fireEvent.press(screen.getByLabelText("Save lesson"));
    expect(mockAddLesson).not.toHaveBeenCalled();
    await act(() => {
      mockDocumentProps.onReady("/api/course-media/64f000000000000000000712/file");
      mockDocumentProps.onBusy(false);
    });
    await fireEvent.press(screen.getByLabelText("Save lesson"));
    await waitFor(() =>
      expect(mockAddLesson).toHaveBeenCalledWith(
        "course-1",
        expect.objectContaining({
          pdfUrl: "/api/course-media/64f000000000000000000712/file"
        })
      )
    );
    expect(mockUploadCourseMedia).not.toHaveBeenCalled();
  });

  it.each([
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
  ])("saves verified Office media as a document, not PDF: %s", async (mimeType) => {
    const AddLessonScreen = require("@/screens/AddLessonScreen").default;
    const screen = await render(
      <AddLessonScreen
        route={{ params: { courseId: "course-1" } }}
        navigation={{ goBack: jest.fn() }}
        facilityWorkspace={{
          facilityId: "facility-1",
          permissions: { canEditLessons: true },
          api: { addLesson: mockAddLesson }
        }}
      />
    );
    await fireEvent.changeText(screen.getByPlaceholderText("Title"), "Synthetic Office lesson");
    const url = "/api/course-media/64f000000000000000000712/file";
    await act(() => {
      mockDocumentProps.onReady(url, { mimeType });
      mockDocumentProps.onReady(url, { mimeType });
    });
    await fireEvent.press(screen.getByLabelText("Save lesson"));
    await waitFor(() =>
      expect(mockAddLesson).toHaveBeenCalledWith(
        "course-1",
        expect.objectContaining({ pdfUrl: "", documentUrls: [url] })
      )
    );
    expect(mockUploadCourseMedia).not.toHaveBeenCalled();
  });
  it("uses the active palette, hierarchy, and named lesson fields", async () => {
    const { getThemePalette } = require("@/theme/appTheme");
    const {
      default: AddLessonScreen,
      createStyles
    } = require("@/screens/AddLessonScreen");
    const palette = getThemePalette("night", "dark");
    const styles = createStyles(palette);
    const screen = await render(
      <AddLessonScreen
        route={{ params: { courseId: "course-1" } }}
        navigation={{ goBack: jest.fn() }}
      />
    );

    expect(styles.input.backgroundColor).toBe(palette.surface);
    expect(styles.input.borderColor).toBe(palette.border);
    expect(styles.input.color).toBe(palette.text);
    expect(screen.getByRole("header", { name: "Add Lesson" }).props["aria-level"]).toBe(
      1
    );
    expect(screen.getByLabelText("Lesson title")).toBeTruthy();
    expect(screen.getByLabelText("Lesson order")).toBeTruthy();
    expect(screen.getByLabelText("Lesson text content")).toBeTruthy();
    expect(screen.getByLabelText("Lesson PDF URL")).toBeTruthy();
    expect(screen.getByLabelText("Save lesson")).toBeTruthy();
  });

  it("persists selected lesson images before saving", async () => {
    const AddLessonScreen = require("@/screens/AddLessonScreen").default;
    const navigation = { goBack: jest.fn() };
    const imageUrl = "/api/course-media/64f000000000000000000711/file";
    mockUploadCourseMedia.mockReset();
    mockUploadCourseMedia.mockResolvedValue({ url: imageUrl });
    const screen = await render(
      <AddLessonScreen
        route={{ params: { courseId: "course-1" } }}
        navigation={navigation}
      />
    );

    await fireEvent.press(screen.getByText("Add Images"));
    await waitFor(() => expect(mockLaunchLibrary).toHaveBeenCalled());
    await fireEvent.changeText(screen.getByPlaceholderText("Title"), "Lesson 1");
    await fireEvent.press(screen.getByText("Save Lesson"));

    await waitFor(() => expect(mockAddLesson).toHaveBeenCalled());
    expect(mockUploadCourseMedia).toHaveBeenCalledTimes(1);
    expect(mockUploadCourseMedia).toHaveBeenCalledWith(
      { uri: "file:///tmp/lesson.jpg", fileName: "lesson.jpg", mimeType: "image/jpeg" },
      {}
    );
    expect(mockPersistImageUris).not.toHaveBeenCalled();
    expect(mockAddLesson).toHaveBeenCalledWith(
      "course-1",
      expect.objectContaining({ imageUrls: [imageUrl] })
    );
    expect(mockAttachPhotos).not.toHaveBeenCalled();
  });

  it("uses Video Library and exact Facility scope for protected lesson media", async () => {
    const AddLessonScreen = require("@/screens/AddLessonScreen").default;
    const navigation = { goBack: jest.fn() };
    const facilityWorkspace = {
      facilityId: "facility-1",
      permissions: { canEditLessons: true },
      api: { addLesson: mockAddLesson }
    };
    const screen = await render(
      <AddLessonScreen
        route={{ params: { courseId: "course-1" } }}
        navigation={navigation}
        facilityWorkspace={facilityWorkspace}
      />
    );

    expect(screen.queryByText("Choose video to upload")).toBeNull();
    expect(screen.queryByLabelText("Upload lesson PDF")).toBeNull();
    expect(screen.queryByLabelText("Lesson PDF URL")).toBeNull();
    expect(
      screen.getByText(/Facility document uploads are temporarily unavailable/)
    ).toBeTruthy();
    mockGetDocumentAsync.mockReset();
    mockGetDocumentAsync.mockResolvedValue({
      canceled: false,
      assets: [
        {
          uri: "file:///tmp/lesson.mp3",
          name: "lesson.mp3",
          mimeType: "audio/mpeg"
        }
      ]
    });
    await fireEvent.press(screen.getByText("Select protected library video"));
    await fireEvent.press(screen.getByText("Add Images"));
    await waitFor(() => expect(mockLaunchLibrary).toHaveBeenCalled());
    await fireEvent.press(screen.getByText("Upload Audio"));
    await waitFor(() => expect(mockGetDocumentAsync).toHaveBeenCalledTimes(1));

    await fireEvent.changeText(screen.getByPlaceholderText("Title"), "Media Lesson");
    await fireEvent.press(screen.getByText("Save Lesson"));

    await waitFor(() => expect(mockAddLesson).toHaveBeenCalled());
    expect(mockPersistImageUris).not.toHaveBeenCalled();
    expect(mockUploadCourseMedia).toHaveBeenCalledTimes(2);
    for (const call of mockUploadCourseMedia.mock.calls) {
      expect(call[1]).toEqual({
        workspaceType: "facility",
        workspaceId: "facility-1"
      });
    }
    expect(mockAddLesson).toHaveBeenCalledWith(
      "course-1",
      expect.objectContaining({
        videoAssetId: "64f000000000000000000701",
        videoUrl: "/api/videos/uploads/64f000000000000000000702/object",
        mediaSource: expect.objectContaining({
          sourceType: "growpath_upload",
          canonicalUrl: "/api/videos/uploads/64f000000000000000000702/object",
          availabilityStatus: "available"
        }),
        imageUrls: ["/api/course-media/64f000000000000000000711/file"],
        pdfUrl: "",
        audioUrl: "/api/course-media/64f000000000000000000713/file"
      })
    );
  });

  it("releases newly uploaded Facility media when lesson creation fails", async () => {
    const AddLessonScreen = require("@/screens/AddLessonScreen").default;
    const facilityWorkspace = {
      facilityId: "facility-1",
      permissions: { canEditLessons: true },
      api: { addLesson: mockAddLesson }
    };
    mockUploadCourseMedia.mockResolvedValue({
      assetId: "64f000000000000000000799",
      url: "/api/course-media/64f000000000000000000799/file"
    });
    mockAddLesson.mockRejectedValue(new Error("draft save failed"));
    const screen = await render(
      <AddLessonScreen
        route={{ params: { courseId: "course-1" } }}
        navigation={{ goBack: jest.fn() }}
        facilityWorkspace={facilityWorkspace}
      />
    );

    await fireEvent.press(screen.getByText("Add Images"));
    await waitFor(() => expect(mockLaunchLibrary).toHaveBeenCalled());
    await fireEvent.changeText(screen.getByPlaceholderText("Title"), "Failed media lesson");
    await fireEvent.press(screen.getByText("Save Lesson"));

    await waitFor(() =>
      expect(mockDeleteCourseMediaAsset).toHaveBeenCalledWith("64f000000000000000000799")
    );
  });

  it("waits for every Facility upload before cleaning a successful peer after failure", async () => {
    const AddLessonScreen = require("@/screens/AddLessonScreen").default;
    const facilityWorkspace = {
      facilityId: "facility-1",
      permissions: { canEditLessons: true },
      api: { addLesson: mockAddLesson }
    };
    mockLaunchLibrary.mockResolvedValue({
      canceled: false,
      assets: [
        {
          uri: "file:///tmp/rejected.jpg",
          fileName: "rejected.jpg",
          mimeType: "image/jpeg"
        },
        {
          uri: "file:///tmp/slow-success.jpg",
          fileName: "slow-success.jpg",
          mimeType: "image/jpeg"
        }
      ]
    });
    let resolveSlowUpload: (value: any) => void = () => {};
    mockUploadCourseMedia.mockImplementation((asset: any) => {
      if (String(asset?.fileName || "").includes("rejected")) {
        return Promise.reject(new Error("one upload failed"));
      }
      return new Promise((resolve) => {
        resolveSlowUpload = resolve;
      });
    });
    const screen = await render(
      <AddLessonScreen
        route={{ params: { courseId: "course-1" } }}
        navigation={{ goBack: jest.fn() }}
        facilityWorkspace={facilityWorkspace}
      />
    );

    await fireEvent.press(screen.getByText("Add Images"));
    await waitFor(() => expect(mockLaunchLibrary).toHaveBeenCalled());
    await fireEvent.changeText(screen.getByPlaceholderText("Title"), "Partial upload");
    await act(() => {
      dispatchPendingPress(screen.getByText("Save Lesson"));
    });
    await waitFor(() => expect(mockUploadCourseMedia).toHaveBeenCalledTimes(2));
    expect(mockDeleteCourseMediaAsset).not.toHaveBeenCalled();

    await act(async () => {
      resolveSlowUpload({
        assetId: "64f000000000000000000798",
        url: "/api/course-media/64f000000000000000000798/file"
      });
    });

    await waitFor(() =>
      expect(mockDeleteCourseMediaAsset).toHaveBeenCalledWith("64f000000000000000000798")
    );
    expect(mockAddLesson).not.toHaveBeenCalled();
  });
});
