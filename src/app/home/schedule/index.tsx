import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View
} from "react-native";
import { Link, useLocalSearchParams } from "expo-router";

import { apiRequest } from "@/api/apiRequest";
import { endpoints } from "@/api/endpoints";
import { listPersonalTasks } from "@/api/tasks";
import CalendarDateField from "@/components/forms/CalendarDateField";
import BackButton from "@/components/nav/BackButton";
import { radius } from "@/theme/theme";
import { useAppTheme, type ThemePalette } from "@/theme/appTheme";
import { sourceObjectHref } from "@/utils/sourceLinks";
import { personalMoreReturnHref } from "@/utils/personalMoreReturn";
import { useFacilityCourseLiveEvents } from "@/hooks/useFacilityCourseLiveEvents";

type CalendarItem = {
  id: string;
  itemType: string;
  title: string;
  startAt?: string;
  endAt?: string;
  status?: string;
  priority?: string;
  workspaceType?: string;
  sourceType?: string;
  sourceId?: string;
  reminder?: string;
  recurrence?: string;
  allDay?: boolean;
  calendarType?: string;
  sourceStage?: string;
  href?: string;
};

type SectionKey = "overdue" | "today" | "upcoming" | "completed";
type WorkspaceFilter = "all" | "personal" | "commercial" | "facility";
type CalendarView = "agenda" | "day" | "week" | "month";
type SourceFilter =
  | "all"
  | "task"
  | "live"
  | "course"
  | "feed_campaign"
  | "storefront"
  | "notification"
  | "product"
  | "order"
  | "alert"
  | "recipe"
  | "tool_run"
  | "facility";

function asArray(res: any, key: string) {
  if (Array.isArray(res)) return res;
  if (Array.isArray(res?.[key])) return res[key];
  if (Array.isArray(res?.items)) return res.items;
  if (Array.isArray(res?.data?.[key])) return res.data[key];
  if (Array.isArray(res?.data?.items)) return res.data.items;
  if (Array.isArray(res?.data)) return res.data;
  return [];
}

function taskId(row: any) {
  return String(row?.id || row?._id || row?.title || "task");
}

function rowStatus(row: any) {
  return String(row?.status || (row?.completed ? "complete" : "open")).toLowerCase();
}

function isComplete(item: CalendarItem) {
  return ["complete", "completed", "done", "ended", "replay_available"].includes(
    String(item.status || "").toLowerCase()
  );
}

function dateKey(value?: string) {
  if (!value) return "";
  // Filter by the calendar date printed on the card, even across UTC midnight.
  if (/^\d{4}-\d{2}-\d{2}(?:T| |$)/.test(value)) return value.slice(0, 10);
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return String(value).slice(0, 10);
  return parsed.toISOString().slice(0, 10);
}

function todayKey() {
  return localDateKey(new Date());
}

function sectionForItem(item: CalendarItem, today = todayKey()): SectionKey {
  if (isComplete(item)) return "completed";
  const key = dateKey(item.startAt);
  if (key && key < today) return "overdue";
  if (key === today) return "today";
  return "upcoming";
}

function sourceLabel(item: CalendarItem) {
  return [item.workspaceType, item.itemType, item.sourceType]
    .filter(Boolean)
    .join(" / ")
    .replace(/_/g, " ");
}

function reminderLabel(row: any) {
  if (typeof row?.reminderPlan?.label === "string") return row.reminderPlan.label;
  if (typeof row?.reminderPlan?.summary === "string") return row.reminderPlan.summary;
  if (typeof row?.reminder === "string") return row.reminder;
  return "";
}

function recurrenceLabel(row: any) {
  if (typeof row?.recurrence?.rule === "string") return row.recurrence.rule;
  if (typeof row?.recurrenceRule === "string") return row.recurrenceRule;
  return "";
}

function taskHref(task: any, id: string) {
  const workspace = String(task?.workspaceType || "").toLowerCase();
  if (workspace === "facility") return `/home/facility/tasks/${id}`;
  if (workspace === "personal") {
    const growId = String(task?.linkedGrowId || task?.growId || "");
    return growId ? `/home/personal/grows/${growId}/tasks` : "/home/personal/tasks";
  }
  if (workspace === "commercial") return `/home/commercial/tasks/${id}`;
  return "/home/personal/tasks";
}

function sourceReference(row: any) {
  const values = [
    row?.sourceId ?? row?.sourceObjectId,
    row?.linkedAlertId,
    row?.linkedSensorAlertId,
    row?.linkedNotificationId,
    row?.linkedForumThreadId,
    row?.linkedLogId,
    row?.linkedToolRunId,
    row?.linkedRecipeId,
    row?.linkedLiveId,
    row?.linkedCourseAssignmentId,
    row?.linkedLessonId,
    row?.linkedCourseId,
    row?.linkedProductBatchId,
    row?.linkedProductTrialId,
    row?.linkedTrialId,
    row?.linkedProductId,
    row?.storefrontSlug,
    row?.linkedStorefrontSlug,
    row?.brandSlug,
    row?.publicSlug,
    row?.linkedStorefrontId,
    row?.linkedFeedCampaignId,
    row?.linkedFeedPostId,
    row?.linkedOrderId,
    row?.linkedRoomId,
    row?.linkedSopId,
    row?.linkedFacilityRunId,
    row?.linkedPlantId,
    row?.linkedGrowId
  ];
  const value = values.find(
    (item) => item !== undefined && item !== null && String(item)
  );
  return value ? String(value) : "";
}

function linkedSourceType(row: any) {
  if (row?.linkedSensorAlertId || row?.linkedAlertId) return "alert";
  if (row?.linkedFeedCampaignId || row?.linkedFeedPostId) return "feed_campaign";
  if (row?.linkedNotificationId) return "notification";
  if (row?.linkedForumThreadId) return "forum";
  if (row?.linkedLogId) return "grow_log";
  if (row?.linkedToolRunId) return "tool_run";
  if (row?.linkedRecipeId) return "recipe";
  if (row?.linkedLiveId) return "live";
  if (row?.linkedCourseAssignmentId) return "course_assignment";
  if (row?.linkedLessonId) return "lesson";
  if (row?.linkedCourseId) return "course";
  if (row?.linkedProductBatchId) return "product_batch";
  if (row?.linkedProductTrialId || row?.linkedTrialId) return "product_trial";
  if (row?.linkedProductId) return "product";
  if (
    row?.storefrontSlug ||
    row?.linkedStorefrontSlug ||
    row?.brandSlug ||
    row?.publicSlug ||
    row?.linkedStorefrontId
  )
    return "storefront";
  if (row?.linkedOrderId) return "order";
  if (row?.linkedRoomId) return "room";
  if (row?.linkedSopId) return "sop";
  if (row?.linkedFacilityRunId) return "facility_run";
  if (row?.linkedPlantId) return "plant";
  if (row?.linkedGrowId) return "grow";
  return "";
}

function taskToItem(task: any): CalendarItem {
  const id = taskId(task);
  const rawSourceId = sourceReference(task);
  const sourceType = String(task?.sourceType || linkedSourceType(task) || "task");
  const sourceHref =
    sourceType !== "task" || rawSourceId
      ? sourceObjectHref({
          ...task,
          sourceType,
          sourceId: rawSourceId,
          workspaceType: task?.workspaceType || "personal"
        })
      : "";
  return {
    id,
    itemType: "task",
    title: String(task?.title || task?.name || "Task"),
    startAt: String(task?.dueAt || task?.dueDate || task?.startAt || ""),
    endAt: String(task?.endAt || ""),
    status: rowStatus(task),
    priority: String(task?.priority || ""),
    workspaceType: String(task?.workspaceType || "personal"),
    sourceType,
    sourceId: rawSourceId,
    reminder: reminderLabel(task),
    recurrence: recurrenceLabel(task),
    allDay: Boolean(task?.allDay),
    calendarType: String(task?.calendarType || ""),
    sourceStage: String(task?.sourceStage || ""),
    href: sourceHref || taskHref(task, id)
  };
}

function sourceMatchesFilter(item: CalendarItem, filter: SourceFilter) {
  if (filter === "all") return true;
  if (item.itemType === filter || item.sourceType === filter) return true;
  if (filter === "course") {
    return (
      item.itemType === "course_release" ||
      ["course", "lesson", "course_assignment"].includes(item.sourceType || "")
    );
  }
  if (filter === "product") {
    return ["product", "product_batch", "product_trial"].includes(item.sourceType || "");
  }
  if (filter === "alert") {
    return ["alert", "sensor_alert"].includes(item.sourceType || "");
  }
  if (filter === "facility") {
    return (
      item.workspaceType === "facility" ||
      ["room", "sop", "facility_run"].includes(item.sourceType || "")
    );
  }
  return false;
}

function liveToItem(live: any): CalendarItem {
  const id = String(live?.id || live?._id || live?.title || "live");
  const workspaceType = String(
    live?.workspaceType || live?.ownerType || "commercial"
  ).toLowerCase();
  return {
    id,
    itemType: "live",
    title: String(live?.title || "Live event"),
    startAt: String(live?.scheduledStart || ""),
    endAt: String(live?.scheduledEnd || ""),
    status: String(live?.status || "scheduled"),
    workspaceType,
    sourceType: "live",
    sourceId: id,
    reminder: String(live?.reminderPreference || ""),
    recurrence: String(live?.recurrenceRule || ""),
    href: sourceObjectHref({ ...live, sourceType: "live", sourceId: id, workspaceType })
  };
}

function courseToItem(course: any): CalendarItem {
  const id = String(
    course?.id || course?._id || course?.slug || course?.title || "course"
  );
  const date = String(
    course?.releaseAt || course?.publishedAt || course?.updatedAt || ""
  );
  const workspaceType = String(
    course?.workspaceType || course?.ownerType || "commercial"
  ).toLowerCase();
  return {
    id,
    itemType: "course_release",
    title: String(course?.title || "Course"),
    startAt: date,
    status: String(course?.status || "draft"),
    workspaceType,
    sourceType: "course",
    sourceId: id,
    href: sourceObjectHref({
      ...course,
      sourceType: "course",
      sourceId: id,
      workspaceType
    })
  };
}

function courseLiveToItem(session: any): CalendarItem {
  const id = String(
    session?.sessionId || session?.id || session?.scheduledStart || "live"
  );
  const courseId = String(session?.courseId || "");
  const isFacility = session?.workspaceType === "facility";
  return {
    id: `${courseId}-${id}`,
    itemType: "live",
    title: String(session?.title || `${session?.courseTitle || "Course"} live`),
    startAt: String(session?.scheduledStart || ""),
    endAt: String(session?.scheduledEnd || ""),
    status: String(session?.status || "scheduled"),
    workspaceType: isFacility ? "facility" : "personal",
    sourceType: "course",
    sourceId: courseId,
    reminder: session?.rsvped
      ? isFacility
        ? "Going · RSVP confirmed"
        : String(session?.reminderPlan?.label || "RSVP · 1 hour before")
      : "Course event · RSVP available",
    href: courseId
      ? `${isFacility ? "/home/facility/courses" : "/courses"}?courseId=${encodeURIComponent(courseId)}`
      : "/home/personal/courses"
  };
}

function campaignToItem(campaign: any): CalendarItem {
  const id = String(campaign?.id || campaign?._id || campaign?.title || "campaign");
  const workspaceType = String(campaign?.workspaceType || "commercial");
  return {
    id,
    itemType: "feed_campaign",
    title: String(campaign?.title || campaign?.headline || campaign?.name || "Campaign"),
    startAt: String(
      campaign?.launchDate ||
        campaign?.scheduledAt ||
        campaign?.startsAt ||
        campaign?.publishedAt ||
        ""
    ),
    endAt: String(campaign?.endsAt || ""),
    status: String(campaign?.status || "draft"),
    workspaceType,
    sourceType: "feed_campaign",
    sourceId: id,
    reminder: String(campaign?.reminderPreference || ""),
    recurrence: String(campaign?.recurrenceRule || ""),
    href: sourceObjectHref({
      ...campaign,
      sourceType: "feed_campaign",
      sourceId: id,
      workspaceType
    })
  };
}

function marketingCampaignToItem(campaign: any): CalendarItem {
  const item = campaignToItem(campaign);
  const productLinked = Boolean(
    campaign?.linkedProductId || campaign?.linkedProductLineId
  );
  return {
    ...item,
    itemType: productLinked ? "product_launch" : "feed_campaign",
    sourceType: productLinked ? "product" : "feed_campaign",
    href: `/home/commercial/marketing?campaignId=${encodeURIComponent(item.id)}`
  };
}

function dedupeScheduleItems(rows: CalendarItem[]) {
  const byKey = new Map<string, CalendarItem>();
  rows.forEach((item) => {
    const category = ["feed_campaign", "product_launch"].includes(item.itemType)
      ? "campaign"
      : item.itemType;
    const sourceKey =
      item.itemType === "live" && item.sourceType === "course"
        ? item.id
        : item.sourceId || item.id;
    const key = `${item.workspaceType || "personal"}:${category}:${sourceKey}`;
    const current = byKey.get(key);
    if (!current || item.itemType === "product_launch") byKey.set(key, item);
  });
  return Array.from(byKey.values());
}

function viewDateRange(view: CalendarView, anchorKey: string) {
  if (view === "agenda") return null;
  const match = anchorKey.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const anchor = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  if (view === "day") return { start: anchorKey, end: anchorKey };
  if (view === "month") {
    const start = `${match[1]}-${match[2]}-01`;
    const endDate = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0);
    return { start, end: localDateKey(endDate) };
  }
  const startDate = new Date(anchor);
  startDate.setDate(anchor.getDate() - anchor.getDay());
  const endDate = new Date(startDate);
  endDate.setDate(startDate.getDate() + 6);
  return { start: localDateKey(startDate), end: localDateKey(endDate) };
}

function localDateKey(date: Date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0")
  ].join("-");
}

function moveAnchor(anchorKey: string, view: CalendarView, direction: number) {
  const match = anchorKey.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const anchor = match
    ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    : new Date();
  if (view === "month") {
    const day = anchor.getDate();
    anchor.setMonth(anchor.getMonth() + direction, 1);
    const lastDay = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0).getDate();
    anchor.setDate(Math.min(day, lastDay));
  } else {
    anchor.setDate(anchor.getDate() + direction * (view === "week" ? 7 : 1));
  }
  return localDateKey(anchor);
}

export default function HomeScheduleRoute() {
  const { from } = useLocalSearchParams<{ from?: string | string[] }>();
  const source = Array.isArray(from) ? from[0] : from;
  const moreReturn =
    personalMoreReturnHref(source) ||
    (source === "facility-more" ? "/home/facility/more" : undefined);
  const facilityEvents = useFacilityCourseLiveEvents();
  const { palette } = useAppTheme();
  const styles = useMemo(() => createStyles(palette), [palette]);
  const [items, setItems] = useState<CalendarItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState("");
  const [workspaceFilter, setWorkspaceFilter] = useState<WorkspaceFilter>("all");
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>("all");
  const [calendarView, setCalendarView] = useState<CalendarView>("agenda");
  const [anchorDate, setAnchorDate] = useState(todayKey());

  const readingSchedule = React.useRef(false);
  const refreshing = loading || facilityEvents.loading;

  async function loadSchedule() {
    if (readingSchedule.current) return;
    readingSchedule.current = true;
    setLoading(true);
    setFeedback("");
    try {
      const [tasksRes, livesRes, courseLivesRes, coursesRes, feedRes, campaignsRes] =
        await Promise.all([
          apiRequest(endpoints.tasksGlobal, { method: "GET" }).catch(async () => ({
            tasks: await listPersonalTasks()
          })),
          apiRequest("/api/commercial/lives", { method: "GET" }).catch(() => ({
            lives: []
          })),
          apiRequest("/api/courses/mine/live-events", { method: "GET" }).catch(() => ({
            liveEvents: []
          })),
          apiRequest("/api/commercial/courses", { method: "GET" }).catch(() => ({
            courses: []
          })),
          apiRequest("/api/commercial/feed", { method: "GET" }).catch(() => ({
            items: []
          })),
          apiRequest("/api/commercial/campaigns", { method: "GET" }).catch(() => ({
            campaigns: []
          }))
        ]);
      setItems(
        dedupeScheduleItems([
          ...asArray(tasksRes, "tasks").map(taskToItem),
          ...asArray(livesRes, "lives").map(liveToItem),
          ...asArray(courseLivesRes, "liveEvents").map(courseLiveToItem),
          ...asArray(coursesRes, "courses").map(courseToItem),
          ...asArray(feedRes, "items").map(campaignToItem),
          ...asArray(campaignsRes, "campaigns").map(marketingCampaignToItem)
        ])
      );
    } catch {
      setItems([]);
      setFeedback("Unable to load schedule.");
    } finally {
      readingSchedule.current = false;
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadSchedule();
  }, []);

  const filteredItems = useMemo(() => {
    const range = viewDateRange(calendarView, anchorDate);
    return dedupeScheduleItems([
      ...items,
      ...facilityEvents.liveEvents.map(courseLiveToItem)
    ]).filter((item) => {
      const workspaceMatches =
        workspaceFilter === "all" || item.workspaceType === workspaceFilter;
      const sourceMatches = sourceMatchesFilter(item, sourceFilter);
      const key = dateKey(item.startAt);
      const dateMatches =
        !range || Boolean(key && key >= range.start && key <= range.end);
      return workspaceMatches && sourceMatches && dateMatches;
    });
  }, [
    anchorDate,
    calendarView,
    items,
    sourceFilter,
    workspaceFilter,
    facilityEvents.liveEvents
  ]);

  const sections = useMemo(() => {
    const grouped: Record<SectionKey, CalendarItem[]> = {
      overdue: [],
      today: [],
      upcoming: [],
      completed: []
    };
    filteredItems.forEach((item) => grouped[sectionForItem(item)].push(item));
    return grouped;
  }, [filteredItems]);
  const agendaStats = useMemo(
    () => [
      { label: "Overdue", value: sections.overdue.length, tone: "red" as const },
      { label: "Today", value: sections.today.length, tone: "green" as const },
      { label: "Upcoming", value: sections.upcoming.length, tone: "blue" as const },
      { label: "Completed", value: sections.completed.length, tone: "slate" as const }
    ],
    [sections]
  );

  function renderItem(item: CalendarItem) {
    return (
      <View key={`${item.itemType}-${item.id}`} style={styles.card}>
        <View style={styles.cardHeader}>
          <Text style={styles.cardTitle}>{item.title}</Text>
          <Text style={styles.typePill}>{item.itemType.replace(/_/g, " ")}</Text>
        </View>
        <Text style={styles.meta}>{sourceLabel(item)}</Text>
        <Text style={styles.meta}>
          {[
            item.startAt && `Starts ${item.startAt.slice(0, 16)}`,
            item.endAt && `Ends ${item.endAt.slice(0, 16)}`,
            item.status && `Status ${item.status}`,
            item.priority && `Priority ${item.priority}`,
            item.allDay && "All day",
            item.calendarType && `Calendar ${item.calendarType.replace(/_/g, " ")}`,
            item.sourceStage && `Stage ${item.sourceStage}`,
            item.reminder && `Reminder ${item.reminder}`,
            item.recurrence && `Repeats ${item.recurrence}`
          ]
            .filter(Boolean)
            .join(" | ") || "No schedule metadata."}
        </Text>
        {item.href ? (
          <Link href={item.href as any} asChild>
            <Pressable accessibilityRole="link" style={styles.linkButton}>
              <Text style={styles.linkButtonText}>Open Source</Text>
            </Pressable>
          </Link>
        ) : null}
      </View>
    );
  }

  function renderSection(key: SectionKey, label: string) {
    const rows = sections[key];
    return (
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text accessibilityRole="header" aria-level={2} style={styles.sectionTitle}>
            {label}
          </Text>
          <Text style={styles.countPill}>{rows.length}</Text>
        </View>
        {rows.length ? rows.map(renderItem) : <Text style={styles.empty}>No items.</Text>}
      </View>
    );
  }

  return (
    <ScrollView
      style={[styles.screen, { backgroundColor: palette.page }]}
      contentContainerStyle={styles.content}
    >
      <View style={styles.backRow}>
        <BackButton
          fallbackHref={moreReturn || "/account/workspace"}
          preferFallback={Boolean(moreReturn)}
        />
      </View>
      <View style={styles.headerRow}>
        <View style={styles.headerText}>
          <Text style={[styles.kicker, { color: palette.link }]}>GrowPath schedule</Text>
          <Text
            accessibilityRole="header"
            aria-level={1}
            style={[styles.title, { color: palette.text }]}
          >
            Schedule / Agenda
          </Text>
          <Text style={[styles.subtitle, { color: palette.textMuted }]}>
            One calendar view for tasks, lives, course releases, feed campaigns,
            storefront work, grow reminders, and facility follow-up.
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          disabled={refreshing}
          accessibilityState={{ disabled: refreshing, busy: refreshing }}
          style={[styles.refreshButton, refreshing && styles.refreshPending]}
          onPress={() => {
            if (readingSchedule.current || refreshing) return;
            void loadSchedule();
            void facilityEvents.refresh();
          }}
        >
          <Text style={styles.refreshText}>Refresh</Text>
        </Pressable>
      </View>

      <View style={styles.metricGrid}>
        {agendaStats.map((item) => (
          <View
            key={item.label}
            style={[
              styles.metricCard,
              item.tone === "red" && styles.redMetric,
              item.tone === "green" && styles.greenMetric,
              item.tone === "blue" && styles.blueMetric,
              item.tone === "slate" && styles.slateMetric
            ]}
          >
            <Text style={styles.metricValue}>{item.value}</Text>
            <Text style={styles.metricLabel}>{item.label}</Text>
          </View>
        ))}
      </View>

      <View style={styles.filterPanel}>
        <Text style={styles.filterLabel}>View</Text>
        <View style={styles.filterRow}>
          {(["agenda", "day", "week", "month"] as CalendarView[]).map((item) => (
            <Pressable
              key={`view-${item}`}
              accessibilityRole="button"
              accessibilityLabel={`Schedule view ${item}`}
              style={[
                styles.filterChip,
                calendarView === item && styles.filterChipActive
              ]}
              onPress={() => setCalendarView(item)}
            >
              <Text
                style={[
                  styles.filterText,
                  calendarView === item && styles.filterTextActive
                ]}
              >
                {item}
              </Text>
            </Pressable>
          ))}
        </View>
        {calendarView !== "agenda" ? (
          <View style={styles.dateNavigator}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Schedule previous period"
              style={styles.filterChip}
              onPress={() =>
                setAnchorDate((current) => moveAnchor(current, calendarView, -1))
              }
            >
              <Text style={styles.filterText}>Previous</Text>
            </Pressable>
            <View style={styles.dateInput}>
              <CalendarDateField
                accessibilityLabel="Schedule anchor date"
                value={anchorDate}
                onChange={setAnchorDate}
                placeholder="Choose calendar date"
                maxYear={2100}
                optional={false}
              />
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Schedule next period"
              style={styles.filterChip}
              onPress={() =>
                setAnchorDate((current) => moveAnchor(current, calendarView, 1))
              }
            >
              <Text style={styles.filterText}>Next</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Schedule jump to today"
              style={styles.filterChip}
              onPress={() => setAnchorDate(todayKey())}
            >
              <Text style={styles.filterText}>Today</Text>
            </Pressable>
          </View>
        ) : null}
        <Text style={styles.filterLabel}>Workspace</Text>
        <View style={styles.filterRow}>
          {(["all", "personal", "commercial", "facility"] as WorkspaceFilter[]).map(
            (item) => (
              <Pressable
                key={`workspace-${item}`}
                accessibilityRole="button"
                accessibilityLabel={`Schedule workspace filter ${item}`}
                style={[
                  styles.filterChip,
                  workspaceFilter === item && styles.filterChipActive
                ]}
                onPress={() => setWorkspaceFilter(item)}
              >
                <Text
                  style={[
                    styles.filterText,
                    workspaceFilter === item && styles.filterTextActive
                  ]}
                >
                  {item}
                </Text>
              </Pressable>
            )
          )}
        </View>
        <Text style={styles.filterLabel}>Source</Text>
        <View style={styles.filterRow}>
          {(
            [
              "all",
              "task",
              "live",
              "course",
              "feed_campaign",
              "storefront",
              "notification",
              "product",
              "order",
              "alert",
              "recipe",
              "tool_run",
              "facility"
            ] as SourceFilter[]
          ).map((item) => (
            <Pressable
              key={`source-${item}`}
              accessibilityRole="button"
              accessibilityLabel={`Schedule source filter ${item}`}
              style={[
                styles.filterChip,
                sourceFilter === item && styles.filterChipActive
              ]}
              onPress={() => setSourceFilter(item)}
            >
              <Text
                style={[
                  styles.filterText,
                  sourceFilter === item && styles.filterTextActive
                ]}
              >
                {item.replace(/_/g, " ")}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>

      {feedback ? <Text style={styles.feedback}>{feedback}</Text> : null}
      {facilityEvents.error ? (
        <Text style={styles.feedback}>{facilityEvents.error}</Text>
      ) : null}
      {loading || facilityEvents.loading ? (
        <View style={styles.card}>
          <ActivityIndicator color={palette.accent} />
          <Text style={styles.meta}>Loading schedule...</Text>
        </View>
      ) : (
        <>
          {renderSection("overdue", "Overdue")}
          {renderSection("today", "Today")}
          {renderSection("upcoming", "Upcoming")}
          {renderSection("completed", "Completed")}
        </>
      )}
    </ScrollView>
  );
}

const createStyles = (palette: ThemePalette) =>
  StyleSheet.create({
    screen: { backgroundColor: palette.page, flex: 1 },
    content: { gap: 12, padding: 20, paddingBottom: 44 },
    backRow: { marginBottom: 4 },
    headerRow: {
      alignItems: "flex-start",
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 12,
      justifyContent: "space-between"
    },
    headerText: { flex: 1, minWidth: 240 },
    kicker: {
      color: palette.link,
      fontSize: 12,
      fontWeight: "900",
      textTransform: "uppercase"
    },
    title: { color: palette.text, fontSize: 26, fontWeight: "900" },
    subtitle: { color: palette.textMuted, fontWeight: "700", lineHeight: 20 },
    metricGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    metricCard: {
      borderRadius: radius.card,
      borderWidth: 1,
      flexGrow: 1,
      minWidth: 120,
      paddingHorizontal: 12,
      paddingVertical: 10
    },
    redMetric: { backgroundColor: palette.surfaceMuted, borderColor: palette.danger },
    greenMetric: { backgroundColor: palette.accentSoft, borderColor: palette.success },
    blueMetric: { backgroundColor: palette.surfaceMuted, borderColor: palette.info },
    slateMetric: { backgroundColor: palette.surface, borderColor: palette.border },
    metricValue: { color: palette.text, fontSize: 20, fontWeight: "900" },
    metricLabel: { color: palette.textMuted, fontSize: 11, fontWeight: "900" },
    refreshPending: { opacity: 0.6 },
    refreshButton: {
      backgroundColor: palette.accent,
      borderRadius: radius.card,
      paddingHorizontal: 12,
      paddingVertical: 10
    },
    refreshText: { color: palette.accentText, fontWeight: "900" },
    filterPanel: {
      backgroundColor: palette.surface,
      borderColor: palette.border,
      borderRadius: radius.card,
      borderWidth: 1,
      gap: 8,
      padding: 12
    },
    filterLabel: { color: palette.text, fontSize: 12, fontWeight: "900" },
    filterRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    dateNavigator: {
      alignItems: "center",
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8
    },
    dateInput: {
      flexGrow: 1,
      minWidth: 220
    },
    filterChip: {
      backgroundColor: palette.surfaceMuted,
      borderColor: palette.border,
      borderRadius: radius.card,
      borderWidth: 1,
      paddingHorizontal: 10,
      paddingVertical: 7
    },
    filterChipActive: { backgroundColor: palette.accent, borderColor: palette.accent },
    filterText: { color: palette.textMuted, fontSize: 12, fontWeight: "900" },
    filterTextActive: { color: palette.accentText },
    feedback: {
      backgroundColor: palette.surfaceMuted,
      borderColor: palette.danger,
      borderRadius: radius.card,
      borderWidth: 1,
      color: palette.danger,
      fontWeight: "800",
      padding: 10
    },
    section: { gap: 8 },
    sectionHeader: {
      alignItems: "center",
      flexDirection: "row",
      justifyContent: "space-between"
    },
    sectionTitle: { color: palette.text, fontSize: 18, fontWeight: "900" },
    countPill: {
      backgroundColor: palette.surfaceStrong,
      borderRadius: 999,
      color: palette.textMuted,
      fontWeight: "900",
      paddingHorizontal: 10,
      paddingVertical: 4
    },
    card: {
      backgroundColor: palette.surface,
      borderColor: palette.border,
      borderRadius: radius.card,
      borderWidth: 1,
      gap: 8,
      padding: 14
    },
    cardHeader: {
      alignItems: "center",
      flexDirection: "row",
      gap: 8,
      justifyContent: "space-between"
    },
    cardTitle: { color: palette.text, flex: 1, fontSize: 16, fontWeight: "900" },
    typePill: {
      backgroundColor: palette.accentSoft,
      borderRadius: 999,
      color: palette.link,
      fontSize: 11,
      fontWeight: "900",
      paddingHorizontal: 9,
      paddingVertical: 4,
      textTransform: "uppercase"
    },
    meta: { color: palette.textMuted, lineHeight: 19 },
    linkButton: {
      alignSelf: "flex-start",
      backgroundColor: palette.accent,
      borderRadius: radius.card,
      paddingHorizontal: 12,
      paddingVertical: 9
    },
    linkButtonText: { color: palette.accentText, fontWeight: "900" },
    empty: { color: palette.textMuted, fontWeight: "700" }
  });
