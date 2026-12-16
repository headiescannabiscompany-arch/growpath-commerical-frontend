import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View
} from "react-native";
import { Link, useLocalSearchParams, useRouter } from "expo-router";

import { ScreenBoundary } from "@/components/ScreenBoundary";
import { InlineError } from "@/components/InlineError";
import { useFacility } from "@/state/useFacility";
import { createTask as createFacilityTask, getFacilityTasks } from "@/api/tasks";
import { listTeamMembers, type TeamMember } from "@/api/team";
import {
  useFacilityRecordRead,
  useFacilityRecordScope
} from "@/features/facility/useFacilityRecordRead";
import { useEntitlements } from "@/entitlements";
import { getFacilityTaskAccess } from "@/features/facility/taskAccess";
import { useFacilityGrows } from "@/features/facility/useFacilityGrows";
import { useFacilityRooms } from "@/features/facility/useFacilityRooms";
import SchedulePicker from "@/components/schedule/SchedulePicker";
import { radius } from "@/theme/theme";
import { useAppTheme, type ThemePalette } from "@/theme/appTheme";

type AnyRec = Record<string, any>;
type QueueFilter = "all" | "assigned" | "overdue" | "today" | "upcoming" | "completed";

const sourceTypes = [
  "manual",
  "room",
  "facility_run",
  "sop",
  "sensor_alert",
  "alert",
  "course",
  "lesson",
  "course_assignment",
  "live",
  "feed_campaign",
  "toolrun",
  "recipe",
  "product",
  "product_batch",
  "product_trial",
  "forum"
] as const;

const CULTIVATION_TASK_PRESETS = [
  { label: "Water", title: "Water and check dryback", recurrence: "weekly" },
  { label: "Feed", title: "Feed and check pH / EC response", recurrence: "weekly" },
  { label: "IPM", title: "Inspect IPM and record findings", recurrence: "weekly" },
  {
    label: "Defoliate",
    title: "Review canopy and defoliate if needed",
    recurrence: "monthly"
  }
] as const;

function asArray(res: any): AnyRec[] {
  if (Array.isArray(res)) return res;
  if (Array.isArray(res?.items)) return res.items;
  if (Array.isArray(res?.data)) return res.data;
  if (Array.isArray(res?.results)) return res.results;
  if (Array.isArray(res?.tasks)) return res.tasks;
  return [];
}

function firstParam(value?: string | string[]) {
  return Array.isArray(value) ? value[0] : value;
}

function rowId(row: AnyRec) {
  return String(row?.id ?? row?._id ?? row?.growId ?? row?.roomId ?? "");
}

function rowName(row: AnyRec, fallback: string) {
  return String(row?.name ?? row?.title ?? row?.label ?? fallback);
}

function pickId(x: AnyRec): string {
  return String(x?.id ?? x?._id ?? x?.taskId ?? x?.uuid ?? "");
}

function mergeTaskQueue(fetched: AnyRec[], preserved: AnyRec[] = []) {
  const fetchedIds = new Set(fetched.map(pickId).filter(Boolean));
  const missingPreserved = preserved.filter((task) => {
    const id = pickId(task);
    return id && !fetchedIds.has(id);
  });
  return [...missingPreserved, ...fetched];
}

function pickTitle(x: AnyRec): string {
  return String(x?.title ?? x?.name ?? x?.label ?? x?.type ?? "Task");
}

function dateKey(value?: unknown) {
  if (!value) return "";
  const parsed = new Date(String(value));
  if (Number.isNaN(parsed.getTime())) return String(value).slice(0, 10);
  return parsed.toISOString().slice(0, 10);
}

function isTaskComplete(task: AnyRec) {
  const status = String(task?.status || task?.state || "").toLowerCase();
  return Boolean(task?.completed) || ["complete", "completed", "done"].includes(status);
}

function taskQueue(task: AnyRec, today = new Date().toISOString().slice(0, 10)) {
  if (isTaskComplete(task)) return "completed";
  const due = dateKey(task?.dueAt ?? task?.dueDate ?? task?.due);
  if (due && due < today) return "overdue";
  if (due === today) return "today";
  return "upcoming";
}

function sourceReference(x: AnyRec): string {
  const values = [
    x?.sourceObjectId ?? x?.sourceId,
    x?.linkedAlertId,
    x?.linkedSensorAlertId,
    x?.linkedCourseAssignmentId,
    x?.linkedCourseId,
    x?.linkedLessonId,
    x?.linkedLiveId,
    x?.linkedFeedCampaignId,
    x?.linkedFeedPostId,
    x?.linkedToolRunId,
    x?.linkedRecipeId,
    x?.linkedProductId,
    x?.linkedProductBatchId,
    x?.linkedProductTrialId,
    x?.linkedForumThreadId,
    x?.linkedFacilityRunId,
    x?.linkedSopId,
    x?.sourceType === "room" ? x?.linkedRoomId : undefined
  ];
  const value = values.find(
    (item) => item !== undefined && item !== null && String(item)
  );
  return value ? String(value) : "";
}

function memberId(member: TeamMember) {
  const record = member as AnyRec;
  return String(record?.userId ?? record?.id ?? record?._id ?? "");
}

function memberName(member: TeamMember) {
  const record = member as AnyRec;
  return String(
    record?.name ??
      record?.displayName ??
      record?.user?.name ??
      record?.email ??
      "Team member"
  );
}

function pickSubtitle(
  x: AnyRec,
  rooms: AnyRec[] = [],
  members: TeamMember[] = []
): string {
  const due = x?.dueAt ?? x?.dueDate ?? x?.due;
  const status = x?.status ?? x?.state;
  const assigneeReference = x?.assignedToUserId ?? x?.assignee ?? x?.assignedTo;
  const assigneeId =
    assigneeReference && typeof assigneeReference === "object"
      ? pickId(assigneeReference)
      : String(assigneeReference ?? "");
  const assignedMember = members.find((member) => memberId(member) === assigneeId);
  const assignee =
    x?.assigneeName ??
    x?.assignedTo?.name ??
    x?.assignee?.name ??
    (assignedMember
      ? memberName(assignedMember)
      : assigneeId
        ? "Assigned team member"
        : "");
  const sourceType = x?.sourceType;
  const roomId = x?.roomId ?? x?.linkedRoomId;
  const room = rooms.find((candidate) => rowId(candidate) === String(roomId ?? ""));
  const proof = x?.requiresProof ? "Proof required" : "";
  const approval = x?.requiresApproval ? "Approval required" : "";

  const a = due ? `Due: ${dateKey(due)}` : "";
  const b = status ? `Status: ${String(status)}` : "";
  const c = assignee ? `Assignee: ${String(assignee)}` : "";
  const d = sourceType
    ? `Source: ${String(sourceType).replace(/_/g, " ")}`
    : sourceReference(x)
      ? "Source: linked record"
      : "";
  const e = roomId ? `Room: ${room ? rowName(room, "Linked room") : "Linked room"}` : "";

  return [a, b, c, d, e, proof, approval].filter(Boolean).join(" -  ");
}

function linkedFieldsForSource(
  sourceType: string,
  sourceObjectId: string,
  roomId: string
) {
  const roomLink = roomId ? { linkedRoomId: roomId } : {};
  switch (sourceType) {
    case "room":
      return { ...roomLink, linkedRoomId: sourceObjectId || roomId || undefined };
    case "facility_run":
      return { ...roomLink, linkedFacilityRunId: sourceObjectId || undefined };
    case "sop":
      return { ...roomLink, linkedSopId: sourceObjectId || undefined };
    case "alert":
      return { ...roomLink, linkedAlertId: sourceObjectId || undefined };
    case "sensor_alert":
      return { ...roomLink, linkedSensorAlertId: sourceObjectId || undefined };
    case "course":
      return { ...roomLink, linkedCourseId: sourceObjectId || undefined };
    case "lesson":
      return { ...roomLink, linkedLessonId: sourceObjectId || undefined };
    case "course_assignment":
      return { ...roomLink, linkedCourseAssignmentId: sourceObjectId || undefined };
    case "live":
      return { ...roomLink, linkedLiveId: sourceObjectId || undefined };
    case "feed_campaign":
      return { ...roomLink, linkedFeedCampaignId: sourceObjectId || undefined };
    case "toolrun":
      return { ...roomLink, linkedToolRunId: sourceObjectId || undefined };
    case "recipe":
      return { ...roomLink, linkedRecipeId: sourceObjectId || undefined };
    case "product":
      return { ...roomLink, linkedProductId: sourceObjectId || undefined };
    case "product_batch":
      return { ...roomLink, linkedProductBatchId: sourceObjectId || undefined };
    case "product_trial":
      return { ...roomLink, linkedProductTrialId: sourceObjectId || undefined };
    case "forum":
      return { ...roomLink, linkedForumThreadId: sourceObjectId || undefined };
    default:
      return roomLink;
  }
}

function calendarMetadataForFacilityTask(sourceType: string) {
  const normalized = sourceType || "manual";
  const stageBySource: Record<string, string> = {
    room: "room_work",
    facility_run: "facility_run_work",
    sop: "sop_work",
    sensor_alert: "sensor_alert_followup",
    alert: "alert_followup",
    course: "training_course_review",
    lesson: "training_lesson_review",
    course_assignment: "training_assignment_review",
    live: "training_live_prep",
    feed_campaign: "facility_outreach_review",
    toolrun: "toolrun_followup",
    recipe: "recipe_work",
    product: "product_review",
    product_batch: "product_batch_review",
    product_trial: "product_trial_review",
    forum: "forum_followup"
  };
  return {
    allDay: true,
    calendarType: `${normalized}_facility_task`,
    sourceStage: stageBySource[normalized] || "facility_followup"
  };
}

export default function FacilityTasksRoute() {
  const params = useLocalSearchParams();
  const scope = useFacilityRecordScope(params);
  return <FacilityTasksRouteContent key={scope} />;
}

function FacilityTasksRouteContent() {
  const router = useRouter();
  const { palette } = useAppTheme();
  const styles = useMemo(() => createStyles(palette), [palette]);
  const params = useLocalSearchParams<{
    assignee?: string | string[];
    growId?: string | string[];
    roomId?: string | string[];
    contextName?: string | string[];
  }>();
  const ent = useEntitlements();
  const { selectedId: facilityId } = useFacility();
  const { rooms } = useFacilityRooms(facilityId);
  const { grows } = useFacilityGrows(facilityId);
  const contextGrowId = String(firstParam(params.growId) || "");
  const contextRoomId = String(firstParam(params.roomId) || "");
  const contextName = String(firstParam(params.contextName) || "");

  const {
    mounted,
    error,
    clearError,
    handleApiError,
    hasLoaded,
    setHasLoaded,
    readFailed,
    setReadFailed
  } = useFacilityRecordRead();

  const [items, setItems] = useState<AnyRec[]>([]);
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [creating, setCreating] = useState(false);
  const loadInFlightRef = useRef(false);
  const creatingRef = useRef(false);
  const [teamKnown, setTeamKnown] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newNotes, setNewNotes] = useState("");
  const [newDueDate, setNewDueDate] = useState("");
  const [newReminder, setNewReminder] = useState("");
  const [newRecurrence, setNewRecurrence] = useState("");
  const [newAssignedTo, setNewAssignedTo] = useState("");
  const [newSourceType, setNewSourceType] =
    useState<(typeof sourceTypes)[number]>("manual");
  const [newSourceObjectId, setNewSourceObjectId] = useState("");
  const [newRoomId, setNewRoomId] = useState("");
  const [newGrowId, setNewGrowId] = useState("");
  const [newRequiresProof, setNewRequiresProof] = useState(false);
  const [newRequiresApproval, setNewRequiresApproval] = useState(false);
  const [showTaskCreator, setShowTaskCreator] = useState(
    Boolean(contextGrowId || contextRoomId || firstParam(params.assignee))
  );
  const [showAdvancedLinkage, setShowAdvancedLinkage] = useState(false);
  const [queueFilter, setQueueFilter] = useState<QueueFilter>("all");
  const [sourceFilter, setSourceFilter] = useState("all");

  const taskAccess = getFacilityTaskAccess({
    can: ent?.can,
    facilityRole: ent?.facilityRole
  });
  const canWrite = taskAccess.canCreateTask;
  const canAssign = taskAccess.canAssignTask;
  const availableGrows = useMemo(
    () =>
      newRoomId
        ? grows.filter(
            (grow) =>
              String(grow?.roomId ?? grow?.room?._id ?? grow?.room?.id ?? "") ===
              newRoomId
          )
        : grows,
    [grows, newRoomId]
  );

  useEffect(() => {
    const requested = firstParam(params.assignee);
    if (requested) setNewAssignedTo(String(requested));
  }, [params.assignee]);

  useEffect(() => {
    if (contextGrowId) setNewGrowId(contextGrowId);
    if (contextRoomId) setNewRoomId(contextRoomId);
  }, [contextGrowId, contextRoomId]);

  const load = useCallback(
    async (opts?: { refresh?: boolean; preserve?: AnyRec[]; afterCreate?: boolean }) => {
      if (
        !facilityId ||
        loadInFlightRef.current ||
        (creatingRef.current && !opts?.afterCreate)
      )
        return;
      loadInFlightRef.current = true;

      if (opts?.refresh) setRefreshing(true);
      else setLoading(true);

      try {
        clearError();
        const [res, team] = await Promise.allSettled([
          getFacilityTasks(facilityId, {
            growId: contextGrowId || undefined,
            roomId: contextRoomId || undefined
          }),
          canAssign ? listTeamMembers(facilityId) : Promise.resolve([])
        ]);
        if (!mounted.current) return;
        setTeamKnown(team.status === "fulfilled");
        if (team.status === "fulfilled") setMembers(team.value);
        if (res.status === "rejected") throw res.reason;
        setItems(mergeTaskQueue(asArray(res.value), opts?.preserve));
        setHasLoaded(true);
        setReadFailed(false);
      } catch (e) {
        if (!mounted.current) return;
        setReadFailed(true);
        handleApiError(e);
      } finally {
        loadInFlightRef.current = false;
        if (mounted.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [
      facilityId,
      canAssign,
      contextGrowId,
      contextRoomId,
      clearError,
      handleApiError,
      mounted,
      setHasLoaded,
      setReadFailed
    ]
  );

  useEffect(() => {
    if (!facilityId) {
      router.replace("/home/facility/select");
      return;
    }
    load();
  }, [facilityId, load, router]);

  const createTask = useCallback(async () => {
    if (
      !facilityId ||
      !canWrite ||
      !hasLoaded ||
      readFailed ||
      !teamKnown ||
      loadInFlightRef.current ||
      creatingRef.current
    )
      return;
    const title = newTitle.trim();
    if (!title) return;
    const cleanSourceObjectId = newSourceObjectId.trim();
    const cleanRoomId = newRoomId.trim();
    const assignedToUserId = canAssign ? newAssignedTo.trim() || undefined : undefined;
    creatingRef.current = true;
    setCreating(true);
    try {
      clearError();
      const createdTask = await createFacilityTask(facilityId, {
        title,
        notes: newNotes.trim() || undefined,
        dueDate: newDueDate.trim() || undefined,
        assignedTo: assignedToUserId,
        assignedToUserId,
        sourceType: newSourceType,
        sourceObjectId: cleanSourceObjectId || undefined,
        roomId: cleanRoomId || undefined,
        growId: newGrowId.trim() || undefined,
        ...calendarMetadataForFacilityTask(newSourceType),
        ...linkedFieldsForSource(newSourceType, cleanSourceObjectId, cleanRoomId),
        reminderPlan: newReminder.trim()
          ? { label: newReminder.trim(), channels: ["in_app"] }
          : undefined,
        recurrence: newRecurrence.trim() ? { rule: newRecurrence.trim() } : undefined,
        requiresProof: newRequiresProof || undefined,
        requiresApproval: newRequiresApproval || undefined,
        scope: "facility"
      });
      if (!mounted.current) return;
      const preservedTask =
        createdTask && typeof createdTask === "object" && pickId(createdTask)
          ? (createdTask as AnyRec)
          : null;
      if (preservedTask) {
        setItems((current) => mergeTaskQueue(current, [preservedTask]));
      }
      setNewTitle("");
      setNewNotes("");
      setNewDueDate("");
      setNewReminder("");
      setNewRecurrence("");
      setNewAssignedTo("");
      setNewSourceType("manual");
      setNewSourceObjectId("");
      setNewRoomId(contextRoomId);
      setNewGrowId(contextGrowId);
      setNewRequiresProof(false);
      setNewRequiresApproval(false);
      await load({
        refresh: true,
        afterCreate: true,
        preserve: preservedTask ? [preservedTask] : undefined
      });
    } catch (e) {
      handleApiError(e);
    } finally {
      creatingRef.current = false;
      if (mounted.current) setCreating(false);
    }
  }, [
    facilityId,
    canWrite,
    canAssign,
    newTitle,
    newNotes,
    newDueDate,
    newReminder,
    newRecurrence,
    newAssignedTo,
    newSourceType,
    newSourceObjectId,
    newRoomId,
    newGrowId,
    newRequiresProof,
    newRequiresApproval,
    contextGrowId,
    contextRoomId,
    clearError,
    handleApiError,
    hasLoaded,
    readFailed,
    teamKnown,
    mounted,
    load
  ]);

  const availableSourceFilters = useMemo(
    () => [
      "all",
      ...Array.from(new Set(items.map((task) => String(task.sourceType || "manual"))))
    ],
    [items]
  );
  const visibleItems = useMemo(
    () =>
      items.filter((task) => {
        const assigned = Boolean(
          task.assignedToUserId || task.assignedTo || task.assignee || task.assigneeName
        );
        const matchesQueue =
          queueFilter === "all" ||
          (queueFilter === "assigned" ? assigned : taskQueue(task) === queueFilter);
        return (
          matchesQueue &&
          (sourceFilter === "all" || String(task.sourceType || "manual") === sourceFilter)
        );
      }),
    [items, queueFilter, sourceFilter]
  );
  const header = useMemo(() => {
    if (!hasLoaded) return "Task count unknown";
    const visible = visibleItems.length;
    const total = items.length;
    if (visible === total) return total === 1 ? "1 task" : `${total} tasks`;
    return `${visible} of ${total} tasks`;
  }, [items.length, visibleItems.length, hasLoaded]);
  const createBlocked =
    creating || loading || refreshing || !hasLoaded || readFailed || !teamKnown;

  return (
    <ScreenBoundary
      title={contextName ? `${contextName} tasks` : "Tasks"}
      showBack
      preferBackFallback={Boolean(contextGrowId)}
      backFallbackHref={
        contextGrowId
          ? `/home/facility/grows/${contextGrowId}`
          : "/home/facility/dashboard"
      }
    >
      <View style={styles.container}>
        {error ? <InlineError error={error} /> : null}
        {hasLoaded && (readFailed || refreshing) ? (
          <Text style={styles.muted}>
            Showing previously loaded tasks;{" "}
            {refreshing
              ? "refreshing..."
              : "refresh failed. Retry to verify current records."}
          </Text>
        ) : null}
        {!loading && !refreshing && !teamKnown && canAssign ? (
          <Text style={styles.muted}>
            Team choices unavailable. Retry before creating or assigning a task.
          </Text>
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            readFailed || !teamKnown ? "Retry facility tasks" : "Refresh facility tasks"
          }
          disabled={loading || refreshing || creating}
          accessibilityState={{
            disabled: loading || refreshing || creating,
            busy: loading || refreshing
          }}
          onPress={() => load({ refresh: true })}
        >
          <Text style={styles.muted}>
            {readFailed || !teamKnown
              ? "Retry"
              : refreshing
                ? "Refreshing..."
                : "Refresh"}
          </Text>
        </Pressable>
        <Text accessibilityRole="header" aria-level={1} style={styles.h1}>
          {contextName ? `${contextName} Tasks` : "Facility Tasks"}
        </Text>
        <View style={styles.card}>
          <Text accessibilityRole="header" aria-level={2} style={styles.cardTitle}>
            {canWrite ? "New Task" : "Task access"}
          </Text>
          {canWrite ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Toggle facility task creator"
              accessibilityState={{ expanded: showTaskCreator }}
              onPress={() => setShowTaskCreator((current) => !current)}
              style={styles.secondaryBtn}
            >
              <Text style={styles.secondaryText}>
                {showTaskCreator ? "Hide task creator" : "Create a task"}
              </Text>
            </Pressable>
          ) : null}
          {contextName ? (
            <View style={styles.contextBanner}>
              <Text style={styles.contextTitle}>{contextName}</Text>
              <Text style={styles.muted}>
                New tasks and the work queue are scoped to this grow workspace.
              </Text>
            </View>
          ) : null}
          {!canWrite ? (
            <Text style={styles.muted}>{taskAccess.hiddenCreateReason}</Text>
          ) : showTaskCreator ? (
            <View style={styles.form}>
              <Text style={styles.label}>Title</Text>
              <View style={styles.chipRow}>
                {CULTIVATION_TASK_PRESETS.map((preset) => (
                  <Pressable
                    key={preset.label}
                    accessibilityRole="button"
                    accessibilityLabel={`Use ${preset.label} task template`}
                    onPress={() => {
                      setNewTitle(preset.title);
                      setNewRecurrence(preset.recurrence);
                      setNewSourceType("room");
                    }}
                    style={styles.chip}
                  >
                    <Text style={styles.chipText}>{preset.label}</Text>
                  </Pressable>
                ))}
              </View>
              <TextInput
                accessibilityLabel="Facility task title"
                value={newTitle}
                onChangeText={setNewTitle}
                style={styles.input}
                placeholder="Task title"
                placeholderTextColor={palette.textMuted}
              />

              <Text style={styles.label}>Notes (optional)</Text>
              <TextInput
                accessibilityLabel="Facility task notes"
                value={newNotes}
                onChangeText={setNewNotes}
                style={[styles.input, styles.inputMultiline]}
                placeholder="Notes"
                placeholderTextColor={palette.textMuted}
                multiline
              />

              <Text style={styles.label}>Room</Text>
              <View style={styles.chipRow}>
                {rooms.map((room) => {
                  const id = rowId(room);
                  const label = rowName(room, "Room");
                  if (!id) return null;
                  return (
                    <Pressable
                      key={id}
                      accessibilityRole="radio"
                      accessibilityLabel={`Set facility task room ${label}`}
                      accessibilityState={{ checked: newRoomId === id }}
                      onPress={() => {
                        setNewRoomId(id);
                        if (
                          newGrowId &&
                          !grows.some(
                            (grow) =>
                              rowId(grow) === newGrowId &&
                              String(
                                grow?.roomId ?? grow?.room?._id ?? grow?.room?.id ?? ""
                              ) === id
                          )
                        ) {
                          setNewGrowId("");
                        }
                      }}
                      style={[styles.chip, newRoomId === id && styles.chipSelected]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          newRoomId === id && styles.chipTextSelected
                        ]}
                      >
                        {label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={styles.label}>Grow (optional)</Text>
              <View style={styles.chipRow}>
                {availableGrows.map((grow) => {
                  const id = rowId(grow);
                  const label = rowName(grow, "Grow");
                  if (!id) return null;
                  return (
                    <Pressable
                      key={id}
                      accessibilityRole="radio"
                      accessibilityLabel={`Set facility task grow ${label}`}
                      accessibilityState={{ checked: newGrowId === id }}
                      onPress={() => setNewGrowId(id)}
                      style={[styles.chip, newGrowId === id && styles.chipSelected]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          newGrowId === id && styles.chipTextSelected
                        ]}
                      >
                        {label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <SchedulePicker
                dueDate={newDueDate}
                reminder={newReminder}
                recurrence={newRecurrence}
                onDueDateChange={setNewDueDate}
                onReminderChange={setNewReminder}
                onRecurrenceChange={setNewRecurrence}
                accessibilityPrefix="Facility task"
                dueDatePlaceholder="Choose due date"
                reminderPlaceholder="Reminder, e.g. 24 hours before"
                recurrencePlaceholder="Recurrence, e.g. weekly SOP"
              />

              {canAssign ? (
                <>
                  <Text style={styles.label}>Assign to team member</Text>
                  <View style={styles.chipRow}>
                    {members.map((member) => {
                      const memberId = String(member.userId || member.id || "");
                      const label = member.name || member.email || memberId;
                      return (
                        <Pressable
                          key={memberId}
                          accessibilityRole="radio"
                          accessibilityLabel={`Assign facility task to ${label}`}
                          accessibilityState={{ checked: newAssignedTo === memberId }}
                          onPress={() => setNewAssignedTo(memberId)}
                          style={[
                            styles.chip,
                            newAssignedTo === memberId && styles.chipSelected
                          ]}
                        >
                          <Text
                            style={[
                              styles.chipText,
                              newAssignedTo === memberId && styles.chipTextSelected
                            ]}
                          >
                            {label} · {String(member.role || "member").toLowerCase()}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </>
              ) : (
                <Text style={styles.muted}>
                  Only owners and managers can assign facility tasks.
                </Text>
              )}

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Toggle advanced facility task linkage"
                accessibilityState={{ expanded: showAdvancedLinkage }}
                onPress={() => setShowAdvancedLinkage((current) => !current)}
                style={styles.secondaryBtn}
              >
                <Text style={styles.secondaryText}>
                  {showAdvancedLinkage
                    ? "Hide advanced linkage"
                    : "Advanced: link an SOP, alert, course, tool result, or forum post"}
                </Text>
              </Pressable>

              {showAdvancedLinkage ? (
                <View style={styles.advancedPanel}>
                  <Text style={styles.label}>Source type</Text>
                  <View style={styles.chipRow}>
                    {sourceTypes.map((sourceType) => (
                      <Pressable
                        key={sourceType}
                        accessibilityRole="radio"
                        accessibilityLabel={`Set facility task source ${sourceType}`}
                        accessibilityState={{ checked: newSourceType === sourceType }}
                        onPress={() => setNewSourceType(sourceType)}
                        style={[
                          styles.chip,
                          newSourceType === sourceType && styles.chipSelected
                        ]}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            newSourceType === sourceType && styles.chipTextSelected
                          ]}
                        >
                          {sourceType.replace(/_/g, " ")}
                        </Text>
                      </Pressable>
                    ))}
                  </View>

                  <Text style={styles.label}>Linked record identifier</Text>
                  <Text style={styles.muted}>
                    Usually filled automatically when this task starts from another
                    workflow.
                  </Text>
                  <TextInput
                    accessibilityLabel="Facility task source object"
                    value={newSourceObjectId}
                    onChangeText={setNewSourceObjectId}
                    style={styles.input}
                    placeholder="Optional linked record ID"
                    placeholderTextColor={palette.textMuted}
                  />
                </View>
              ) : null}

              <View style={styles.chipRow}>
                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityLabel="Toggle proof required"
                  accessibilityState={{ checked: newRequiresProof }}
                  onPress={() => setNewRequiresProof((current) => !current)}
                  style={[styles.chip, newRequiresProof && styles.chipSelected]}
                >
                  <Text
                    style={[styles.chipText, newRequiresProof && styles.chipTextSelected]}
                  >
                    Proof required
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="checkbox"
                  accessibilityLabel="Toggle approval required"
                  accessibilityState={{ checked: newRequiresApproval }}
                  onPress={() => setNewRequiresApproval((current) => !current)}
                  style={[styles.chip, newRequiresApproval && styles.chipSelected]}
                >
                  <Text
                    style={[
                      styles.chipText,
                      newRequiresApproval && styles.chipTextSelected
                    ]}
                  >
                    Approval required
                  </Text>
                </Pressable>
              </View>

              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Create facility task"
                accessibilityState={{ disabled: createBlocked || !newTitle.trim() }}
                onPress={createTask}
                disabled={createBlocked || !newTitle.trim()}
                style={[
                  styles.primaryBtn,
                  (createBlocked || !newTitle.trim()) && styles.primaryBtnDisabled
                ]}
              >
                <Text style={styles.primaryBtnText}>
                  {creating ? "Creating..." : "Create Task"}
                </Text>
              </TouchableOpacity>
            </View>
          ) : (
            <Text style={styles.muted}>
              Keep the work queue in view. Open the creator when you need to add a task.
            </Text>
          )}
        </View>
        {loading ? (
          <View accessibilityLiveRegion="polite" style={styles.loading}>
            <ActivityIndicator
              accessibilityRole="progressbar"
              accessibilityLabel="Loading facility tasks"
              color={palette.accent}
            />
            <Text style={styles.muted}>Loading tasks...</Text>
          </View>
        ) : null}
        <View style={styles.card}>
          <Text accessibilityRole="header" aria-level={2} style={styles.cardTitle}>
            Task queue
          </Text>
          <Text style={styles.muted}>{header}</Text>
          <Text accessibilityRole="header" aria-level={3} style={styles.label}>
            Status
          </Text>
          <View style={styles.chipRow}>
            {(
              [
                "all",
                "assigned",
                "overdue",
                "today",
                "upcoming",
                "completed"
              ] as QueueFilter[]
            ).map((option) => (
              <Pressable
                key={option}
                accessibilityRole="radio"
                accessibilityLabel={`Facility task queue filter ${option}`}
                accessibilityState={{ checked: queueFilter === option }}
                onPress={() => setQueueFilter(option)}
                style={[styles.chip, queueFilter === option && styles.chipSelected]}
              >
                <Text
                  style={[
                    styles.chipText,
                    queueFilter === option && styles.chipTextSelected
                  ]}
                >
                  {option}
                </Text>
              </Pressable>
            ))}
          </View>
          <Text accessibilityRole="header" aria-level={3} style={styles.label}>
            Source
          </Text>
          <View style={styles.chipRow}>
            {availableSourceFilters.map((option) => (
              <Pressable
                key={option}
                accessibilityRole="radio"
                accessibilityLabel={`Facility task source filter ${option}`}
                accessibilityState={{ checked: sourceFilter === option }}
                onPress={() => setSourceFilter(option)}
                style={[styles.chip, sourceFilter === option && styles.chipSelected]}
              >
                <Text
                  style={[
                    styles.chipText,
                    sourceFilter === option && styles.chipTextSelected
                  ]}
                >
                  {option.replace(/_/g, " ")}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
        <FlatList
          data={visibleItems}
          keyExtractor={(it, idx) => pickId(it) || String(idx)}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => load({ refresh: true })}
              tintColor={palette.accent}
              colors={[palette.accent]}
              progressBackgroundColor={palette.surface}
            />
          }
          contentContainerStyle={styles.list}
          ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
          ListEmptyComponent={
            !loading && hasLoaded && !readFailed ? (
              <View style={styles.empty}>
                <Text accessibilityRole="header" aria-level={3} style={styles.emptyTitle}>
                  {items.length ? "No tasks match these filters" : "No tasks yet"}
                </Text>
                <Text style={styles.muted}>
                  {canWrite
                    ? "Create a task above or generate one from a room, SOP, alert, course, live, tool run, product, or forum source."
                    : "Tasks will appear here when an authorized team member creates one or a linked workflow generates one."}
                </Text>
              </View>
            ) : undefined
          }
          renderItem={({ item }) => {
            const id = pickId(item);
            const title = pickTitle(item);
            const subtitle = pickSubtitle(item, rooms, members);

            const row = (
              <Pressable
                accessibilityRole={id ? "link" : "button"}
                accessibilityLabel={`Open task ${title}`}
                style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
              >
                <View style={{ flex: 1 }}>
                  <Text
                    accessibilityRole="header"
                    aria-level={3}
                    style={styles.rowTitle}
                    numberOfLines={1}
                  >
                    {title}
                  </Text>
                  {subtitle ? (
                    <Text style={styles.rowSub} numberOfLines={1}>
                      {subtitle}
                    </Text>
                  ) : null}
                </View>
                {id ? <Text style={styles.chev}>{">"}</Text> : null}
              </Pressable>
            );

            return id ? (
              <Link
                href={{ pathname: "/home/facility/tasks/[id]", params: { id } }}
                asChild
              >
                {row}
              </Link>
            ) : (
              row
            );
          }}
        />
      </View>
    </ScreenBoundary>
  );
}

const createStyles = (palette: ThemePalette) =>
  StyleSheet.create({
    container: { flex: 1, padding: 16 },
    headerRow: { marginBottom: 12 },
    h1: { color: palette.text, fontSize: 22, fontWeight: "800", marginBottom: 4 },
    muted: { color: palette.textMuted },

    card: {
      borderWidth: 1,
      borderColor: palette.border,
      borderRadius: radius.card,
      padding: 14,
      backgroundColor: palette.surface,
      marginBottom: 12
    },
    cardTitle: { color: palette.text, fontSize: 16, fontWeight: "900", marginBottom: 8 },
    contextBanner: {
      backgroundColor: palette.accentSoft,
      borderColor: palette.accent,
      borderRadius: radius.card,
      borderWidth: 1,
      gap: 4,
      marginBottom: 8,
      padding: 10
    },
    contextTitle: { color: palette.link, fontWeight: "900" },
    form: { gap: 8 },
    label: { color: palette.textMuted, fontSize: 12 },
    chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    chip: {
      borderWidth: 1,
      borderColor: palette.border,
      borderRadius: 999,
      paddingHorizontal: 10,
      paddingVertical: 7,
      backgroundColor: palette.surface
    },
    chipSelected: { backgroundColor: palette.accent, borderColor: palette.accent },
    chipText: { color: palette.text, fontSize: 12, fontWeight: "800" },
    chipTextSelected: { color: palette.accentText },
    inlineInputs: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    inlineInput: { minWidth: 160, flexGrow: 1 },
    input: {
      borderWidth: 1,
      borderColor: palette.border,
      borderRadius: radius.card,
      padding: 10,
      backgroundColor: palette.surface,
      color: palette.text
    },
    inputMultiline: { minHeight: 64, textAlignVertical: "top" },
    primaryBtn: {
      marginTop: 8,
      backgroundColor: palette.accent,
      borderRadius: radius.card,
      paddingVertical: 12,
      alignItems: "center"
    },
    primaryBtnDisabled: { opacity: 0.6 },
    primaryBtnText: { color: palette.accentText, fontWeight: "800" },
    secondaryBtn: {
      alignItems: "center",
      borderColor: palette.border,
      borderRadius: radius.card,
      borderWidth: 1,
      padding: 10
    },
    secondaryText: { color: palette.text, fontSize: 12, fontWeight: "800" },
    advancedPanel: {
      backgroundColor: palette.surfaceMuted,
      borderRadius: radius.card,
      gap: 8,
      padding: 10
    },

    loading: { paddingVertical: 18, alignItems: "center" },

    list: { paddingVertical: 6 },

    row: {
      flexDirection: "row",
      alignItems: "center",
      padding: 14,
      borderRadius: radius.card,
      borderWidth: 1,
      borderColor: palette.border,
      backgroundColor: palette.surface
    },
    rowPressed: { opacity: 0.85 },
    rowTitle: { color: palette.text, fontSize: 16, fontWeight: "800", marginBottom: 4 },
    rowSub: { color: palette.textMuted },
    chev: { color: palette.textMuted, fontSize: 22, opacity: 0.5, paddingLeft: 10 },

    empty: { paddingVertical: 26, alignItems: "center" },
    emptyTitle: { color: palette.text, fontSize: 16, fontWeight: "800", marginBottom: 6 }
  });
