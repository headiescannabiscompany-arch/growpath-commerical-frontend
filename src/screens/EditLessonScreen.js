import React, { useEffect, useMemo, useRef, useState } from "react";
import { Alert, StyleSheet, Text, TextInput, TouchableOpacity } from "react-native";
import * as ImagePicker from "expo-image-picker";
import ScreenContainer from "../components/ScreenContainer";
import GrowInterestPicker from "../components/GrowInterestPicker";
import LessonMediaSourceEditor from "@/components/learning/LessonMediaSourceEditor";
import VideoLibraryPicker from "@/components/videos/VideoLibraryPicker";
import { updateLesson } from "../api/courses";
import { uploadCourseMedia } from "@/api/uploads";
import FacilityLessonDocument from "@/components/learning/FacilityLessonDocument";
import PersonalFeedPlacement from "@/components/feed/PersonalFeedPlacement";
import { useEntitlements } from "@/entitlements";
import { getLearningAccess } from "@/features/learning/learningAccess";
import { useAppTheme } from "../theme/appTheme";
import { radius } from "../theme/theme";
import {
  emptyLessonMediaDraft,
  lessonMediaDraftFromLesson,
  prepareLessonMediaSubmission,
  sameLessonMediaSource
} from "@/features/learning/lessonMedia";
import {
  buildEmptyTierSelection,
  flattenTierSelections,
  groupTagsByTier
} from "../utils/growInterests";

export default function EditLessonScreen({
  route,
  navigation,
  facilityWorkspace = null
}) {
  const entitlements = useEntitlements();
  const baseAccess = getLearningAccess(entitlements);
  const facilityMode = Boolean(facilityWorkspace);
  const missingFacilityAdapter = entitlements.mode === "facility" && !facilityMode;
  const access = {
    ...baseAccess,
    ...(facilityMode
      ? { canCreateCourses: facilityWorkspace?.permissions?.canEditLessons === true }
      : missingFacilityAdapter
        ? { canCreateCourses: false }
        : {})
  };
  const { palette } = useAppTheme();
  const styles = useMemo(() => createStyles(palette), [palette]);
  const { courseId, lessonId, lesson: routeLesson } = route.params;
  const navigationRef = useRef(navigation);

  const [lesson, setLesson] = useState(null);
  const [title, setTitle] = useState("");
  const [order, setOrder] = useState("");
  const [content, setContent] = useState("");
  const [mediaDraft, setMediaDraft] = useState(() => emptyLessonMediaDraft());
  const [videoFile, setVideoFile] = useState(null);
  const [videoAssetId, setVideoAssetId] = useState("");
  const [pdfUrl, setPdfUrl] = useState("");
  const [documentUrls, setDocumentUrls] = useState([]);
  const documentBusy = useRef(false),
    savingRef = useRef(false);
  const [saving, setSaving] = useState(false),
    [documentWorking, setDocumentWorking] = useState(false);
  const [growInterestSelections, setGrowInterestSelections] = useState(() =>
    buildEmptyTierSelection()
  );

  useEffect(() => {
    navigationRef.current = navigation;
  }, [navigation]);

  useEffect(() => {
    if (routeLesson) {
      const l = routeLesson;
      setLesson(l);
      setTitle(l.title);
      setOrder(String(l.order || 1));
      setContent(l.content || "");
      setMediaDraft(lessonMediaDraftFromLesson(l));
      setVideoAssetId(l.videoAssetId || "");
      setPdfUrl(l.pdfUrl || "");
      setDocumentUrls(Array.isArray(l.documentUrls) ? l.documentUrls : []);
      setGrowInterestSelections(groupTagsByTier(l.growTags || []));
    } else {
      Alert.alert("Missing lesson data");
      navigationRef.current.goBack();
    }
  }, [routeLesson]);

  async function pickVideo() {
    if (facilityMode || savingRef.current) return;
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Videos,
        quality: 1
      });
      if (!savingRef.current && !result.canceled && result.assets[0]) {
        setVideoFile(result.assets[0]);
        setVideoAssetId("");
        setMediaDraft(emptyLessonMediaDraft("growpath_upload"));
      }
    } catch (_err) {
      Alert.alert("Error", "Failed to pick video");
    }
  }

  async function submit() {
    if (documentBusy.current || savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    try {
      await performSubmit();
    } catch {
      Alert.alert(
        "Unable to save",
        "Your lesson changes were not confirmed. Recheck the course before retrying."
      );
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }
  async function performSubmit() {
    if (!access.canCreateCourses) {
      return Alert.alert("Unavailable", "Editing lessons requires COURSES_CREATE.");
    }
    const previewMedia = videoFile
      ? null
      : prepareLessonMediaSubmission(mediaDraft, mediaDraft.originalUrl);
    if (previewMedia?.errors.length) {
      return Alert.alert("Video source needs attention", previewMedia.errors.join(" "));
    }
    const uploadedVideo = videoFile
      ? await uploadCourseMedia(videoFile, { purpose: "video" })
      : null;
    const preparedMedia = uploadedVideo
      ? prepareLessonMediaSubmission(
          {
            ...mediaDraft,
            sourceType: "growpath_upload",
            availabilityStatus: "available",
            lastCheckedAt: new Date().toISOString(),
            allowEmbed: false
          },
          uploadedVideo.url
        )
      : previewMedia;
    const saveLesson = facilityMode ? facilityWorkspace?.api?.updateLesson : updateLesson;
    if (typeof saveLesson !== "function") {
      return Alert.alert(
        "Unavailable",
        "Lesson editing is unavailable for this Facility course."
      );
    }
    const lessonPayload = {
      title,
      order: order ? Number(order) : 1,
      content,
      videoUrl: preparedMedia?.videoUrl || "",
      externalVideoUrl: preparedMedia?.externalVideoUrl || "",
      mediaSource: preparedMedia?.mediaSource || null,
      videoAssetId: preparedMedia?.mediaSource ? videoAssetId : "",
      pdfUrl,
      ...(facilityMode ? { documentUrls } : {}),
      growTags: flattenTierSelections(growInterestSelections)
    };
    if (facilityMode) {
      await saveLesson(courseId, lessonId, lessonPayload);
    } else {
      await saveLesson(lessonId, lessonPayload);
    }

    navigation.goBack();
  }

  if (!lesson) {
    return (
      <ScreenContainer scroll>
        {!facilityMode ? (
          <PersonalFeedPlacement placement="top" routeKey="personal_lesson_edit" />
        ) : null}
        <Text style={styles.helpText}>Loading...</Text>
        {!facilityMode ? (
          <PersonalFeedPlacement placement="bottom" routeKey="personal_lesson_edit" />
        ) : null}
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer scroll>
      <Text style={styles.header}>Edit Lesson</Text>
      {!facilityMode ? (
        <PersonalFeedPlacement
          placement="top"
          routeKey="personal_lesson_edit"
          longContent
        />
      ) : null}
      {!access.canCreateCourses ? (
        <Text style={styles.helpText}>
          {missingFacilityAdapter
            ? "Open this lesson from the selected Facility course workspace."
            : "This account does not have COURSES_CREATE."}
        </Text>
      ) : null}
      <Text style={styles.helpText}>
        Replace this lesson video, detach it, or reuse one video from the current
        workspace library.
      </Text>

      <TextInput
        style={styles.input}
        placeholder="Title"
        placeholderTextColor={palette.textMuted}
        value={title}
        onChangeText={setTitle}
        editable={access.canCreateCourses}
      />

      <TextInput
        style={styles.input}
        placeholder="Order"
        placeholderTextColor={palette.textMuted}
        value={order}
        onChangeText={setOrder}
        keyboardType="numeric"
        editable={access.canCreateCourses}
      />

      <Text style={styles.label}>Text Content</Text>
      <TextInput
        style={[styles.input, styles.textBox]}
        value={content}
        onChangeText={setContent}
        multiline
        editable={access.canCreateCourses}
      />

      <LessonMediaSourceEditor
        value={mediaDraft}
        onChange={(next, options) => {
          if (savingRef.current) return;
          if (!options?.preserveSelection && !sameLessonMediaSource(mediaDraft, next)) {
            setVideoFile(null);
            setVideoAssetId("");
          }
          setMediaDraft(next);
        }}
        disabled={!access.canCreateCourses || saving}
        onPickUpload={facilityMode ? undefined : pickVideo}
        pendingUploadName={videoFile?.fileName || videoFile?.name || ""}
        onRemove={() => {
          if (savingRef.current) return;
          setVideoFile(null);
          setVideoAssetId("");
          setMediaDraft(emptyLessonMediaDraft());
        }}
      />
      <VideoLibraryPicker
        selectedId={videoAssetId}
        disabled={!access.canCreateCourses || saving}
        onSelect={(video) => {
          if (savingRef.current) return;
          setVideoFile(null);
          setVideoAssetId(video?.id || "");
          setMediaDraft(
            video ? lessonMediaDraftFromLesson(video) : emptyLessonMediaDraft()
          );
        }}
      />

      {facilityMode ? (
        <FacilityLessonDocument
          facilityId={facilityWorkspace.facilityId}
          contextId={`${courseId}:${lessonId}`}
          disabled={!access.canCreateCourses || saving}
          permissionGranted={access.canCreateCourses}
          onReady={(url, file) => {
            if (!file?.mimeType || file.mimeType === "application/pdf") setPdfUrl(url);
            else
              setDocumentUrls((current) =>
                current.includes(url) ? current : [...current, url]
              );
          }}
          onBusy={(value) => {
            documentBusy.current = value;
            setDocumentWorking(value);
          }}
        />
      ) : (
        <>
          <Text style={styles.label}>PDF URL</Text>
          <TextInput
            style={styles.input}
            value={pdfUrl}
            onChangeText={setPdfUrl}
            editable={access.canCreateCourses}
          />
        </>
      )}

      <GrowInterestPicker
        title="Lesson Grow Tags"
        helperText="Describe who this lesson applies to. Leave any tier empty."
        value={growInterestSelections}
        onChange={setGrowInterestSelections}
        defaultExpanded
      />

      {!facilityMode ? (
        <PersonalFeedPlacement
          placement="middle"
          routeKey="personal_lesson_edit"
          longContent
        />
      ) : null}

      <TouchableOpacity
        style={[styles.btn, !access.canCreateCourses && styles.disabled]}
        onPress={submit}
        accessibilityRole="button"
        accessibilityLabel="Save lesson changes"
        disabled={!access.canCreateCourses || saving || documentWorking}
      >
        <Text style={styles.btnText}>{saving ? "Saving…" : "Save Changes"}</Text>
      </TouchableOpacity>
      {!facilityMode ? (
        <PersonalFeedPlacement
          placement="bottom"
          routeKey="personal_lesson_edit"
          longContent
        />
      ) : null}
    </ScreenContainer>
  );
}

export function createStyles(palette) {
  return StyleSheet.create({
    header: {
      color: palette.text,
      fontSize: 22,
      fontWeight: "700",
      marginBottom: 10
    },
    label: {
      color: palette.text,
      marginTop: 10,
      marginBottom: 4,
      fontWeight: "600"
    },
    input: {
      backgroundColor: palette.surface,
      borderColor: palette.border,
      borderWidth: 1,
      color: palette.text,
      padding: 10,
      borderRadius: radius.card,
      marginBottom: 8
    },
    textBox: {
      height: 120,
      textAlignVertical: "top"
    },
    btn: {
      marginTop: 16,
      backgroundColor: palette.accent,
      paddingVertical: 12,
      borderRadius: radius.card
    },
    btnText: {
      textAlign: "center",
      color: palette.accentText,
      fontWeight: "700",
      fontSize: 16
    },
    helpText: { color: palette.textMuted, fontSize: 12, marginBottom: 8 },
    disabled: { opacity: 0.5 }
  });
}
