import React from "react";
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
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import { buildTouchEvent } from "@testing-library/react-native/dist/events/builders/common";
import { findEventHandler } from "@testing-library/react-native/dist/events/propagation";
import { StyleSheet } from "react-native";

import EditLessonScreen, { createStyles } from "@/screens/EditLessonScreen";
import { getThemePalette } from "@/theme/appTheme";

jest.mock("@/theme/appTheme", () => {
  const actual = jest.requireActual("@/theme/appTheme");
  return {
    ...actual,
    useAppTheme: () => ({ palette: actual.getThemePalette("night", "dark") })
  };
});
jest.mock("@/entitlements", () => ({
  useEntitlements: () => ({ can: () => true })
}));
jest.mock("@/features/learning/learningAccess", () => ({
  getLearningAccess: () => ({ canCreateCourses: true })
}));
jest.mock("@/components/ScreenContainer", () => {
  const { ScrollView } = require("react-native");
  return function MockScreenContainer({ children }: any) {
    return <ScrollView>{children}</ScrollView>;
  };
});
jest.mock(
  "@/components/GrowInterestPicker",
  () =>
    function MockPicker() {
      return null;
    }
);
jest.mock(
  "@/components/learning/LessonMediaSourceEditor",
  () =>
    function MockMediaEditor(props: any) {
      mockMediaProps = props;
      return null;
    }
);
jest.mock(
  "@/components/videos/VideoLibraryPicker",
  () =>
    function MockVideoPicker(props: any) {
      mockVideoLibraryProps = props;
      return null;
    }
);
jest.mock(
  "@/components/feed/PersonalFeedPlacement",
  () =>
    function MockFeed() {
      return null;
    }
);
jest.mock("@/api/courses", () => ({ updateLesson: jest.fn() }));
jest.mock("@/api/uploads", () => ({ uploadCourseMedia: jest.fn() }));
jest.mock("expo-image-picker", () => ({
  MediaTypeOptions: { Videos: "Videos" },
  launchImageLibraryAsync: jest.fn()
}));

describe("EditLessonScreen theme", () => {
  it("adds an Office document without replacing the saved PDF or previous documents", async () => {
    const FacilityEditor = require("@/screens/EditLessonScreen").default;
    const save = jest.fn().mockResolvedValue({});
    const pdf = "/api/course-media/64f000000000000000000710/file";
    const old = "/api/course-media/64f000000000000000000711/file";
    const url = "/api/course-media/64f000000000000000000712/file";
    const screen = await render(
      <FacilityEditor
        route={{
          params: {
            courseId: "course-1",
            lessonId: "lesson-1",
            lesson: { title: "Office lesson", pdfUrl: pdf, documentUrls: [old] }
          }
        }}
        navigation={{ goBack: jest.fn() }}
        facilityWorkspace={{
          facilityId: "facility-1",
          permissions: { canEditLessons: true },
          api: { updateLesson: save }
        }}
      />
    );
    await screen.findByDisplayValue("Office lesson");
    await act(() => {
      mockDocumentProps.onReady(url, {
        mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      });
      mockDocumentProps.onReady(url, {
        mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      });
    });
    await fireEvent.press(screen.getByLabelText("Save lesson changes"));
    await waitFor(() =>
      expect(save).toHaveBeenCalledWith(
        "course-1",
        "lesson-1",
        expect.objectContaining({ pdfUrl: pdf, documentUrls: [old, url] })
      )
    );
  });
  it.each([false, true])(
    "preserves old PDF unless a verified replacement is selected: %s",
    async (replace) => {
      const FacilityEditor = require("@/screens/EditLessonScreen").default;
      const save = jest.fn().mockResolvedValue({});
      const original = "/api/course-media/64f000000000000000000710/file";
      const replacement = "/api/course-media/64f000000000000000000712/file";
      const screen = await render(
        <FacilityEditor
          route={{
            params: {
              courseId: "course-1",
              lessonId: "lesson-1",
              lesson: { id: "lesson-1", title: "PDF lesson", pdfUrl: original }
            }
          }}
          navigation={{ goBack: jest.fn() }}
          facilityWorkspace={{
            facilityId: "facility-1",
            permissions: { canEditLessons: true },
            api: { updateLesson: save }
          }}
        />
      );
      await screen.findByDisplayValue("PDF lesson");
      if (replace) await act(() => mockDocumentProps.onReady(replacement));
      await fireEvent.press(screen.getByLabelText("Save lesson changes"));
      await waitFor(() =>
        expect(save).toHaveBeenCalledWith(
          "course-1",
          "lesson-1",
          expect.objectContaining({ pdfUrl: replace ? replacement : original })
        )
      );
    }
  );
  it("renders loaded lesson fields with the Night palette and derives Day styles", async () => {
    const nightPalette = getThemePalette("night", "dark");
    const dayPalette = getThemePalette("day", "light");
    const screen = await render(
      <EditLessonScreen
        route={{
          params: {
            lessonId: "lesson-1",
            lesson: { id: "lesson-1", title: "Edit me", order: 2, content: "Body" }
          }
        }}
        navigation={{ goBack: jest.fn() }}
      />
    );

    const title = await screen.findByDisplayValue("Edit me");
    const heading = screen.getByText("Edit Lesson");

    expect(StyleSheet.flatten(heading.props.style).color).toBe(nightPalette.text);
    expect(StyleSheet.flatten(title.props.style)).toEqual(
      expect.objectContaining({
        backgroundColor: nightPalette.surface,
        borderColor: nightPalette.border,
        color: nightPalette.text
      })
    );
    expect(title.props.placeholderTextColor).toBe(nightPalette.textMuted);
    expect(screen.getByText("PDF URL")).toBeTruthy();

    const dayStyles = createStyles(dayPalette);
    expect(dayStyles.header.color).toBe(dayPalette.text);
    expect(dayStyles.helpText.color).toBe(dayPalette.textMuted);
    expect(dayStyles.input).toEqual(
      expect.objectContaining({
        backgroundColor: dayPalette.surface,
        borderColor: dayPalette.border,
        color: dayPalette.text
      })
    );
    expect(dayStyles.btn.backgroundColor).toBe(dayPalette.accent);
    expect(dayStyles.btnText.color).toBe(dayPalette.accentText);
  });

  it("preserves unsaved lesson edits when the parent supplies a new navigation object", async () => {
    const lesson = {
      id: "lesson-1",
      title: "Saved title",
      order: 2,
      content: "Saved body"
    };
    const route = { params: { lessonId: "lesson-1", lesson } };
    const screen = await render(
      <EditLessonScreen route={route} navigation={{ goBack: jest.fn() }} />
    );

    await fireEvent.changeText(await screen.findByDisplayValue("Saved title"), "Unsaved title");
    expect(screen.getByDisplayValue("Unsaved title")).toBeTruthy();

    await screen.rerender(
      <EditLessonScreen route={route} navigation={{ goBack: jest.fn() }} />
    );

    expect(screen.getByDisplayValue("Unsaved title")).toBeTruthy();
    expect(screen.queryByDisplayValue("Saved title")).toBeNull();
  });

  it("does not offer unscanned document authoring in a Facility lesson", async () => {
    const screen = await render(
      <EditLessonScreen
        route={{
          params: {
            courseId: "course-1",
            lessonId: "lesson-1",
            lesson: {
              id: "lesson-1",
              title: "Facility lesson",
              order: 1,
              content: "Body",
              pdfUrl: "/api/course-media/64f000000000000000000777/file"
            }
          }
        }}
        navigation={{ goBack: jest.fn() }}
        facilityWorkspace={
          {
            facilityId: "facility-1",
            permissions: { canEditLessons: true },
            api: { updateLesson: jest.fn() }
          } as any
        }
      />
    );

    expect(await screen.findByDisplayValue("Facility lesson")).toBeTruthy();
    expect(screen.queryByText("PDF URL")).toBeNull();
    expect(
      screen.getByText(/Facility document uploads are temporarily unavailable/)
    ).toBeTruthy();
  });
});

describe("EditLessonScreen media selection", () => {
  it.each(["blank", "alias"])(
    "clear-and-paste Edit payload keeps only visible media: %s",
    async (finish) => {
      const Screen = require("@/screens/EditLessonScreen").default;
      const save = require("@/api/courses").updateLesson;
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
      await screen.findByDisplayValue("Linked lesson");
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
      await fireEvent.press(screen.getByLabelText("Save lesson changes"));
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

  // Dispatch the enabled press without waiting for the deliberately held request.
  function dispatchPendingPress(target: ReturnType<Awaited<ReturnType<typeof render>>["getByLabelText"]>) {
    const { handler } = findEventHandler(target, "press", { bubbles: true });
    if (!handler) throw new Error("Expected an enabled handler for the pending action");
    void handler(buildTouchEvent());
  }

  it("save boundary locks media callbacks until the pending save settles", async () => {
    const Screen = require("@/screens/EditLessonScreen").default;
    const save = require("@/api/courses").updateLesson;
    const picker = require("expo-image-picker").launchImageLibraryAsync;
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
    await screen.findByDisplayValue("Saved title");
    await act(() =>
      mockMediaProps.onChange({
        ...mockMediaProps.value,
        sourceType: "youtube",
        originalUrl: "https://youtu.be/abcdefghijk"
      })
    );
    const original = mockMediaProps.value;
    await act(() => dispatchPendingPress(screen.getByLabelText("Save lesson changes")));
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
    const Screen = require("@/screens/EditLessonScreen").default;
    const save = require("@/api/courses").updateLesson;
    const picker = require("expo-image-picker").launchImageLibraryAsync;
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
    await screen.findByDisplayValue("Saved title");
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
    await act(() => dispatchPendingPress(screen.getByLabelText("Save lesson changes")));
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

  it("replacement evidence keeps the library association for an equivalent URL", async () => {
    const { updateLesson } = require("@/api/courses");
    updateLesson.mockResolvedValue({});
    const screen = await render(
      <EditLessonScreen
        route={{
          params: {
            lessonId: "lesson-1",
            lesson: {
              title: "Same source",
              videoAssetId: "library-1",
              mediaSource: {
                sourceType: "youtube",
                originalUrl: "https://youtu.be/abcdefghijk",
                creatorRightsConfirmed: true,
                captionsStatus: "provided",
                textSummary: "Existing summary",
                availabilityStatus: "available",
                lastCheckedAt: "2026-12-01T00:00:00Z"
              }
            }
          }
        }}
        navigation={{ goBack: jest.fn() }}
      />
    );
    await screen.findByDisplayValue("Same source");
    await act(() =>
      mockMediaProps.onChange({
        ...mockMediaProps.value,
        originalUrl: "https://www.youtube.com/watch?v=abcdefghijk"
      })
    );
    await fireEvent.press(screen.getByLabelText("Save lesson changes"));
    await waitFor(() => expect(updateLesson).toHaveBeenCalledTimes(1));
    expect(updateLesson.mock.calls[0][1]).toEqual(
      expect.objectContaining({
        videoAssetId: "library-1",
        mediaSource: expect.objectContaining({
          creatorRightsConfirmed: true,
          textSummary: "Existing summary"
        })
      })
    );
  });

  it("replacement evidence is cleared when Edit Lesson picks a new upload", async () => {
    const { updateLesson } = require("@/api/courses");
    const { uploadCourseMedia } = require("@/api/uploads");
    const { lessonMediaPublishIssues } = require("@/features/learning/lessonMedia");
    const picker = require("expo-image-picker");
    updateLesson.mockResolvedValue({});
    uploadCourseMedia.mockResolvedValue({ url: "/uploads/replacement.mp4" });
    picker.launchImageLibraryAsync.mockResolvedValue({
      canceled: false,
      assets: [{ uri: "file:///replacement.mp4", fileName: "replacement.mp4" }]
    });
    const screen = await render(
      <EditLessonScreen
        route={{
          params: {
            courseId: "course-1",
            lessonId: "lesson-1",
            lesson: {
              id: "lesson-1",
              title: "Keep title",
              content: "Keep body",
              videoAssetId: "library-a",
              mediaSource: {
                sourceType: "youtube",
                originalUrl: "https://youtu.be/abcdefghijk",
                creatorRightsConfirmed: true,
                captionsStatus: "provided",
                transcriptStatus: "provided",
                textSummary: "Old video summary",
                title: "Old video",
                thumbnailUrl: "https://example.test/a.jpg",
                availabilityStatus: "available",
                availabilityNote: "Old check",
                lastCheckedAt: "2026-12-01T00:00:00Z"
              }
            }
          }
        }}
        navigation={{ goBack: jest.fn() }}
      />
    );
    await screen.findByDisplayValue("Keep title");
    await act(async () => {
      await mockMediaProps.onPickUpload();
    });
    await fireEvent.press(screen.getByLabelText("Save lesson changes"));
    await waitFor(() => expect(updateLesson).toHaveBeenCalledTimes(1));
    const saved = updateLesson.mock.calls[0][1];
    expect(saved).toEqual(
      expect.objectContaining({
        title: "Keep title",
        content: "Keep body",
        videoAssetId: ""
      })
    );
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

  it.each(["upload", "library"])(
    "uses replacement lesson source after selecting %s",
    async (source) => {
      const { updateLesson } = require("@/api/courses");
      const { uploadCourseMedia } = require("@/api/uploads");
      const picker = require("expo-image-picker");
      updateLesson.mockResolvedValue({});
      uploadCourseMedia.mockResolvedValue({ url: "/uploads/old-video.mp4" });
      picker.launchImageLibraryAsync.mockResolvedValue({
        canceled: false,
        assets: [{ uri: "file:///old.mp4", fileName: "old.mp4" }]
      });
      const screen = await render(
        <EditLessonScreen
          route={{
            params: {
              courseId: "course-1",
              lessonId: "lesson-1",
              lesson: {
                id: "lesson-1",
                title: "Saved lesson",
                videoAssetId: "library-1",
                videoUrl: "/uploads/saved.mp4"
              }
            }
          }}
          navigation={{ goBack: jest.fn() }}
        />
      );
      await screen.findByDisplayValue("Saved lesson");
      if (source === "upload")
        await act(async () => {
          await mockMediaProps.onPickUpload();
        });
      await act(() =>
        mockMediaProps.onChange({
          ...mockMediaProps.value,
          sourceType: "youtube",
          originalUrl: "https://www.youtube.com/watch?v=abcdefghijk"
        })
      );
      await fireEvent.press(screen.getByLabelText("Save lesson changes"));
      await waitFor(() => expect(updateLesson).toHaveBeenCalledTimes(1));
      expect(uploadCourseMedia).not.toHaveBeenCalled();
      expect(updateLesson.mock.calls[0][1]).toEqual(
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
      const { updateLesson } = require("@/api/courses");
      const { uploadCourseMedia } = require("@/api/uploads");
      const picker = require("expo-image-picker");
      updateLesson.mockResolvedValue({});
      uploadCourseMedia.mockResolvedValue({ url: "/uploads/old-video.mp4" });
      picker.launchImageLibraryAsync.mockResolvedValue({
        canceled: false,
        assets: [{ uri: "file:///old.mp4", fileName: "old.mp4" }]
      });
      const screen = await render(
        <EditLessonScreen
          route={{
            params: {
              courseId: "course-1",
              lessonId: "lesson-1",
              lesson: {
                id: "lesson-1",
                title: "Saved lesson",
                videoAssetId: "library-1",
                videoUrl: "/uploads/saved.mp4"
              }
            }
          }}
          navigation={{ goBack: jest.fn() }}
        />
      );
      await screen.findByDisplayValue("Saved lesson");
      if (source === "upload")
        await act(async () => {
          await mockMediaProps.onPickUpload();
        });
      await act(() =>
        mockMediaProps.onChange({
          ...mockMediaProps.value,
          textSummary: "Revised summary"
        })
      );
      await fireEvent.press(screen.getByLabelText("Save lesson changes"));
      await waitFor(() => expect(updateLesson).toHaveBeenCalledTimes(1));
      expect(updateLesson.mock.calls[0][1].videoAssetId).toBe(
        source === "library" ? "library-1" : ""
      );
      expect(uploadCourseMedia).toHaveBeenCalledTimes(source === "upload" ? 1 : 0);
      expect(updateLesson.mock.calls[0][1].mediaSource.textSummary).toBe(
        "Revised summary"
      );
    }
  );
});
