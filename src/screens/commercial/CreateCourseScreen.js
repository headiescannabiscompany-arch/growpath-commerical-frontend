import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useRouter } from "expo-router";
import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import {
  Alert,
  Image,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View
} from "react-native";

import ScreenContainer from "../../components/ScreenContainer";
import { createCourse } from "@/api/courses";
import { createCommercialCourse } from "@/api/commercialWorkflows";
import CalendarDateField from "@/components/forms/CalendarDateField";
import {
  beginTwitchConnection,
  getTwitchConnection,
  validateTwitchConnection
} from "@/api/twitch";
import { deleteCourseMediaAsset, uploadCourseMedia } from "@/api/uploads";
import PersonalFeedPlacement from "@/components/feed/PersonalFeedPlacement";
import GrowInterestPicker from "@/components/GrowInterestPicker";
import CourseContentPolicyNotice from "@/components/learning/CourseContentPolicyNotice";
import LessonMediaSourceEditor from "@/components/learning/LessonMediaSourceEditor";
import VideoLibraryPicker from "@/components/videos/VideoLibraryPicker";
import FacilityLessonDocument from "@/components/learning/FacilityLessonDocument";
import { useEntitlements } from "@/entitlements";
import { getLearningAccess } from "@/features/learning/learningAccess";
import {
  emptyLessonMediaDraft,
  lessonMediaDraftFromLesson,
  prepareLessonMediaSubmission,
  sameLessonMediaSource
} from "@/features/learning/lessonMedia";
import { radius } from "@/theme/theme";
import { useAppTheme } from "@/theme/appTheme";
import { persistImageUri, resolveImageUri } from "@/utils/photoUploads";
import { buildEmptyTierSelection, flattenTierSelections } from "@/utils/growInterests";

function toPriceCents(input) {
  const n = Number(input);
  if (Number.isNaN(n) || n < 0) return null;
  return Math.round(n * 100);
}

function splitPlanLines(input) {
  return String(input || "")
    .split(/\r?\n|,/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function buildLessons(input, mediaSubmissions = [], videoAssetIds = []) {
  return splitPlanLines(input).map((title, index) => ({
    title,
    description: "",
    body: "",
    videoUrl: mediaSubmissions[index]?.videoUrl || "",
    externalVideoUrl: mediaSubmissions[index]?.externalVideoUrl || "",
    mediaSource: mediaSubmissions[index]?.mediaSource || undefined,
    videoAssetId: mediaSubmissions[index]?.mediaSource
      ? String(videoAssetIds[index] || "")
      : "",
    uploadedVideoId: "",
    documentIds: [],
    imageIds: [],
    estimatedDurationMinutes: null,
    order: index + 1,
    status: "draft"
  }));
}

function buildQuizzes(input) {
  return splitPlanLines(input).map((line, index) => {
    const [question, ...options] = line
      .split("|")
      .map((value) => value.trim())
      .filter(Boolean);
    return {
      title: question,
      question,
      options,
      sortOrder: index + 1,
      status: "draft"
    };
  });
}

function buildDocuments(input) {
  return splitPlanLines(input).map((title) => ({
    title,
    description: "",
    fileName: title,
    fileType: "",
    fileSizeBytes: null,
    storageUrl: "",
    status: "planned"
  }));
}

function firstDocumentAsset(result) {
  if (!result || result.canceled) return null;
  if (Array.isArray(result.assets) && result.assets[0]) return result.assets[0];
  if (result.type === "success") return result;
  return null;
}

function fileNameOf(asset, fallback) {
  return (
    asset?.name ||
    asset?.fileName ||
    String(asset?.uri || "")
      .split("/")
      .pop() ||
    fallback
  );
}

function uploadedDocumentRecord(asset, uploaded) {
  const fileName = fileNameOf(asset, "course-document");
  return {
    title: fileName.replace(/\.[^.]+$/, "") || fileName,
    description: "",
    fileName,
    fileType: asset?.mimeType || asset?.type || "",
    fileSizeBytes: asset?.size || null,
    storageUrl: uploaded?.url || "",
    status: "uploaded"
  };
}

function uploadedMediaRecord(asset, uploaded, kind) {
  const fileName = fileNameOf(asset, `course-${kind}`);
  return {
    title: fileName.replace(/\.[^.]+$/, "") || fileName,
    fileName,
    fileType: asset?.mimeType || asset?.type || "",
    fileSizeBytes: asset?.size || null,
    storageUrl: uploaded?.url || "",
    type: kind,
    status: "uploaded"
  };
}

function isVideoAsset(asset) {
  const mimeType = String(asset?.mimeType || asset?.type || "").toLowerCase();
  const fileName = fileNameOf(asset, "").toLowerCase();
  return (
    mimeType.startsWith("video/") || /\.(?:mp4|mov|m4v|webm)(?:$|[?#])/i.test(fileName)
  );
}

function isAudioAsset(asset) {
  const mimeType = String(asset?.mimeType || asset?.type || "").toLowerCase();
  const fileName = fileNameOf(asset, "").toLowerCase();
  return (
    mimeType.startsWith("audio/") ||
    /\.(?:mp3|m4a|aac|wav|ogg|oga|flac)(?:$|[?#])/i.test(fileName)
  );
}

function isProtectedCourseMediaUrl(value) {
  return /^\/api\/(?:uploads\/)?course-media\/[a-f0-9]{24}\/file(?:\?.*)?$/i.test(
    String(value || "").trim()
  );
}

async function waitForFacilityUploadBatch(promises, facilityMode) {
  if (!facilityMode) return Promise.all(promises);
  const settled = await Promise.allSettled(promises);
  const failure = settled.find((result) => result.status === "rejected");
  if (failure) throw failure.reason;
  return settled.map((result) => result.value);
}

/**
 * @param {{ navigation?: any; showBackToCourses?: boolean; facilityWorkspace?: any }} props
 */
export default function CreateCourseScreen({
  navigation = null,
  showBackToCourses = true,
  facilityWorkspace = null
}) {
  const router = useRouter();
  const entitlements = useEntitlements();
  const baseAccess = getLearningAccess(entitlements);
  const facilityMode = Boolean(facilityWorkspace);
  const missingFacilityAdapter = entitlements.mode === "facility" && !facilityMode;
  const access = useMemo(
    () =>
      facilityMode
        ? {
            ...baseAccess,
            canCreateCourses: facilityWorkspace?.permissions?.canCreateDraft === true,
            canSellPaidCourses: facilityWorkspace?.permissions?.canSetPrice === true,
            maxPaidCourses: facilityWorkspace?.limits?.maxPaidCourses ?? null,
            maxLessonsPerCourse: facilityWorkspace?.limits?.maxLessonsPerCourse ?? null
          }
        : missingFacilityAdapter
          ? {
              ...baseAccess,
              canCreateCourses: false,
              canSellPaidCourses: false
            }
          : baseAccess,
    [baseAccess, facilityMode, facilityWorkspace, missingFacilityAdapter]
  );
  const { palette } = useAppTheme();
  const styles = useMemo(() => createCourseStyles(palette), [palette]);
  const themeStyles = styles;
  const backTarget =
    facilityMode || missingFacilityAdapter
      ? "/home/facility/courses"
      : entitlements.mode === "commercial"
        ? "/home/commercial/courses"
        : "/home/personal/courses";
  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [description, setDescription] = useState("");
  const [coverImageUrl, setCoverImageUrl] = useState("");
  const [category, setCategory] = useState("");
  const [difficulty, setDifficulty] = useState("");
  const [growInterestSelections, setGrowInterestSelections] = useState(() =>
    buildEmptyTierSelection()
  );
  const selectedCropTypes = useMemo(
    () => growInterestSelections.crops || [],
    [growInterestSelections.crops]
  );
  const [curriculumPlan, setCurriculumPlan] = useState("");
  const [lessonMediaDrafts, setLessonMediaDrafts] = useState([]);
  const [lessonVideoFiles, setLessonVideoFiles] = useState([]);
  const [lessonVideoAssetIds, setLessonVideoAssetIds] = useState([]);
  const [activeLessonMediaIndex, setActiveLessonMediaIndex] = useState(null);
  const [quizPlan, setQuizPlan] = useState("");
  const [documentPlan, setDocumentPlan] = useState("");
  const [documentFiles, setDocumentFiles] = useState([]);
  const [verifiedDocuments, setVerifiedDocuments] = useState([]);
  const [documentWorking, setDocumentWorking] = useState(false);
  const [documentAttempt, setDocumentAttempt] = useState(0);
  const [documentVerified, setDocumentVerified] = useState(false);
  const documentBusy = useRef(false),
    saveLock = useRef(false);
  const [mediaPlan, setMediaPlan] = useState("");
  const [mediaFiles, setMediaFiles] = useState([]);
  const [mediaImages, setMediaImages] = useState([]);
  const [liveSessions, setLiveSessions] = useState([]);
  const [liveTitle, setLiveTitle] = useState("");
  const [liveStart, setLiveStart] = useState("");
  const [liveEnd, setLiveEnd] = useState("");
  const [liveTimezone, setLiveTimezone] = useState(
    Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"
  );
  const [twitchChannel, setTwitchChannel] = useState("");
  const [twitchConnection, setTwitchConnection] = useState(null);
  const [twitchBusy, setTwitchBusy] = useState(false);
  const [twitchMessage, setTwitchMessage] = useState("");
  const [linkedProductIds, setLinkedProductIds] = useState("");
  const [linkedGrowIds, setLinkedGrowIds] = useState("");
  const [linkedForumThreadIds, setLinkedForumThreadIds] = useState("");
  const [pricingMode, setPricingMode] = useState("free");
  const [price, setPrice] = useState("");
  const [facilityVisibility, setFacilityVisibility] = useState("facilityOnly");
  const [submitting, setSubmitting] = useState(false);

  const priceCents = useMemo(() => toPriceCents(price.trim()), [price]);
  const plannedLessonTitles = useMemo(
    () => splitPlanLines(curriculumPlan),
    [curriculumPlan]
  );
  const canSubmit =
    access.canCreateCourses &&
    title.trim().length >= 3 &&
    !submitting &&
    !documentWorking;

  useEffect(() => {
    let active = true;
    setTwitchBusy(true);
    getTwitchConnection()
      .then((status) => {
        if (!active) return;
        const next = status || { configured: false };
        setTwitchConnection(next);
        if (next.connection?.status === "connected") {
          setTwitchChannel(
            (current) => current || next.connection?.broadcasterLogin || ""
          );
        }
      })
      .catch((error) => {
        if (active) {
          setTwitchMessage(
            String(error?.message || error || "Unable to load Twitch connection status.")
          );
        }
      })
      .finally(() => {
        if (active) setTwitchBusy(false);
      });
    return () => {
      active = false;
    };
  }, []);

  function backToCourses() {
    if (navigation?.goBack) {
      navigation.goBack();
    } else if (router?.replace) {
      router.replace(backTarget);
    }
  }

  function lessonMediaDraftAt(index) {
    return lessonMediaDrafts[index] || emptyLessonMediaDraft("youtube");
  }

  function updateLessonMediaDraft(index, next) {
    setLessonMediaDrafts((current) => {
      const updated = [...current];
      updated[index] = next;
      return updated;
    });
  }

  function removeLessonVideo(index) {
    setLessonMediaDrafts((current) => {
      const updated = [...current];
      updated[index] = emptyLessonMediaDraft("youtube");
      return updated;
    });
    setLessonVideoFiles((current) => {
      const updated = [...current];
      updated[index] = null;
      return updated;
    });
    setLessonVideoAssetIds((current) => {
      const updated = [...current];
      updated[index] = "";
      return updated;
    });
  }

  function changeLessonMediaSource(index, next, options) {
    const current = lessonMediaDraftAt(index);
    if (!options?.preserveSelection && !sameLessonMediaSource(current, next)) {
      setLessonVideoFiles((files) => {
        const updated = [...files];
        updated[index] = null;
        return updated;
      });
      setLessonVideoAssetIds((ids) => {
        const updated = [...ids];
        updated[index] = "";
        return updated;
      });
    }
    updateLessonMediaDraft(index, next);
  }

  async function pickLessonVideo(index) {
    if (facilityMode || !access.canCreateCourses || submitting) return;
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ["video/*"],
        multiple: false
      });
      const asset = firstDocumentAsset(result);
      if (!asset) return;
      setLessonVideoFiles((current) => {
        const updated = [...current];
        updated[index] = asset;
        return updated;
      });
      setLessonVideoAssetIds((current) => {
        const updated = [...current];
        updated[index] = "";
        return updated;
      });
      updateLessonMediaDraft(index, emptyLessonMediaDraft("growpath_upload"));
    } catch (error) {
      Alert.alert(
        "Upload failed",
        String(error?.message || error || "Unable to choose the lesson video.")
      );
    }
  }

  function selectLessonLibraryVideo(index, video) {
    setLessonVideoFiles((current) => {
      const updated = [...current];
      updated[index] = null;
      return updated;
    });
    setLessonVideoAssetIds((current) => {
      const updated = [...current];
      updated[index] = video?.id || "";
      return updated;
    });
    updateLessonMediaDraft(
      index,
      video ? lessonMediaDraftFromLesson(video) : emptyLessonMediaDraft("youtube")
    );
  }

  async function refreshTwitchConnection(validate = true) {
    setTwitchBusy(true);
    setTwitchMessage("");
    try {
      if (validate && twitchConnection?.connection?.status === "connected") {
        await validateTwitchConnection();
      }
      const status = (await getTwitchConnection()) || { configured: false };
      setTwitchConnection(status);
      if (status.connection?.status === "connected") {
        setTwitchChannel(
          (current) => current || status.connection?.broadcasterLogin || ""
        );
        if (validate) setTwitchMessage("Twitch connection refreshed.");
      }
    } catch (error) {
      setTwitchMessage(
        String(error?.message || error || "Unable to load Twitch connection status.")
      );
    } finally {
      setTwitchBusy(false);
    }
  }

  async function connectTwitch() {
    setTwitchBusy(true);
    setTwitchMessage("");
    try {
      const result = await beginTwitchConnection();
      if (!result?.configured || !result?.authorizationUrl) {
        setTwitchMessage(result?.message || "Twitch OAuth is not configured.");
        return;
      }
      await Linking.openURL(result.authorizationUrl);
      setTwitchMessage(
        "Finish authorization in Twitch, return here, then choose Refresh Twitch."
      );
    } catch (error) {
      setTwitchMessage(
        String(error?.message || error || "Unable to start Twitch authorization.")
      );
    } finally {
      setTwitchBusy(false);
    }
  }

  async function pickCoverImage() {
    if (!access.canCreateCourses || submitting) return;
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert(
          "Photo access required",
          "Allow photo library access to upload a course cover image."
        );
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: false,
        quality: 0.85
      });
      const uri = result.canceled ? "" : result.assets?.[0]?.uri || "";
      if (uri) setCoverImageUrl(uri);
    } catch (e) {
      Alert.alert("Upload failed", String(e?.message || e || "Unable to pick image."));
    }
  }

  async function pickCourseDocuments() {
    if (!access.canCreateCourses || submitting) return;
    if (facilityMode) {
      Alert.alert(
        "Facility documents unavailable",
        "Document uploads will be available after secure file scanning is enabled. Use protected images or audio for now."
      );
      return;
    }
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: [
          "application/pdf",
          "application/msword",
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          "application/vnd.ms-excel",
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "text/plain",
          "text/csv"
        ],
        multiple: true
      });
      const assets = Array.isArray(result?.assets)
        ? result.assets
        : firstDocumentAsset(result)
          ? [firstDocumentAsset(result)]
          : [];
      if (assets.length) setDocumentFiles((current) => [...current, ...assets]);
    } catch (e) {
      Alert.alert(
        "Upload failed",
        String(e?.message || e || "Unable to pick documents.")
      );
    }
  }

  async function pickCourseMedia() {
    if (!access.canCreateCourses || submitting) return;
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: facilityMode ? ["audio/*"] : ["video/*", "audio/*", "application/pdf"],
        multiple: true
      });
      const assets = Array.isArray(result?.assets)
        ? result.assets
        : firstDocumentAsset(result)
          ? [firstDocumentAsset(result)]
          : [];
      const safeAssets = facilityMode ? assets.filter(isAudioAsset) : assets;
      if (facilityMode && safeAssets.length !== assets.length) {
        Alert.alert(
          "Protected Facility media only",
          "Upload audio here, add images with Upload Images, or select protected video from Video Library. Documents need secure scanning and are not available yet."
        );
      }
      if (safeAssets.length) {
        setMediaFiles((current) => [...current, ...safeAssets]);
      }
    } catch (e) {
      Alert.alert("Upload failed", String(e?.message || e || "Unable to pick media."));
    }
  }

  async function pickCourseImages() {
    if (!access.canCreateCourses || submitting) return;
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert(
          "Photo access required",
          "Allow photo library access to upload course images."
        );
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsMultipleSelection: true,
        quality: 0.85
      });
      if (!result.canceled && result.assets?.length) {
        setMediaImages((current) => [...current, ...result.assets]);
      }
    } catch (e) {
      Alert.alert("Upload failed", String(e?.message || e || "Unable to pick images."));
    }
  }

  async function submitCourse() {
    if (saveLock.current || documentBusy.current) return;
    if (!canSubmit) return;
    if (!access.canCreateCourses) {
      Alert.alert("Unavailable", "Course creation is unavailable for this account.");
      return;
    }
    if (pricingMode === "paid" && (!price.trim() || !priceCents)) {
      Alert.alert("Invalid price", "Enter a paid course fee greater than $0.00.");
      return;
    }
    if (pricingMode === "paid" && !access.canSellPaidCourses) {
      Alert.alert(
        "Paid courses unavailable",
        "Paid course pricing should be available on every GrowPathAI plan. Refresh your account or contact support@growpathai.com if this continues."
      );
      return;
    }
    if (facilityMode && pricingMode === "paid" && facilityVisibility === "facilityOnly") {
      Alert.alert(
        "Choose a paid-course audience",
        "A paid Facility course must be Public Catalog or Unlisted Link before it can be saved."
      );
      return;
    }
    if (
      facilityMode &&
      (mediaFiles.some(isVideoAsset) || lessonVideoFiles.some(Boolean))
    ) {
      Alert.alert(
        "Use Video Library for course video",
        "Remove the standalone video file and select an active protected Video Library item on its lesson."
      );
      return;
    }
    if (
      facilityMode &&
      (documentFiles.length > 0 ||
        documentPlan.trim() ||
        mediaFiles.some((asset) => !isAudioAsset(asset)))
    ) {
      Alert.alert(
        "Facility documents unavailable",
        "Remove document files or plans. Facility course documents will be available after secure file scanning is enabled."
      );
      return;
    }

    const lessonMediaPreviews = plannedLessonTitles.map((_lessonTitle, index) =>
      lessonVideoFiles[index]
        ? null
        : prepareLessonMediaSubmission(
            lessonMediaDraftAt(index),
            lessonMediaDraftAt(index).originalUrl
          )
    );
    const invalidLessonMediaIndex = lessonMediaPreviews.findIndex(
      (preview) => preview?.errors.length
    );
    if (invalidLessonMediaIndex >= 0) {
      setActiveLessonMediaIndex(invalidLessonMediaIndex);
      Alert.alert(
        `Video source needs attention: ${plannedLessonTitles[invalidLessonMediaIndex]}`,
        lessonMediaPreviews[invalidLessonMediaIndex].errors.join(" ")
      );
      return;
    }

    saveLock.current = true;
    setSubmitting(true);
    const uploadedFacilityAssetIds = [];
    let courseSaved = false;
    try {
      const uploadOptions = facilityMode
        ? {
            workspaceType: "facility",
            workspaceId: facilityWorkspace?.facilityId
          }
        : {};
      const uploadTracked = async (asset) => {
        const uploaded = await uploadCourseMedia(asset, uploadOptions);
        if (facilityMode && uploaded?.assetId) {
          uploadedFacilityAssetIds.push(String(uploaded.assetId));
        }
        return uploaded;
      };
      const lessonMediaSubmissions = await Promise.all(
        plannedLessonTitles.map(async (_lessonTitle, index) => {
          const videoFile = lessonVideoFiles[index];
          if (!videoFile) return lessonMediaPreviews[index];
          const uploadedVideo = await uploadCourseMedia(videoFile, {
            purpose: "video"
          });
          return prepareLessonMediaSubmission(
            {
              ...lessonMediaDraftAt(index),
              sourceType: "growpath_upload",
              availabilityStatus: "available",
              lastCheckedAt: new Date().toISOString(),
              allowEmbed: false
            },
            uploadedVideo?.url
          );
        })
      );
      const lessons = buildLessons(
        curriculumPlan,
        lessonMediaSubmissions,
        lessonVideoAssetIds
      );
      const quizzes = buildQuizzes(quizPlan);
      const uploadedDocuments = await waitForFacilityUploadBatch(
        (facilityMode ? [] : documentFiles).map(async (asset) =>
          uploadedDocumentRecord(asset, await uploadTracked(asset))
        ),
        facilityMode
      );
      const uploadedMediaFiles = await waitForFacilityUploadBatch(
        mediaFiles.map(async (asset) => {
          const type = String(asset?.mimeType || asset?.type || "").toLowerCase();
          const kind = type.startsWith("audio/")
            ? "audio"
            : type.startsWith("video/")
              ? "video"
              : "document";
          return uploadedMediaRecord(asset, await uploadTracked(asset), kind);
        }),
        facilityMode
      );
      const persistedCourseImageUrls = await waitForFacilityUploadBatch(
        mediaImages.map(async (asset) => {
          const uploaded = await uploadTracked(asset);
          if (!uploaded?.url) throw new Error("Image upload did not return a URL.");
          return uploaded.url;
        }),
        facilityMode
      );
      const uploadedCourseImages = mediaImages.map((asset, index) =>
        uploadedMediaRecord(asset, { url: persistedCourseImageUrls[index] }, "image")
      );
      const documents = [
        ...(facilityMode ? [] : buildDocuments(documentPlan)),
        ...(facilityMode ? verifiedDocuments : []),
        ...uploadedDocuments
      ];
      const mediaAssets = [...uploadedMediaFiles, ...uploadedCourseImages].filter(
        (asset) => asset.storageUrl
      );
      const requestedCoverImageUrl = coverImageUrl.trim();
      const persistedCoverImageUrl = facilityMode
        ? requestedCoverImageUrl
          ? isProtectedCourseMediaUrl(requestedCoverImageUrl)
            ? requestedCoverImageUrl
            : (await uploadTracked(requestedCoverImageUrl))?.url || ""
          : ""
        : await persistImageUri(requestedCoverImageUrl);
      const growInterestTags = flattenTierSelections(growInterestSelections);
      const createDraft = facilityMode
        ? facilityWorkspace?.api?.create
        : entitlements.mode === "commercial"
          ? createCommercialCourse
          : createCourse;
      if (typeof createDraft !== "function") {
        throw new Error("Course creation is unavailable for this workspace.");
      }
      const course = await createDraft({
        title: title.trim(),
        summary: summary.trim(),
        description: description.trim(),
        coverImageUrl: persistedCoverImageUrl || "",
        category: category.trim(),
        difficulty: difficulty.trim(),
        cropType: selectedCropTypes[0] || "",
        growInterests:
          entitlements.mode === "commercial" && !facilityMode
            ? growInterestTags
            : growInterestSelections,
        growInterestSelections,
        interestTags: growInterestTags,
        tags: growInterestTags,
        curriculumPlan: curriculumPlan.trim(),
        documentPlan: documentPlan.trim(),
        mediaPlan: mediaPlan.trim(),
        liveSessionPlan: liveSessions
          .map(
            (session) =>
              `${session.title} | ${session.scheduledStart} | ${session.meetingUrl}`
          )
          .join("\n"),
        lessons,
        quizzes,
        documents,
        mediaAssets,
        uploadedImageUrls: mediaAssets
          .filter((asset) => asset.type === "image")
          .map((asset) => asset.storageUrl),
        liveSessions,
        linkedProductIds: splitPlanLines(linkedProductIds),
        linkedGrowIds: splitPlanLines(linkedGrowIds),
        linkedForumThreadIds: splitPlanLines(linkedForumThreadIds),
        ...(!facilityMode || access.canSellPaidCourses
          ? {
              priceCents: pricingMode === "paid" ? priceCents : 0,
              price: pricingMode === "paid" ? (priceCents || 0) / 100 : 0
            }
          : {}),
        currency: "usd",
        access: pricingMode,
        status: "draft",
        isPublished: false,
        ...(facilityMode ? { visibility: facilityVisibility } : {}),
        workspace: facilityMode ? "facility" : entitlements.mode || "personal",
        authoringPlan: {
          step: "draft",
          requiredSteps: [
            "basics",
            "curriculum",
            "documents_media",
            "live_sessions",
            "links",
            "pricing_access",
            "preview_publish"
          ],
          limits: {
            paidCourseLimit: access.maxPaidCourses,
            lessonLimit: access.maxLessonsPerCourse,
            storage: "plan_limit",
            selectedDocuments: documentFiles.length,
            selectedMedia:
              mediaFiles.length +
              mediaImages.length +
              lessonVideoFiles.filter(Boolean).length +
              lessons.filter((lesson) => lesson.videoAssetId).length,
            videoStorage:
              mediaAssets.some((asset) => asset.type === "video") ||
              lessonVideoFiles.some(Boolean)
                ? "selected_for_upload"
                : lessons.some((lesson) => lesson.videoAssetId)
                  ? "selected_from_library"
                  : "plan_limit",
            liveSessionsPerMonth: "plan_limit"
          }
        }
      });
      courseSaved = true;

      Alert.alert("Course created", "Your course draft has been created.");
      if (navigation?.replace) {
        navigation.replace("CourseDetail", { course, id: course?._id || course?.id });
      } else if (router?.replace) {
        const courseId = course?._id || course?.id;
        router.replace(
          courseId
            ? { pathname: backTarget, params: { courseId: String(courseId) } }
            : backTarget
        );
      } else {
        navigation.goBack();
      }
    } catch (e) {
      if (facilityMode && !courseSaved && uploadedFacilityAssetIds.length) {
        await Promise.allSettled(
          [...new Set(uploadedFacilityAssetIds)].map((assetId) =>
            deleteCourseMediaAsset(assetId)
          )
        );
      }
      Alert.alert("Create failed", String(e?.message || e || "Unknown error"));
    } finally {
      saveLock.current = false;
      setSubmitting(false);
    }
  }

  return (
    <ScreenContainer scroll>
      <View style={styles.container}>
        <View style={styles.headerRow}>
          <Text accessibilityRole="header" aria-level={1} style={themeStyles.title}>
            Create Course
          </Text>
          {showBackToCourses ? (
            <TouchableOpacity
              onPress={backToCourses}
              accessibilityRole="button"
              accessibilityLabel="Back to Courses"
              style={themeStyles.secondaryButton}
            >
              <Text style={themeStyles.secondaryButtonText}>Back to Courses</Text>
            </TouchableOpacity>
          ) : null}
        </View>
        {!facilityMode ? (
          <PersonalFeedPlacement placement="top" routeKey="personal_course_create" />
        ) : null}
        <View style={themeStyles.workflowCard}>
          <Text style={themeStyles.workflowTitle}>Course builder workflow</Text>
          <CourseContentPolicyNotice style={themeStyles.helpText} />
          <Text style={themeStyles.helpText}>
            1. Course basics 2. Curriculum / lessons 3. Documents / media 4. Live sessions
            5. Links 6. Pricing / access 7. Preview / publish
          </Text>
        </View>
        {!access.canCreateCourses ? (
          <View style={themeStyles.lockedCard}>
            <Text style={themeStyles.lockedTitle}>Course creation unavailable</Text>
            <Text style={themeStyles.helpText}>
              {missingFacilityAdapter
                ? "Open Facility Courses from the selected workspace before creating a Facility course."
                : "Sign in to an account with course access to create drafts."}
            </Text>
          </View>
        ) : null}
        <View style={themeStyles.sectionCard}>
          <Text
            accessibilityRole="header"
            aria-level={2}
            style={themeStyles.sectionTitle}
          >
            1. Course basics
          </Text>
          <Text style={themeStyles.label}>Course title</Text>
          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder="Enter a course title"
            placeholderTextColor={palette.textMuted}
            selectionColor={palette.accent}
            editable={access.canCreateCourses && !submitting}
            style={themeStyles.input}
            accessibilityLabel="Course title"
          />
          <Text style={themeStyles.label}>Summary</Text>
          <TextInput
            value={summary}
            onChangeText={setSummary}
            placeholder="What learners will get from this course"
            placeholderTextColor={palette.textMuted}
            selectionColor={palette.accent}
            multiline
            editable={access.canCreateCourses && !submitting}
            style={[themeStyles.input, styles.multiline]}
            accessibilityLabel="Course summary"
          />
          <Text style={themeStyles.label}>Description / outline</Text>
          <TextInput
            value={description}
            onChangeText={setDescription}
            placeholder="Longer course description, outcomes, and prerequisites"
            placeholderTextColor={palette.textMuted}
            selectionColor={palette.accent}
            multiline
            editable={access.canCreateCourses && !submitting}
            style={[themeStyles.input, styles.multiline]}
            accessibilityLabel="Course description"
          />
          <Text style={themeStyles.label}>Cover image URL</Text>
          <TextInput
            value={coverImageUrl}
            onChangeText={setCoverImageUrl}
            placeholder="Paste image URL or upload from device"
            placeholderTextColor={palette.textMuted}
            selectionColor={palette.accent}
            editable={access.canCreateCourses && !submitting}
            style={themeStyles.input}
            accessibilityLabel="Course cover image URL"
          />
          <TouchableOpacity
            onPress={pickCoverImage}
            disabled={!access.canCreateCourses || submitting}
            accessibilityRole="button"
            accessibilityLabel="Upload course cover image"
            style={[
              themeStyles.uploadButton,
              (!access.canCreateCourses || submitting) && styles.buttonDisabled
            ]}
          >
            <Text style={themeStyles.uploadButtonText}>
              {coverImageUrl ? "Change Cover Image" : "Upload Cover Image"}
            </Text>
          </TouchableOpacity>
          {coverImageUrl ? (
            <Image
              source={{ uri: resolveImageUri(coverImageUrl) }}
              style={styles.coverPreview}
              resizeMode="cover"
              accessibilityLabel="Course cover image preview"
            />
          ) : null}
          <Text style={themeStyles.label}>Category</Text>
          <TextInput
            value={category}
            onChangeText={setCategory}
            placeholder="Plant health, living soil, lighting, business, etc."
            placeholderTextColor={palette.textMuted}
            selectionColor={palette.accent}
            editable={access.canCreateCourses && !submitting}
            style={themeStyles.input}
            accessibilityLabel="Course category"
          />
          <Text style={themeStyles.label}>Difficulty</Text>
          <TextInput
            value={difficulty}
            onChangeText={setDifficulty}
            placeholder="Beginner, intermediate, advanced, or pro"
            placeholderTextColor={palette.textMuted}
            selectionColor={palette.accent}
            editable={access.canCreateCourses && !submitting}
            style={themeStyles.input}
            accessibilityLabel="Course difficulty"
          />
          <GrowInterestPicker
            title="Course grow interests"
            helperText="Select crop type under What You Grow, then choose the matching environment and methods. These selections control recommendations and learning-path visibility."
            value={growInterestSelections}
            onChange={setGrowInterestSelections}
            defaultExpanded={false}
          />
          <Text
            style={themeStyles.helpText}
            accessibilityLabel="Selected course crop types"
          >
            Crop type:{" "}
            {selectedCropTypes.length
              ? selectedCropTypes.join(", ")
              : "Select from What You Grow"}
          </Text>
        </View>

        <View style={themeStyles.sectionCard}>
          <Text
            accessibilityRole="header"
            aria-level={2}
            style={themeStyles.sectionTitle}
          >
            2. Curriculum / lessons
          </Text>
          <Text style={themeStyles.helpText}>
            Put each lesson, assignment, checklist, or section on its own line.
          </Text>
          <TextInput
            value={curriculumPlan}
            onChangeText={setCurriculumPlan}
            placeholder={"Lesson 1: Soil basics\nLesson 2: Amendment timing"}
            placeholderTextColor={palette.textMuted}
            selectionColor={palette.accent}
            multiline
            editable={access.canCreateCourses && !submitting}
            style={[themeStyles.input, styles.multiline]}
            accessibilityLabel="Course curriculum lessons"
          />
          {plannedLessonTitles.length ? (
            <View style={themeStyles.lessonPlanner}>
              <View>
                <Text style={themeStyles.workflowTitle}>Lesson media plan</Text>
                <Text style={themeStyles.helpText}>
                  Add an optional provider-aware video to any planned lesson now. You can
                  also finish or replace it later from Add/Edit Lesson.
                </Text>
              </View>
              {plannedLessonTitles.map((lessonTitle, index) => {
                const draft = lessonMediaDraftAt(index);
                const prepared = prepareLessonMediaSubmission(draft);
                const providerLabel = lessonVideoFiles[index]
                  ? "GrowPath upload selected"
                  : lessonVideoAssetIds[index]
                    ? "Protected Video Library selection"
                    : prepared.mediaSource?.providerLabel || "No video selected";
                return (
                  <View
                    key={`${lessonTitle}-${index}`}
                    style={themeStyles.lessonPlanCard}
                  >
                    <View style={styles.lessonPlanCopy}>
                      <Text style={themeStyles.lessonNumber}>Lesson {index + 1}</Text>
                      <Text style={themeStyles.workflowTitle}>{lessonTitle}</Text>
                      <Text style={themeStyles.helpText}>{providerLabel}</Text>
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Edit video source for ${lessonTitle}`}
                      disabled={!access.canCreateCourses || submitting}
                      onPress={() =>
                        setActiveLessonMediaIndex((current) =>
                          current === index ? null : index
                        )
                      }
                      style={themeStyles.secondaryButton}
                    >
                      <Text style={themeStyles.secondaryButtonText}>
                        {activeLessonMediaIndex === index
                          ? "Close Video Setup"
                          : "Add / Review Video"}
                      </Text>
                    </Pressable>
                  </View>
                );
              })}
              {activeLessonMediaIndex !== null &&
              plannedLessonTitles[activeLessonMediaIndex] ? (
                <LessonMediaSourceEditor
                  value={lessonMediaDraftAt(activeLessonMediaIndex)}
                  onChange={(next, options) =>
                    changeLessonMediaSource(activeLessonMediaIndex, next, options)
                  }
                  disabled={!access.canCreateCourses || submitting}
                  onPickUpload={
                    facilityMode
                      ? undefined
                      : () => pickLessonVideo(activeLessonMediaIndex)
                  }
                  pendingUploadName={
                    lessonVideoFiles[activeLessonMediaIndex]
                      ? fileNameOf(
                          lessonVideoFiles[activeLessonMediaIndex],
                          "lesson-video"
                        )
                      : ""
                  }
                  onRemove={() => removeLessonVideo(activeLessonMediaIndex)}
                />
              ) : null}
              {activeLessonMediaIndex !== null &&
              plannedLessonTitles[activeLessonMediaIndex] ? (
                <VideoLibraryPicker
                  selectedId={lessonVideoAssetIds[activeLessonMediaIndex] || ""}
                  disabled={!access.canCreateCourses || submitting}
                  onSelect={(video) =>
                    selectLessonLibraryVideo(activeLessonMediaIndex, video)
                  }
                />
              ) : null}
            </View>
          ) : (
            <Text style={themeStyles.helpText}>
              Add lesson titles above to configure YouTube, Rumble, Vimeo, GrowPath
              uploads, or another video URL.
            </Text>
          )}
          <Text style={themeStyles.label}>Quiz outline</Text>
          <Text style={themeStyles.helpText}>
            Put one question per line. Add answer choices after vertical bars.
          </Text>
          <TextInput
            value={quizPlan}
            onChangeText={setQuizPlan}
            placeholder={"What controls nutrient availability? | pH | Pot color"}
            placeholderTextColor={palette.textMuted}
            selectionColor={palette.accent}
            multiline
            editable={access.canCreateCourses && !submitting}
            style={[themeStyles.input, styles.multiline]}
            accessibilityLabel="Course quiz outline"
          />
        </View>

        <View style={themeStyles.sectionCard}>
          <Text
            accessibilityRole="header"
            aria-level={2}
            style={themeStyles.sectionTitle}
          >
            3. Documents / media
          </Text>
          {facilityMode ? (
            <View>
              <FacilityLessonDocument
                key={documentAttempt}
                facilityId={facilityWorkspace.facilityId}
                contextId="new-course"
                attachmentKind="course"
                disabled={!access.canCreateCourses || submitting}
                permissionGranted={access.canCreateCourses}
                onBusy={(busy) => {
                  documentBusy.current = busy;
                  setDocumentWorking(busy);
                }}
                onReady={(url, file) => {
                  if (!file) return;
                  setDocumentVerified(true);
                  setVerifiedDocuments((current) =>
                    current.some((entry) => entry.storageUrl === url)
                      ? current
                      : [...current, uploadedDocumentRecord(file, { url })]
                  );
                }}
              />
              {verifiedDocuments.map((entry) => (
                <Text key={entry.storageUrl} style={themeStyles.helpText}>
                  Verified document selected: {entry.fileName}
                </Text>
              ))}
              {documentVerified ? (
                <Pressable
                  accessibilityRole="button"
                  disabled={documentWorking || submitting}
                  onPress={() => {
                    setDocumentVerified(false);
                    setDocumentAttempt((value) => value + 1);
                  }}
                >
                  <Text style={{ color: palette.accent }}>Choose another document</Text>
                </Pressable>
              ) : null}
              <Text style={themeStyles.helpText}>
                Only verified documents join this draft. Supported formats are shown above
                after the availability check. Leaving this form does not delete uploaded
                files.
              </Text>
            </View>
          ) : (
            <>
              <TextInput
                value={documentPlan}
                onChangeText={setDocumentPlan}
                placeholder="PDFs, worksheets, checklists, SOPs, or handouts"
                placeholderTextColor={palette.textMuted}
                selectionColor={palette.accent}
                multiline
                editable={access.canCreateCourses && !submitting}
                style={[themeStyles.input, styles.multiline]}
                accessibilityLabel="Course documents"
              />
              <TouchableOpacity
                onPress={pickCourseDocuments}
                disabled={!access.canCreateCourses || submitting}
                accessibilityRole="button"
                accessibilityLabel="Upload course documents"
                style={[
                  themeStyles.uploadButton,
                  (!access.canCreateCourses || submitting) && styles.buttonDisabled
                ]}
              >
                <Text style={themeStyles.uploadButtonText}>
                  {documentFiles.length
                    ? `${documentFiles.length} Document${documentFiles.length === 1 ? "" : "s"} Selected`
                    : "Upload Documents"}
                </Text>
              </TouchableOpacity>
            </>
          )}
          <TextInput
            value={mediaPlan}
            onChangeText={setMediaPlan}
            placeholder="Video topics, replay files, image sets, estimated storage needs"
            placeholderTextColor={palette.textMuted}
            selectionColor={palette.accent}
            multiline
            editable={access.canCreateCourses && !submitting}
            style={[themeStyles.input, styles.multiline]}
            accessibilityLabel="Course media plan"
          />
          <View style={styles.uploadRow}>
            <TouchableOpacity
              onPress={pickCourseMedia}
              disabled={!access.canCreateCourses || submitting}
              accessibilityRole="button"
              accessibilityLabel="Upload course media files"
              style={[
                themeStyles.uploadButton,
                styles.uploadRowButton,
                (!access.canCreateCourses || submitting) && styles.buttonDisabled
              ]}
            >
              <Text style={themeStyles.uploadButtonText}>
                {mediaFiles.length
                  ? `${mediaFiles.length} Media File${mediaFiles.length === 1 ? "" : "s"}`
                  : facilityMode
                    ? "Upload Audio"
                    : "Upload Video / Audio"}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={pickCourseImages}
              disabled={!access.canCreateCourses || submitting}
              accessibilityRole="button"
              accessibilityLabel="Upload course image set"
              style={[
                themeStyles.uploadButton,
                styles.uploadRowButton,
                (!access.canCreateCourses || submitting) && styles.buttonDisabled
              ]}
            >
              <Text style={themeStyles.uploadButtonText}>
                {mediaImages.length
                  ? `${mediaImages.length} Image${mediaImages.length === 1 ? "" : "s"}`
                  : "Upload Images"}
              </Text>
            </TouchableOpacity>
          </View>
          {mediaImages.length ? (
            <View style={styles.imageGrid}>
              {mediaImages.map((asset, index) => (
                <Image
                  key={`${asset.uri}-${index}`}
                  source={{ uri: asset.uri }}
                  style={styles.imageThumb}
                  resizeMode="cover"
                  accessibilityLabel={`Course media image ${index + 1}`}
                />
              ))}
            </View>
          ) : null}
        </View>

        <View style={themeStyles.sectionCard}>
          <Text
            accessibilityRole="header"
            aria-level={2}
            style={themeStyles.sectionTitle}
          >
            4. Live sessions
          </Text>
          <Text style={themeStyles.helpText}>
            Schedule a real Twitch live. The course event appears in GrowPath Schedule;
            learners can RSVP, receive notification context, and create a dated task
            reminder.
          </Text>
          <View style={themeStyles.integrationCard}>
            <Text style={themeStyles.workflowTitle}>Twitch, calendar, and reminders</Text>
            <Text style={themeStyles.integrationHelpText}>
              {!twitchConnection
                ? "Checking Twitch connection..."
                : !twitchConnection.configured
                  ? "Twitch OAuth is not configured on this deployment. You can keep a draft, but do not describe the channel as connected."
                  : twitchConnection.connection?.status === "connected"
                    ? `Connected as ${
                        twitchConnection.connection.broadcasterName ||
                        twitchConnection.connection.broadcasterLogin
                      }. EventSub ${
                        twitchConnection.connection.eventSubStatus || "not connected"
                      }.`
                    : `Twitch ${
                        twitchConnection.connection?.status || "is not connected"
                      }.`}
            </Text>
            {twitchMessage ? (
              <Text style={themeStyles.integrationMessage}>{twitchMessage}</Text>
            ) : null}
            <View style={styles.linkRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Connect Twitch for course lives"
                disabled={twitchBusy || twitchConnection?.configured === false}
                onPress={connectTwitch}
                style={[
                  themeStyles.uploadButton,
                  (twitchBusy || twitchConnection?.configured === false) &&
                    styles.buttonDisabled
                ]}
              >
                <Text style={themeStyles.uploadButtonText}>
                  {twitchBusy
                    ? "Checking Twitch..."
                    : twitchConnection?.connection?.status === "connected"
                      ? "Reconnect Twitch"
                      : "Connect Twitch"}
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Refresh Twitch for course lives"
                disabled={twitchBusy}
                onPress={() => refreshTwitchConnection(true)}
                style={[themeStyles.secondaryButton, twitchBusy && styles.buttonDisabled]}
              >
                <Text style={themeStyles.secondaryButtonText}>Refresh Twitch</Text>
              </Pressable>
              <Link href="/home/schedule" asChild>
                <Pressable
                  accessibilityRole="link"
                  accessibilityLabel="Open shared GrowPath Schedule"
                  style={themeStyles.secondaryButton}
                >
                  <Text style={themeStyles.secondaryButtonText}>Open Schedule</Text>
                </Pressable>
              </Link>
              <Link href="/home/notifications" asChild>
                <Pressable
                  accessibilityRole="link"
                  accessibilityLabel="Open GrowPath Notification Center"
                  style={themeStyles.secondaryButton}
                >
                  <Text style={themeStyles.secondaryButtonText}>Notifications</Text>
                </Pressable>
              </Link>
              {entitlements.mode === "commercial" ? (
                <Link href="/home/commercial/lives" asChild>
                  <Pressable
                    accessibilityRole="link"
                    accessibilityLabel="Open advanced commercial live setup"
                    style={themeStyles.secondaryButton}
                  >
                    <Text style={themeStyles.secondaryButtonText}>
                      Advanced Live Setup
                    </Text>
                  </Pressable>
                </Link>
              ) : null}
            </View>
          </View>
          <Text style={themeStyles.label}>Session title</Text>
          <TextInput
            value={liveTitle}
            onChangeText={setLiveTitle}
            placeholder="Live soil-building Q&A"
            placeholderTextColor={palette.textMuted}
            selectionColor={palette.accent}
            editable={access.canCreateCourses && !submitting}
            style={themeStyles.input}
            accessibilityLabel="Live session title"
          />
          <CalendarDateField
            label="Start date and time"
            value={liveStart}
            onChange={setLiveStart}
            placeholder="Choose start date and time"
            mode="datetime"
            disabled={!access.canCreateCourses || submitting}
            accessibilityLabel="Live session start"
          />
          <CalendarDateField
            label="End date and time"
            value={liveEnd}
            onChange={setLiveEnd}
            placeholder="Choose end date and time"
            mode="datetime"
            disabled={!access.canCreateCourses || submitting}
            accessibilityLabel="Live session end"
          />
          <Text style={themeStyles.label}>Timezone</Text>
          <TextInput
            value={liveTimezone}
            onChangeText={setLiveTimezone}
            placeholder="America/New_York"
            placeholderTextColor={palette.textMuted}
            selectionColor={palette.accent}
            editable={access.canCreateCourses && !submitting}
            style={themeStyles.input}
            accessibilityLabel="Live session timezone"
          />
          <Text style={themeStyles.label}>Twitch channel</Text>
          <TextInput
            value={twitchChannel}
            onChangeText={setTwitchChannel}
            placeholder="Channel name or twitch.tv/channel URL"
            placeholderTextColor={palette.textMuted}
            selectionColor={palette.accent}
            autoCapitalize="none"
            editable={access.canCreateCourses && !submitting}
            style={themeStyles.input}
            accessibilityLabel="Live session Twitch channel"
          />
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Add scheduled Twitch session"
            disabled={!liveTitle.trim() || !liveStart.trim() || !twitchChannel.trim()}
            onPress={() => {
              const channel = twitchChannel
                .trim()
                .replace(/^https?:\/\/(?:www\.)?twitch\.tv\//i, "")
                .split(/[/?#]/)[0];
              if (!channel) return;
              setLiveSessions((current) => [
                ...current,
                {
                  id: `live-${Date.now()}`,
                  title: liveTitle.trim(),
                  description: `Watch live on Twitch: https://www.twitch.tv/${channel}`,
                  scheduledStart: liveStart.trim(),
                  scheduledEnd: liveEnd.trim() || null,
                  timezone: liveTimezone.trim() || "UTC",
                  platform: "twitch",
                  twitchChannel: channel,
                  twitchChannelId: twitchConnection?.connection?.broadcasterId || "",
                  twitchConnectionStatus:
                    twitchConnection?.connection?.status || "manual",
                  eventSubStatus:
                    twitchConnection?.connection?.eventSubStatus || "not_connected",
                  meetingUrl: `https://www.twitch.tv/${channel}`,
                  watchUrl: `https://www.twitch.tv/${channel}`,
                  replayVideoId: "",
                  status: "scheduled",
                  createLearnerTask: true,
                  calendarType: "course_live_session",
                  notificationPlan: [
                    "new_live_scheduled",
                    "24h_before",
                    "1h_before",
                    "15m_before",
                    "live_now",
                    "replay_available"
                  ],
                  reminderPlan: {
                    label: "1 hour before",
                    channels: ["in_app"],
                    notificationCenter: true
                  }
                }
              ]);
              setLiveTitle("");
              setLiveStart("");
              setLiveEnd("");
            }}
            style={[
              themeStyles.uploadButton,
              (!liveTitle.trim() || !liveStart.trim() || !twitchChannel.trim()) &&
                styles.buttonDisabled
            ]}
          >
            <Text style={themeStyles.uploadButtonText}>Add Scheduled Live</Text>
          </TouchableOpacity>
          {liveSessions.map((session, index) => (
            <View key={session.id} style={styles.workflowCard}>
              <Text style={themeStyles.workflowTitle}>{session.title}</Text>
              <Text style={themeStyles.helpText}>
                {session.scheduledStart} · {session.timezone}
              </Text>
              <Text style={themeStyles.helpText}>{session.meetingUrl}</Text>
              <Text style={themeStyles.readyText}>
                Shared calendar · RSVP · Notification Center · 1-hour task reminder
              </Text>
              <Text style={themeStyles.helpText}>
                Twitch {session.twitchConnectionStatus} · EventSub{" "}
                {session.eventSubStatus}
              </Text>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={`Remove live session ${session.title}`}
                onPress={() =>
                  setLiveSessions((current) => current.filter((_, row) => row !== index))
                }
              >
                <Text style={themeStyles.secondaryButtonText}>Remove</Text>
              </TouchableOpacity>
            </View>
          ))}
        </View>

        <View style={themeStyles.sectionCard}>
          <Text
            accessibilityRole="header"
            aria-level={2}
            style={themeStyles.sectionTitle}
          >
            5. Links
          </Text>
          <TextInput
            value={linkedProductIds}
            onChangeText={setLinkedProductIds}
            placeholder="Linked product IDs, one per line"
            placeholderTextColor={palette.textMuted}
            selectionColor={palette.accent}
            multiline
            editable={access.canCreateCourses && !submitting}
            style={themeStyles.input}
            accessibilityLabel="Linked product ids"
          />
          <TextInput
            value={linkedGrowIds}
            onChangeText={setLinkedGrowIds}
            placeholder="Linked grow IDs, one per line"
            placeholderTextColor={palette.textMuted}
            selectionColor={palette.accent}
            multiline
            editable={access.canCreateCourses && !submitting}
            style={themeStyles.input}
            accessibilityLabel="Linked grow ids"
          />
          <TextInput
            value={linkedForumThreadIds}
            onChangeText={setLinkedForumThreadIds}
            placeholder="Linked forum thread IDs, one per line"
            placeholderTextColor={palette.textMuted}
            selectionColor={palette.accent}
            multiline
            editable={access.canCreateCourses && !submitting}
            style={themeStyles.input}
            accessibilityLabel="Linked forum thread ids"
          />
        </View>

        <View style={themeStyles.sectionCard}>
          <Text
            accessibilityRole="header"
            aria-level={2}
            style={themeStyles.sectionTitle}
          >
            6. Pricing / access
          </Text>
          {!access.canSellPaidCourses ? (
            <Text style={themeStyles.helpText}>
              {facilityMode
                ? "Only Facility owners and managers with server-approved pricing access can set a paid course fee."
                : "Paid pricing should be available on every plan. Refresh the account or contact support@growpathai.com if it remains unavailable."}
            </Text>
          ) : null}
          <View
            style={styles.pricingModeRow}
            accessibilityRole="radiogroup"
            accessibilityLabel="Course pricing"
          >
            <TouchableOpacity
              onPress={() => {
                setPricingMode("free");
                setPrice("");
              }}
              disabled={!access.canCreateCourses || submitting}
              accessibilityRole="radio"
              aria-checked={pricingMode === "free"}
              accessibilityState={{ checked: pricingMode === "free" }}
              accessibilityLabel="Make course free"
              style={[
                themeStyles.pricingModeButton,
                pricingMode === "free" && themeStyles.pricingModeButtonActive
              ]}
            >
              <Text style={themeStyles.pricingModeText}>Free</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setPricingMode("paid")}
              disabled={
                !access.canCreateCourses || !access.canSellPaidCourses || submitting
              }
              accessibilityRole="radio"
              aria-checked={pricingMode === "paid"}
              accessibilityState={{ checked: pricingMode === "paid" }}
              accessibilityLabel="Set a paid course fee"
              style={[
                themeStyles.pricingModeButton,
                pricingMode === "paid" && themeStyles.pricingModeButtonActive,
                (!access.canSellPaidCourses || submitting) && styles.buttonDisabled
              ]}
            >
              <Text style={themeStyles.pricingModeText}>Paid</Text>
            </TouchableOpacity>
          </View>
          {pricingMode === "paid" ? (
            <>
              <Text style={themeStyles.label}>Course fee (USD)</Text>
              <TextInput
                value={price}
                onChangeText={setPrice}
                keyboardType="decimal-pad"
                placeholder="19.00"
                placeholderTextColor={palette.textMuted}
                selectionColor={palette.accent}
                editable={
                  access.canCreateCourses && access.canSellPaidCourses && !submitting
                }
                style={themeStyles.input}
                accessibilityLabel="Course price USD"
              />
              <Text style={themeStyles.pricePreview}>
                Learners will see:{" "}
                {priceCents ? `$${(priceCents / 100).toFixed(2)}` : "Enter a fee"}
              </Text>
            </>
          ) : (
            <Text style={themeStyles.pricePreview}>Learners will see: Free</Text>
          )}
          <Text style={themeStyles.helpText}>
            Paid course limit:{" "}
            {access.maxPaidCourses === null ? "unlimited" : access.maxPaidCourses}
          </Text>
          <Text style={themeStyles.helpText}>Lessons: 0 / plan limit</Text>
          <Text style={themeStyles.helpText}>Storage used: 0 MB / plan limit</Text>
          <Text style={themeStyles.helpText}>
            Live sessions this month: 0 / plan limit
          </Text>
          <Text style={themeStyles.helpText}>
            Uploaded video storage: 0 GB / plan limit
          </Text>
          {facilityMode ? (
            <>
              <Text style={themeStyles.label}>Course audience</Text>
              <Text style={themeStyles.helpText}>
                Facility Only keeps training inside this workspace. Public Catalog lists
                the course for discovery. Unlisted Link allows access through its direct
                link. Paid courses must use Public Catalog or Unlisted Link.
              </Text>
              <View
                style={styles.pricingModeRow}
                accessibilityRole="radiogroup"
                accessibilityLabel="Facility course audience"
              >
                {[
                  ["facilityOnly", "Facility Only"],
                  ["public", "Public Catalog"],
                  ["unlisted", "Unlisted Link"]
                ].map(([value, label]) => (
                  <TouchableOpacity
                    key={value}
                    onPress={() => setFacilityVisibility(value)}
                    disabled={!access.canCreateCourses || submitting}
                    accessibilityRole="radio"
                    aria-checked={facilityVisibility === value}
                    accessibilityState={{ checked: facilityVisibility === value }}
                    accessibilityLabel={`Set course audience to ${label}`}
                    style={[
                      themeStyles.pricingModeButton,
                      facilityVisibility === value && themeStyles.pricingModeButtonActive
                    ]}
                  >
                    <Text style={themeStyles.pricingModeText}>{label}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </>
          ) : null}
        </View>

        <View style={themeStyles.sectionCard}>
          <Text
            accessibilityRole="header"
            aria-level={2}
            style={themeStyles.sectionTitle}
          >
            7. Preview / publish
          </Text>
          <Text style={themeStyles.helpText}>
            This saves a draft. Use course detail to review, add uploaded assets, preview,
            and publish when the course is ready.
          </Text>
        </View>
        {!facilityMode ? (
          <PersonalFeedPlacement placement="bottom" routeKey="personal_course_create" />
        ) : null}

        <TouchableOpacity
          onPress={submitCourse}
          disabled={!canSubmit}
          accessibilityRole="button"
          accessibilityLabel="Create course draft"
          style={[themeStyles.button, !canSubmit && styles.buttonDisabled]}
        >
          <Text style={themeStyles.buttonText}>
            {submitting ? "Creating..." : "Create Draft"}
          </Text>
        </TouchableOpacity>
      </View>
    </ScreenContainer>
  );
}

export function createCourseStyles(palette) {
  return StyleSheet.create({
    container: { flex: 1, padding: 16, gap: 10 },
    title: {
      color: palette.heroText,
      fontSize: 24,
      fontWeight: "800",
      marginBottom: 6
    },
    headerRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 12
    },
    label: { color: palette.textMuted, fontSize: 13 },
    input: {
      backgroundColor: palette.surface,
      borderWidth: 1,
      borderColor: palette.border,
      borderRadius: radius.card,
      color: palette.text,
      minHeight: 44,
      paddingHorizontal: 12,
      paddingVertical: 10
    },
    multiline: { minHeight: 96, textAlignVertical: "top" },
    button: {
      marginTop: 8,
      backgroundColor: palette.accent,
      borderRadius: radius.card,
      justifyContent: "center",
      minHeight: 44,
      paddingVertical: 12,
      alignItems: "center"
    },
    buttonDisabled: { opacity: 0.55 },
    buttonText: { color: palette.accentText, fontWeight: "800" },
    uploadButton: {
      backgroundColor: palette.surface,
      borderWidth: 1,
      borderColor: palette.accent,
      borderRadius: radius.card,
      justifyContent: "center",
      minHeight: 44,
      paddingVertical: 10,
      alignItems: "center"
    },
    uploadButtonText: { color: palette.link, fontWeight: "800" },
    uploadRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    uploadRowButton: { flex: 1 },
    coverPreview: {
      width: "100%",
      minHeight: 160,
      borderRadius: radius.card,
      backgroundColor: palette.surfaceMuted
    },
    imageGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    imageThumb: {
      width: 72,
      height: 72,
      borderRadius: radius.card,
      backgroundColor: palette.surfaceMuted
    },
    secondaryButton: {
      backgroundColor: palette.surface,
      borderWidth: 1,
      borderColor: palette.accent,
      borderRadius: radius.card,
      justifyContent: "center",
      minHeight: 44,
      paddingHorizontal: 10,
      paddingVertical: 8
    },
    secondaryButtonText: { color: palette.link, fontWeight: "800" },
    lockedCard: {
      borderWidth: 1,
      borderColor: palette.border,
      borderRadius: radius.card,
      padding: 12,
      backgroundColor: palette.surfaceMuted
    },
    lockedTitle: { color: palette.text, fontWeight: "800" },
    workflowCard: {
      borderWidth: 1,
      borderColor: palette.border,
      borderRadius: radius.card,
      padding: 12,
      backgroundColor: palette.surfaceMuted
    },
    workflowTitle: { color: palette.link, fontWeight: "900" },
    lessonPlanner: {
      backgroundColor: palette.surfaceMuted,
      borderColor: palette.border,
      borderRadius: radius.card,
      borderWidth: 1,
      gap: 8,
      padding: 12
    },
    lessonPlanCard: {
      alignItems: "center",
      backgroundColor: palette.surface,
      borderColor: palette.border,
      borderRadius: radius.card,
      borderWidth: 1,
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 10,
      justifyContent: "space-between",
      padding: 10
    },
    lessonPlanCopy: { flex: 1, minWidth: 190 },
    lessonNumber: {
      color: palette.textMuted,
      fontSize: 11,
      fontWeight: "900",
      textTransform: "uppercase"
    },
    integrationCard: {
      backgroundColor: palette.surfaceMuted,
      borderColor: palette.border,
      borderRadius: radius.card,
      borderWidth: 1,
      gap: 8,
      padding: 12
    },
    integrationMessage: {
      color: palette.info,
      fontSize: 12,
      fontWeight: "800"
    },
    integrationHelpText: { color: palette.textMuted },
    linkRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    readyText: { color: palette.success, fontSize: 12, fontWeight: "800" },
    pricingModeRow: { flexDirection: "row", gap: 8 },
    pricingModeButton: {
      borderWidth: 1,
      borderColor: palette.border,
      borderRadius: radius.card,
      justifyContent: "center",
      minHeight: 44,
      paddingHorizontal: 18,
      paddingVertical: 10,
      backgroundColor: palette.surface
    },
    pricingModeButtonActive: {
      borderColor: palette.accent,
      backgroundColor: palette.accentSoft
    },
    pricingModeText: { color: palette.link, fontWeight: "900" },
    pricePreview: { color: palette.link, fontWeight: "800" },
    sectionCard: {
      borderWidth: 1,
      borderColor: palette.border,
      borderRadius: radius.card,
      padding: 12,
      gap: 8,
      backgroundColor: palette.surface
    },
    sectionTitle: { color: palette.text, fontSize: 16, fontWeight: "900" },
    helpText: { color: palette.textMuted, fontSize: 12 }
  });
}
