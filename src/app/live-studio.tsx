import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Pressable,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View
} from "react-native";
import { apiRequest } from "@/api/apiRequest";
import apiRoutes from "@/api/routes.js";
import { useLocalSearchParams, useRouter } from "expo-router";

import {
  createLive,
  deleteLive,
  getLive,
  getHostedLiveStatus,
  listLives,
  listHostedLiveChannels,
  publishLive,
  provisionHostedLiveInput,
  updateLive
} from "@/api/lives";
import {
  connectDiscordLive,
  disconnectDiscordLive,
  getDiscordLiveConnection,
  testDiscordLiveConnection,
  type DiscordLiveConnection
} from "@/api/discordLive";
import { listVideoLibrary, type GrowPathVideo } from "@/api/videos";
import { useAuth } from "@/auth/AuthContext";
import BackButton from "@/components/nav/BackButton";
import { personalMoreReturnHref } from "@/utils/personalMoreReturn";
import SchedulePicker from "@/components/schedule/SchedulePicker";
import { useEntitlements } from "@/entitlements";
import {
  isUnpublishedLive,
  isUnpublishedLiveDraft,
  livePublishIntent,
  liveSessionId,
  liveWallTimeZone
} from "@/features/lives/liveLifecycle";
import { useAppTheme, type ThemePalette } from "@/theme/appTheme";
import { radius } from "@/theme/theme";

type SessionType = "live" | "premiere";
type BroadcastMode = "external" | "growpath";
type StreamPlatform = "twitch" | "youtube" | "kick" | "facebook" | "instagram" | "other";

type HostedChannel = { id: string; label: string; lifecycle?: string };
type HostedCredentials = { rtmpsUrl?: string; streamKey?: string };

const STREAM_DESTINATIONS: Array<{ value: StreamPlatform; label: string }> = [
  { value: "twitch", label: "Twitch" },
  { value: "youtube", label: "YouTube" },
  { value: "kick", label: "Kick" },
  { value: "facebook", label: "Facebook Live" },
  { value: "instagram", label: "Instagram Live" },
  { value: "other", label: "Another service" }
];

export default function LiveStudioRoute() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    editSessionId?: string | string[];
    from?: string | string[];
  }>();
  const moreReturn = personalMoreReturnHref(params.from);
  const editSessionId = String(
    Array.isArray(params.editSessionId)
      ? params.editSessionId[0] || ""
      : params.editSessionId || ""
  ).trim();
  const auth = useAuth();
  const entitlements = useEntitlements();
  const { palette } = useAppTheme();
  const styles = useMemo(() => createLiveStudioStyles(palette), [palette]);
  const [sessionType, setSessionType] = useState<SessionType>("live");
  const [broadcastMode, setBroadcastMode] = useState<BroadcastMode>("external");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [streamPlatform, setStreamPlatform] = useState<StreamPlatform>("twitch");
  const [twitchChannel, setTwitchChannel] = useState("");
  const [externalWatchUrl, setExternalWatchUrl] = useState("");
  const [externalPlatformLabel, setExternalPlatformLabel] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [reminder, setReminder] = useState("24 hours before");
  const [sourceVideoId, setSourceVideoId] = useState("");
  const [videos, setVideos] = useState<GrowPathVideo[]>([]);
  const [chatEnabled, setChatEnabled] = useState(true);
  const [slowMode, setSlowMode] = useState("5");
  const [giveawayEnabled, setGiveawayEnabled] = useState(false);
  const [giveawayKeyword, setGiveawayKeyword] = useState("#giveaway");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [discord, setDiscord] = useState<DiscordLiveConnection | null>(null);
  const [discordWebhook, setDiscordWebhook] = useState("");
  const [discordGuild, setDiscordGuild] = useState("");
  const [discordChannel, setDiscordChannel] = useState("");
  const [discordSaving, setDiscordSaving] = useState(false);
  const [discordMessage, setDiscordMessage] = useState("");
  const [hostedStatus, setHostedStatus] = useState<any>(null);
  const hostedOwnerId = auth.isAuthed ? String(auth.user?.id || "") : "";
  const [hostedRead, setHostedRead] = useState<{
    owner: string;
    phase: "loading" | "ready" | "error";
  }>({ owner: "", phase: "loading" });
  const [hostedRetry, setHostedRetry] = useState(0);
  const hostedReadInFlight = useRef(false);
  const hostedReadOwner = useRef(hostedOwnerId);
  const hostedReadReady =
    Boolean(hostedOwnerId) &&
    hostedRead.owner === hostedOwnerId &&
    hostedRead.phase === "ready";
  const hostedReadError =
    hostedRead.owner === hostedOwnerId && hostedRead.phase === "error";
  const hostedSaveBlocked =
    sessionType === "live" &&
    broadcastMode === "growpath" &&
    (!hostedReadReady || !hostedStatus?.enabled);
  const [hostedChannels, setHostedChannels] = useState<HostedChannel[]>([]);
  const [hostedChannelId, setHostedChannelId] = useState("");
  const hostedChannelSelectionTouched = useRef(false);
  const sessionListScope = useMemo(() => ({ owner: hostedOwnerId, token: auth.token }),
    [hostedOwnerId, auth.token]);
  const latestScope = useRef(sessionListScope);
  latestScope.current = sessionListScope;
  const sessionsRead = useRef(0);
  const [loadedScope, setLoadedScope] = useState<typeof sessionListScope | null>(null);
  const [mySessions, setMySessions] = useState<any[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(true);
  const [sessionsError, setSessionsError] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState("");
  const [deletingSessionId, setDeletingSessionId] = useState("");
  const [publishingSessionId, setPublishingSessionId] = useState("");
  const [editingSession, setEditingSession] = useState<any>(null);
  const editingWallZone =
    editSessionId && liveSessionId(editingSession) === editSessionId
      ? liveWallTimeZone(editingSession)
      : "";
  const [editingLoading, setEditingLoading] = useState(false);
  const [notice, setNotice] = useState("");
  const [hostedChannelLabel, setHostedChannelLabel] = useState("My OBS channel");
  const [hostedCredentials, setHostedCredentials] = useState<HostedCredentials | null>(
    null
  );
  const [savedSessionId, setSavedSessionId] = useState("");

  const refreshSessions = useCallback(async () => {
    if (!auth.isAuthed || latestScope.current !== sessionListScope) return;
    const read = ++sessionsRead.current;
    const current = () => latestScope.current === sessionListScope && sessionsRead.current === read;
    setSessionsLoading(true);
    setSessionsError("");
    try {
      const sessions = await listLives({ mine: true });
      if (!current()) return;
      setMySessions(Array.isArray(sessions) ? sessions : []);
      setLoadedScope(sessionListScope);
    } catch (cause: any) {
      if (!current()) return;
      setSessionsError(
        String(cause?.message || cause || "Unable to load your live sessions.")
      );
    } finally {
      if (current()) setSessionsLoading(false);
    }
  }, [auth.isAuthed, sessionListScope]);

  useEffect(() => {
    if (!auth.isAuthed) return;
    listVideoLibrary(
      entitlements.mode,
      entitlements.mode === "facility" ? entitlements.facilityId || undefined : undefined
    )
      .then((result) =>
        setVideos(
          result.videos.filter(
            (video) => video.status === "published" && video.visibility !== "private"
          )
        )
      )
      .catch(() => setVideos([]));
  }, [auth.isAuthed, entitlements.facilityId, entitlements.mode]);

  useEffect(() => {
    if (!auth.isAuthed) return;
    getDiscordLiveConnection()
      .then((result) => setDiscord(result.connection || null))
      .catch(() => setDiscord(null));
  }, [auth.isAuthed]);

  useEffect(() => {
    setMySessions([]);
    setLoadedScope(null);
    if (!auth.isAuthed) return;
    void refreshSessions();
    return () => { sessionsRead.current += 1; };
  }, [auth.isAuthed, refreshSessions]);

  useEffect(() => {
    if (!auth.isAuthed || !editSessionId) {
      setEditingSession(null);
      setEditingLoading(false);
      return;
    }
    let alive = true;
    setEditingLoading(true);
    setError("");
    getLive(editSessionId)
      .then((session: any) => {
        if (!alive) return;
        const platform = STREAM_DESTINATIONS.some(
          (destination) => destination.value === session?.streamPlatform
        )
          ? session.streamPlatform
          : "twitch";
        setEditingSession(session);
        setSessionType(session?.sessionType === "premiere" ? "premiere" : "live");
        setBroadcastMode(session?.broadcastMode === "growpath" ? "growpath" : "external");
        setTitle(String(session?.title || ""));
        setDescription(String(session?.description || ""));
        setStreamPlatform(platform as StreamPlatform);
        setTwitchChannel(
          String(session?.twitchChannel || session?.twitchChannelName || "")
        );
        setExternalWatchUrl(String(session?.externalWatchUrl || ""));
        setExternalPlatformLabel(String(session?.externalPlatformLabel || ""));
        setStartsAt(String(session?.startsAt || session?.scheduledStart || ""));
        setReminder(String(session?.reminderPreference || "24 hours before"));
        setSourceVideoId(
          String(session?.sourceVideoId?.id || session?.sourceVideoId || "")
        );
        setChatEnabled(session?.chatEnabled !== false);
        setSlowMode(String(session?.chatSlowModeSeconds ?? 5));
        setGiveawayEnabled(Boolean(session?.giveawayRelay?.enabled));
        setGiveawayKeyword(String(session?.giveawayRelay?.keyword || "#giveaway"));
        if (session?.hostedLive?.channelId) {
          hostedChannelSelectionTouched.current = true;
          setHostedChannelId(String(session.hostedLive.channelId));
        }
        setSavedSessionId(liveSessionId(session));
        setHostedCredentials(null);
      })
      .catch((cause: any) => {
        if (alive) {
          setError(
            String(cause?.message || cause || "Unable to open this live session.")
          );
          setEditingSession(null);
        }
      })
      .finally(() => {
        if (alive) setEditingLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [auth.isAuthed, editSessionId]);

  useEffect(() => {
    let alive = true;
    if (hostedReadOwner.current !== hostedOwnerId) {
      hostedReadOwner.current = hostedOwnerId;
      hostedChannelSelectionTouched.current = false;
      setHostedChannelId("");
    }
    setHostedStatus(null);
    setHostedChannels([]);
    setHostedRead({ owner: hostedOwnerId, phase: "loading" });
    if (!hostedOwnerId) return;
    hostedReadInFlight.current = true;
    Promise.all([getHostedLiveStatus(), listHostedLiveChannels()])
      .then(([status, channels]) => {
        if (!alive) return;
        if (typeof status?.enabled !== "boolean" || !Array.isArray(channels)) {
          throw new Error("Incomplete hosted readiness response");
        }
        const availableChannels = channels;
        setHostedStatus(status);
        setHostedChannels(availableChannels);
        setHostedRead({ owner: hostedOwnerId, phase: "ready" });
        if (!hostedChannelSelectionTouched.current) {
          setHostedChannelId(availableChannels[0]?.id || "");
        }
      })
      .catch(() => {
        if (alive) setHostedRead({ owner: hostedOwnerId, phase: "error" });
      })
      .finally(() => {
        if (alive) hostedReadInFlight.current = false;
      });
    return () => {
      alive = false;
    };
  }, [hostedOwnerId, hostedRetry]);

  function retryHostedReadiness() {
    if (hostedReadInFlight.current || !hostedOwnerId) return;
    hostedReadInFlight.current = true;
    setHostedRetry((value) => value + 1);
  }

  async function removeDraft(sessionId: string) {
    setDeletingSessionId(sessionId);
    setError("");
    try {
      await deleteLive(sessionId);
      setMySessions((current) =>
        current.filter((session) => String(session?.id || session?._id) !== sessionId)
      );
      setConfirmDeleteId("");
    } catch (cause: any) {
      setError(String(cause?.message || cause || "Unable to delete this draft."));
    } finally {
      setDeletingSessionId("");
    }
  }

  async function publishDraft(session: any) {
    const sessionId = liveSessionId(session);
    if (!sessionId || publishingSessionId) return;
    const intent = livePublishIntent(session);
    setPublishingSessionId(sessionId);
    setError("");
    setNotice("");
    try {
      const result: any = await publishLive(sessionId, {
        goLiveNow: intent.goLiveNow
      });
      const published = result?.session || result;
      setMySessions((current) =>
        current.map((item) =>
          liveSessionId(item) === sessionId ? { ...item, ...published } : item
        )
      );
      if (liveSessionId(editingSession) === sessionId) setEditingSession(published);
      setNotice(
        intent.goLiveNow
          ? "The reviewed session is published live."
          : "The reviewed scheduled session is published."
      );
    } catch (cause: any) {
      setError(String(cause?.message || cause || "Unable to publish this session."));
    } finally {
      setPublishingSessionId("");
    }
  }

  async function saveDiscord() {
    setDiscordSaving(true);
    setDiscordMessage("");
    try {
      const result = await connectDiscordLive({
        webhookUrl: discordWebhook.trim(),
        guildName: discordGuild.trim(),
        channelName: discordChannel.trim()
      });
      setDiscord(result.connection);
      setDiscordWebhook("");
      setDiscordMessage("Discord announcements connected. Send a test to confirm.");
    } catch (cause: any) {
      setDiscordMessage(String(cause?.message || cause || "Unable to connect Discord."));
    } finally {
      setDiscordSaving(false);
    }
  }

  async function testDiscord() {
    setDiscordSaving(true);
    setDiscordMessage("");
    try {
      await testDiscordLiveConnection();
      setDiscordMessage("Test announcement delivered to Discord.");
      const result = await getDiscordLiveConnection();
      setDiscord(result.connection || null);
    } catch (cause: any) {
      setDiscordMessage(String(cause?.message || cause || "Discord test failed."));
    } finally {
      setDiscordSaving(false);
    }
  }

  async function removeDiscord() {
    setDiscordSaving(true);
    try {
      await disconnectDiscordLive();
      setDiscord(null);
      setDiscordMessage("Discord announcements disconnected.");
    } catch (cause: any) {
      setDiscordMessage(
        String(cause?.message || cause || "Unable to disconnect Discord.")
      );
    } finally {
      setDiscordSaving(false);
    }
  }

  async function save() {
    if (editSessionId && (editingLoading || liveSessionId(editingSession) !== editSessionId)) {
      setError("Reload this session before saving changes.");
      return;
    }
    if (editingWallZone && startsAt && !liveWallTimeZone({
      scheduledStart: startsAt, timezone: editingWallZone
    })) {
      setError("Choose both a date and a time in the session's time zone.");
      return;
    }
    if (hostedSaveBlocked) {
      setError(
        hostedReadReady
          ? "GrowPath-hosted broadcasting is not activated yet. Use an outside live URL for now."
          : "Check hosted broadcasting readiness before saving. Your draft is still here."
      );
      return;
    }
    if (!title.trim()) {
      setError("Add a title before saving this session.");
      return;
    }
    if (sessionType === "premiere" && !sourceVideoId) {
      setError("Choose one of your published videos for the premiere.");
      return;
    }
    if (
      sessionType === "live" &&
      broadcastMode === "external" &&
      streamPlatform === "twitch" &&
      !twitchChannel.trim()
    ) {
      setError("Add the Twitch channel viewers should watch.");
      return;
    }
    if (
      sessionType === "live" &&
      broadcastMode === "external" &&
      streamPlatform !== "twitch" &&
      !/^https:\/\//i.test(externalWatchUrl.trim())
    ) {
      setError("Add the secure https watch URL for this stream.");
      return;
    }
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const payload = {
        title: title.trim(),
        description: description.trim(),
        sessionType,
        streamPlatform:
          sessionType === "premiere" || broadcastMode === "growpath"
            ? "growpath"
            : streamPlatform,
        broadcastMode: sessionType === "live" ? broadcastMode : "external",
        twitchChannel:
          sessionType === "live" &&
          broadcastMode === "external" &&
          streamPlatform === "twitch"
            ? twitchChannel.trim()
            : "",
        externalWatchUrl:
          sessionType === "live" &&
          broadcastMode === "external" &&
          streamPlatform !== "twitch"
            ? externalWatchUrl.trim()
            : "",
        externalPlatformLabel:
          sessionType === "live" && streamPlatform === "other"
            ? externalPlatformLabel.trim()
            : "",
        sourceVideoId: sessionType === "premiere" ? sourceVideoId : null,
        ...(editingWallZone
          ? startsAt === editingSession.scheduledStart
            ? {}
            : { startsAt: null, scheduledStart: startsAt, timezone: editingWallZone }
          : { startsAt: startsAt || null, scheduledStart: startsAt }),
        reminderPreference: reminder,
        status: "draft",
        isPublished: false,
        visibility: editingSession?.visibility || "public",
        chatEnabled,
        chatSlowModeSeconds: Math.max(0, Math.min(300, Number(slowMode) || 0)),
        overlaySettings: {
          position: "bottom_left",
          theme: "dark",
          accentColor: "#58a6ff",
          fontSize: 20,
          messageDurationSeconds: 12,
          maxMessages: 6,
          showAvatars: true,
          showGrowPathBadge: true
        },
        giveawayRelay: {
          enabled: giveawayEnabled,
          keyword: giveawayKeyword.trim() || "#giveaway",
          oneEntryPerUser: true,
          providers: []
        }
      };
      const result: any = editSessionId
        ? await updateLive(editSessionId, payload)
        : await createLive(payload);
      const saved = result?.session || result;
      const id = liveSessionId(saved) || editSessionId;
      if (!id) throw new Error("The session was saved but could not be opened.");
      setSavedSessionId(id);
      setEditingSession(saved);
      if (!editSessionId && sessionType === "live" && broadcastMode === "growpath") {
        const provisioned: any = await provisionHostedLiveInput(
          id,
          hostedChannelId
            ? { channelId: hostedChannelId }
            : { channelLabel: hostedChannelLabel.trim() || "My OBS channel" }
        );
        setHostedCredentials(provisioned?.credentials || null);
      }
      await refreshSessions();
      setNotice(
        saved?.isPublished
          ? "Session changes saved. Its published state was preserved."
          : "Private draft saved. Review it below, then use the explicit Publish action when it is ready."
      );
    } catch (cause: any) {
      setError(String(cause?.message || cause || "Unable to save this session."));
    } finally {
      setSaving(false);
    }
  }

  async function copyCredential(value: string, label: string) {
    try {
      if (Platform.OS !== "web" || !globalThis.navigator?.clipboard) {
        throw new Error("Clipboard unavailable");
      }
      await globalThis.navigator.clipboard.writeText(value);
      setError(
        `${label} copied. Save it in OBS now; GrowPath will not show the stream key again.`
      );
    } catch {
      setError(`Select and copy the ${label.toLowerCase()} shown below.`);
    }
  }

  if (!auth.isAuthed) {
    return (
      <View style={styles.centered}>
        <Text style={styles.title}>Sign in to host a live or premiere</Text>
        <Pressable
          style={styles.primaryButton}
          onPress={() => router.push("/login" as any)}
        >
          <Text style={styles.primaryButtonText}>Sign in</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.container}>
      <BackButton
        fallbackHref={moreReturn || "/lives"}
        preferFallback={Boolean(moreReturn)}
      />
      <View style={styles.hero}>
        <Text style={styles.kicker}>Live Studio</Text>
        <Text accessibilityRole="header" aria-level={1} style={styles.title}>
          {editSessionId ? "Edit live session" : "Create a live or video premiere"}
        </Text>
        <Text style={styles.subtitle}>
          Available to Personal, Commercial, and Facility accounts. GrowPath chat can be
          shown through OBS on Twitch, YouTube, Kick, Facebook Live, and other stream
          destinations; outside services remain responsible for giveaway selection.
        </Text>
      </View>

      {notice ? (
        <Text accessibilityLiveRegion="polite" style={styles.noticeText}>
          {notice}
        </Text>
      ) : null}

      <View style={styles.card}>
        <Text accessibilityRole="header" aria-level={2} style={styles.sectionTitle}>
          Your live sessions
        </Text>
        <Text style={styles.muted}>
          Open private drafts, scheduled sessions, active broadcasts, and replays from the
          same place you create them.
        </Text>
        {sessionsLoading ? (
          <Text style={styles.muted}>Loading your sessions...</Text>
        ) : null}
        {!sessionsLoading && sessionsError ? (
          <View style={styles.sessionRow}>
            <Text style={styles.error}>{sessionsError}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Retry loading your live sessions"
              onPress={() => void refreshSessions()}
              style={styles.secondaryButton}
            >
              <Text style={styles.secondaryButtonText}>Retry sessions</Text>
            </Pressable>
          </View>
        ) : null}
        {!sessionsLoading && !sessionsError && mySessions.length === 0 ? (
          <Text style={styles.muted}>You have not created a live or premiere yet.</Text>
        ) : null}
        {loadedScope === sessionListScope && mySessions.map((session) => {
          const sessionId = liveSessionId(session);
          const isUnpublished = isUnpublishedLive(session);
          const mayDelete = isUnpublishedLiveDraft(session);
          const publishIntent = livePublishIntent(session);
          const mayEdit = ["draft", "scheduled"].includes(
            String(session?.status || "draft")
          );
          return (
            <View key={sessionId} style={styles.sessionRow}>
              <View style={styles.settingCopy}>
                <Text style={styles.settingTitle}>
                  {session.title || "Untitled session"}
                </Text>
                <Text style={styles.muted}>
                  {isUnpublished ? "Private draft" : session.status || "Published"}
                  {session.sessionType === "premiere"
                    ? " · Video premiere"
                    : " · Live stream"}
                </Text>
              </View>
              <View style={styles.row}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Open ${session.title || "untitled session"}`}
                  onPress={() =>
                    router.push(
                      `/live-session?sessionId=${encodeURIComponent(sessionId)}` as any
                    )
                  }
                  style={styles.secondaryButton}
                >
                  <Text style={styles.secondaryButtonText}>Preview</Text>
                </Pressable>
                {mayEdit ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Edit ${session.title || "untitled session"}`}
                    onPress={() =>
                      router.push(
                        `/live-studio?editSessionId=${encodeURIComponent(sessionId)}` as any
                      )
                    }
                    style={styles.secondaryButton}
                  >
                    <Text style={styles.secondaryButtonText}>Edit</Text>
                  </Pressable>
                ) : null}
                {isUnpublished ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${publishIntent.label} ${session.title || "untitled session"}`}
                    disabled={publishingSessionId === sessionId}
                    onPress={() => void publishDraft(session)}
                    style={styles.primaryButton}
                  >
                    <Text style={styles.primaryButtonText}>
                      {publishingSessionId === sessionId
                        ? "Publishing..."
                        : publishIntent.label}
                    </Text>
                  </Pressable>
                ) : null}
                {mayDelete ? (
                  confirmDeleteId === sessionId ? (
                    <>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Confirm delete ${session.title || "untitled draft"}`}
                        disabled={deletingSessionId === sessionId}
                        onPress={() => void removeDraft(sessionId)}
                        style={styles.dangerButton}
                      >
                        <Text style={styles.dangerButtonText}>
                          {deletingSessionId === sessionId
                            ? "Deleting..."
                            : "Confirm delete"}
                        </Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Cancel draft deletion"
                        disabled={deletingSessionId === sessionId}
                        onPress={() => setConfirmDeleteId("")}
                        style={styles.secondaryButton}
                      >
                        <Text style={styles.secondaryButtonText}>Cancel</Text>
                      </Pressable>
                    </>
                  ) : (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Delete ${session.title || "untitled draft"}`}
                      onPress={() => setConfirmDeleteId(sessionId)}
                      style={styles.dangerButton}
                    >
                      <Text style={styles.dangerButtonText}>Delete draft</Text>
                    </Pressable>
                  )
                ) : null}
              </View>
              <ExternalReplayLink
                session={session}
                owner={hostedOwnerId}
                token={auth.token || ""}
                styles={styles}
              />
            </View>
          );
        })}
      </View>

      <View style={styles.card}>
        <Text accessibilityRole="header" aria-level={2} style={styles.sectionTitle}>
          Playback and broadcast controls
        </Text>
        <Text style={styles.muted}>
          People watching inside GrowPath use the player controls for play, pause, volume,
          mute, fullscreen, captions, and replay seeking when the source supports them.
        </Text>
        <Text style={styles.muted}>
          Broadcasters use OBS, Streamlabs, or their destination to control cameras,
          microphones, scenes, screen sharing, bitrate, and the outgoing audio mix.
          GrowPath organizes the session, chat, premiere, replay, and viewer experience.
        </Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>Session format</Text>
        <View style={styles.row}>
          {(["live", "premiere"] as SessionType[]).map((value) => (
            <Pressable
              key={value}
              accessibilityRole="radio"
              accessibilityState={{ checked: sessionType === value }}
              onPress={() => setSessionType(value)}
              style={[styles.choice, sessionType === value && styles.choiceSelected]}
            >
              <Text
                style={[
                  styles.choiceText,
                  sessionType === value && styles.choiceTextSelected
                ]}
              >
                {value === "live" ? "Live stream" : "Video premiere"}
              </Text>
            </Pressable>
          ))}
        </View>
        <Text style={styles.label}>Title</Text>
        <TextInput
          accessibilityLabel="Live session title"
          onChangeText={setTitle}
          placeholder="What are you sharing?"
          placeholderTextColor={palette.textMuted}
          style={styles.input}
          value={title}
        />
        <Text style={styles.label}>Description</Text>
        <TextInput
          accessibilityLabel="Live session description"
          multiline
          onChangeText={setDescription}
          placeholder="Tell viewers what they will see or learn."
          placeholderTextColor={palette.textMuted}
          style={[styles.input, styles.multiline]}
          value={description}
        />

        {sessionType === "live" ? (
          <View style={styles.videoSection}>
            <Text accessibilityRole="header" aria-level={3} style={styles.sectionTitle}>
              Choose how you broadcast
            </Text>
            <Text style={styles.muted}>
              Both choices keep the same GrowPath session page, chat, reminders, sharing,
              and replay history.
            </Text>
            <View style={styles.row}>
              {(
                [
                  { value: "external", label: "Use an outside live URL" },
                  { value: "growpath", label: "Broadcast live in GrowPath" }
                ] as Array<{ value: BroadcastMode; label: string }>
              ).map((mode) => (
                <Pressable
                  key={mode.value}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: broadcastMode === mode.value }}
                  onPress={() => setBroadcastMode(mode.value)}
                  style={[
                    styles.choice,
                    broadcastMode === mode.value && styles.choiceSelected
                  ]}
                >
                  <Text
                    style={[
                      styles.choiceText,
                      broadcastMode === mode.value && styles.choiceTextSelected
                    ]}
                  >
                    {mode.label}
                  </Text>
                </Pressable>
              ))}
            </View>

            {broadcastMode === "external" ? (
              <>
                <Text style={styles.label}>Outside service</Text>
                <View style={styles.row}>
                  {STREAM_DESTINATIONS.map((destination) => (
                    <Pressable
                      key={destination.value}
                      accessibilityRole="radio"
                      accessibilityState={{
                        checked: streamPlatform === destination.value
                      }}
                      onPress={() => setStreamPlatform(destination.value)}
                      style={[
                        styles.choice,
                        streamPlatform === destination.value && styles.choiceSelected
                      ]}
                    >
                      <Text
                        style={[
                          styles.choiceText,
                          streamPlatform === destination.value &&
                            styles.choiceTextSelected
                        ]}
                      >
                        {destination.label}
                      </Text>
                    </Pressable>
                  ))}
                </View>
                {streamPlatform === "twitch" ? (
                  <>
                    <Text style={styles.label}>Twitch channel</Text>
                    <TextInput
                      accessibilityLabel="Twitch channel viewers will watch"
                      autoCapitalize="none"
                      onChangeText={setTwitchChannel}
                      placeholder="channel name"
                      placeholderTextColor={palette.textMuted}
                      style={styles.input}
                      value={twitchChannel}
                    />
                  </>
                ) : (
                  <>
                    {streamPlatform === "other" ? (
                      <>
                        <Text style={styles.label}>Service name</Text>
                        <TextInput
                          accessibilityLabel="Other streaming service name"
                          onChangeText={setExternalPlatformLabel}
                          placeholder="Streaming service"
                          placeholderTextColor={palette.textMuted}
                          style={styles.input}
                          value={externalPlatformLabel}
                        />
                      </>
                    ) : null}
                    <Text style={styles.label}>Viewer watch URL</Text>
                    <TextInput
                      accessibilityLabel={`${streamPlatform} viewer watch URL`}
                      autoCapitalize="none"
                      keyboardType="url"
                      onChangeText={setExternalWatchUrl}
                      placeholder="https://..."
                      placeholderTextColor={palette.textMuted}
                      style={styles.input}
                      value={externalWatchUrl}
                    />
                  </>
                )}
              </>
            ) : !hostedReadReady ? (
              <View style={styles.notice}>
                <Text style={styles.settingTitle}>
                  {hostedReadError
                    ? "Hosted broadcasting readiness is unavailable"
                    : "Checking hosted broadcasting..."}
                </Text>
                <Text style={styles.muted}>
                  {hostedReadError
                    ? "We could not load your hosting status or saved channels. This does not mean hosting is disabled. Retry keeps your draft and does not start a broadcast."
                    : "Wait for your hosting status and saved channels before saving a hosted session."}
                </Text>
                {hostedReadError ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Retry hosted broadcasting readiness"
                    onPress={retryHostedReadiness}
                    style={styles.secondaryButton}
                  >
                    <Text style={styles.secondaryButtonText}>Retry hosting check</Text>
                  </Pressable>
                ) : null}
              </View>
            ) : hostedStatus?.enabled ? (
              <View style={styles.hostedPanel}>
                <Text style={styles.settingTitle}>Your reusable OBS connection</Text>
                <Text style={styles.muted}>
                  Save one GrowPath channel in OBS and reuse it for future broadcasts.
                  Ending a live keeps the connection; rotating or removing it changes the
                  key.
                </Text>
                {hostedChannels.length ? (
                  <>
                    <Text style={styles.label}>Saved channel</Text>
                    <View style={styles.row}>
                      {hostedChannels.map((channel) => (
                        <Pressable
                          key={channel.id}
                          accessibilityRole="radio"
                          accessibilityState={{ checked: hostedChannelId === channel.id }}
                          onPress={() => {
                            hostedChannelSelectionTouched.current = true;
                            setHostedChannelId(channel.id);
                          }}
                          style={[
                            styles.choice,
                            hostedChannelId === channel.id && styles.choiceSelected
                          ]}
                        >
                          <Text
                            style={[
                              styles.choiceText,
                              hostedChannelId === channel.id && styles.choiceTextSelected
                            ]}
                          >
                            {channel.label}
                          </Text>
                        </Pressable>
                      ))}
                      <Pressable
                        accessibilityRole="radio"
                        accessibilityState={{ checked: !hostedChannelId }}
                        onPress={() => {
                          hostedChannelSelectionTouched.current = true;
                          setHostedChannelId("");
                        }}
                        style={[styles.choice, !hostedChannelId && styles.choiceSelected]}
                      >
                        <Text
                          style={[
                            styles.choiceText,
                            !hostedChannelId && styles.choiceTextSelected
                          ]}
                        >
                          New channel
                        </Text>
                      </Pressable>
                    </View>
                  </>
                ) : null}
                {!hostedChannelId ? (
                  <>
                    <Text style={styles.label}>Channel name</Text>
                    <TextInput
                      accessibilityLabel="Reusable OBS channel name"
                      onChangeText={setHostedChannelLabel}
                      style={styles.input}
                      value={hostedChannelLabel}
                    />
                  </>
                ) : null}
                <Text style={styles.muted}>
                  {hostedStatus.remainingMonthlyMinutes} of{" "}
                  {hostedStatus.limits?.monthlyMinutes} hosted stream minutes remain this
                  month. Maximum session: {hostedStatus.limits?.sessionMinutes} minutes.
                </Text>
              </View>
            ) : (
              <View style={styles.notice}>
                <Text style={styles.settingTitle}>
                  GrowPath-hosted broadcasting is not activated yet
                </Text>
                <Text style={styles.muted}>
                  Outside live URLs and premieres still work. Hosted OBS broadcasting will
                  appear here after the streaming provider is activated.
                </Text>
              </View>
            )}
          </View>
        ) : null}

        {sessionType === "premiere" ? (
          <View style={styles.videoSection}>
            <Text style={styles.label}>Published video</Text>
            {videos.length ? (
              videos.map((video) => (
                <Pressable
                  key={video.id}
                  onPress={() => setSourceVideoId(video.id)}
                  style={[
                    styles.videoChoice,
                    sourceVideoId === video.id && styles.videoChoiceSelected
                  ]}
                >
                  <Text style={styles.videoTitle}>{video.title}</Text>
                  <Text style={styles.muted}>
                    {sourceVideoId === video.id ? "Selected" : "Select this video"}
                  </Text>
                </Pressable>
              ))
            ) : (
              <View style={styles.notice}>
                <Text style={styles.muted}>
                  Publish a video in your Video Library before scheduling a premiere.
                </Text>
                <Pressable onPress={() => router.push("/videos?tab=library" as any)}>
                  <Text style={styles.linkText}>Open Video Library</Text>
                </Pressable>
              </View>
            )}
          </View>
        ) : null}

        <SchedulePicker
          accessibilityPrefix="Live session"
          allDay={false}
          dateTime
          dueDate={startsAt}
          onAllDayChange={() => undefined}
          onDueDateChange={setStartsAt}
          onRecurrenceChange={() => undefined}
          onReminderChange={setReminder}
          recurrence=""
          reminder={reminder}
          timezone={editingWallZone || Intl.DateTimeFormat().resolvedOptions().timeZone}
          calendarTimeZoneLabel={editingWallZone || undefined}
        />

        <View style={styles.settingRow}>
          <View style={styles.settingCopy}>
            <Text style={styles.settingTitle}>GrowPath chat</Text>
            <Text style={styles.muted}>
              Viewers can chat on GrowPath during the event.
            </Text>
          </View>
          <Switch value={chatEnabled} onValueChange={setChatEnabled} />
        </View>
        {chatEnabled ? (
          <>
            <Text style={styles.label}>Slow mode (seconds)</Text>
            <TextInput
              accessibilityLabel="Live chat slow mode seconds"
              keyboardType="number-pad"
              onChangeText={setSlowMode}
              style={styles.input}
              value={slowMode}
            />
          </>
        ) : null}
        <View style={styles.settingRow}>
          <View style={styles.settingCopy}>
            <Text style={styles.settingTitle}>Outside-picker entry feed</Text>
            <Text style={styles.muted}>
              Exports qualifying GrowPath comments. GrowPath does not pick winners.
            </Text>
          </View>
          <Switch value={giveawayEnabled} onValueChange={setGiveawayEnabled} />
        </View>
        {giveawayEnabled ? (
          <>
            <Text style={styles.label}>Entry hashtag or keyword</Text>
            <TextInput
              accessibilityLabel="Outside picker entry keyword"
              onChangeText={setGiveawayKeyword}
              style={styles.input}
              value={giveawayKeyword}
            />
          </>
        ) : null}
        <View style={styles.notice}>
          <Text style={styles.settingTitle}>Review before publishing</Text>
          <Text style={styles.muted}>
            New sessions always save as private drafts. After reviewing the title,
            schedule, destination, chat, and visibility, use the explicit Publish action
            in Your live sessions. Editing a published scheduled session keeps it
            published.
          </Text>
        </View>
      </View>

      <View style={styles.card}>
        <Text accessibilityRole="header" aria-level={2} style={styles.sectionTitle}>
          Discord live announcements
        </Text>
        <Text style={styles.muted}>
          With permission from the server administrator, GrowPath can announce scheduled
          sessions, premieres, live-now status, and replays in one Discord channel. It
          does not read or copy server chat.
        </Text>
        {discord ? (
          <View style={styles.notice}>
            <Text style={styles.settingTitle}>
              {discord.guildName || "Discord server"}
              {discord.channelName ? ` · #${discord.channelName}` : ""}
            </Text>
            <Text style={styles.muted}>
              {discord.status === "connected" ? "Connected" : "Needs attention"}
              {discord.lastDeliveryStatus
                ? ` · last delivery ${discord.lastDeliveryStatus}`
                : ""}
            </Text>
            {discord.lastError ? (
              <Text style={styles.error}>{discord.lastError}</Text>
            ) : null}
            <View style={styles.row}>
              <Pressable
                accessibilityRole="button"
                disabled={discordSaving}
                onPress={testDiscord}
                style={styles.secondaryButton}
              >
                <Text style={styles.secondaryButtonText}>Send test</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                disabled={discordSaving}
                onPress={removeDiscord}
                style={styles.secondaryButton}
              >
                <Text style={styles.secondaryButtonText}>Disconnect</Text>
              </Pressable>
            </View>
          </View>
        ) : (
          <>
            <Text style={styles.label}>Discord incoming webhook URL</Text>
            <TextInput
              accessibilityLabel="Discord incoming webhook URL"
              autoCapitalize="none"
              onChangeText={setDiscordWebhook}
              placeholder="Paste the webhook from the authorized Discord channel"
              placeholderTextColor={palette.textMuted}
              secureTextEntry
              style={styles.input}
              value={discordWebhook}
            />
            <View style={styles.row}>
              <TextInput
                accessibilityLabel="Discord server name"
                onChangeText={setDiscordGuild}
                placeholder="Server name"
                placeholderTextColor={palette.textMuted}
                style={[styles.input, styles.flexInput]}
                value={discordGuild}
              />
              <TextInput
                accessibilityLabel="Discord channel name"
                onChangeText={setDiscordChannel}
                placeholder="Channel name"
                placeholderTextColor={palette.textMuted}
                style={[styles.input, styles.flexInput]}
                value={discordChannel}
              />
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Connect Discord channel"
              disabled={discordSaving || !discordWebhook.trim()}
              onPress={saveDiscord}
              style={[
                styles.secondaryButton,
                (discordSaving || !discordWebhook.trim()) && styles.disabled
              ]}
            >
              <Text style={styles.secondaryButtonText}>Connect Discord channel</Text>
            </Pressable>
          </>
        )}
        {discordMessage ? <Text style={styles.muted}>{discordMessage}</Text> : null}
      </View>

      {hostedCredentials && savedSessionId ? (
        <View style={styles.secretCard}>
          <Text accessibilityRole="header" aria-level={2} style={styles.sectionTitle}>
            Save this GrowPath channel in OBS now
          </Text>
          <Text style={styles.secretWarning}>
            The stream key is shown once. Do not share it. OBS can retain both fields so
            this account can reuse the same channel for later lives.
          </Text>
          <Text style={styles.label}>OBS server</Text>
          <Text selectable style={styles.secretValue}>
            {hostedCredentials.rtmpsUrl}
          </Text>
          <Pressable
            style={styles.secondaryButton}
            onPress={() =>
              void copyCredential(String(hostedCredentials.rtmpsUrl || ""), "OBS server")
            }
          >
            <Text style={styles.secondaryButtonText}>Copy OBS server</Text>
          </Pressable>
          <Text style={styles.label}>Stream key</Text>
          <Text selectable style={styles.secretValue}>
            {hostedCredentials.streamKey}
          </Text>
          <Pressable
            style={styles.secondaryButton}
            onPress={() =>
              void copyCredential(String(hostedCredentials.streamKey || ""), "Stream key")
            }
          >
            <Text style={styles.secondaryButtonText}>Copy stream key</Text>
          </Pressable>
          <Pressable
            style={styles.primaryButton}
            onPress={() =>
              router.replace(
                `/live-session?sessionId=${encodeURIComponent(savedSessionId)}` as any
              )
            }
          >
            <Text style={styles.primaryButtonText}>I saved it in OBS · Open session</Text>
          </Pressable>
        </View>
      ) : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Pressable
        accessibilityRole="button"
        disabled={
          saving || editingLoading || Boolean(hostedCredentials) || hostedSaveBlocked
        }
        onPress={save}
        style={[
          styles.primaryButton,
          (saving || editingLoading || Boolean(hostedCredentials) || hostedSaveBlocked) &&
            styles.disabled
        ]}
      >
        <Text style={styles.primaryButtonText}>
          {saving
            ? "Saving..."
            : editSessionId
              ? editingSession?.isPublished
                ? "Save published session changes"
                : "Save private draft changes"
              : "Save private draft"}
        </Text>
      </Pressable>
    </ScrollView>
  );
}

type ReplaySession = {
  _id?: string;
  id?: string;
  owner?: { id?: string };
  title?: string;
  status?: string;
  sessionType?: string;
  isPublished?: boolean;
  broadcastMode?: string;
  replayUrl?: string | null;
};

function externalShow(row: ReplaySession | null, id: string, owner: string) {
  return Boolean(row && /^[a-f0-9]{24}$/i.test(id) && owner && (row._id || row.id) === id &&
    (!row.id || row.id === id) && row.owner?.id === owner && row.isPublished === true &&
    row.sessionType === "live" && row.broadcastMode === "external");
}

function publicReplayUrl(value: string) {
  if (value.length > 2000 || !/^https:\/\/[^/?#@\\\s]+(?:[/?#]|$)/i.test(value) ||
      /[\s\\\x00-\x1f\x7f]/.test(value)) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && Boolean(url.hostname) && !url.username && !url.password;
  } catch {
    return false;
  }
}

function ExternalReplayLink({ session, owner, token, styles }: {
  session: ReplaySession;
  owner: string;
  token: string;
  styles: ReturnType<typeof createLiveStudioStyles>;
}) {
  const id = liveSessionId(session);
  const [value, setValue] = useState("");
  const [phase, setPhase] = useState<"closed" | "edit" | "saving" | "checking" | "unknown" | "saved" | "conflict">("closed");
  const [message, setMessage] = useState("");
  const flight = useRef<AbortController | null>(null);
  useEffect(() => () => {
    flight.current?.abort();
    flight.current = null;
  }, [id, owner, token]);

  if (!token || !externalShow(session, id, owner) ||
      session.status !== "ended" || session.replayUrl) return null;
  const label = session.title || "untitled session";
  const busy = phase === "saving" || phase === "checking";
  const locked = busy || phase === "unknown";

  async function submit(checkOnly: boolean) {
    if (flight.current || (checkOnly ? phase !== "unknown" : phase !== "edit")) return;
    const url = value.trim();
    if (!publicReplayUrl(url)) {
      setMessage("Enter a public HTTPS link without sign-in details, up to 2,000 characters.");
      return;
    }
    const controller = new AbortController();
    flight.current = controller;
    const current = () => flight.current === controller && !controller.signal.aborted;
    const path = apiRoutes.LIVES.DETAIL(id);
    const options = {
      signal: controller.signal, retries: 0, expectedStatus: 200, cache: "no-store" as const,
      headers: { Authorization: token.startsWith("Bearer ") ? token : "Bearer " + token }
    };
    const matches = (row: ReplaySession) => externalShow(row, id, owner) &&
      row.status === "replay_available" && row.replayUrl === url;
    setMessage("");
    try {
      if (!checkOnly) {
        setPhase("saving");
        const receipt = await apiRequest<ReplaySession>(path + "/replay-link", {
          ...options, method: "PUT", body: { replayUrl: url }
        }).catch(() => null);
        if (!current()) return;
        if (receipt && matches(receipt)) {
          setPhase("saved");
          return;
        }
      }
      setPhase("checking");
      const fresh = await apiRequest<ReplaySession>(path, options);
      if (!current()) return;
      if (matches(fresh)) {
        setPhase("saved");
      } else if (externalShow(fresh, id, owner) && fresh.status === "ended" &&
          (fresh.replayUrl === "" || fresh.replayUrl === null)) {
        setMessage("No replay link was saved. Check the link and publish again.");
        setPhase("edit");
      } else if (externalShow(fresh, id, owner) && fresh.replayUrl && fresh.replayUrl !== url) {
        setPhase("conflict");
      } else {
        setPhase("unknown");
      }
    } catch {
      if (current()) setPhase("unknown");
    } finally {
      if (current()) flight.current = null;
    }
  }

  if (phase === "saved" || phase === "conflict") {
    return <Text accessibilityLiveRegion="polite" style={styles.noticeText}>
      {phase === "saved" ? "Replay published. Open Preview to watch it." :
        "A different replay was saved. Open Preview to check it."}
    </Text>;
  }
  if (phase === "closed") {
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={"Add replay link for " + label}
        style={styles.secondaryButton} onPress={() => setPhase("edit")}>
        <Text style={styles.secondaryButtonText}>Add replay link</Text>
      </Pressable>
    );
  }
  return (
    <View style={{ gap: 8 }}>
      <Text style={styles.label}>Replay link</Text>
      <Text style={styles.muted}>
        This link will be visible to the session audience. Viewers who signed up may receive an inbox alert.
        Use a public link you have permission to share.
      </Text>
      <TextInput style={styles.input} accessibilityLabel={"Replay link for " + label}
        value={value} autoCapitalize="none" autoCorrect={false} keyboardType="url"
        editable={!locked} placeholder="https://" onChangeText={text => {
          setValue(text);
          setMessage("");
        }} />
      {message || phase === "unknown" ? (
        <Text style={styles.error} accessibilityLiveRegion="polite">
          {message || "Couldn’t confirm the replay. Check the saved link before trying again."}
        </Text>
      ) : null}
      <View style={styles.row}>
        <Pressable accessibilityRole="button" disabled={busy}
          style={[styles.primaryButton, busy && styles.disabled]}
          onPress={() => void submit(phase === "unknown")}>
          <Text style={styles.primaryButtonText}>{phase === "unknown" ? "Check saved link" :
            phase === "saving" ? "Publishing…" : phase === "checking" ? "Checking…" : "Publish replay"}</Text>
        </Pressable>
        {!locked ? (
          <Pressable accessibilityRole="button" style={styles.secondaryButton}
            onPress={() => { setPhase("closed"); setMessage(""); setValue(""); }}>
            <Text style={styles.secondaryButtonText}>Cancel</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

export function createLiveStudioStyles(palette: ThemePalette) {
  return StyleSheet.create({
    page: { backgroundColor: palette.page, flex: 1 },
    container: { backgroundColor: palette.page, gap: 14, padding: 16, paddingBottom: 48 },
    centered: {
      alignItems: "center",
      backgroundColor: palette.page,
      flex: 1,
      gap: 16,
      justifyContent: "center",
      padding: 24
    },
    hero: {
      backgroundColor: palette.hero,
      borderColor: palette.border,
      borderRadius: radius.card,
      borderWidth: 1,
      gap: 7,
      padding: 18
    },
    kicker: {
      color: palette.accent,
      fontSize: 12,
      fontWeight: "900",
      textTransform: "uppercase"
    },
    title: { color: palette.heroText, fontSize: 28, fontWeight: "900" },
    subtitle: { color: palette.heroMuted, lineHeight: 21 },
    card: {
      backgroundColor: palette.surface,
      borderColor: palette.border,
      borderRadius: radius.card,
      borderWidth: 1,
      gap: 12,
      padding: 16
    },
    row: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
    choice: {
      borderColor: palette.border,
      borderRadius: radius.pill,
      borderWidth: 1,
      paddingHorizontal: 14,
      paddingVertical: 11
    },
    choiceSelected: { backgroundColor: palette.accent, borderColor: palette.accent },
    choiceText: { color: palette.text, fontWeight: "800" },
    choiceTextSelected: { color: palette.accentText },
    label: { color: palette.text, fontWeight: "800", marginTop: 4 },
    sectionTitle: { color: palette.text, fontSize: 20, fontWeight: "900" },
    input: {
      backgroundColor: palette.surfaceStrong,
      borderColor: palette.border,
      borderRadius: radius.pill,
      borderWidth: 1,
      color: palette.text,
      minHeight: 48,
      paddingHorizontal: 12,
      paddingVertical: 10
    },
    multiline: { minHeight: 100, textAlignVertical: "top" },
    videoSection: { gap: 9 },
    videoChoice: {
      borderColor: palette.border,
      borderRadius: radius.pill,
      borderWidth: 1,
      gap: 3,
      padding: 12
    },
    videoChoiceSelected: { borderColor: palette.accent, borderWidth: 2 },
    videoTitle: { color: palette.text, fontWeight: "900" },
    notice: {
      backgroundColor: palette.surfaceMuted,
      borderRadius: radius.pill,
      gap: 8,
      padding: 12
    },
    sessionRow: {
      backgroundColor: palette.surfaceMuted,
      borderColor: palette.border,
      borderRadius: radius.pill,
      borderWidth: 1,
      gap: 10,
      padding: 12
    },
    hostedPanel: {
      backgroundColor: palette.surfaceMuted,
      borderColor: palette.border,
      borderRadius: radius.card,
      borderWidth: 1,
      gap: 10,
      padding: 14
    },
    secretCard: {
      backgroundColor: palette.surface,
      borderColor: palette.warning,
      borderRadius: radius.card,
      borderWidth: 2,
      gap: 10,
      padding: 16
    },
    secretWarning: { color: palette.warning, fontWeight: "900", lineHeight: 20 },
    secretValue: {
      backgroundColor: palette.surfaceStrong,
      borderColor: palette.border,
      borderRadius: radius.pill,
      borderWidth: 1,
      color: palette.text,
      fontFamily: "monospace",
      padding: 12
    },
    settingRow: {
      alignItems: "center",
      flexDirection: "row",
      gap: 12,
      justifyContent: "space-between"
    },
    settingCopy: { flex: 1, gap: 3 },
    flexInput: { flex: 1, minWidth: 180 },
    settingTitle: { color: palette.text, fontWeight: "900" },
    muted: { color: palette.textMuted, lineHeight: 20 },
    linkText: { color: palette.accent, fontWeight: "900" },
    noticeText: { color: palette.info, fontWeight: "800", lineHeight: 20 },
    error: { color: palette.danger, fontWeight: "800" },
    primaryButton: {
      alignItems: "center",
      backgroundColor: palette.accent,
      borderRadius: radius.pill,
      minHeight: 50,
      justifyContent: "center",
      paddingHorizontal: 16,
      paddingVertical: 12
    },
    primaryButtonText: { color: palette.accentText, fontWeight: "900" },
    secondaryButton: {
      alignItems: "center",
      backgroundColor: palette.surfaceStrong,
      borderColor: palette.accent,
      borderRadius: radius.pill,
      borderWidth: 1,
      justifyContent: "center",
      minHeight: 46,
      paddingHorizontal: 14,
      paddingVertical: 10
    },
    secondaryButtonText: { color: palette.accent, fontWeight: "900" },
    dangerButton: {
      alignItems: "center",
      backgroundColor: palette.surfaceStrong,
      borderColor: palette.danger,
      borderRadius: radius.pill,
      borderWidth: 1,
      justifyContent: "center",
      minHeight: 46,
      paddingHorizontal: 14,
      paddingVertical: 10
    },
    dangerButtonText: { color: palette.danger, fontWeight: "900" },
    disabled: { opacity: 0.55 }
  });
}
