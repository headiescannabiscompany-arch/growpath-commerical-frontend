import { Link, useLocalSearchParams } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import React, { useEffect, useMemo, useState } from "react";
import {
  Image,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  TextInput as NativeTextInput,
  type TextInputProps,
  View
} from "react-native";

import { apiRequest } from "@/api/apiRequest";
import {
  CommercialLiveEvent,
  createCommercialLive,
  fetchCommercialLives,
  fetchCommercialCourses,
  fetchProducts,
  publishCommercialLive
} from "@/api/commercialWorkflows";
import { InlineError } from "@/components/InlineError";
import CalendarDateField from "@/components/forms/CalendarDateField";
import AppCard from "@/components/layout/AppCard";
import AppPage from "@/components/layout/AppPage";
import SchedulePicker from "@/components/schedule/SchedulePicker";
import { type ThemePalette, useAppTheme } from "@/theme/appTheme";
import { radius } from "@/theme/theme";
import { isUnpublishedLive, livePublishIntent, liveWallTimeLabel } from "@/features/lives/liveLifecycle";
import { persistImageUri, resolveImageUri } from "@/utils/photoUploads";
import {
  beginTwitchConnection,
  disconnectTwitch,
  getTwitchConnection,
  TwitchConnectionStatus,
  validateTwitchConnection
} from "@/api/twitch";

type LiveForm = {
  title: string;
  description: string;
  thumbnailUrl: string;
  scheduledStart: string;
  scheduledEnd: string;
  timezone: string;
  scheduleReminder: string;
  scheduleRecurrence: string;
  allDay: boolean;
  twitchChannelName: string;
  twitchChannelId: string;
  twitchEmbedUrl: string;
  eventSubStatus: string;
  relatedCourseId: string;
  relatedProductId: string;
  relatedFeedCampaignId: string;
  forumThreadId: string;
  growInterests: string;
  visibility: NonNullable<CommercialLiveEvent["visibility"]>;
  replayUrl: string;
};

const EMPTY_FORM: LiveForm = {
  title: "",
  description: "",
  thumbnailUrl: "",
  scheduledStart: "",
  scheduledEnd: "",
  timezone: "America/New_York",
  scheduleReminder: "24 hours before",
  scheduleRecurrence: "",
  allDay: false,
  twitchChannelName: "",
  twitchChannelId: "",
  twitchEmbedUrl: "",
  eventSubStatus: "not_connected",
  relatedCourseId: "",
  relatedProductId: "",
  relatedFeedCampaignId: "",
  forumThreadId: "",
  growInterests: "",
  visibility: "public",
  replayUrl: ""
};

const LIVE_VISIBILITY_OPTIONS: Array<{
  value: NonNullable<CommercialLiveEvent["visibility"]>;
  label: string;
}> = [
  { value: "public", label: "Public" },
  { value: "followers", label: "Followers only" },
  { value: "customers", label: "Customers only" },
  { value: "private", label: "Private" }
];

const notificationPlan = [
  "new_live_scheduled",
  "24h_before",
  "1h_before",
  "15m_before",
  "live_now",
  "replay_available"
];

function TextInput(props: TextInputProps) {
  const { palette } = useAppTheme();
  return (
    <NativeTextInput
      {...props}
      placeholderTextColor={palette.textMuted}
      selectionColor={palette.accent}
    />
  );
}

function formatLiveLabel(value: unknown) {
  const normalized = String(value || "")
    .trim()
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ");
  return normalized
    ? normalized.charAt(0).toUpperCase() + normalized.slice(1).toLowerCase()
    : "Not connected";
}

function liveId(live: CommercialLiveEvent) {
  return live.id || live._id || live.title || "live";
}

function splitStatus(lives: CommercialLiveEvent[]) {
  return {
    upcoming: lives.filter((live) =>
      ["draft", "scheduled"].includes(String(live.status || "scheduled"))
    ).length,
    liveNow: lives.filter((live) => live.status === "live").length,
    replays: lives.filter((live) => live.status === "replay_available" || live.replayUrl)
      .length
  };
}

function liveSetupWarnings(live: Partial<CommercialLiveEvent>) {
  const warnings: string[] = [];
  if (!live.thumbnailUrl?.trim()) warnings.push("add thumbnail");
  if (!live.description?.trim()) warnings.push("add description");
  if (!live.scheduledStart?.trim()) warnings.push("schedule date/time");
  if (!live.twitchChannelName?.trim() && !live.twitchChannelId?.trim()) {
    warnings.push("connect Twitch channel");
  }
  if (!live.twitchEmbedUrl?.trim()) warnings.push("test Twitch embed");
  if (String(live.eventSubStatus || "not_connected") !== "connected") {
    warnings.push("connect EventSub live status");
  }
  if (!live.notificationPlan?.length) warnings.push("attach reminder plan");
  return warnings;
}

function splitList(value: string) {
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function recordsFrom(value: any, keys: string[]) {
  if (Array.isArray(value)) return value;
  for (const key of keys) {
    if (Array.isArray(value?.[key])) return value[key];
    if (Array.isArray(value?.data?.[key])) return value.data[key];
  }
  return [];
}

function recordId(record: any) {
  return String(record?.id || record?._id || "").trim();
}

function recordLabel(record: any, fallback: string) {
  const label = String(
    record?.title ||
      record?.name ||
      record?.label ||
      record?.headline ||
      record?.subject ||
      record?.question ||
      record?.text ||
      record?.content ||
      fallback
  ).trim();
  return label.length > 80 ? `${label.slice(0, 77).trimEnd()}...` : label;
}

function liveFeedCampaignId(live: CommercialLiveEvent) {
  return String(
    (live as any).relatedFeedCampaignId ||
      (live as any).linkedFeedCampaignId ||
      live.relatedFeedPostId ||
      ""
  );
}

function liveThumbnail(live: CommercialLiveEvent) {
  return resolveImageUri(
    live.thumbnailUrl ||
      (live as any).imageUrl ||
      (live as any).bannerUrl ||
      (live as any).coverImageUrl ||
      ""
  );
}

function ActionLink({ href, label }: { href: string; label: string }) {
  const { palette } = useAppTheme();
  const styles = useMemo(() => createCommercialLivesStyles(palette), [palette]);

  return (
    <Link href={href as any} asChild>
      <Pressable accessibilityRole="button" style={styles.action}>
        <Text style={styles.actionText}>{label}</Text>
      </Pressable>
    </Link>
  );
}

export default function CommercialLivesRoute() {
  const { palette } = useAppTheme();
  const styles = useMemo(() => createCommercialLivesStyles(palette), [palette]);
  const params = useLocalSearchParams<{ liveId?: string | string[] }>();
  const focusedLiveId = Array.isArray(params.liveId) ? params.liveId[0] : params.liveId;
  const [lives, setLives] = useState<CommercialLiveEvent[]>([]);
  const [form, setForm] = useState<LiveForm>(EMPTY_FORM);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [publishingLiveId, setPublishingLiveId] = useState("");
  const [creatingTaskForLiveId, setCreatingTaskForLiveId] = useState("");
  const [loadError, setLoadError] = useState<any>(null);
  const [error, setError] = useState<any>(null);
  const [message, setMessage] = useState("");
  const [twitchConnection, setTwitchConnection] = useState<TwitchConnectionStatus | null>(
    null
  );
  const [connectingTwitch, setConnectingTwitch] = useState(false);
  const [relatedCourses, setRelatedCourses] = useState<any[]>([]);
  const [relatedProducts, setRelatedProducts] = useState<any[]>([]);
  const [relatedCampaigns, setRelatedCampaigns] = useState<any[]>([]);
  const [relatedForumThreads, setRelatedForumThreads] = useState<any[]>([]);
  const [showAdvancedRelatedLinks, setShowAdvancedRelatedLinks] = useState(false);

  const counts = useMemo(() => splitStatus(lives), [lives]);
  const formWarnings = liveSetupWarnings({
    ...form,
    growInterests: splitList(form.growInterests),
    notificationPlan
  });
  const scheduleBlocked = Boolean(form.scheduledStart.trim() && formWarnings.length);

  async function loadLives() {
    setLoading(true);
    setLoadError(null);
    try {
      setLives(await fetchCommercialLives());
    } catch (err) {
      setLoadError(err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadLives();
    void loadTwitchConnection();
    void loadRelatedRecords();
  }, []);

  async function loadRelatedRecords() {
    const [coursesResult, productsResult, campaignsResult, forumResult] =
      await Promise.allSettled([
        fetchCommercialCourses(),
        fetchProducts(),
        apiRequest("/api/commercial/feed"),
        apiRequest("/api/forum/feed/latest")
      ]);
    if (coursesResult.status === "fulfilled") setRelatedCourses(coursesResult.value);
    if (productsResult.status === "fulfilled") setRelatedProducts(productsResult.value);
    if (campaignsResult.status === "fulfilled") {
      setRelatedCampaigns(
        recordsFrom(campaignsResult.value, ["campaigns", "posts", "feed"])
      );
    }
    if (forumResult.status === "fulfilled") {
      setRelatedForumThreads(
        recordsFrom(forumResult.value, ["posts", "threads", "items"])
      );
    }
  }

  async function loadTwitchConnection() {
    try {
      const status = (await getTwitchConnection()) || { configured: false };
      setTwitchConnection(status);
      if (status.connection?.status === "connected") {
        setForm((current) => ({
          ...current,
          twitchChannelName:
            current.twitchChannelName || status.connection?.broadcasterLogin || "",
          twitchChannelId:
            current.twitchChannelId || status.connection?.broadcasterId || "",
          eventSubStatus: status.connection?.eventSubStatus || "not_connected"
        }));
      }
    } catch (err) {
      setError(err);
    }
  }

  async function connectTwitch() {
    setConnectingTwitch(true);
    setError(null);
    try {
      const result = await beginTwitchConnection();
      if (!result.configured || !result.authorizationUrl) {
        setMessage(result.message || "Twitch OAuth is not configured.");
        return;
      }
      await Linking.openURL(result.authorizationUrl);
      setMessage(
        "Finish authorization in Twitch, then return and refresh connection status."
      );
    } catch (err) {
      setError(err);
    } finally {
      setConnectingTwitch(false);
    }
  }

  async function removeTwitchConnection() {
    setConnectingTwitch(true);
    try {
      await disconnectTwitch();
      setMessage("Twitch disconnected.");
      await loadTwitchConnection();
    } catch (err) {
      setError(err);
    } finally {
      setConnectingTwitch(false);
    }
  }

  async function refreshTwitchConnection() {
    setConnectingTwitch(true);
    try {
      if (twitchConnection?.connection?.status === "connected") {
        await validateTwitchConnection();
      }
      await loadTwitchConnection();
      setMessage("Twitch connection status refreshed.");
    } catch (err) {
      setError(err);
      await loadTwitchConnection();
    } finally {
      setConnectingTwitch(false);
    }
  }

  async function scheduleLive() {
    if (!form.title.trim()) return;
    if (scheduleBlocked) {
      setMessage(`Live schedule blocked: ${formWarnings.join(", ")}.`);
      return;
    }
    const relatedFeedCampaignId = form.relatedFeedCampaignId.trim() || undefined;
    setSaving(true);
    setError(null);
    setMessage("");
    try {
      const thumbnailUrl = await persistImageUri(form.thumbnailUrl.trim());
      await createCommercialLive({
        title: form.title.trim(),
        description: form.description.trim(),
        thumbnailUrl: thumbnailUrl || undefined,
        scheduledStart: form.scheduledStart.trim() || undefined,
        scheduledEnd: form.scheduledEnd.trim() || undefined,
        timezone: form.timezone.trim() || "America/New_York",
        reminderPreference: form.scheduleReminder.trim() || undefined,
        recurrenceRule: form.scheduleRecurrence.trim() || undefined,
        allDay: form.allDay,
        twitchChannelName: form.twitchChannelName.trim() || undefined,
        twitchChannelId: form.twitchChannelId.trim() || undefined,
        twitchEmbedUrl: form.twitchEmbedUrl.trim() || undefined,
        eventSubStatus: form.eventSubStatus.trim() || "not_connected",
        courseId: form.relatedCourseId.trim() || undefined,
        relatedProductId: form.relatedProductId.trim() || undefined,
        relatedFeedCampaignId,
        relatedFeedPostId: relatedFeedCampaignId,
        forumThreadId: form.forumThreadId.trim() || undefined,
        growInterests: splitList(form.growInterests),
        visibility: form.visibility,
        replayUrl: form.replayUrl.trim() || undefined,
        notificationPlan,
        status: "draft",
        isPublished: false
      });
      setForm(EMPTY_FORM);
      setMessage(
        "Private live draft saved. Review every field below, then explicitly publish it."
      );
      await loadLives();
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
  }

  async function publishDraft(live: CommercialLiveEvent) {
    const id = String(liveId(live));
    const warnings = liveSetupWarnings(live);
    if (!id || publishingLiveId) return;
    if (warnings.length) {
      setMessage(`Publish blocked until setup is reviewed: ${warnings.join(", ")}.`);
      return;
    }
    const intent = livePublishIntent(live);
    setPublishingLiveId(id);
    setError(null);
    setMessage("");
    try {
      const published = await publishCommercialLive(id, intent.goLiveNow);
      setLives((current) =>
        current.map((item) =>
          String(liveId(item)) === id ? { ...item, ...published } : item
        )
      );
      setMessage(
        intent.goLiveNow
          ? "Reviewed commercial session published live."
          : "Reviewed commercial schedule published."
      );
    } catch (err) {
      setError(err);
    } finally {
      setPublishingLiveId("");
    }
  }

  async function pickLiveThumbnail() {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setError(new Error("Photo-library permission is required to upload a live image."));
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.9
    });
    const uri = result.canceled ? "" : result.assets?.[0]?.uri || "";
    if (uri) setForm((prev) => ({ ...prev, thumbnailUrl: uri }));
  }

  async function createLiveSetupTask(live: CommercialLiveEvent, warnings: string[]) {
    const id = liveId(live);
    if (!id || !warnings.length || creatingTaskForLiveId) return;
    setCreatingTaskForLiveId(String(id));
    setError(null);
    setMessage("");
    try {
      await apiRequest("/api/tasks", {
        method: "POST",
        body: {
          workspaceType: "commercial",
          title: `Complete live setup: ${live.title || "Live"}`,
          description: `Missing setup: ${warnings.join(", ")}.`,
          sourceType: "live",
          sourceId: String(id),
          sourceObjectId: String(id),
          allDay: false,
          calendarType: "live_setup_task",
          sourceStage: "live_setup_review",
          linkedLiveId: String(id),
          linkedCourseId: live.relatedCourseId,
          linkedProductId: live.relatedProductId,
          linkedFeedCampaignId: liveFeedCampaignId(live) || undefined,
          linkedFeedPostId: liveFeedCampaignId(live) || undefined,
          linkedForumThreadId: live.forumThreadId,
          growInterests: live.growInterests,
          liveStartsAt: live.scheduledStart,
          liveEndsAt: live.scheduledEnd,
          liveVisibility: live.visibility || "public",
          twitchChannelName: live.twitchChannelName,
          twitchChannelId: live.twitchChannelId,
          twitchEmbedUrl: live.twitchEmbedUrl,
          eventSubStatus: live.eventSubStatus || "not_connected",
          replayUrl: live.replayUrl,
          notificationPlan: live.notificationPlan,
          recurrenceRule: live.recurrenceRule,
          priority:
            warnings.includes("schedule date/time") ||
            warnings.includes("connect Twitch channel") ||
            warnings.includes("attach reminder plan")
              ? "high"
              : "normal",
          status: "open",
          dueAt: live.scheduledStart
            ? String(live.scheduledStart).slice(0, 10)
            : new Date().toISOString().slice(0, 10),
          reminderPlan: {
            label: live.reminderPreference || "24 hours before",
            channels: ["in_app"]
          }
        }
      });
      setMessage(`Created setup task for ${live.title || "live"}.`);
    } catch (err) {
      setError(err);
    } finally {
      setCreatingTaskForLiveId("");
    }
  }

  return (
    <AppPage
      routeKey="commercial-lives"
      longContent
      header={
        <View style={styles.header}>
          <View style={styles.headerText}>
            <Text style={styles.kicker}>Commercial workspace</Text>
            <Text style={styles.title}>Lives / Streaming</Text>
            <Text style={styles.subtitle}>
              Schedule live product demos, course sessions, launch events, and Q&A. Link
              lives to courses, products, feed campaigns, storefronts, and Forum/Q&A
              threads. Use Live Studio for GrowPath chat, video premieres, an OBS overlay,
              Discord announcements, and platform-neutral stream destinations.
            </Text>
          </View>
          <View style={styles.headerActions}>
            <ActionLink href="/lives" label="Public Lives" />
            <ActionLink href="/live-studio" label="Open Live Studio" />
            <ActionLink href="/home/commercial/courses" label="Courses" />
            <ActionLink href="/home/commercial/products" label="Products" />
            <ActionLink href="/home/commercial/feed" label="Create Feed Campaign" />
            <ActionLink href="/home/commercial/storefront" label="Storefront" />
            <ActionLink href="/home/schedule" label="Shared Schedule" />
            <ActionLink href="/home/notifications" label="Notifications" />
          </View>
        </View>
      }
    >
      <AppCard>
        <Text style={styles.cardTitle}>Twitch connection</Text>
        <Text style={styles.body}>
          OAuth connects the broadcaster identity securely. EventSub then updates
          scheduled sessions when Twitch reports the stream online or offline.
        </Text>
        <Text style={styles.liveMeta}>
          {!twitchConnection?.configured
            ? "Twitch OAuth is not configured on this deployment."
            : twitchConnection.connection?.status === "connected"
              ? `${twitchConnection.connection.broadcasterName || twitchConnection.connection.broadcasterLogin} · EventSub ${formatLiveLabel(twitchConnection.connection.eventSubStatus)}`
              : `Twitch ${formatLiveLabel(twitchConnection.connection?.status)}`}
        </Text>
        {twitchConnection?.connection?.lastError ? (
          <Text style={styles.warningText}>{twitchConnection.connection.lastError}</Text>
        ) : null}
        <View style={styles.actions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Connect Twitch with OAuth"
            disabled={connectingTwitch || twitchConnection?.configured === false}
            onPress={connectTwitch}
            style={[styles.action, connectingTwitch && styles.disabled]}
          >
            <Text style={styles.actionText}>
              {connectingTwitch
                ? "Connecting..."
                : twitchConnection?.connection?.status === "connected"
                  ? "Reconnect Twitch"
                  : "Connect Twitch"}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Refresh Twitch connection"
            disabled={connectingTwitch}
            onPress={refreshTwitchConnection}
            style={styles.action}
          >
            <Text style={styles.actionText}>Refresh Status</Text>
          </Pressable>
          {twitchConnection?.connection?.status === "connected" ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Disconnect Twitch"
              disabled={connectingTwitch}
              onPress={removeTwitchConnection}
              style={styles.action}
            >
              <Text style={styles.actionText}>Disconnect</Text>
            </Pressable>
          ) : null}
        </View>
      </AppCard>

      <AppCard>
        <Text style={styles.cardTitle}>Live session readiness</Text>
        <Text style={styles.body}>
          Live records capture schedule, destination links, Twitch channel/embed fields,
          EventSub status, notification plan, replay URL, setup warnings, and setup task
          creation.
        </Text>
        <View style={styles.metricGrid}>
          <View style={styles.metric}>
            <Text style={styles.metricValue}>{lives.length}</Text>
            <Text style={styles.metricLabel}>Lives</Text>
          </View>
          <View style={styles.metric}>
            <Text style={styles.metricValue}>{counts.upcoming}</Text>
            <Text style={styles.metricLabel}>Upcoming/draft</Text>
          </View>
          <View style={styles.metric}>
            <Text style={styles.metricValue}>{counts.liveNow}</Text>
            <Text style={styles.metricLabel}>Live now</Text>
          </View>
          <View style={styles.metric}>
            <Text style={styles.metricValue}>{counts.replays}</Text>
            <Text style={styles.metricLabel}>Replays</Text>
          </View>
        </View>
        {loading ? <Text style={styles.muted}>Loading lives...</Text> : null}
        {message ? <Text style={styles.success}>{message}</Text> : null}
        {loadError ? (
          <View style={styles.actions}>
            <InlineError error={loadError} />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Retry loading commercial lives"
              disabled={loading}
              onPress={() => void loadLives()}
              style={[styles.action, loading && styles.disabled]}
            >
              <Text style={styles.actionText}>Retry Lives</Text>
            </Pressable>
          </View>
        ) : null}
        {error ? <InlineError error={error} /> : null}
      </AppCard>

      <AppCard>
        <Text style={styles.cardTitle}>Schedule live</Text>
        <TextInput
          value={form.title}
          onChangeText={(title) => setForm((prev) => ({ ...prev, title }))}
          accessibilityLabel="Commercial live title"
          placeholder="Live title"
          style={styles.input}
        />
        <TextInput
          value={form.description}
          onChangeText={(description) => setForm((prev) => ({ ...prev, description }))}
          accessibilityLabel="Commercial live description"
          multiline
          placeholder="What this live covers"
          style={[styles.input, styles.textArea]}
        />
        <View style={styles.formGrid}>
          <TextInput
            value={form.thumbnailUrl}
            onChangeText={(thumbnailUrl) =>
              setForm((prev) => ({ ...prev, thumbnailUrl }))
            }
            accessibilityLabel="Commercial live thumbnail"
            placeholder="Thumbnail URL"
            style={styles.input}
          />
          <View style={styles.mediaTools}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Upload commercial live thumbnail"
              disabled={saving}
              onPress={pickLiveThumbnail}
              style={[styles.mediaButton, saving && styles.disabled]}
            >
              <Text style={styles.mediaButtonText}>Upload live image</Text>
            </Pressable>
            {form.thumbnailUrl ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Clear commercial live thumbnail"
                disabled={saving}
                onPress={() => setForm((prev) => ({ ...prev, thumbnailUrl: "" }))}
                style={styles.clearButton}
              >
                <Text style={styles.clearButtonText}>Clear image</Text>
              </Pressable>
            ) : null}
          </View>
          {form.thumbnailUrl ? (
            <Image
              accessibilityLabel="Commercial live thumbnail preview"
              resizeMode="cover"
              source={{ uri: resolveImageUri(form.thumbnailUrl) }}
              style={styles.livePreview}
            />
          ) : null}
          <TextInput
            value={form.twitchChannelName}
            onChangeText={(twitchChannelName) =>
              setForm((prev) => ({ ...prev, twitchChannelName }))
            }
            accessibilityLabel="Commercial live Twitch channel"
            placeholder="Twitch channel"
            style={styles.input}
          />
          <TextInput
            value={form.twitchChannelId}
            onChangeText={(twitchChannelId) =>
              setForm((prev) => ({ ...prev, twitchChannelId }))
            }
            accessibilityLabel="Commercial live Twitch channel ID"
            placeholder="Twitch channel ID"
            style={styles.input}
            autoCapitalize="none"
          />
          <TextInput
            value={form.twitchEmbedUrl}
            onChangeText={(twitchEmbedUrl) =>
              setForm((prev) => ({ ...prev, twitchEmbedUrl }))
            }
            accessibilityLabel="Commercial live Twitch embed URL"
            placeholder="Twitch embed URL"
            style={styles.input}
            autoCapitalize="none"
          />
          <View
            accessibilityLabel="Commercial live Twitch EventSub status"
            style={styles.integrationStatus}
          >
            <Text style={styles.label}>Twitch EventSub status</Text>
            <Text style={styles.integrationStatusValue}>
              {formatLiveLabel(form.eventSubStatus)}
            </Text>
            <Text style={styles.notice}>
              Managed by the verified Twitch connection. Connect or refresh Twitch to
              update this status.
            </Text>
          </View>
          <View style={styles.fullWidth}>
            <SchedulePicker
              dateTime
              dueDate={form.scheduledStart}
              reminder={form.scheduleReminder}
              recurrence={form.scheduleRecurrence}
              allDay={form.allDay}
              timezone={form.timezone.trim() || "America/New_York"}
              calendarTimeZoneLabel={form.timezone.trim() || "America/New_York"}
              onDueDateChange={(scheduledStart) =>
                setForm((prev) => ({ ...prev, scheduledStart }))
              }
              onReminderChange={(scheduleReminder) =>
                setForm((prev) => ({ ...prev, scheduleReminder }))
              }
              onRecurrenceChange={(scheduleRecurrence) =>
                setForm((prev) => ({ ...prev, scheduleRecurrence }))
              }
              onAllDayChange={(allDay) => setForm((prev) => ({ ...prev, allDay }))}
              accessibilityPrefix="Commercial live schedule"
              dueDateAccessibilityLabel="Commercial live scheduled start"
              reminderAccessibilityLabel="Commercial live reminder"
              recurrenceAccessibilityLabel="Commercial live recurrence"
              dueDatePlaceholder="Choose start date and time"
              reminderPlaceholder="Reminder plan"
              recurrencePlaceholder="Recurring live schedule"
            />
          </View>
          <CalendarDateField
            mode="datetime"
            label="Scheduled end"
            timeZoneLabel={form.timezone.trim() || "America/New_York"}
            value={form.scheduledEnd}
            onChange={(scheduledEnd) => setForm((prev) => ({ ...prev, scheduledEnd }))}
            accessibilityLabel="Commercial live scheduled end"
            placeholder="Choose end date and time"
          />
          <TextInput
            value={form.timezone}
            onChangeText={(timezone) => setForm((prev) => ({ ...prev, timezone }))}
            accessibilityLabel="Commercial live timezone"
            placeholder="Timezone"
            style={styles.input}
          />
          <Text style={styles.label}>Related course</Text>
          {relatedCourses.length ? (
            <View style={styles.actions}>
              {relatedCourses
                .filter(recordId)
                .slice(0, 6)
                .map((course) => {
                  const id = recordId(course);
                  const label = recordLabel(course, "Course");
                  return (
                    <Pressable
                      key={`live-course-${id}`}
                      accessibilityRole="button"
                      accessibilityLabel={`Use related course ${label}`}
                      accessibilityState={{ selected: form.relatedCourseId === id }}
                      onPress={() =>
                        setForm((prev) => ({ ...prev, relatedCourseId: id }))
                      }
                      style={[
                        styles.action,
                        form.relatedCourseId === id ? styles.actionSelected : null
                      ]}
                    >
                      <Text
                        style={[
                          styles.actionText,
                          form.relatedCourseId === id ? styles.actionTextSelected : null
                        ]}
                      >
                        {label}
                      </Text>
                    </Pressable>
                  );
                })}
            </View>
          ) : (
            <ActionLink
              href="/home/commercial/courses"
              label="Create or review courses"
            />
          )}
          <Text style={styles.label}>Related product</Text>
          {relatedProducts.length ? (
            <View style={styles.actions}>
              {relatedProducts
                .filter(recordId)
                .slice(0, 6)
                .map((product) => {
                  const id = recordId(product);
                  const label = recordLabel(product, "Product");
                  return (
                    <Pressable
                      key={`live-product-${id}`}
                      accessibilityRole="button"
                      accessibilityLabel={`Use related product ${label}`}
                      accessibilityState={{ selected: form.relatedProductId === id }}
                      onPress={() =>
                        setForm((prev) => ({ ...prev, relatedProductId: id }))
                      }
                      style={[
                        styles.action,
                        form.relatedProductId === id ? styles.actionSelected : null
                      ]}
                    >
                      <Text
                        style={[
                          styles.actionText,
                          form.relatedProductId === id ? styles.actionTextSelected : null
                        ]}
                      >
                        {label}
                      </Text>
                    </Pressable>
                  );
                })}
            </View>
          ) : (
            <ActionLink
              href="/home/commercial/products"
              label="Create or review products"
            />
          )}
          <Text style={styles.label}>Related Feed campaign</Text>
          {relatedCampaigns.length ? (
            <View style={styles.actions}>
              {relatedCampaigns
                .filter(recordId)
                .slice(0, 6)
                .map((campaign) => {
                  const id = recordId(campaign);
                  const label = recordLabel(campaign, "Campaign");
                  return (
                    <Pressable
                      key={`live-campaign-${id}`}
                      accessibilityRole="button"
                      accessibilityLabel={`Use related Feed campaign ${label}`}
                      accessibilityState={{ selected: form.relatedFeedCampaignId === id }}
                      onPress={() =>
                        setForm((prev) => ({ ...prev, relatedFeedCampaignId: id }))
                      }
                      style={[
                        styles.action,
                        form.relatedFeedCampaignId === id ? styles.actionSelected : null
                      ]}
                    >
                      <Text
                        style={[
                          styles.actionText,
                          form.relatedFeedCampaignId === id
                            ? styles.actionTextSelected
                            : null
                        ]}
                      >
                        {label}
                      </Text>
                    </Pressable>
                  );
                })}
            </View>
          ) : (
            <ActionLink href="/home/commercial/feed" label="Create or review campaigns" />
          )}
          <Text style={styles.label}>Related Forum / Q&amp;A thread</Text>
          {relatedForumThreads.length ? (
            <View style={styles.actions}>
              {relatedForumThreads
                .filter(recordId)
                .slice(0, 6)
                .map((thread) => {
                  const id = recordId(thread);
                  const label = recordLabel(thread, "Forum thread");
                  return (
                    <Pressable
                      key={`live-forum-${id}`}
                      accessibilityRole="button"
                      accessibilityLabel={`Use related Forum thread ${label}`}
                      accessibilityState={{ selected: form.forumThreadId === id }}
                      onPress={() => setForm((prev) => ({ ...prev, forumThreadId: id }))}
                      style={[
                        styles.action,
                        form.forumThreadId === id ? styles.actionSelected : null
                      ]}
                    >
                      <Text
                        style={[
                          styles.actionText,
                          form.forumThreadId === id ? styles.actionTextSelected : null
                        ]}
                      >
                        {label}
                      </Text>
                    </Pressable>
                  );
                })}
            </View>
          ) : (
            <ActionLink
              href="/home/commercial/community"
              label="Open Forum / Q&A threads"
            />
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              showAdvancedRelatedLinks
                ? "Hide advanced live record links"
                : "Show advanced live record links"
            }
            accessibilityState={{ expanded: showAdvancedRelatedLinks }}
            onPress={() => setShowAdvancedRelatedLinks((shown) => !shown)}
            style={styles.action}
          >
            <Text style={styles.actionText}>
              {showAdvancedRelatedLinks
                ? "Hide advanced record links"
                : "Advanced record links"}
            </Text>
          </Pressable>
          {showAdvancedRelatedLinks ? (
            <View>
              <Text style={styles.notice}>
                Use direct IDs only for an existing GrowPath record. Named choices above
                are the normal linking workflow.
              </Text>
              <TextInput
                value={form.relatedCourseId}
                onChangeText={(relatedCourseId) =>
                  setForm((prev) => ({ ...prev, relatedCourseId }))
                }
                accessibilityLabel="Commercial live related course"
                placeholder="Related course ID"
                style={styles.input}
              />
              <TextInput
                value={form.relatedProductId}
                onChangeText={(relatedProductId) =>
                  setForm((prev) => ({ ...prev, relatedProductId }))
                }
                accessibilityLabel="Commercial live related product"
                placeholder="Related product ID"
                style={styles.input}
              />
              <TextInput
                value={form.relatedFeedCampaignId}
                onChangeText={(relatedFeedCampaignId) =>
                  setForm((prev) => ({ ...prev, relatedFeedCampaignId }))
                }
                accessibilityLabel="Commercial live related feed campaign"
                placeholder="Related feed campaign ID"
                style={styles.input}
              />
              <TextInput
                value={form.forumThreadId}
                onChangeText={(forumThreadId) =>
                  setForm((prev) => ({ ...prev, forumThreadId }))
                }
                accessibilityLabel="Commercial live Forum Q&A thread"
                placeholder="Forum/Q&A thread ID"
                style={styles.input}
              />
            </View>
          ) : null}
          <TextInput
            value={form.growInterests}
            onChangeText={(growInterests) =>
              setForm((prev) => ({ ...prev, growInterests }))
            }
            accessibilityLabel="Commercial live grow interests"
            placeholder="Grow interests: living soil, IPM, VPD..."
            style={styles.input}
          />
          <TextInput
            value={form.replayUrl}
            onChangeText={(replayUrl) => setForm((prev) => ({ ...prev, replayUrl }))}
            accessibilityLabel="Commercial live replay URL"
            placeholder="Replay URL"
            style={styles.input}
          />
        </View>
        <Text style={styles.label}>Visibility</Text>
        <View
          style={styles.actions}
          accessibilityRole="radiogroup"
          accessibilityLabel="Commercial live visibility"
        >
          {LIVE_VISIBILITY_OPTIONS.map(({ value, label }) => (
            <Pressable
              key={value}
              accessibilityRole="radio"
              accessibilityLabel={`Set commercial live visibility to ${label}`}
              aria-checked={form.visibility === value}
              accessibilityState={{ checked: form.visibility === value }}
              onPress={() => setForm((prev) => ({ ...prev, visibility: value }))}
              style={[
                styles.action,
                form.visibility === value ? styles.actionSelected : null
              ]}
            >
              <Text
                style={[
                  styles.actionText,
                  form.visibility === value ? styles.actionTextSelected : null
                ]}
              >
                {label}
              </Text>
            </Pressable>
          ))}
        </View>
        <Text style={styles.notice}>
          Default reminders: scheduled, 24h, 1h, 15m, live now, replay available.
        </Text>
        {formWarnings.length ? (
          <View style={styles.warningBox}>
            <Text style={styles.warningTitle}>Live setup checklist</Text>
            <Text style={styles.warningText}>{formWarnings.join(" | ")}</Text>
          </View>
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Save commercial live private draft"
          disabled={saving || !form.title.trim() || scheduleBlocked}
          onPress={scheduleLive}
          style={[
            styles.primaryAction,
            saving || !form.title.trim() || scheduleBlocked ? styles.disabled : null
          ]}
        >
          <Text style={styles.primaryActionText}>
            {saving ? "Saving..." : "Save Private Draft"}
          </Text>
        </Pressable>
      </AppCard>

      <AppCard>
        <Text style={styles.cardTitle}>Current lives</Text>
        {lives.length ? (
          <View style={styles.list}>
            {lives.map((live) =>
              (() => {
                const id = String(liveId(live));
                const warnings = liveSetupWarnings(live);
                const isUnpublished = isUnpublishedLive(live);
                const publishIntent = livePublishIntent(live);
                const isFocused = Boolean(focusedLiveId && focusedLiveId === id);
                return (
                  <View
                    key={id}
                    accessibilityLabel={
                      isFocused ? `Selected commercial live ${id}` : undefined
                    }
                    style={[styles.liveRow, isFocused ? styles.liveRowFocused : null]}
                  >
                    <Text style={styles.liveTitle}>{live.title || "Untitled live"}</Text>
                    {liveThumbnail(live) ? (
                      <Image
                        accessibilityLabel={`${live.title || "Commercial live"} thumbnail`}
                        resizeMode="cover"
                        source={{ uri: liveThumbnail(live) }}
                        style={styles.liveThumbnail}
                      />
                    ) : null}
                    <Text style={styles.liveMeta}>
                      {[
                        formatLiveLabel(live.status || "scheduled"),
                        formatLiveLabel(live.visibility || "public"),
                        liveWallTimeLabel(live) || live.scheduledStart,
                        live.twitchChannelName && `Twitch: ${live.twitchChannelName}`,
                        live.twitchChannelId && `Channel ID ${live.twitchChannelId}`,
                        live.eventSubStatus &&
                          `EventSub ${formatLiveLabel(live.eventSubStatus)}`
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </Text>
                    {live.description ? (
                      <Text style={styles.body}>{live.description}</Text>
                    ) : null}
                    <Text style={styles.liveMeta}>
                      {[
                        live.relatedProductId && `Product ${live.relatedProductId}`,
                        live.relatedCourseId && `Course ${live.relatedCourseId}`,
                        liveFeedCampaignId(live) &&
                          `Feed Campaign ${liveFeedCampaignId(live)}`,
                        live.forumThreadId && `Forum/Q&A ${live.forumThreadId}`,
                        live.growInterests?.length &&
                          `Interests ${live.growInterests.join(", ")}`,
                        live.twitchEmbedUrl && `Embed ${live.twitchEmbedUrl}`,
                        live.replayUrl && `Replay ${live.replayUrl}`
                      ]
                        .filter(Boolean)
                        .join(" | ")}
                    </Text>
                    {warnings.length ? (
                      <View style={styles.warningBox}>
                        <Text style={styles.warningTitle}>Missing live setup</Text>
                        <Text style={styles.warningText}>{warnings.join(" | ")}</Text>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Create setup task for ${live.title || "live"}`}
                          disabled={creatingTaskForLiveId === String(liveId(live))}
                          onPress={() => createLiveSetupTask(live, warnings)}
                          style={[
                            styles.action,
                            creatingTaskForLiveId === String(liveId(live))
                              ? styles.disabled
                              : null
                          ]}
                        >
                          <Text style={styles.actionText}>
                            {creatingTaskForLiveId === String(liveId(live))
                              ? "Creating..."
                              : "Create Task"}
                          </Text>
                        </Pressable>
                      </View>
                    ) : null}
                    <View style={styles.actions}>
                      <ActionLink
                        href={`/live-session?sessionId=${encodeURIComponent(id)}`}
                        label={
                          isUnpublished
                            ? "Preview Private Draft"
                            : live.replayUrl
                              ? "Open Live / Replay"
                              : "Open Live"
                        }
                      />
                      {["draft", "scheduled"].includes(live.status || "draft") ? (
                        <ActionLink
                          href={`/live-studio?editSessionId=${encodeURIComponent(id)}`}
                          label="Edit in Live Studio"
                        />
                      ) : null}
                      {isUnpublished ? (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`${publishIntent.label} ${live.title || "untitled commercial live"}`}
                          disabled={Boolean(warnings.length) || publishingLiveId === id}
                          onPress={() => void publishDraft(live)}
                          style={[
                            styles.action,
                            (Boolean(warnings.length) || publishingLiveId === id) &&
                              styles.disabled
                          ]}
                        >
                          <Text style={styles.actionText}>
                            {publishingLiveId === id
                              ? "Publishing..."
                              : publishIntent.label}
                          </Text>
                        </Pressable>
                      ) : null}
                      {live.forumThreadId ? (
                        <ActionLink
                          href={`/forum/post?id=${encodeURIComponent(String(live.forumThreadId))}`}
                          label="Live Q&A"
                        />
                      ) : null}
                    </View>
                  </View>
                );
              })()
            )}
          </View>
        ) : (
          <Text style={styles.muted}>No lives scheduled yet.</Text>
        )}
      </AppCard>
    </AppPage>
  );
}

export function createCommercialLivesStyles(palette: ThemePalette) {
  return StyleSheet.create({
    header: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 16,
      justifyContent: "space-between"
    },
    headerText: { flex: 1, minWidth: 260 },
    headerActions: {
      alignContent: "flex-start",
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
      maxWidth: 460
    },
    kicker: {
      color: palette.link,
      fontSize: 12,
      fontWeight: "900",
      textTransform: "uppercase"
    },
    title: { color: palette.text, fontSize: 28, fontWeight: "900", marginTop: 4 },
    subtitle: {
      color: palette.textSoft,
      fontSize: 15,
      lineHeight: 22,
      marginTop: 6
    },
    cardTitle: { color: palette.text, fontSize: 17, fontWeight: "900" },
    body: { color: palette.textSoft, fontSize: 14, lineHeight: 21, marginTop: 8 },
    muted: { color: palette.textMuted, fontWeight: "700", marginTop: 8 },
    success: { color: palette.success, fontWeight: "900", marginTop: 8 },
    metricGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
      marginTop: 12
    },
    metric: {
      backgroundColor: palette.surfaceMuted,
      borderColor: palette.border,
      borderRadius: radius.card,
      borderWidth: 1,
      minWidth: 120,
      padding: 9
    },
    metricValue: { color: palette.text, fontSize: 18, fontWeight: "900" },
    metricLabel: { color: palette.textMuted, fontSize: 12, fontWeight: "800" },
    input: {
      backgroundColor: palette.surface,
      borderColor: palette.border,
      borderRadius: radius.card,
      borderWidth: 1,
      color: palette.text,
      marginTop: 10,
      paddingHorizontal: 12,
      paddingVertical: 10
    },
    integrationStatus: {
      backgroundColor: palette.surfaceMuted,
      borderColor: palette.border,
      borderRadius: radius.card,
      borderWidth: 1,
      marginTop: 10,
      padding: 10
    },
    integrationStatusValue: {
      color: palette.text,
      fontSize: 14,
      fontWeight: "900",
      marginTop: 4
    },
    textArea: { minHeight: 92, textAlignVertical: "top" },
    formGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    fullWidth: { width: "100%" },
    mediaTools: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
      marginTop: 10,
      width: "100%"
    },
    mediaButton: {
      backgroundColor: palette.accent,
      borderRadius: radius.card,
      paddingHorizontal: 12,
      paddingVertical: 9
    },
    mediaButtonText: {
      color: palette.accentText,
      fontSize: 13,
      fontWeight: "900"
    },
    clearButton: {
      backgroundColor: palette.surface,
      borderColor: palette.border,
      borderRadius: radius.card,
      borderWidth: 1,
      paddingHorizontal: 12,
      paddingVertical: 9
    },
    clearButtonText: {
      color: palette.textSoft,
      fontSize: 13,
      fontWeight: "900"
    },
    livePreview: {
      aspectRatio: 16 / 9,
      backgroundColor: palette.surfaceStrong,
      borderRadius: radius.card,
      marginTop: 10,
      maxWidth: 520,
      width: "100%"
    },
    label: { color: palette.text, fontSize: 12, fontWeight: "900", marginTop: 12 },
    actions: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
      marginTop: 12
    },
    action: {
      backgroundColor: palette.surface,
      borderColor: palette.accent,
      borderRadius: radius.card,
      borderWidth: 1,
      paddingHorizontal: 11,
      paddingVertical: 8
    },
    actionSelected: {
      backgroundColor: palette.accent,
      borderColor: palette.accent
    },
    actionText: { color: palette.link, fontWeight: "800" },
    actionTextSelected: { color: palette.accentText },
    notice: {
      color: palette.textSoft,
      fontSize: 12,
      fontWeight: "700",
      marginTop: 10
    },
    warningBox: {
      backgroundColor: palette.surfaceMuted,
      borderColor: palette.warning,
      borderRadius: radius.card,
      borderWidth: 1,
      marginTop: 10,
      padding: 10
    },
    warningTitle: {
      color: palette.warning,
      fontSize: 12,
      fontWeight: "900",
      textTransform: "uppercase"
    },
    warningText: {
      color: palette.warning,
      fontSize: 12,
      fontWeight: "800",
      marginTop: 4
    },
    primaryAction: {
      alignItems: "center",
      alignSelf: "flex-start",
      backgroundColor: palette.accent,
      borderRadius: radius.card,
      marginTop: 12,
      paddingHorizontal: 14,
      paddingVertical: 10
    },
    primaryActionText: { color: palette.accentText, fontWeight: "900" },
    disabled: { opacity: 0.55 },
    list: { gap: 10, marginTop: 10 },
    liveRow: {
      backgroundColor: palette.surfaceMuted,
      borderColor: palette.border,
      borderRadius: radius.card,
      borderWidth: 1,
      padding: 12
    },
    liveRowFocused: {
      backgroundColor: palette.accentSoft,
      borderColor: palette.accent,
      borderWidth: 2
    },
    liveTitle: { color: palette.text, fontWeight: "900" },
    liveThumbnail: {
      aspectRatio: 16 / 9,
      backgroundColor: palette.surfaceStrong,
      borderRadius: radius.card,
      marginTop: 8,
      width: "100%"
    },
    liveMeta: {
      color: palette.textMuted,
      fontSize: 12,
      fontWeight: "700",
      marginTop: 5
    }
  });
}
