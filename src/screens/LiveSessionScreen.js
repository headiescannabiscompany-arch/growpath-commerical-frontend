import { liveWallTimeLabel } from "../features/lives/liveLifecycle";
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import * as ImagePicker from "expo-image-picker";
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View
} from "react-native";
import { Link, useLocalSearchParams } from "expo-router";
import { CAPABILITY_KEYS, useEntitlements } from "@/entitlements";
import { useAuth } from "@/auth/AuthContext";
import { API_URL, apiRequest } from "../api/apiRequest";
import { listPersonalGrows } from "../api/grows";
import { createPersonalTask } from "../api/tasks";
import LiveSessionTwitchEmbed from "./LiveSessionTwitchEmbed";
import GrowPathHostedLivePlayer from "./GrowPathHostedLivePlayer";
import { useAppTheme } from "../theme/appTheme";
import { radius } from "../theme/theme";
import { recordCommercialAnalyticsEvent } from "../api/commercialAnalytics";
import ReportModal from "../components/ReportModal";
import FollowButton from "../components/FollowButton";
import { currentPublicUrl, sharePublicLink } from "../utils/publicLinks";
import { persistImageUri, resolveImageUri } from "../utils/photoUploads";
import {
  deleteLiveChatMessage,
  endLive,
  getHostedLiveLifecycle,
  getHostedLivePlayback,
  listLiveChat,
  rotateHostedLiveInput,
  rotateLiveOverlayToken,
  sendLiveChat,
  startLive
} from "../api/lives";

function hasProviderStopPending(value) {
  return Boolean(
    value?.providerStopPending ||
    value?.stopRequired ||
    value?.hostedLive?.providerStopPending ||
    value?.hostedLive?.stopRequired
  );
}

export function buildLiveShareTargets(title, sessionId, socialPreviewUrl = "") {
  const canonicalUrl = currentPublicUrl(
    `/live-session?sessionId=${encodeURIComponent(String(sessionId || ""))}`
  );
  const url = socialPreviewUrl ? currentPublicUrl(socialPreviewUrl) : canonicalUrl;
  const message = `${String(title || "Watch this GrowPath live")} ${url}`;
  return {
    url: canonicalUrl,
    facebook: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`,
    x: `https://twitter.com/intent/tweet?text=${encodeURIComponent(message)}`,
    bluesky: `https://bsky.app/intent/compose?text=${encodeURIComponent(message)}`,
    reddit: `https://www.reddit.com/submit?url=${encodeURIComponent(url)}&title=${encodeURIComponent(String(title || "GrowPath live"))}`,
    linkedin: `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`,
    email: `mailto:?subject=${encodeURIComponent(String(title || "GrowPath live"))}&body=${encodeURIComponent(message)}`,
    text: `sms:?&body=${encodeURIComponent(message)}`
  };
}

export default function LiveSessionScreen({ route }) {
  const routerParams = useLocalSearchParams() || {};
  const routeParams = route?.params || {};
  const params = { ...routerParams, ...routeParams };

  const sessionId = useMemo(() => {
    const raw = params.sessionId ?? params.id ?? "";
    return String(raw || "").trim();
  }, [params.sessionId, params.id]);

  const auth = useAuth();
  const viewer = String(auth?.user?.id || auth?.user?._id || "");
  const token = auth?.token;
  // Like the inbox, replace viewer state before rendering and keep tokens out of keys.
  const [scope, setScope] = useState({ viewer, token, sessionId, version: 0 });
  if (scope.viewer !== viewer || scope.token !== token || scope.sessionId !== sessionId) {
    setScope({ viewer, token, sessionId, version: scope.version + 1 });
    return null;
  }
  return <LiveDetail key={scope.version} sessionId={sessionId} auth={auth} />;
}

function LiveDetail({ sessionId, auth }) {
  const active = useRef(false);
  useLayoutEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  const { palette } = useAppTheme();
  const styles = useMemo(() => createStyles(palette), [palette]);
  const entitlements = useEntitlements();
  const canModerate = entitlements.can(CAPABILITY_KEYS.LIVE_SESSION_MODERATE);

  const [loading, setLoading] = useState(true);
  const [session, setSession] = useState(null);
  const [err, setErr] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [savingReminder, setSavingReminder] = useState(false);
  const [reminderCreated, setReminderCreated] = useState(false);
  const signedInUserId = String(auth?.user?.id || auth?.user?._id || "");
  const [rsvp, setRsvp] = useState("checking");
  const rsvped = rsvp === "going";
  // Block rapid duplicate presses and handlers retained across a state change.
  const currentRsvp = useRef(rsvp);
  useLayoutEffect(() => {
    currentRsvp.current = rsvp;
  }, [rsvp]);
  const [reportVisible, setReportVisible] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [shareFeedback, setShareFeedback] = useState("");
  const [thumbnailSaving, setThumbnailSaving] = useState(false);
  const [chatMessages, setChatMessages] = useState([]);
  const [chatText, setChatText] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const [chatSaving, setChatSaving] = useState(false);
  const [chatError, setChatError] = useState("");
  const [overlayToken, setOverlayToken] = useState("");
  const [reportedChatMessage, setReportedChatMessage] = useState(null);
  const [hostedPlayback, setHostedPlayback] = useState(null);
  const [hostedLifecycle, setHostedLifecycle] = useState("");
  const [providerStopPending, setProviderStopPending] = useState(false);
  const [startingLive, setStartingLive] = useState(false);
  const [endingLive, setEndingLive] = useState(false);
  const activeSessionIdRef = useRef(sessionId);
  const lifecycleActionRef = useRef(false);
  const lifecycleEpochRef = useRef(0);
  const providerStopPendingRef = useRef(false);
  const [rotatingHostedKey, setRotatingHostedKey] = useState(false);
  const [rotatedHostedCredentials, setRotatedHostedCredentials] = useState(null);

  useEffect(() => {
    activeSessionIdRef.current = sessionId;
    lifecycleEpochRef.current += 1;
    lifecycleActionRef.current = false;
    providerStopPendingRef.current = false;
    setProviderStopPending(false);
    setStartingLive(false);
    setEndingLive(false);
  }, [sessionId]);

  useEffect(() => {
    let alive = true;

    async function load() {
      if (!sessionId) {
        setLoading(false);
        setErr("Choose a live session from Lives.");
        setSession(null);
        return;
      }
      setLoading(true);
      setErr("");
      setSession(null);

      try {
        const res = await apiRequest(`/api/lives/${encodeURIComponent(sessionId)}`, {
          method: "GET"
        });
        if (!alive) return;
        setSession(res || null);
        const stopPending = hasProviderStopPending(res);
        providerStopPendingRef.current = stopPending;
        setProviderStopPending(stopPending);
      } catch (e) {
        const msg = String(e?.message || e || "No session found");
        if (!alive) return;
        if (/no session found|not found|objectid|cast to/i.test(msg)) {
          setErr("This live session is unavailable.");
        } else {
          setErr("Unable to load this live session. Try again from Lives.");
        }
      } finally {
        if (alive) setLoading(false);
      }
    }

    load();
    return () => {
      alive = false;
    };
  }, [reloadKey, sessionId]);

  useEffect(() => {
    if (!sessionId || !signedInUserId || rsvp !== "checking") return undefined;
    let alive = true;
    apiRequest(`/api/lives/${encodeURIComponent(sessionId)}/rsvp`, { method: "GET" })
      .then((result) => {
        if (!alive || !active.current) return;
        if (typeof result?.rsvped !== "boolean") setRsvp("unknown");
        else setRsvp(result.rsvped ? "going" : "notGoing");
      })
      .catch(() => {
        if (alive && active.current) setRsvp("unknown");
      });
    return () => {
      alive = false;
    };
  }, [sessionId, signedInUserId, rsvp]);

  const twitchChannel =
    session?.twitchChannel || session?.twitchChannelName
      ? String(session.twitchChannel || session.twitchChannelName)
      : "";
  const streamPlatform = String(
    session?.streamPlatform || (twitchChannel ? "twitch" : "other")
  );
  const streamPlatformKey = streamPlatform.trim().toLowerCase();
  const streamPlatformLabel =
    String(session?.externalPlatformLabel || "") ||
    { twitch: "Twitch", youtube: "YouTube", kick: "Kick", facebook: "Facebook Live" }[
      streamPlatformKey
    ] ||
    "Streaming service";
  const watchUrl = String(
    session?.externalWatchUrl ||
      (twitchChannel ? `https://www.twitch.tv/${twitchChannel}` : "")
  );
  const broadcastMode = String(session?.broadcastMode || "external").toLowerCase();
  const isGrowPathHosted = broadcastMode === "growpath";
  const hasHostedPlayback = Boolean(hostedPlayback?.playerUrl);

  useEffect(() => {
    if (!sessionId || !isGrowPathHosted) return undefined;
    let alive = true;
    let timeout;
    async function refreshHostedVideo() {
      const polledSessionId = sessionId;
      const pollEpoch = lifecycleEpochRef.current;
      try {
        if (lifecycleActionRef.current) return;
        const status = await getHostedLiveLifecycle(sessionId);
        if (
          !alive ||
          lifecycleActionRef.current ||
          activeSessionIdRef.current !== polledSessionId ||
          lifecycleEpochRef.current !== pollEpoch
        )
          return;
        const nextLifecycle = String(status?.lifecycle || status?.status || "connecting");
        const nextStopPending = hasProviderStopPending(status);
        const previousStopPending = providerStopPendingRef.current;
        providerStopPendingRef.current = nextStopPending;
        setHostedLifecycle(nextLifecycle);
        setProviderStopPending(nextStopPending);
        if (previousStopPending && !nextStopPending) {
          setFeedback("The video provider confirmed the encoder is stopped.");
        }
        const nextSessionStatus = String(
          status?.sessionStatus || status?.session?.status || ""
        ).toLowerCase();
        if (nextSessionStatus) {
          setSession((current) =>
            current ? { ...current, status: nextSessionStatus } : current
          );
        }
        if (
          !hasHostedPlayback &&
          ["connected", "degraded", "ended", "replay", "replay_available"].includes(
            nextLifecycle
          )
        ) {
          const playback = await getHostedLivePlayback(sessionId).catch(() => null);
          if (
            alive &&
            !lifecycleActionRef.current &&
            activeSessionIdRef.current === polledSessionId &&
            lifecycleEpochRef.current === pollEpoch &&
            playback?.playerUrl
          )
            setHostedPlayback(playback);
        }
      } catch {
        if (
          alive &&
          !lifecycleActionRef.current &&
          activeSessionIdRef.current === polledSessionId &&
          lifecycleEpochRef.current === pollEpoch
        )
          setHostedLifecycle("connecting");
      } finally {
        if (alive) timeout = setTimeout(refreshHostedVideo, 5000);
      }
    }
    void refreshHostedVideo();
    return () => {
      alive = false;
      if (timeout) clearTimeout(timeout);
    };
  }, [hasHostedPlayback, isGrowPathHosted, sessionId]);
  const moderationUrl = session?.twitchModerationUrl || session?.moderationUrl || "";
  const replayUrl = session?.replayUrl || session?.vodUrl || "";
  const externalReplay =
    session?.isPublished === true &&
    session.sessionType === "live" &&
    session.broadcastMode === "external" &&
    session.status === "replay_available" &&
    Boolean(session.replayUrl);
  const twitchVodId = externalReplay
    ? /^https:\/\/(?:(?:www|m)\.)?twitch\.tv\/videos\/(\d+)\/?(?:[?#]|$)/i.exec(replayUrl)?.[1] || ""
    : String(replayUrl).match(/twitch\.tv\/videos\/(\d+)/i)?.[1] || "";
  const relatedCourseId = session?.relatedCourseId || session?.courseId || "";
  const relatedProductId = session?.relatedProductId || session?.productId || "";
  const forumThreadId = session?.forumThreadId || session?.linkedForumThreadId || "";
  const feedCampaignId =
    session?.linkedFeedCampaignId ||
    session?.feedCampaignId ||
    session?.campaignId ||
    session?.linkedFeedPostId ||
    "";
  const campaignWorkspace = String(
    session?.workspaceType || session?.ownerType || session?.accountType || ""
  ).toLowerCase();
  const storefrontSlug =
    session?.storefrontSlug ||
    session?.linkedStorefrontSlug ||
    session?.brandSlug ||
    session?.publicSlug ||
    "";
  const shareTargets = buildLiveShareTargets(
    session?.title,
    session?._id || session?.id || sessionId,
    session?.socialPreviewUrl
  );
  async function chooseLiveThumbnail() {
    if (!sessionId || thumbnailSaving) return;
    setErr("");
    setShareFeedback("");
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!active.current) return;
    if (!permission.granted) {
      setErr("Photo-library permission is required to upload a thumbnail.");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.9
    });
    if (!active.current || result.canceled || !result.assets?.[0]?.uri) return;
    setThumbnailSaving(true);
    try {
      const thumbnailUrl = await persistImageUri(result.assets[0].uri);
      if (!active.current) return;
      if (!thumbnailUrl) throw new Error("Thumbnail upload did not return an image.");
      const updated = await apiRequest(`/api/lives/${encodeURIComponent(sessionId)}`, {
        method: "PUT",
        body: { thumbnailUrl }
      });
      setSession(updated || session);
      setShareFeedback("Live thumbnail saved. New social shares will use this image.");
    } catch (error) {
      setErr(String(error?.message || error || "Unable to save the live thumbnail."));
    } finally {
      setThumbnailSaving(false);
    }
  }

  async function shareGrowPathSession() {
    try {
      const result = await sharePublicLink(
        String(session?.title || "GrowPath live"),
        `/live-session?sessionId=${encodeURIComponent(String(session?._id || session?.id || sessionId))}`,
        { description: session?.description, socialPreviewUrl: session?.socialPreviewUrl }
      );
      setShareFeedback(
        result.method === "web-clipboard"
          ? "GrowPath session link copied."
          : "GrowPath session share options opened."
      );
    } catch {
      setShareFeedback("Unable to open sharing. Use Copy Link instead.");
    }
  }

  async function copyGrowPathSession() {
    const clipboard = globalThis?.navigator?.clipboard;
    if (typeof clipboard?.writeText === "function") {
      await clipboard.writeText(
        session?.socialPreviewUrl
          ? currentPublicUrl(session.socialPreviewUrl)
          : shareTargets.url
      );
      setShareFeedback("GrowPath session link copied.");
      return;
    }
    await shareGrowPathSession();
  }
  const startsAt =
    session?.scheduledStart || session?.startsAt || session?.startTime || "";
  const productHref =
    relatedProductId && storefrontSlug
      ? `/store/${encodeURIComponent(String(storefrontSlug))}/products/${encodeURIComponent(
          String(relatedProductId)
        )}`
      : relatedProductId
        ? `/store?q=${encodeURIComponent(String(relatedProductId))}`
        : "";
  const courseHref =
    relatedCourseId && storefrontSlug
      ? `/store/${encodeURIComponent(String(storefrontSlug))}/courses/${encodeURIComponent(
          String(relatedCourseId)
        )}`
      : relatedCourseId
        ? `/courses?courseId=${encodeURIComponent(String(relatedCourseId))}`
        : "";
  const forumHref = forumThreadId
    ? `/forum/post?id=${encodeURIComponent(String(forumThreadId))}`
    : "";
  const campaignBaseHref =
    campaignWorkspace === "commercial"
      ? "/home/commercial/feed"
      : campaignWorkspace === "facility"
        ? "/home/facility/feed"
        : "/feed";
  const feedHref = feedCampaignId
    ? `${campaignBaseHref}?campaignId=${encodeURIComponent(String(feedCampaignId))}`
    : "";
  const ownerId = String(
    session?.owner?.id || session?.owner?._id || session?.ownerId || session?.userId || ""
  );
  const ownerDisplayName = String(
    session?.owner?.displayName || session?.owner?.name || "GrowPath member"
  );
  const ownerAvatarUrl = String(
    session?.owner?.avatarUrl || session?.owner?.avatar || session?.owner?.photoUrl || ""
  );
  const canReport = Boolean(signedInUserId) && (!ownerId || ownerId !== signedInUserId);
  const isHost = Boolean(signedInUserId && ownerId === signedInUserId);
  const canEditThumbnail = auth.isAuthed && isHost;
  const sessionStatus = String(session?.status || "").toLowerCase();
  const isPrivateHostedPreview =
    isHost &&
    session?.isPublished === false &&
    sessionStatus === "draft" &&
    ["connected", "degraded", "ended", "replay", "replay_available"].includes(
      hostedLifecycle
    );
  const canStartExternalSession =
    isHost &&
    session?.isPublished !== false &&
    broadcastMode === "external" &&
    !["twitch", "growpath"].includes(streamPlatformKey) &&
    session?.sessionType !== "premiere" &&
    sessionStatus === "scheduled";
  const canEndSession =
    isHost &&
    session?.isPublished !== false &&
    (providerStopPending || ["live", "scheduled"].includes(sessionStatus));

  useEffect(() => {
    if (!sessionId || !session?.chatEnabled) return undefined;
    let alive = true;
    let timeout;
    async function refreshChat({ initial = false } = {}) {
      if (initial && alive) setChatLoading(true);
      try {
        const result = await listLiveChat(sessionId);
        if (!alive) return;
        setChatMessages(Array.isArray(result?.messages) ? result.messages : []);
        setChatError("");
      } catch (error) {
        if (alive)
          setChatError(String(error?.message || error || "Chat could not be loaded."));
      } finally {
        if (alive) {
          if (initial) setChatLoading(false);
          timeout = setTimeout(() => void refreshChat(), 3000);
        }
      }
    }
    void refreshChat({ initial: true });
    return () => {
      alive = false;
      if (timeout) clearTimeout(timeout);
    };
  }, [session?.chatEnabled, sessionId]);

  async function postChatMessage() {
    const body = chatText.trim();
    if (!body || chatSaving) return;
    setChatSaving(true);
    setChatError("");
    try {
      const result = await sendLiveChat(sessionId, body);
      if (result?.message) setChatMessages((rows) => [...rows, result.message]);
      setChatText("");
      if (result?.externalPickerRelay?.status === "identity_connection_required") {
        setFeedback(
          "Your giveaway keyword was recorded. Connect the matching streaming identity before a platform-only picker can count it."
        );
      }
    } catch (error) {
      setChatError(String(error?.message || error || "Chat message not sent."));
    } finally {
      setChatSaving(false);
    }
  }

  async function removeChatMessage(messageId) {
    try {
      await deleteLiveChatMessage(sessionId, messageId, isHost ? "Host moderation" : "");
      setChatMessages((rows) =>
        rows.filter((row) => String(row?.id) !== String(messageId))
      );
    } catch (error) {
      setChatError(String(error?.message || error || "Chat message not removed."));
    }
  }

  async function rotateOverlay() {
    try {
      const result = await rotateLiveOverlayToken(sessionId);
      setOverlayToken(String(result?.overlayToken || ""));
    } catch (error) {
      if (!active.current) return;
      Alert.alert(
        "Overlay link not created",
        String(error?.message || error || "Try again.")
      );
    }
  }

  async function copyText(value, successMessage) {
    try {
      if (typeof navigator === "undefined" || !navigator.clipboard?.writeText) {
        throw new Error("Clipboard access is unavailable in this browser.");
      }
      await navigator.clipboard.writeText(value);
      setFeedback(successMessage);
    } catch (error) {
      setChatError(String(error?.message || error || "Unable to copy this link."));
    }
  }

  async function endBroadcast() {
    if (lifecycleActionRef.current) return;
    const actionSessionId = sessionId;
    const actionEpoch = lifecycleEpochRef.current + 1;
    lifecycleEpochRef.current = actionEpoch;
    lifecycleActionRef.current = true;
    setEndingLive(true);
    try {
      const result = await endLive(actionSessionId);
      if (
        activeSessionIdRef.current !== actionSessionId ||
        lifecycleEpochRef.current !== actionEpoch
      )
        return;
      const endedSession = result?.session || result || { ...session, status: "ended" };
      const stopPending =
        hasProviderStopPending(result) || hasProviderStopPending(endedSession);
      setSession(endedSession);
      providerStopPendingRef.current = stopPending;
      setProviderStopPending(stopPending);
      setHostedLifecycle(stopPending ? "degraded" : "ended");
      setFeedback(
        stopPending
          ? "The GrowPath session is ended, but the video provider still needs to stop. Retry provider stop now; GrowPath will also keep retrying safely."
          : isGrowPathHosted
            ? "Broadcast ended. Your OBS channel remains saved for the next live."
            : "Live session ended."
      );
    } catch (error) {
      if (
        activeSessionIdRef.current === actionSessionId &&
        lifecycleEpochRef.current === actionEpoch
      )
        setFeedback(String(error?.message || error || "The live could not be ended."));
    } finally {
      if (lifecycleEpochRef.current === actionEpoch) {
        lifecycleActionRef.current = false;
        setEndingLive(false);
      }
    }
  }

  async function startExternalSession() {
    if (lifecycleActionRef.current) return;
    const actionSessionId = sessionId;
    const actionEpoch = lifecycleEpochRef.current + 1;
    lifecycleEpochRef.current = actionEpoch;
    lifecycleActionRef.current = true;
    setStartingLive(true);
    setFeedback("");
    try {
      const result = await startLive(actionSessionId);
      if (
        activeSessionIdRef.current !== actionSessionId ||
        lifecycleEpochRef.current !== actionEpoch
      )
        return;
      const startedSession = result?.session || result;
      if (startedSession) setSession(startedSession);
      setFeedback("Live session started. The GrowPath page and chat are now live.");
    } catch (error) {
      if (
        activeSessionIdRef.current === actionSessionId &&
        lifecycleEpochRef.current === actionEpoch
      )
        setFeedback(String(error?.message || error || "The live could not be started."));
    } finally {
      if (lifecycleEpochRef.current === actionEpoch) {
        lifecycleActionRef.current = false;
        setStartingLive(false);
      }
    }
  }

  async function rotateHostedKey() {
    if (!active.current || rotatingHostedKey) return;
    setRotatingHostedKey(true);
    setFeedback("");
    try {
      const result = await rotateHostedLiveInput(sessionId);
      const credentials = result?.credentials || null;
      if (!credentials?.rtmpsUrl || !credentials?.streamKey) {
        throw new Error("The replacement OBS connection was not returned.");
      }
      setRotatedHostedCredentials(credentials);
      setFeedback(
        "Stream key rotated. Replace the saved GrowPath server and key in OBS before the next broadcast."
      );
    } catch (error) {
      setFeedback(
        String(error?.message || error || "The stream key could not be rotated.")
      );
    } finally {
      setRotatingHostedKey(false);
    }
  }

  function confirmHostedKeyRotation() {
    const title = "Rotate OBS stream key?";
    const message =
      "The current key will stop working immediately. End any active broadcast first, then save the replacement key in OBS.";

    // React Native Web cannot invoke custom Alert button callbacks reliably.
    // Use the browser's native confirmation so the owner can actually rotate a
    // retained OBS channel from the production web app.
    if (Platform.OS === "web" && typeof globalThis.confirm === "function") {
      if (globalThis.confirm(`${title}\n\n${message}`)) void rotateHostedKey();
      return;
    }

    Alert.alert(title, message, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Rotate key",
        style: "destructive",
        onPress: () => void rotateHostedKey()
      }
    ]);
  }

  useEffect(() => {
    if (!session || !storefrontSlug) return;
    void recordCommercialAnalyticsEvent({
      eventType: "live_view",
      objectType: "live",
      objectId: String(session?._id || session?.id || sessionId),
      storefrontSlug: String(storefrontSlug),
      metadata: { growInterests: session?.growInterests || [] }
    });
  }, [session, sessionId, storefrontSlug]);

  async function createAttendanceReminder() {
    if (!startsAt || savingReminder || reminderCreated) return;
    setSavingReminder(true);
    try {
      const grows = await listPersonalGrows();
      if (!active.current) return;
      const linkedGrowId = String(session?.linkedGrowId || session?.growId || "");
      const grow =
        grows.find((item) => String(item?.id || item?._id) === linkedGrowId) ||
        grows.find(
          (item) => String(item?.status || "active").toLowerCase() === "active"
        ) ||
        grows[0];
      const growId = String(grow?.id || grow?._id || "");
      if (!growId) {
        Alert.alert(
          "Build a grow first",
          "Create a grow so GrowPath has a workspace for this live-session reminder."
        );
        return;
      }

      const task = await createPersonalTask({
        growId,
        linkedGrowId: growId,
        linkedLiveId: String(session?._id || session?.id || sessionId),
        actionUrl: watchUrl || null,
        title: `Attend live: ${String(session?.title || "GrowPath session")}`,
        description: String(session?.description || "Open the GrowPath live session."),
        dueDate: String(startsAt),
        allDay: false,
        priority: "high",
        calendarType: "live_session",
        sourceType: "live_reminder",
        sourceObjectId: String(session?._id || session?.id || sessionId),
        reminderPlan: { label: "1 hour before", channels: ["in_app"] }
      });
      if (!task) throw new Error("The reminder could not be saved.");
      setReminderCreated(true);
    } catch (error) {
      if (!active.current) return;
      Alert.alert(
        "Reminder not saved",
        String(error?.message || error || "Please try again.")
      );
    } finally {
      setSavingReminder(false);
    }
  }

  async function toggleRsvp() {
    if (!active.current || currentRsvp.current !== rsvp) return;
    if (rsvp !== "going" && rsvp !== "notGoing") return;
    currentRsvp.current = "saving";
    setRsvp("saving");
    try {
      const result = await apiRequest(
        `/api/lives/${encodeURIComponent(sessionId)}/rsvp`,
        { method: rsvped ? "DELETE" : "POST", body: rsvped ? undefined : {} }
      );
      if (!active.current) return;
      if (result?.rsvped !== !rsvped) {
        setRsvp("unknown");
        return;
      }
      setRsvp(result.rsvped ? "going" : "notGoing");
      if (!rsvped && storefrontSlug) {
        void recordCommercialAnalyticsEvent({
          eventType: "live_rsvp",
          objectType: "live",
          objectId: String(session?._id || session?.id || sessionId),
          storefrontSlug: String(storefrontSlug),
          metadata: { growInterests: session?.growInterests || [] }
        });
      }
    } catch {
      // The server may have saved the change before the reply was lost.
      if (active.current) setRsvp("unknown");
    }
  }

  const replayAction = replayUrl ? (
    <Pressable
      accessibilityRole="button"
      style={externalReplay ? styles.btn : styles.secondaryBtn}
      onPress={() => {
        if (storefrontSlug) {
          void recordCommercialAnalyticsEvent({
            eventType: "live_replay_view",
            objectType: "live",
            objectId: String(session?._id || session?.id || sessionId),
            storefrontSlug: String(storefrontSlug)
          });
        }
        Linking.openURL(String(replayUrl)).catch(() => {});
      }}
    >
      <Text style={externalReplay ? styles.btnText : styles.secondaryBtnText}>
        Open Replay
      </Text>
    </Pressable>
  ) : null;

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.hero}>
        <Text style={styles.kicker}>GrowPath live</Text>
        <Text accessibilityRole="header" aria-level={1} style={styles.title}>
          Live Session
        </Text>
        <Text style={styles.subtitle}>
          Watch the stream, open replay links, and keep related product, course, and
          Forum/Q&A context in one place.
        </Text>
      </View>

      {loading ? (
        <View style={styles.row}>
          <ActivityIndicator color={palette.accent} />
          <Text style={styles.meta}>Loading...</Text>
        </View>
      ) : null}

      {err ? (
        <View style={styles.errorCard}>
          <Text accessibilityRole="header" aria-level={2} style={styles.errorTitle}>
            Live session unavailable
          </Text>
          <Text style={styles.error}>{err}</Text>
          {sessionId ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => setReloadKey((value) => value + 1)}
              style={styles.secondaryBtn}
            >
              <Text style={styles.secondaryBtnText}>Retry session</Text>
            </Pressable>
          ) : null}
          <Link href="/lives" asChild>
            <Pressable accessibilityRole="button" style={styles.secondaryBtn}>
              <Text style={styles.secondaryBtnText}>Browse Lives</Text>
            </Pressable>
          </Link>
        </View>
      ) : null}
      {feedback ? (
        <Text accessibilityLiveRegion="polite" style={styles.feedback}>
          {feedback}
        </Text>
      ) : null}

      {session ? (
        <View style={styles.card}>
          <Text accessibilityRole="header" aria-level={2} style={styles.cardTitle}>
            {String(session.title || "Untitled Session")}
          </Text>
          {ownerId ? (
            <View style={styles.hostRow}>
              {ownerAvatarUrl ? (
                <Image
                  accessibilityLabel={`${ownerDisplayName} avatar`}
                  source={{ uri: ownerAvatarUrl }}
                  style={styles.hostAvatar}
                />
              ) : null}
              <Text style={styles.hostName}>Hosted by {ownerDisplayName}</Text>
              {signedInUserId && !isHost ? <FollowButton userId={ownerId} /> : null}
            </View>
          ) : null}
          {session.description ? (
            <Text style={styles.description}>{String(session.description)}</Text>
          ) : null}
          <View style={styles.badgeRow}>
            {session.status ? (
              <Text style={styles.badge}>{String(session.status)}</Text>
            ) : null}
            {startsAt ? (
              <Text style={styles.badge}>Starts {liveWallTimeLabel(session) || String(startsAt)}</Text>
            ) : null}
            {session.isPublished !== false && session.visibility ? (
              <Text style={styles.badge}>{String(session.visibility)}</Text>
            ) : session.isPublished === false ? (
              <Text style={styles.badge}>private draft</Text>
            ) : null}
          </View>
          {session.twitchChannel ? (
            <Text style={styles.meta}>Channel: {String(session.twitchChannel)}</Text>
          ) : null}
          {watchUrl && !externalReplay ? (
            <Text style={styles.meta}>Streaming on {streamPlatformLabel}</Text>
          ) : null}

          {session.isPublished !== false ? (
            <View style={styles.sharePanel} accessibilityLabel="Share GrowPath session">
              <Text accessibilityRole="header" aria-level={2} style={styles.chatTitle}>
                Share this {session.sessionType === "premiere" ? "premiere" : "stream"}
              </Text>
              <Text style={styles.meta}>
                Share the GrowPath page so people can watch, RSVP, join chat, and return
                for the replay.
              </Text>
              {canEditThumbnail ? (
                <View style={styles.liveThumbnailEditor}>
                  <Text style={styles.liveThumbnailLabel}>Social thumbnail</Text>
                  {session.thumbnailUrl ? (
                    <Image
                      accessibilityLabel="Current live sharing thumbnail"
                      resizeMode="cover"
                      source={{ uri: resolveImageUri(session.thumbnailUrl) }}
                      style={styles.liveThumbnailPreview}
                    />
                  ) : null}
                  <Pressable
                    accessibilityLabel="Upload thumbnail for live sharing"
                    accessibilityRole="button"
                    disabled={thumbnailSaving}
                    onPress={chooseLiveThumbnail}
                    style={[styles.secondaryBtn, thumbnailSaving && styles.disabled]}
                  >
                    <Text style={styles.secondaryBtnText}>
                      {thumbnailSaving
                        ? "Saving thumbnail..."
                        : session.thumbnailUrl
                          ? "Replace thumbnail"
                          : "Upload thumbnail"}
                    </Text>
                  </Pressable>
                </View>
              ) : null}
              <View style={styles.actionRow}>
                <Pressable
                  accessibilityRole="button"
                  onPress={shareGrowPathSession}
                  style={styles.secondaryBtn}
                >
                  <Text style={styles.secondaryBtnText}>Share</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={copyGrowPathSession}
                  style={styles.secondaryBtn}
                >
                  <Text style={styles.secondaryBtnText}>Copy Link</Text>
                </Pressable>
                {[
                  ["Facebook", shareTargets.facebook],
                  ["X", shareTargets.x],
                  ["Bluesky", shareTargets.bluesky],
                  ["Reddit", shareTargets.reddit],
                  ["LinkedIn", shareTargets.linkedin],
                  ["Email", shareTargets.email],
                  ["Text", shareTargets.text]
                ].map(([label, url]) => (
                  <Pressable
                    key={label}
                    accessibilityRole="link"
                    onPress={() => Linking.openURL(url).catch(() => {})}
                    style={styles.secondaryBtn}
                  >
                    <Text style={styles.secondaryBtnText}>{label}</Text>
                  </Pressable>
                ))}
              </View>
              {shareFeedback ? (
                <Text accessibilityLiveRegion="polite" style={styles.meta}>
                  {shareFeedback}
                </Text>
              ) : null}
            </View>
          ) : null}

          {session.sessionType === "premiere" ? null : isGrowPathHosted &&
            hostedPlayback?.playerUrl &&
            (["live", "ended", "replay_available"].includes(sessionStatus) ||
              isPrivateHostedPreview) ? (
            <View style={styles.embedWrap}>
              {isPrivateHostedPreview ? (
                <Text style={styles.meta}>
                  Private host preview — this session is not published.
                </Text>
              ) : null}
              <GrowPathHostedLivePlayer playerUrl={String(hostedPlayback.playerUrl)} />
            </View>
          ) : isGrowPathHosted ? (
            <View style={styles.premiereNotice}>
              <Text style={styles.premiereTitle}>
                GrowPath video ·
                {providerStopPending
                  ? " provider stop pending"
                  : ` ${hostedLifecycle || "connecting"}`}
              </Text>
              <Text style={styles.meta}>
                {providerStopPending
                  ? "The GrowPath session is ended. The video provider still needs to confirm that the encoder is stopped."
                  : hostedLifecycle === "ended"
                    ? "This broadcast ended. Its replay will appear here when processing finishes."
                    : "The session page and chat are ready. Video appears when the host connects OBS and the stream becomes available."}
              </Text>
            </View>
          ) : externalReplay && !twitchVodId ? (
            replayAction
          ) : twitchChannel || twitchVodId ? (
            <View style={styles.embedWrap}>
              <LiveSessionTwitchEmbed
                twitchChannel={twitchVodId || twitchChannel}
                embedType={twitchVodId ? "vod" : "live"}
                chatEnabled={!twitchVodId && Boolean(session.chatEnabled)}
              />
              {externalReplay ? replayAction : null}
            </View>
          ) : (
            <Text style={styles.meta}>
              {watchUrl
                ? `Use the ${streamPlatformLabel} watch button below for video. GrowPath chat remains here.`
                : "No video destination is attached to this live yet."}
            </Text>
          )}

          {providerStopPending && isHost ? (
            <View
              accessibilityLiveRegion="assertive"
              accessibilityRole="alert"
              style={styles.premiereNotice}
            >
              <Text style={styles.premiereTitle}>Video provider stop pending</Text>
              <Text style={styles.meta}>
                GrowPath retained the ended session and chat. Retry the provider stop so
                the encoder cannot keep consuming streaming resources.
              </Text>
            </View>
          ) : null}

          {canStartExternalSession ? (
            <Pressable
              accessibilityRole="button"
              disabled={startingLive || endingLive}
              onPress={() => void startExternalSession()}
              style={styles.secondaryBtn}
            >
              <Text style={styles.secondaryBtnText}>
                {startingLive ? "Starting session..." : "Start live session"}
              </Text>
            </Pressable>
          ) : null}

          {canEndSession ? (
            <Pressable
              accessibilityRole="button"
              disabled={endingLive || startingLive}
              onPress={() => void endBroadcast()}
              style={styles.secondaryBtn}
            >
              <Text style={styles.secondaryBtnText}>
                {endingLive
                  ? providerStopPending
                    ? "Retrying provider stop..."
                    : "Ending broadcast..."
                  : providerStopPending
                    ? "Retry provider stop"
                    : sessionStatus === "scheduled"
                      ? "End scheduled session"
                      : "End broadcast"}
              </Text>
            </Pressable>
          ) : null}

          {session.sessionType === "premiere" ? (
            <View style={styles.premiereNotice}>
              <Text style={styles.premiereTitle}>GrowPath video premiere</Text>
              <Text style={styles.meta}>
                This scheduled session plays a published GrowPath video with live chat.
              </Text>
              {session.sourceVideoId ? (
                <Link href={`/videos/${String(session.sourceVideoId)}`} asChild>
                  <Pressable accessibilityRole="button" style={styles.secondaryBtn}>
                    <Text style={styles.secondaryBtnText}>Open Premiere Video</Text>
                  </Pressable>
                </Link>
              ) : null}
            </View>
          ) : null}

          {session.chatEnabled ? (
            <View style={styles.chatPanel}>
              <Text accessibilityRole="header" aria-level={2} style={styles.chatTitle}>
                GrowPath Chat
              </Text>
              <Text style={styles.meta}>
                Messages can appear in the host&apos;s GrowPath OBS overlay. Outside
                giveaway pickers remain controlled by the streamer.
              </Text>
              {auth.isAuthed && sessionStatus === "live" ? (
                <Link
                  href={`/offers?gift=1&liveSessionId=${encodeURIComponent(
                    String(session?.id || sessionId || "")
                  )}`}
                  asChild
                >
                  <Pressable
                    accessibilityRole="link"
                    accessibilityLabel="Gift a subscription during this live chat"
                    style={StyleSheet.flatten([styles.secondaryBtn, styles.completedBtn])}
                  >
                    <Text style={styles.secondaryBtnText}>Gift a Sub</Text>
                  </Pressable>
                </Link>
              ) : null}
              {chatLoading ? <ActivityIndicator color={palette.accent} /> : null}
              {chatError ? <Text style={styles.error}>{chatError}</Text> : null}
              <View style={styles.chatList}>
                {chatMessages.map((message) => {
                  const mayRemove =
                    isHost || String(message?.author?.id || "") === signedInUserId;
                  return (
                    <View key={String(message?.id)} style={styles.chatMessage}>
                      {message?.author?.avatarUrl ? (
                        <Image
                          accessibilityLabel={`${message.author.displayName} avatar`}
                          source={{ uri: message.author.avatarUrl }}
                          style={styles.chatAvatar}
                        />
                      ) : (
                        <View style={styles.chatAvatarFallback}>
                          <Text style={styles.chatAvatarText}>
                            {String(message?.author?.displayName || "G")
                              .slice(0, 1)
                              .toUpperCase()}
                          </Text>
                        </View>
                      )}
                      <View style={styles.chatCopy}>
                        <Text style={styles.chatAuthor}>
                          {String(message?.author?.displayName || "GrowPath member")}
                          {message?.giveawayEntry ? " · entry recorded" : ""}
                        </Text>
                        <Text style={styles.chatBody}>{String(message?.body || "")}</Text>
                      </View>
                      <View style={styles.chatActions}>
                        {auth.isAuthed &&
                        String(message?.author?.id || "") !== signedInUserId ? (
                          <Pressable
                            accessibilityRole="button"
                            onPress={() => setReportedChatMessage(message)}
                          >
                            <Text style={styles.chatActionText}>Report</Text>
                          </Pressable>
                        ) : null}
                        {mayRemove ? (
                          <Pressable
                            accessibilityRole="button"
                            onPress={() => void removeChatMessage(message.id)}
                          >
                            <Text style={styles.removeChat}>Remove</Text>
                          </Pressable>
                        ) : null}
                      </View>
                    </View>
                  );
                })}
              </View>
              {auth.isAuthed ? (
                <View style={styles.chatComposer}>
                  <TextInput
                    accessibilityLabel="Write a GrowPath live chat message"
                    maxLength={500}
                    onChangeText={setChatText}
                    placeholder="Write a message"
                    placeholderTextColor={palette.textMuted}
                    style={styles.chatInput}
                    value={chatText}
                  />
                  <Pressable
                    accessibilityRole="button"
                    disabled={!chatText.trim() || chatSaving}
                    onPress={() => void postChatMessage()}
                    style={[
                      styles.btn,
                      (!chatText.trim() || chatSaving) && styles.disabled
                    ]}
                  >
                    <Text style={styles.btnText}>
                      {chatSaving ? "Sending..." : "Send"}
                    </Text>
                  </Pressable>
                </View>
              ) : (
                <Text style={styles.meta}>Sign in to join GrowPath Chat.</Text>
              )}
            </View>
          ) : null}

          {isHost ? (
            <View style={styles.overlayPanel}>
              <Text accessibilityRole="header" aria-level={2} style={styles.chatTitle}>
                Stream overlay
              </Text>
              <Text style={styles.meta}>
                Create a private Browser Source link for OBS. Rotating it immediately
                invalidates the previous link.
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => void rotateOverlay()}
                style={styles.secondaryBtn}
              >
                <Text style={styles.secondaryBtnText}>
                  {overlayToken ? "Rotate OBS Overlay Link" : "Create OBS Overlay Link"}
                </Text>
              </Pressable>
              {overlayToken ? (
                <View style={styles.overlayUrlBox}>
                  <Text selectable style={styles.overlayUrl}>
                    {currentPublicUrl(
                      `/live-overlay?token=${encodeURIComponent(overlayToken)}`
                    )}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() =>
                      void copyText(
                        currentPublicUrl(
                          `/live-overlay?token=${encodeURIComponent(overlayToken)}`
                        ),
                        "OBS overlay link copied."
                      )
                    }
                    style={styles.secondaryBtn}
                  >
                    <Text style={styles.secondaryBtnText}>Copy OBS Overlay Link</Text>
                  </Pressable>
                  <Link
                    href={`/live-overlay?token=${encodeURIComponent(overlayToken)}`}
                    asChild
                  >
                    <Pressable accessibilityRole="button" style={styles.secondaryBtn}>
                      <Text style={styles.secondaryBtnText}>Preview Overlay</Text>
                    </Pressable>
                  </Link>
                  {session?.giveawayRelay?.enabled ? (
                    <View style={styles.externalFeedBox}>
                      <Text style={styles.chatAuthor}>Outside-picker entry feed</Text>
                      <Text style={styles.meta}>
                        GrowPath never chooses the winner. Give these private JSON or CSV
                        feeds only to a compatible outside picker or stream tool.
                      </Text>
                      <Text selectable style={styles.overlayUrl}>
                        {`${API_URL}/api/lives/giveaway-feed/${encodeURIComponent(overlayToken)}`}
                      </Text>
                      <Text selectable style={styles.overlayUrl}>
                        {`${API_URL}/api/lives/giveaway-feed/${encodeURIComponent(overlayToken)}?format=csv`}
                      </Text>
                    </View>
                  ) : null}
                </View>
              ) : null}
            </View>
          ) : null}

          {isHost && isGrowPathHosted ? (
            <View style={styles.overlayPanel}>
              <Text accessibilityRole="header" aria-level={2} style={styles.chatTitle}>
                OBS connection security
              </Text>
              <Text style={styles.meta}>
                Your saved OBS connection remains reusable for future broadcasts. Rotate
                its private key only if it was exposed or you need to disconnect the old
                connection.
              </Text>
              <Pressable
                accessibilityRole="button"
                disabled={rotatingHostedKey}
                onPress={confirmHostedKeyRotation}
                style={[styles.secondaryBtn, rotatingHostedKey && styles.disabled]}
              >
                <Text style={styles.secondaryBtnText}>
                  {rotatingHostedKey ? "Rotating..." : "Rotate OBS Stream Key"}
                </Text>
              </Pressable>
              {rotatedHostedCredentials ? (
                <View style={styles.overlayUrlBox}>
                  <Text style={styles.chatAuthor}>Save this replacement in OBS now</Text>
                  <Text style={styles.meta}>
                    This private key is shown once. The previous key no longer works.
                  </Text>
                  <Text style={styles.meta}>OBS server</Text>
                  <Text selectable style={styles.overlayUrl}>
                    {String(rotatedHostedCredentials.rtmpsUrl)}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() =>
                      void copyText(
                        String(rotatedHostedCredentials.rtmpsUrl),
                        "Replacement OBS server copied."
                      )
                    }
                    style={styles.secondaryBtn}
                  >
                    <Text style={styles.secondaryBtnText}>Copy replacement server</Text>
                  </Pressable>
                  <Text style={styles.meta}>Stream key</Text>
                  <Text selectable style={styles.overlayUrl}>
                    {String(rotatedHostedCredentials.streamKey)}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() =>
                      void copyText(
                        String(rotatedHostedCredentials.streamKey),
                        "Replacement stream key copied."
                      )
                    }
                    style={styles.secondaryBtn}
                  >
                    <Text style={styles.secondaryBtnText}>Copy replacement key</Text>
                  </Pressable>
                </View>
              ) : null}
            </View>
          ) : null}

          <View style={styles.linkGrid}>
            {relatedProductId ? (
              <Text style={styles.contextPill}>Product {String(relatedProductId)}</Text>
            ) : null}
            {relatedCourseId ? (
              <Text style={styles.contextPill}>Course {String(relatedCourseId)}</Text>
            ) : null}
            {forumThreadId ? (
              <Text style={styles.contextPill}>Forum/Q&A {String(forumThreadId)}</Text>
            ) : null}
            {feedCampaignId ? (
              <Text style={styles.contextPill}>
                Feed Campaign {String(feedCampaignId)}
              </Text>
            ) : null}
          </View>

          <View style={styles.actionRow}>
            {productHref ? (
              <Link href={productHref} asChild>
                <Pressable accessibilityRole="button" style={styles.secondaryBtn}>
                  <Text style={styles.secondaryBtnText}>Open Product</Text>
                </Pressable>
              </Link>
            ) : null}
            {courseHref ? (
              <Link href={courseHref} asChild>
                <Pressable accessibilityRole="button" style={styles.secondaryBtn}>
                  <Text style={styles.secondaryBtnText}>Open Course</Text>
                </Pressable>
              </Link>
            ) : null}
            {forumHref ? (
              <Link href={forumHref} asChild>
                <Pressable accessibilityRole="button" style={styles.secondaryBtn}>
                  <Text style={styles.secondaryBtnText}>Open Q&A</Text>
                </Pressable>
              </Link>
            ) : null}
            {feedHref ? (
              <Link href={feedHref} asChild>
                <Pressable accessibilityRole="button" style={styles.secondaryBtn}>
                  <Text style={styles.secondaryBtnText}>Open Campaign</Text>
                </Pressable>
              </Link>
            ) : null}
          </View>

          {watchUrl && !externalReplay ? (
            <Pressable
              accessibilityRole="button"
              style={styles.btn}
              onPress={() => {
                if (storefrontSlug) {
                  void recordCommercialAnalyticsEvent({
                    eventType: "live_watch_click",
                    objectType: "live",
                    objectId: String(session?._id || session?.id || sessionId),
                    storefrontSlug: String(storefrontSlug)
                  });
                }
                Linking.openURL(watchUrl).catch(() => {});
              }}
            >
              <Text style={styles.btnText}>Watch on {streamPlatformLabel}</Text>
            </Pressable>
          ) : null}

          {!signedInUserId ? (
            <Text style={styles.meta}>Sign in to RSVP.</Text>
          ) : rsvp === "checking" || rsvp === "saving" ? (
            <Text accessibilityLiveRegion="polite" style={styles.meta}>
              {rsvp === "checking" ? "Checking RSVP..." : "Saving RSVP..."}
            </Text>
          ) : rsvp === "unknown" ? (
            <>
              <Text accessibilityRole="alert" style={styles.meta}>
                We could not confirm your RSVP. Check it before making another change.
              </Text>
              <Pressable
                accessibilityRole="button"
                style={styles.secondaryBtn}
                onPress={() => {
                  if (active.current && currentRsvp.current === "unknown") setRsvp("checking");
                }}
              >
                <Text style={styles.secondaryBtnText}>Check RSVP again</Text>
              </Pressable>
            </>
          ) : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={rsvped ? "Cancel live RSVP" : "RSVP to live"}
              style={rsvped ? styles.secondaryBtn : styles.btn}
              onPress={toggleRsvp}
            >
              <Text style={rsvped ? styles.secondaryBtnText : styles.btnText}>
                {rsvped ? "Going · Cancel RSVP" : "RSVP / Remind Me"}
              </Text>
            </Pressable>
          )}

          {startsAt ? (
            <Pressable
              accessibilityRole="button"
              disabled={savingReminder || reminderCreated}
              style={[styles.secondaryBtn, reminderCreated && styles.completedBtn]}
              onPress={createAttendanceReminder}
            >
              <Text style={styles.secondaryBtnText}>
                {reminderCreated
                  ? "Reminder task created"
                  : savingReminder
                    ? "Creating reminder..."
                    : "Add live reminder to My Tasks"}
              </Text>
            </Pressable>
          ) : null}

          {canReport ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Report ${String(session.title || "live session")}`}
              style={styles.secondaryBtn}
              onPress={() => setReportVisible(true)}
            >
              <Text style={styles.secondaryBtnText}>Report Live Session</Text>
            </Pressable>
          ) : null}

          {!externalReplay ? replayAction : null}

          {canModerate && moderationUrl ? (
            <Pressable
              accessibilityRole="button"
              style={styles.secondaryBtn}
              onPress={() => {
                try {
                  Linking.openURL(moderationUrl);
                } catch {}
              }}
            >
              <Text style={styles.secondaryBtnText}>Open Twitch Moderation</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      <ReportModal
        visible={reportVisible}
        onClose={() => setReportVisible(false)}
        contentType="liveSession"
        contentId={sessionId}
        contentTitle={String(session?.title || "Live session")}
        targetUrl={`/live-session?sessionId=${encodeURIComponent(sessionId)}`}
        onSuccess={() =>
          setFeedback("Live-session report submitted for administrator review.")
        }
      />
      <ReportModal
        visible={Boolean(reportedChatMessage)}
        onClose={() => setReportedChatMessage(null)}
        contentType="liveChatMessage"
        contentId={String(reportedChatMessage?.id || "")}
        contentTitle={`Chat message in ${String(session?.title || "live session")}`}
        targetUrl={`/live-session?sessionId=${encodeURIComponent(sessionId)}&messageId=${encodeURIComponent(String(reportedChatMessage?.id || ""))}`}
        parentPostId={sessionId}
        onSuccess={() =>
          setFeedback("Chat-message report submitted for administrator review.")
        }
      />
    </ScrollView>
  );
}

export function createStyles(palette) {
  return StyleSheet.create({
    container: { flexGrow: 1, padding: 18, backgroundColor: palette.page },
    hero: {
      backgroundColor: palette.hero,
      borderColor: palette.border,
      borderWidth: 1,
      borderRadius: radius.card,
      padding: 18,
      marginBottom: 14
    },
    kicker: {
      color: palette.accent,
      fontSize: 12,
      fontWeight: "900",
      letterSpacing: 0,
      textTransform: "uppercase"
    },
    title: { color: palette.heroText, fontSize: 26, fontWeight: "900", marginTop: 6 },
    subtitle: {
      color: palette.heroMuted,
      fontSize: 14,
      fontWeight: "700",
      marginTop: 8
    },
    row: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 10 },
    meta: { color: palette.textMuted, marginTop: 6, fontSize: 13 },
    errorCard: {
      backgroundColor: palette.surface,
      borderColor: palette.danger,
      borderRadius: radius.card,
      borderWidth: 1,
      gap: 8,
      padding: 14
    },
    errorTitle: { color: palette.text, fontSize: 18, fontWeight: "900" },
    error: { color: palette.danger },
    feedback: {
      backgroundColor: palette.accentSoft,
      borderColor: palette.border,
      borderWidth: 1,
      borderRadius: radius.card,
      color: palette.textSoft,
      fontWeight: "700",
      marginBottom: 10,
      padding: 10
    },
    card: {
      backgroundColor: palette.surface,
      borderRadius: radius.card,
      padding: 16,
      borderWidth: 1,
      borderColor: palette.border
    },
    cardTitle: { color: palette.text, fontSize: 22, fontWeight: "900" },
    hostRow: {
      alignItems: "center",
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 10,
      marginTop: 10
    },
    hostAvatar: { borderRadius: 20, height: 40, width: 40 },
    hostName: { color: palette.textSoft, flexGrow: 1, fontWeight: "800" },
    description: {
      color: palette.textSoft,
      fontSize: 14,
      fontWeight: "600",
      marginTop: 8
    },
    badgeRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 },
    badge: {
      backgroundColor: palette.accentSoft,
      borderColor: palette.border,
      borderWidth: 1,
      borderRadius: 999,
      color: palette.accent,
      fontSize: 12,
      fontWeight: "900",
      paddingHorizontal: 10,
      paddingVertical: 5
    },
    embedWrap: {
      minHeight: 360,
      overflow: "hidden",
      borderRadius: radius.card,
      marginTop: 14,
      backgroundColor: palette.surfaceStrong
    },
    linkGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 14 },
    actionRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 },
    contextPill: {
      backgroundColor: palette.surfaceStrong,
      borderColor: palette.border,
      borderWidth: 1,
      borderRadius: radius.pill,
      color: palette.info,
      fontSize: 12,
      fontWeight: "900",
      paddingHorizontal: 10,
      paddingVertical: 7
    },
    btn: {
      backgroundColor: palette.accent,
      borderRadius: radius.card,
      alignItems: "center",
      marginTop: 14,
      paddingVertical: 12
    },
    btnText: { color: palette.accentText, fontWeight: "900" },
    secondaryBtn: {
      backgroundColor: palette.surfaceMuted,
      borderColor: palette.border,
      borderWidth: 1,
      borderRadius: radius.card,
      alignItems: "center",
      marginTop: 10,
      paddingVertical: 11
    },
    secondaryBtnText: { color: palette.link, fontWeight: "900" },
    completedBtn: { backgroundColor: palette.accentSoft, borderColor: palette.accent },
    premiereNotice: {
      backgroundColor: palette.accentSoft,
      borderColor: palette.border,
      borderRadius: radius.card,
      borderWidth: 1,
      marginTop: 14,
      padding: 12
    },
    premiereTitle: { color: palette.text, fontSize: 16, fontWeight: "900" },
    chatPanel: {
      borderColor: palette.border,
      borderRadius: radius.card,
      borderWidth: 1,
      marginTop: 16,
      padding: 12
    },
    chatTitle: { color: palette.text, fontSize: 18, fontWeight: "900" },
    chatList: { gap: 8, marginTop: 12 },
    chatMessage: {
      alignItems: "flex-start",
      backgroundColor: palette.surfaceMuted,
      borderRadius: radius.card,
      flexDirection: "row",
      gap: 8,
      padding: 10
    },
    chatAvatar: { borderRadius: 16, height: 32, width: 32 },
    chatAvatarFallback: {
      alignItems: "center",
      backgroundColor: palette.accentSoft,
      borderRadius: 16,
      height: 32,
      justifyContent: "center",
      width: 32
    },
    chatAvatarText: { color: palette.link, fontWeight: "900" },
    chatCopy: { flex: 1 },
    chatActions: { alignItems: "flex-end", gap: 7 },
    chatActionText: { color: palette.link, fontSize: 12, fontWeight: "800" },
    chatAuthor: { color: palette.text, fontSize: 12, fontWeight: "900" },
    chatBody: { color: palette.text, lineHeight: 19, marginTop: 3 },
    removeChat: { color: palette.danger, fontSize: 12, fontWeight: "800" },
    chatComposer: { gap: 8, marginTop: 12 },
    chatInput: {
      backgroundColor: palette.surface,
      borderColor: palette.border,
      borderRadius: radius.card,
      borderWidth: 1,
      color: palette.text,
      padding: 11
    },
    overlayPanel: {
      backgroundColor: palette.surfaceStrong,
      borderRadius: radius.card,
      marginTop: 16,
      padding: 12
    },
    overlayUrlBox: { gap: 8, marginTop: 10 },
    externalFeedBox: {
      backgroundColor: palette.surfaceMuted,
      borderColor: palette.border,
      borderRadius: radius.card,
      borderWidth: 1,
      gap: 8,
      padding: 12
    },
    sharePanel: {
      backgroundColor: palette.surfaceMuted,
      borderColor: palette.border,
      borderRadius: radius.md,
      borderWidth: 1,
      gap: 10,
      marginTop: 14,
      padding: 14
    },
    liveThumbnailEditor: { alignItems: "flex-start", gap: 9 },
    liveThumbnailLabel: { color: palette.text, fontWeight: "900" },
    liveThumbnailPreview: {
      aspectRatio: 16 / 9,
      backgroundColor: palette.surfaceStrong,
      borderColor: palette.border,
      borderRadius: radius.card,
      borderWidth: 1,
      maxWidth: 560,
      width: "100%"
    },
    overlayUrl: {
      backgroundColor: palette.page,
      borderColor: palette.border,
      borderRadius: radius.card,
      borderWidth: 1,
      color: palette.text,
      fontFamily: "monospace",
      padding: 10
    },
    disabled: { opacity: 0.55 }
  });
}
