import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";

import {
  createBatchCycle,
  createEquipment,
  archiveEquipment,
  deleteBatchCycle,
  listBatchCycles,
  listEquipment,
  recordEquipmentCalibration,
  recordEquipmentMaintenance,
  type BatchCycle,
  type EquipmentItem
} from "@/api/facilityWorkflows";
import {
  createRoom,
  deleteRoom,
  fetchRooms,
  reorderRooms,
  updateRoom,
  type Room
} from "@/api/rooms";
import { askFormAssistant, type FormAssistantResponse } from "@/api/formAssistant";
import { InlineError } from "@/components/InlineError";
import { ScreenBoundary } from "@/components/ScreenBoundary";
import CalendarDateField from "@/components/forms/CalendarDateField";
import FacilityContextualTools from "@/components/facility/FacilityContextualTools";
import { useEntitlements } from "@/entitlements";
import { getFacilityRoomAccess } from "@/features/facility/roomAccess";
import { useApiErrorHandler, type UiErrorState } from "@/hooks/useApiErrorHandler";
import { useFacility } from "@/state/useFacility";
import { useAuth } from "@/auth/AuthContext";
import { radius } from "@/theme/theme";
import { useAppTheme, type ThemePalette } from "@/theme/appTheme";

function rowId(row: any) {
  return String(row?._id || row?.id || "");
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

const TRACKING_MODES = ["batch", "individual"] as const;
const ROOM_TYPES = [
  { value: "greenhouse", label: "Greenhouse" },
  { value: "flower", label: "Flower" },
  { value: "veg", label: "Veg" },
  { value: "clone", label: "Clone" },
  { value: "tissue culture", label: "Tissue Culture" },
  { value: "cold storage", label: "Cold Storage" },
  { value: "grow tent", label: "Grow Tent" },
  { value: "outdoor bed", label: "Outdoor / Raised Bed" },
  { value: "mother", label: "Mother" },
  { value: "dry", label: "Dry" },
  { value: "cure", label: "Cure" },
  { value: "seedling", label: "Seedling" },
  { value: "other", label: "Other" }
] as const;
const CYCLE_STAGES = [
  "tissue culture",
  "cold storage",
  "clone",
  "seedling",
  "veg",
  "flower",
  "dry",
  "cure",
  "complete"
] as const;
const CYCLE_STATUSES = ["planned", "active", "paused", "complete"] as const;
const ROOM_DIMENSION_FIELDS = ["length", "width", "height"] as const;

function normalizedCycleStatus(cycle: BatchCycle) {
  return String(cycle.status || "active").toLowerCase();
}

function isActiveCycle(cycle: BatchCycle) {
  const status = normalizedCycleStatus(cycle);
  return status !== "complete" && status !== "cancelled";
}

function inferRoomType(name: string) {
  const lower = name.toLowerCase();
  if (lower.includes("flower")) return "flower";
  if (lower.includes("veg")) return "veg";
  if (lower.includes("clone")) return "clone";
  if (lower.includes("mother")) return "mother";
  if (lower.includes("dry")) return "dry";
  if (lower.includes("cure")) return "cure";
  if (lower.includes("seed")) return "seedling";
  if (lower.includes("greenhouse")) return "greenhouse";
  if (lower.includes("tissue") || lower.includes("microprop")) return "tissue culture";
  if (lower.includes("cold") || lower.includes("storage")) return "cold storage";
  if (lower.includes("tent")) return "grow tent";
  if (lower.includes("raised bed") || lower.includes("outdoor")) return "outdoor bed";
  return "other";
}

function inferRoomName(raw: string) {
  return raw
    .replace(
      /\b(pulse|trolmaster|hydro\s*[- ]?\s*x\s*pro|hydro\s*[- ]?\s*x|growlink|aroya|sensorpush|ubibot|aranet|meter|zentra|hobolink|hobo|monnit)\b/gi,
      ""
    )
    .replace(/\b(temp|temperature|rh|humidity|co2|vpd|sensor|probe)\b/gi, "")
    .replace(
      /\b(dew|point|ppfd|dli|substrate|soil|media|root|moisture|ec|ph|irrigation|watering|alarm|alert|pump|valve|reservoir|offline|fault)\b/gi,
      ""
    )
    .replace(/\b(high|low)\b/gi, "")
    .replace(/\b(controller|module|device|channel|monitor|light|fan|exhaust)\b/gi, "")
    .replace(/[-_:/|]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function inferDeviceMetrics(raw: string) {
  const lower = raw.toLowerCase();
  const hasHigh = /\bhigh\b/.test(lower);
  const hasLow = /\blow\b/.test(lower);
  const hasTemp = /\b(temp|temperature)\b/.test(lower);
  const hasHumidity = /\b(humidity|rh)\b/.test(lower);

  return [
    (lower.includes("temp") || lower.includes("temperature")) && "air_temperature",
    (lower.includes("rh") || lower.includes("humidity")) && "relative_humidity",
    (lower.includes("dew") || lower.includes("dewpoint")) && "dew_point",
    lower.includes("co2") && "co2",
    lower.includes("vpd") && "vpd",
    lower.includes("ppfd") && "ppfd",
    lower.includes("dli") && "dli",
    lower.includes("light") && "light_status",
    (lower.includes("substrate temp") || lower.includes("root temp")) &&
      "substrate_temperature",
    (lower.includes("substrate moisture") ||
      lower.includes("soil moisture") ||
      lower.includes("water content")) &&
      "substrate_moisture",
    (lower.includes("substrate ec") ||
      lower.includes("pore ec") ||
      lower.includes("media ec")) &&
      "substrate_ec",
    (lower.includes("substrate ph") || lower.includes("media ph")) && "substrate_ph",
    (lower.includes("irrigation") || lower.includes("watering")) && "irrigation_event",
    lower.includes("reservoir ph") && "reservoir_ph",
    lower.includes("reservoir ec") && "reservoir_ec",
    lower.includes("reservoir") && hasTemp && "reservoir_temperature",
    lower.includes("pump") && "pump_status",
    lower.includes("valve") && "valve_status",
    hasHigh && hasTemp && "high_temp_alarm",
    hasLow && hasTemp && "low_temp_alarm",
    hasHigh && hasHumidity && "high_humidity_alarm",
    hasLow && hasHumidity && "low_humidity_alarm",
    lower.includes("co2") &&
      (lower.includes("alarm") || lower.includes("alert")) &&
      "co2_alarm",
    lower.includes("leak") && "leak_alarm",
    (lower.includes("alarm") || lower.includes("alert")) && "sensor_alarm",
    lower.includes("fault") && "sensor_fault",
    lower.includes("offline") && "device_offline"
  ].filter(Boolean) as string[];
}

function suggestedAlertRules(metrics: string[], roomType: string) {
  return metrics.flatMap((metric) => {
    if (metric === "high_humidity_alarm") {
      return [
        {
          metric,
          severity: "critical",
          action: "inspect_room",
          suggestedTaskTitle: `Inspect ${roomType || "room"} for high humidity risk`
        }
      ];
    }
    if (metric === "high_temp_alarm" || metric === "low_temp_alarm") {
      return [
        {
          metric,
          severity: "urgent",
          action: "check_environment",
          suggestedTaskTitle: `Check ${roomType || "room"} temperature alarm`
        }
      ];
    }
    if (metric === "device_offline" || metric === "sensor_fault") {
      return [
        {
          metric,
          severity: "warning",
          action: "check_device",
          suggestedTaskTitle: `Check ${roomType || "room"} sensor connection`
        }
      ];
    }
    if (metric === "leak_alarm") {
      return [
        {
          metric,
          severity: "critical",
          action: "inspect_room",
          suggestedTaskTitle: `Inspect ${roomType || "room"} for leak alarm`
        }
      ];
    }
    return [];
  });
}

function suggestedAutomationRules(metrics: string[], roomName: string, roomType: string) {
  const metricSet = new Set(metrics);
  const base = {
    roomName,
    roomType,
    source: "facility_room_import_preview"
  };
  const rules = [];

  if (metricSet.has("air_temperature") && metricSet.has("relative_humidity")) {
    rules.push(
      {
        ...base,
        ruleType: "tool_suggestion",
        toolType: "vpd_dew_point_guard",
        requiredMetrics: ["air_temperature", "relative_humidity"],
        action: "Use imported room readings in VPD and Dew Point Guard."
      },
      {
        ...base,
        ruleType: "alert_suggestion",
        triggerMetric: "relative_humidity",
        action: "Create high-humidity and dew-point-risk room checks after lights out."
      }
    );
  }

  if (metricSet.has("substrate_moisture") || metricSet.has("substrate_ec")) {
    rules.push({
      ...base,
      ruleType: "tool_suggestion",
      toolType: "crop_steering_dryback_review",
      requiredMetrics: ["substrate_moisture", "substrate_ec"].filter((metric) =>
        metricSet.has(metric)
      ),
      action: "Use imported root-zone readings for dryback and crop-steering review."
    });
  }

  if (metricSet.has("irrigation_event")) {
    rules.push({
      ...base,
      ruleType: "task_suggestion",
      triggerMetric: "irrigation_event",
      action: "Create follow-up facility tasks from irrigation events."
    });
  }

  return rules;
}

function buildRoomImportPreview(rawText: string) {
  const rooms = new Map<
    string,
    {
      name: string;
      roomType: string;
      devices: Array<{ name: string; metrics: string[] }>;
      metrics: string[];
    }
  >();

  rawText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .forEach((line) => {
      const name = inferRoomName(line) || line;
      const key = name.toLowerCase();
      const existing = rooms.get(key) || {
        name,
        roomType: inferRoomType(name),
        devices: [],
        metrics: []
      };
      const metrics = inferDeviceMetrics(line);
      if (!existing.devices.some((device) => device.name === line)) {
        existing.devices.push({ name: line, metrics });
      }
      existing.metrics = Array.from(new Set([...existing.metrics, ...metrics]));
      rooms.set(key, existing);
    });

  return Array.from(rooms.values());
}

export default function FacilityRoomsTab() {
  const auth = useAuth();
  const ent = useEntitlements();
  const { selectedId } = useFacility();
  const params = useLocalSearchParams<{ roomId?: string }>();
  const scope = JSON.stringify([
    auth.user?.id || auth.user?._id,
    auth.token,
    selectedId,
    ent.facilityRole,
    params.roomId
  ]);
  return <FacilityRoomsContent key={scope} />;
}

function FacilityRoomsContent() {
  const router = useRouter();
  const { palette } = useAppTheme();
  const styles = useMemo(() => createStyles(palette), [palette]);
  const params = useLocalSearchParams<{
    roomId?: string;
    importDevices?: string;
    importProvider?: string;
  }>();
  const ent = useEntitlements();
  const { selectedId: facilityId } = useFacility();
  const routeRoomId = String(params.roomId || "");

  const apiErrorMapper = useApiErrorHandler();
  const [error, setError] = useState<UiErrorState | null>(null);
  const clearError = useCallback(() => setError(null), []);
  const handleApiError = useCallback(
    (err: any) => {
      setError(
        apiErrorMapper.toInlineError(err) || {
          title: "Room action failed",
          message:
            err?.message ||
            "Unable to update rooms. Check your facility role and try again.",
          code: err?.code,
          requestId: err?.requestId ?? null
        }
      );
    },
    [apiErrorMapper]
  );

  const [rooms, setRooms] = useState<Room[]>([]);
  const [equipment, setEquipment] = useState<EquipmentItem[]>([]);
  const [cycles, setCycles] = useState<BatchCycle[]>([]);
  const [activeRoomId, setActiveRoomId] = useState(routeRoomId);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [writeBusy, setSaving] = useState(false);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [readFailed, setReadFailed] = useState(false);
  const [equipmentKnown, setEquipmentKnown] = useState(false);
  const [cyclesKnown, setCyclesKnown] = useState(false);
  const mounted = useRef(true);
  const readPending = useRef(false);
  const saving =
    writeBusy ||
    loading ||
    refreshing ||
    !hasLoaded ||
    readFailed ||
    !equipmentKnown ||
    !cyclesKnown;
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const [feedback, setFeedback] = useState("");

  const [roomName, setRoomName] = useState("");
  const [roomType, setRoomType] =
    useState<(typeof ROOM_TYPES)[number]["value"]>("greenhouse");
  const [roomTypeChosen, setRoomTypeChosen] = useState(false);
  const [roomTrackingMode, setRoomTrackingMode] =
    useState<(typeof TRACKING_MODES)[number]>("batch");
  const [roomZoneName, setRoomZoneName] = useState("");
  const [roomStage, setRoomStage] = useState("");
  const [roomDescription, setRoomDescription] = useState("");
  const [roomLocation, setRoomLocation] = useState("");
  const [seedlingPlacement, setSeedlingPlacement] = useState<
    "dedicated_room" | "rack_in_veg"
  >("dedicated_room");
  const [seedlingHostRoomId, setSeedlingHostRoomId] = useState("");
  const [roomDimensions, setRoomDimensions] = useState<NonNullable<Room["dimensions"]>>(
    {}
  );
  const [assistantReview, setAssistantReview] = useState<{
    revision: number;
    result: FormAssistantResponse | null;
  }>({ revision: 0, result: null });
  const assistantResult = assistantReview.result;
  const [assistantBusy, setAssistantBusy] = useState(false);
  const [assistantNote, setAssistantNote] = useState("");
  const assistantRevision = useRef(0);
  const assistantPending = useRef(false);
  const roomCreatePending = useRef(false);

  const [equipmentName, setEquipmentName] = useState("");
  const [equipmentType, setEquipmentType] = useState("light");
  const [equipmentActionId, setEquipmentActionId] = useState("");
  const [equipmentAction, setEquipmentAction] = useState<"maintenance" | "calibration">(
    "maintenance"
  );
  const [equipmentActionResult, setEquipmentActionResult] = useState("completed");
  const [equipmentActionDetails, setEquipmentActionDetails] = useState("");
  const [equipmentNextDue, setEquipmentNextDue] = useState("");

  const [cycleName, setCycleName] = useState("");
  const [cycleStage, setCycleStage] = useState("flower");
  const [cycleStatus, setCycleStatus] = useState("active");
  const [estimatedPlantCount, setEstimatedPlantCount] = useState("");
  const [importProvider, setImportProvider] = useState("TrolMaster / Pulse");
  const [importDeviceText, setImportDeviceText] = useState("");
  const [showRoomImport, setShowRoomImport] = useState(false);

  const roomAccess = getFacilityRoomAccess({
    can: ent?.can,
    facilityRole: ent?.facilityRole
  });
  const canEditRooms = roomAccess.canCreateRooms;
  const roomHelpAvailable = useRef(false);
  roomHelpAvailable.current = canEditRooms && !saving;
  const canManageEquipmentCycles = roomAccess.canManageEquipmentCycles;
  const canDeleteRooms = roomAccess.canDeleteRooms;

  const activeRoom = rooms.find((room) => rowId(room) === activeRoomId) || null;
  const roomEquipment = equipment.filter(
    (item) => !activeRoomId || String(item.roomId || "") === activeRoomId
  );
  const roomCycles = cycles.filter(
    (cycle) => !activeRoomId || String(cycle.roomId || "") === activeRoomId
  );
  const activeCycles = roomCycles.filter(isActiveCycle).length;
  const completedCycles = roomCycles.filter(
    (cycle) => normalizedCycleStatus(cycle) === "complete"
  ).length;
  const estimatedPlants = roomCycles.reduce(
    (sum, cycle) => sum + Number(cycle.estimatedPlantCount || 0),
    0
  );
  const roomImportPreview = useMemo(
    () => buildRoomImportPreview(importDeviceText),
    [importDeviceText]
  );

  useEffect(() => {
    const deviceNames = Array.isArray(params.importDevices)
      ? params.importDevices[0]
      : params.importDevices;
    const provider = Array.isArray(params.importProvider)
      ? params.importProvider[0]
      : params.importProvider;
    if (deviceNames) {
      setImportDeviceText(String(deviceNames));
      setShowRoomImport(true);
    }
    if (provider) setImportProvider(String(provider));
  }, [params.importDevices, params.importProvider]);

  const load = useCallback(
    async (opts?: { refresh?: boolean }) => {
      if (!facilityId || !mounted.current || readPending.current) return;
      readPending.current = true;
      if (opts?.refresh) setRefreshing(true);
      else setLoading(true);
      try {
        clearError();
        const [roomResult, equipmentResult, cycleResult] = await Promise.allSettled([
          fetchRooms(facilityId),
          listEquipment(facilityId),
          listBatchCycles(facilityId)
        ]);
        if (!mounted.current) return;
        if (roomResult.status === "rejected") throw roomResult.reason;
        const roomRows = roomResult.value;
        setRooms(roomRows);
        setHasLoaded(true);
        setReadFailed(false);
        setEquipmentKnown(equipmentResult.status === "fulfilled");
        setCyclesKnown(cycleResult.status === "fulfilled");
        if (equipmentResult.status === "fulfilled") setEquipment(equipmentResult.value);
        if (cycleResult.status === "fulfilled") setCycles(cycleResult.value);
        setActiveRoomId((currentActiveRoomId) =>
          currentActiveRoomId &&
          roomRows.some((room) => rowId(room) === currentActiveRoomId)
            ? currentActiveRoomId
            : routeRoomId && roomRows.some((room) => rowId(room) === routeRoomId)
              ? routeRoomId
              : rowId(roomRows[0])
        );
      } catch (e) {
        if (!mounted.current) return;
        setReadFailed(true);
        handleApiError(e);
      } finally {
        readPending.current = false;
        if (mounted.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [facilityId, routeRoomId, clearError, handleApiError]
  );

  useEffect(() => {
    if (!facilityId) {
      router.replace("/home/facility/select");
      return;
    }
    load();
  }, [facilityId, load, router]);

  useEffect(() => {
    if (!routeRoomId || activeRoomId === routeRoomId) return;
    if (rooms.some((room) => rowId(room) === routeRoomId)) {
      setActiveRoomId(routeRoomId);
    }
  }, [activeRoomId, rooms, routeRoomId]);

  function invalidateRoomHelp() {
    assistantRevision.current += 1;
    setAssistantReview({ revision: assistantRevision.current, result: null });
  }

  function editRoomDraft(change: () => void) {
    if (assistantResult || assistantPending.current) {
      setAssistantNote("Room draft changed. Ask for a new review of the current values.");
    }
    invalidateRoomHelp();
    change();
  }

  function clearRoomDimensions() {
    if (
      !mounted.current ||
      !roomHelpAvailable.current ||
      readPending.current ||
      roomCreatePending.current ||
      assistantReview.revision !== assistantRevision.current
    )
      return;
    editRoomDraft(() => setRoomDimensions({}));
    setAssistantNote(
      "Reviewed room dimensions cleared. You can request new measurements."
    );
  }

  async function addRoom() {
    if (
      saving ||
      readPending.current ||
      roomCreatePending.current ||
      assistantReview.revision !== assistantRevision.current
    )
      return;
    if (!facilityId || !canEditRooms || !roomName.trim()) return;
    const draftRevision = assistantRevision.current;
    roomCreatePending.current = true;
    setSaving(true);
    setFeedback("");
    clearError();
    try {
      await createRoom(facilityId, {
        name: roomName.trim(),
        roomType: roomType.trim() || undefined,
        trackingMode: roomTrackingMode,
        zoneName: roomZoneName.trim() || undefined,
        stage: roomStage.trim() || undefined,
        dimensions: Object.keys(roomDimensions).length ? roomDimensions : undefined,
        location: roomLocation.trim() ? { city: roomLocation.trim() } : undefined,
        roomProfile:
          roomDescription.trim() || roomType === "seedling"
            ? {
                ...(roomDescription.trim()
                  ? { setupDescription: roomDescription.trim() }
                  : {}),
                ...(roomType === "seedling"
                  ? {
                      seedlingPlacement,
                      hostVegRoomId:
                        seedlingPlacement === "rack_in_veg"
                          ? seedlingHostRoomId || undefined
                          : undefined
                    }
                  : {})
              }
            : undefined
      });
      if (!mounted.current) return;
      const newerDraft = assistantRevision.current !== draftRevision;
      invalidateRoomHelp();
      if (!newerDraft) {
        setRoomName("");
        setRoomZoneName("");
        setRoomStage("");
        setRoomDescription("");
        setRoomLocation("");
        setSeedlingPlacement("dedicated_room");
        setSeedlingHostRoomId("");
        setRoomDimensions({});
        setAssistantNote("");
      }
      setFeedback(
        newerDraft ? "Room created. Your newer draft was kept." : "Room created."
      );
      await load({ refresh: true });
    } catch (e) {
      if (mounted.current) handleApiError(e);
    } finally {
      roomCreatePending.current = false;
      if (mounted.current) setSaving(false);
    }
  }

  async function moveRoom(roomIndex: number, direction: -1 | 1) {
    if (!facilityId || !canEditRooms || saving) return;
    const targetIndex = roomIndex + direction;
    if (targetIndex < 0 || targetIndex >= rooms.length) return;
    const previousRooms = rooms;
    const nextRooms = [...rooms];
    const [movedRoom] = nextRooms.splice(roomIndex, 1);
    nextRooms.splice(targetIndex, 0, movedRoom);
    setRooms(nextRooms);
    setSaving(true);
    setFeedback("");
    clearError();
    try {
      const savedRooms = await reorderRooms(facilityId, nextRooms.map(rowId));
      setRooms(savedRooms);
      setFeedback(`Moved ${movedRoom.name || "room"}. Room order saved.`);
    } catch (e) {
      setRooms(previousRooms);
      handleApiError(e);
    } finally {
      setSaving(false);
    }
  }

  async function getRoomFormHelp() {
    if (
      !mounted.current ||
      !roomHelpAvailable.current ||
      readPending.current ||
      assistantPending.current ||
      roomCreatePending.current ||
      assistantReview.revision !== assistantRevision.current
    )
      return;
    if (!facilityId || !roomDescription.trim()) return;
    invalidateRoomHelp();
    const revision = assistantRevision.current;
    assistantPending.current = true;
    setAssistantBusy(true);
    setAssistantNote("");
    clearError();
    try {
      const result = await askFormAssistant({
        formType: "facility_room",
        facilityId,
        description: roomDescription.trim(),
        existingValues: {
          name: roomName,
          stage: roomStage,
          zoneName: roomZoneName,
          location: roomLocation,
          ...(roomTypeChosen ? { roomType } : {}),
          ...Object.fromEntries(
            Object.entries(roomDimensions).map(([field, value]) => [
              `dimensions.${field}`,
              value
            ])
          )
        }
      });
      if (
        mounted.current &&
        roomHelpAvailable.current &&
        assistantRevision.current === revision
      ) {
        setAssistantReview({ revision, result });
      }
    } catch (e) {
      if (
        mounted.current &&
        roomHelpAvailable.current &&
        assistantRevision.current === revision
      )
        handleApiError(e);
    } finally {
      assistantPending.current = false;
      if (mounted.current) setAssistantBusy(false);
    }
  }

  function applyRoomSuggestions() {
    if (
      !mounted.current ||
      !roomHelpAvailable.current ||
      readPending.current ||
      assistantPending.current ||
      roomCreatePending.current ||
      !assistantResult ||
      assistantReview.revision !== assistantRevision.current
    )
      return;
    const suggestions = assistantResult.suggestions;
    const applied: string[] = [];
    const suggestedTypeValue = suggestions.find(
      (suggestion) => suggestion.field === "roomType"
    )?.value;
    const suggestedType = ROOM_TYPES.find((type) => type.value === suggestedTypeValue);
    if (!roomTypeChosen && suggestedType) {
      setRoomType(suggestedType.value);
      setRoomTypeChosen(true);
      applied.push(`type ${suggestedType.label}`);
    }
    const suggestedStageValue = suggestions.find(
      (suggestion) => suggestion.field === "stage"
    )?.value;
    const suggestedStage = CYCLE_STAGES.find(
      (stage) => stage !== "complete" && stage === suggestedStageValue
    );
    if (!roomStage && suggestedStage) {
      setRoomStage(suggestedStage);
      applied.push(`stage ${suggestedStage}`);
    }
    const environment = suggestions.find(
      (suggestion) => suggestion.field === "environmentType"
    )?.value;
    if (
      !roomDescription.includes("Environment:") &&
      typeof environment === "string" &&
      environment.trim()
    ) {
      // Environment is retained in the setup description until its dedicated field ships.
      setRoomDescription(`${roomDescription}\nEnvironment: ${environment.trim()}`.trim());
      applied.push(`environment ${environment.trim()}`);
    }

    const proposedUnit = suggestions.find(
      (suggestion) =>
        suggestion.field === "dimensions.unit" &&
        typeof suggestion.value === "string" &&
        suggestion.value.trim()
    )?.value;
    const unit = typeof proposedUnit === "string" ? proposedUnit.trim() : undefined;
    const unitConflict = Boolean(
      roomDimensions.unit &&
      unit &&
      roomDimensions.unit.toLowerCase() !== unit.toLowerCase()
    );
    const nextDimensions = { ...roomDimensions };
    if (!unitConflict) {
      if (!nextDimensions.unit && unit) {
        nextDimensions.unit = unit;
        applied.push(`dimension unit ${unit}`);
      }
      if (nextDimensions.unit) {
        for (const field of ROOM_DIMENSION_FIELDS) {
          if (nextDimensions[field] !== undefined) continue;
          const value = suggestions.find(
            (suggestion) => suggestion.field === `dimensions.${field}`
          )?.value;
          if (typeof value !== "number" || !Number.isFinite(value) || value <= 0)
            continue;
          nextDimensions[field] = value;
          applied.push(`${field} ${value} ${nextDimensions.unit}`);
        }
      }
    }
    setRoomDimensions(nextDimensions);
    invalidateRoomHelp();
    const feedback = applied.length
      ? `Applied to the room draft: ${applied.join(", ")}. Review before creating.`
      : "No new supported suggestions were applied. Your current draft was kept.";
    setAssistantNote(
      unitConflict
        ? `${feedback} Clear the reviewed dimensions before changing units.`
        : feedback
    );
  }

  async function createImportedRooms() {
    if (saving || readPending.current) return;
    if (!facilityId || !canEditRooms || !roomImportPreview.length) return;
    setSaving(true);
    setFeedback("");
    clearError();
    try {
      const existingRoomsByName = new Map(
        rooms.map((room) => [
          String(room.name || "")
            .trim()
            .toLowerCase(),
          room
        ])
      );
      const existingEquipmentKeys = new Set(
        equipment.map((item) =>
          [
            String(item.roomId || ""),
            String(item.name || "")
              .trim()
              .toLowerCase()
          ].join("::")
        )
      );
      let createdRoomCount = 0;
      let createdDeviceCount = 0;

      for (const room of roomImportPreview) {
        const roomKey = room.name.trim().toLowerCase();
        let savedRoom = existingRoomsByName.get(roomKey);
        if (!savedRoom) {
          const createdRoom = await createRoom(facilityId, {
            name: room.name,
            roomType: room.roomType,
            trackingMode: "batch"
          });
          if (!createdRoom)
            throw new Error(`Unable to create imported room ${room.name}`);
          savedRoom = createdRoom;
          existingRoomsByName.set(roomKey, savedRoom);
          createdRoomCount += 1;
        }

        const savedRoomId = rowId(savedRoom);
        if (savedRoomId && canManageEquipmentCycles) {
          for (const device of room.devices) {
            const deviceName = String(device.name || "").trim();
            const equipmentKey = `${savedRoomId}::${deviceName.toLowerCase()}`;
            if (!deviceName || existingEquipmentKeys.has(equipmentKey)) continue;
            await createEquipment(facilityId, {
              name: deviceName,
              type: "sensor",
              roomId: savedRoomId,
              status: "active",
              provider: importProvider.trim() || undefined,
              metrics: device.metrics,
              integrationMapping: {
                source: "facility_room_import_preview",
                provider: importProvider.trim() || undefined,
                permissionLevel: "read-only",
                normalizedMetrics: device.metrics,
                suggestedAlertRules: suggestedAlertRules(device.metrics, room.roomType),
                suggestedAutomationRules: suggestedAutomationRules(
                  device.metrics,
                  room.name,
                  room.roomType
                ),
                sensorStreams: device.metrics.map((metric) => ({
                  providerMetricKey: metric,
                  normalizedMetric: metric,
                  suggestedRoomName: room.name,
                  suggestedDeviceName: deviceName
                })),
                rawDeviceName: deviceName,
                suggestedRoomName: room.name,
                suggestedRoomType: room.roomType
              }
            });
            existingEquipmentKeys.add(equipmentKey);
            createdDeviceCount += 1;
          }
        }
      }
      setFeedback(
        createdRoomCount || createdDeviceCount
          ? `Created ${createdRoomCount} room${createdRoomCount === 1 ? "" : "s"} and ${createdDeviceCount} device${createdDeviceCount === 1 ? "" : "s"} from ${importProvider}.`
          : "All imported rooms and devices already exist."
      );
      await load({ refresh: true });
    } catch (e) {
      handleApiError(e);
    } finally {
      setSaving(false);
    }
  }

  async function saveTrackingMode(mode: "batch" | "individual") {
    if (saving || readPending.current) return;
    if (!facilityId || !activeRoomId || !canEditRooms) return;
    setSaving(true);
    setFeedback("");
    clearError();
    try {
      await updateRoom(facilityId, activeRoomId, { trackingMode: mode });
      setFeedback("Tracking mode updated.");
      await load({ refresh: true });
    } catch (e) {
      handleApiError(e);
    } finally {
      setSaving(false);
    }
  }

  async function removeRoom() {
    if (saving || readPending.current) return;
    if (!facilityId || !activeRoomId || !canDeleteRooms) return;
    setSaving(true);
    setFeedback("");
    clearError();
    try {
      await deleteRoom(facilityId, activeRoomId);
      setFeedback("Room deleted.");
      setActiveRoomId("");
      await load({ refresh: true });
    } catch (e) {
      handleApiError(e);
    } finally {
      setSaving(false);
    }
  }

  async function addEquipment() {
    if (saving || readPending.current) return;
    if (
      !facilityId ||
      !activeRoomId ||
      !canManageEquipmentCycles ||
      !equipmentName.trim()
    )
      return;
    setSaving(true);
    setFeedback("");
    clearError();
    try {
      await createEquipment(facilityId, {
        name: equipmentName.trim(),
        type: equipmentType.trim() || undefined,
        roomId: activeRoomId,
        status: "active"
      });
      setEquipmentName("");
      setFeedback("Equipment added.");
      await load({ refresh: true });
    } catch (e) {
      handleApiError(e);
    } finally {
      setSaving(false);
    }
  }

  async function saveEquipmentAction() {
    if (saving || readPending.current || !canManageEquipmentCycles) return;
    if (!facilityId || !equipmentActionId || !equipmentActionDetails.trim()) return;
    setSaving(true);
    setFeedback("");
    clearError();
    try {
      const payload = {
        details: equipmentActionDetails.trim(),
        result: equipmentActionResult,
        nextDueAt: equipmentNextDue ? `${equipmentNextDue}T12:00:00.000Z` : undefined
      };
      if (equipmentAction === "maintenance") {
        await recordEquipmentMaintenance(facilityId, equipmentActionId, payload);
      } else {
        await recordEquipmentCalibration(facilityId, equipmentActionId, payload);
      }
      setEquipmentActionId("");
      setEquipmentActionDetails("");
      setEquipmentNextDue("");
      setEquipmentActionResult("completed");
      setFeedback(
        `${equipmentAction === "maintenance" ? "Maintenance" : "Calibration"} history recorded.`
      );
      await load({ refresh: true });
    } catch (e) {
      handleApiError(e);
    } finally {
      setSaving(false);
    }
  }

  async function removeEquipment(item: EquipmentItem) {
    if (saving || readPending.current) return;
    const id = rowId(item);
    if (!facilityId || !id || !canManageEquipmentCycles) return;
    setSaving(true);
    setFeedback("");
    clearError();
    try {
      await archiveEquipment(facilityId, id, item.version);
      setFeedback("Equipment archived; its service history remains in the audit record.");
      await load({ refresh: true });
    } catch (e) {
      handleApiError(e);
    } finally {
      setSaving(false);
    }
  }

  async function addCycle() {
    if (saving || readPending.current) return;
    if (!facilityId || !activeRoomId || !canManageEquipmentCycles || !cycleName.trim())
      return;
    setSaving(true);
    setFeedback("");
    clearError();
    try {
      await createBatchCycle(facilityId, {
        name: cycleName.trim(),
        roomId: activeRoomId,
        stage: cycleStage.trim() || undefined,
        status: cycleStatus.trim() || "active",
        estimatedPlantCount: estimatedPlantCount
          ? Number(estimatedPlantCount)
          : undefined,
        startedAt: today()
      });
      setCycleName("");
      setEstimatedPlantCount("");
      setFeedback("Batch cycle created.");
      await load({ refresh: true });
    } catch (e) {
      handleApiError(e);
    } finally {
      setSaving(false);
    }
  }

  async function removeCycle(id: string) {
    if (saving || readPending.current) return;
    if (!facilityId || !id || !canManageEquipmentCycles) return;
    setSaving(true);
    setFeedback("");
    clearError();
    try {
      await deleteBatchCycle(facilityId, id);
      setFeedback("Batch cycle deleted.");
      await load({ refresh: true });
    } catch (e) {
      handleApiError(e);
    } finally {
      setSaving(false);
    }
  }

  return (
    <ScreenBoundary
      title="Facility rooms and workspaces"
      showBack
      backFallbackHref={routeRoomId ? "/home/facility/rooms" : "/home/facility/dashboard"}
    >
      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              if (!writeBusy && !assistantBusy) void load({ refresh: true });
            }}
            tintColor={palette.accent}
            colors={[palette.accent]}
            progressBackgroundColor={palette.surface}
          />
        }
      >
        {error ? <InlineError error={error} /> : null}
        {feedback ? (
          <Text accessibilityRole="alert" style={styles.feedback}>
            {feedback}
          </Text>
        ) : null}

        <View style={styles.headerRow}>
          <View>
            <Text accessibilityRole="header" aria-level={1} style={styles.h1}>
              Facility Rooms &amp; Workspaces
            </Text>
            <Text style={styles.muted}>
              {hasLoaded ? rooms.length : "—"} rooms |{" "}
              {equipmentKnown ? equipment.length : "—"} equipment |{" "}
              {cyclesKnown ? cycles.length : "—"} cycles
            </Text>
          </View>
          {loading ? (
            <ActivityIndicator
              accessibilityLabel="Loading facility rooms and equipment"
              color={palette.accent}
            />
          ) : null}
        </View>

        {loading || refreshing || readFailed ? (
          <Text accessibilityRole="alert" style={styles.muted}>
            {hasLoaded
              ? readFailed && !refreshing
                ? "Previously loaded room records — refresh failed. These are not current verified records."
                : "Refreshing previously loaded room records."
              : readFailed && !loading && !refreshing
                ? "Room records unavailable. Retry to load saved records."
                : "Loading room records. Counts are not yet known."}
          </Text>
        ) : null}
        {hasLoaded && (!equipmentKnown || !cyclesKnown) ? (
          <Text accessibilityRole="alert" style={styles.muted}>
            Some related records are unavailable. Counts remain unknown; any retained
            entries are previously loaded. Retry to verify before making changes.
          </Text>
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            readFailed || (hasLoaded && (!equipmentKnown || !cyclesKnown))
              ? "Retry facility room records"
              : "Refresh facility room records"
          }
          disabled={loading || refreshing || writeBusy || assistantBusy}
          accessibilityState={{
            disabled: loading || refreshing || writeBusy || assistantBusy
          }}
          onPress={() => {
            if (!writeBusy && !assistantBusy) void load({ refresh: true });
          }}
          style={styles.pill}
        >
          <Text style={styles.pillText}>
            {loading || refreshing
              ? "Loading records..."
              : readFailed || !equipmentKnown || !cyclesKnown
                ? "Retry records"
                : "Refresh records"}
          </Text>
        </Pressable>

        <FacilityContextualTools
          title="Facility environment tools"
          tools={["ask-ai", "environment", "diagnose", "reports"]}
          source="facility-rooms"
          facilityId={facilityId ?? undefined}
          prompt="Review facility rooms, equipment, and environment readings for risks and next actions."
        />

        <View style={styles.card}>
          <Text accessibilityRole="header" aria-level={2} style={styles.cardTitle}>
            Arrange room workspaces
          </Text>
          <Text style={styles.muted}>
            Put rooms in the order your team uses them. The saved order is shared across
            GrowPathAI modes. Open a room to review its grow records; use Room Workspace
            below for tracking, equipment, and batch cycles.
          </Text>
          {rooms.length ? (
            rooms.map((room, roomIndex) => {
              const id = rowId(room);
              const linkedEquipment = equipment.filter(
                (item) => String(item.roomId ?? "") === id
              ).length;
              const linkedCycles = cycles.filter(
                (item) => String(item.roomId ?? "") === id
              );
              return (
                <View key={id || room.name} style={styles.row}>
                  <Pressable
                    onPress={() => {
                      setActiveRoomId(id);
                      router.push({
                        pathname: "/home/facility/grows",
                        params: { roomId: id, roomName: room.name || "Room" }
                      });
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`Open grows for ${room.name || "room"}`}
                    style={styles.roomWorkspace}
                  >
                    <Text
                      accessibilityRole="header"
                      aria-level={3}
                      style={styles.rowTitle}
                    >
                      {room.name || "Room"}
                    </Text>
                    <Text style={styles.rowMeta}>
                      {[
                        room.roomType || "room",
                        room.stage || "no active stage",
                        cyclesKnown
                          ? `${linkedCycles.length} grows`
                          : "Grows unavailable",
                        equipmentKnown
                          ? `${linkedEquipment} connected devices`
                          : "Devices unavailable"
                      ].join(" | ")}
                    </Text>
                    <Text style={styles.openWorkspace}>Open grows {">"}</Text>
                  </Pressable>
                  {canEditRooms && rooms.length > 1 ? (
                    <View style={styles.orderControls}>
                      <Pressable
                        onPress={() => moveRoom(roomIndex, -1)}
                        disabled={saving || roomIndex === 0}
                        accessibilityRole="button"
                        accessibilityLabel={`Move ${room.name || "room"} up`}
                        accessibilityState={{
                          disabled: saving || roomIndex === 0
                        }}
                        style={[
                          styles.orderButton,
                          (saving || roomIndex === 0) && styles.disabled
                        ]}
                      >
                        <Text style={styles.orderButtonText}>Move up</Text>
                      </Pressable>
                      <Pressable
                        onPress={() => moveRoom(roomIndex, 1)}
                        disabled={saving || roomIndex === rooms.length - 1}
                        accessibilityRole="button"
                        accessibilityLabel={`Move ${room.name || "room"} down`}
                        accessibilityState={{
                          disabled: saving || roomIndex === rooms.length - 1
                        }}
                        style={[
                          styles.orderButton,
                          (saving || roomIndex === rooms.length - 1) && styles.disabled
                        ]}
                      >
                        <Text style={styles.orderButtonText}>Move down</Text>
                      </Pressable>
                    </View>
                  ) : null}
                </View>
              );
            })
          ) : hasLoaded ? (
            <Text style={styles.muted}>
              No rooms were returned for this facility. Refresh or verify the selected
              facility and integration mapping.
            </Text>
          ) : null}
        </View>

        {canEditRooms && !showRoomImport ? (
          <View style={styles.card}>
            <Text accessibilityRole="header" aria-level={2} style={styles.cardTitle}>
              Connect or import room data
            </Text>
            <Text style={styles.muted}>
              Connect Pulse, request TrolMaster access, or import controller history from
              CSV/PDF in Integrations. Discovered rooms return here for review and
              mapping.
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Open facility integrations for room data"
              onPress={() => router.push("/home/facility/integrations")}
              style={styles.primaryBtn}
            >
              <Text style={styles.primaryText}>Open connections and history import</Text>
            </Pressable>
          </View>
        ) : null}

        {canEditRooms && showRoomImport ? (
          <View style={styles.card}>
            <Text accessibilityRole="header" aria-level={2} style={styles.cardTitle}>
              Import controller rooms
            </Text>
            <Text style={styles.muted}>
              These device names were discovered by an integration. Review GrowPathAI’s
              proposed room mapping before creating anything.
            </Text>
            <TextInput
              value={importProvider}
              onChangeText={setImportProvider}
              style={styles.input}
              accessibilityLabel="Facility import provider"
              placeholder="Provider, e.g. TrolMaster, Pulse, Growlink"
              placeholderTextColor={palette.textMuted}
            />
            <TextInput
              value={importDeviceText}
              onChangeText={setImportDeviceText}
              style={[styles.input, styles.textArea]}
              accessibilityLabel="Facility import device list"
              multiline
              placeholder={"Flower Room 1 Temp/RH\nFlower Room 1 CO2\nVeg Room Temp/RH"}
              placeholderTextColor={palette.textMuted}
            />
            {roomImportPreview.length ? (
              <View style={styles.importPreviewList}>
                {roomImportPreview.map((room) => (
                  <View key={room.name} style={styles.importPreviewRow}>
                    <Text style={styles.rowTitle}>{room.name}</Text>
                    <Text style={styles.rowMeta}>
                      {room.roomType} | {room.devices.length} device
                      {room.devices.length === 1 ? "" : "s"}
                    </Text>
                    {room.metrics.length ? (
                      <Text style={styles.rowMeta}>
                        Metrics: {room.metrics.join(", ")}
                      </Text>
                    ) : (
                      <Text style={styles.rowMeta}>Metrics need manual mapping</Text>
                    )}
                  </View>
                ))}
              </View>
            ) : null}
            <Pressable
              onPress={createImportedRooms}
              disabled={saving || !canEditRooms || !roomImportPreview.length}
              accessibilityRole="button"
              accessibilityLabel="Create imported facility rooms"
              accessibilityState={{
                disabled: saving || !canEditRooms || !roomImportPreview.length
              }}
              style={[
                styles.primaryBtn,
                (saving || !canEditRooms || !roomImportPreview.length) && styles.disabled
              ]}
            >
              <Text style={styles.primaryText}>
                {writeBusy ? "Creating..." : "Create previewed rooms"}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close controller room import"
              onPress={() => setShowRoomImport(false)}
              style={styles.pill}
            >
              <Text style={styles.pillText}>Close import</Text>
            </Pressable>
          </View>
        ) : null}

        <View style={styles.card}>
          <Text accessibilityRole="header" aria-level={2} style={styles.cardTitle}>
            New Room
          </Text>
          {!canEditRooms ? (
            <Text style={styles.muted}>{roomAccess.hiddenRoomReason}</Text>
          ) : (
            <View style={styles.form}>
              <Text accessibilityRole="header" aria-level={3} style={styles.sectionTitle}>
                Ask AI to help describe this space
              </Text>
              <Text style={styles.muted}>
                Tell us what you know, such as “4 × 8 indoor tent,” “outdoor raised flower
                bed,” “greenhouse,” or “tissue-culture room.” AI asks for missing facts
                and labels calculations or assumptions before anything is applied.
              </Text>
              <TextInput
                value={roomDescription}
                onChangeText={(value) => editRoomDraft(() => setRoomDescription(value))}
                style={[styles.input, styles.textArea]}
                accessibilityLabel="Describe new room for AI assistance"
                multiline
                placeholder="Describe the space, dimensions, crop purpose, known temperature/RH, equipment, and location if outdoor."
                placeholderTextColor={palette.textMuted}
              />
              <Pressable
                onPress={getRoomFormHelp}
                disabled={saving || assistantBusy || !roomDescription.trim()}
                accessibilityRole="button"
                accessibilityLabel="Ask AI to help fill out new room"
                accessibilityState={{
                  disabled: saving || assistantBusy || !roomDescription.trim()
                }}
                style={[
                  styles.primaryBtn,
                  (saving || assistantBusy || !roomDescription.trim()) && styles.disabled
                ]}
              >
                <Text style={styles.primaryText}>
                  {assistantBusy ? "Reviewing..." : "Ask AI to help fill this out"}
                </Text>
              </Pressable>
              {assistantResult ? (
                <View style={styles.importPreviewList}>
                  {assistantResult.questions.length ? (
                    <View>
                      <Text
                        accessibilityRole="header"
                        aria-level={3}
                        style={styles.sectionTitle}
                      >
                        Questions before we infer more
                      </Text>
                      {assistantResult.questions.map((question) => (
                        <Text key={question} style={styles.rowMeta}>
                          • {question}
                        </Text>
                      ))}
                    </View>
                  ) : null}
                  {assistantResult.suggestions.length ? (
                    <View>
                      <Text
                        accessibilityRole="header"
                        aria-level={3}
                        style={styles.sectionTitle}
                      >
                        Reviewable suggestions
                      </Text>
                      {assistantResult.suggestions.map((suggestion) => (
                        <Text key={suggestion.field} style={styles.rowMeta}>
                          {suggestion.field}: {String(suggestion.value)} ·{" "}
                          {suggestion.source}
                          {suggestion.source === "inferred" ? " · review required" : ""}
                        </Text>
                      ))}
                      <Pressable
                        onPress={applyRoomSuggestions}
                        disabled={saving || assistantBusy}
                        accessibilityRole="button"
                        accessibilityLabel="Apply reviewed AI room suggestions"
                        accessibilityState={{ disabled: saving || assistantBusy }}
                        style={[
                          styles.pill,
                          (saving || assistantBusy) && styles.disabled
                        ]}
                      >
                        <Text style={styles.pillText}>Apply reviewed suggestions</Text>
                      </Pressable>
                    </View>
                  ) : null}
                </View>
              ) : null}
              {assistantNote ? (
                <Text accessibilityLiveRegion="polite" style={styles.rowMeta}>
                  {assistantNote}
                </Text>
              ) : null}
              {Object.keys(roomDimensions).length ? (
                <View style={styles.aiPanel}>
                  <Text
                    accessibilityRole="header"
                    aria-level={3}
                    style={styles.sectionTitle}
                  >
                    Reviewed room dimensions
                  </Text>
                  {ROOM_DIMENSION_FIELDS.map((field) =>
                    roomDimensions[field] !== undefined ? (
                      <Text key={field} style={styles.rowMeta}>
                        {field[0].toUpperCase() + field.slice(1)}: {roomDimensions[field]}
                      </Text>
                    ) : null
                  )}
                  {roomDimensions.unit ? (
                    <Text style={styles.rowMeta}>Unit: {roomDimensions.unit}</Text>
                  ) : null}
                  <Pressable
                    onPress={clearRoomDimensions}
                    disabled={saving}
                    accessibilityRole="button"
                    accessibilityLabel="Clear reviewed room dimensions"
                    accessibilityState={{ disabled: saving }}
                    style={[styles.pill, saving && styles.disabled]}
                  >
                    <Text style={styles.pillText}>Clear dimensions</Text>
                  </Pressable>
                </View>
              ) : null}
              <TextInput
                value={roomName}
                onChangeText={(value) => editRoomDraft(() => setRoomName(value))}
                style={styles.input}
                accessibilityLabel="New room name"
                placeholder="Room name"
                placeholderTextColor={palette.textMuted}
              />
              <TextInput
                value={roomZoneName}
                onChangeText={(value) => editRoomDraft(() => setRoomZoneName(value))}
                style={styles.input}
                accessibilityLabel="New room zone or area"
                placeholder="Zone or area, optional"
                placeholderTextColor={palette.textMuted}
              />
              {(roomType === "outdoor bed" || roomType === "greenhouse") && (
                <TextInput
                  value={roomLocation}
                  onChangeText={(value) => editRoomDraft(() => setRoomLocation(value))}
                  style={styles.input}
                  accessibilityLabel="New room city or region"
                  placeholder="City, region, or postal code for weather context"
                  placeholderTextColor={palette.textMuted}
                />
              )}
              <View style={styles.pillRow}>
                {ROOM_TYPES.map((type) => (
                  <Pressable
                    key={type.value}
                    onPress={() =>
                      editRoomDraft(() => {
                        setRoomType(type.value);
                        setRoomTypeChosen(true);
                      })
                    }
                    accessibilityRole="radio"
                    accessibilityLabel={`Set new room type to ${type.label}`}
                    accessibilityState={{ checked: roomType === type.value }}
                    style={[styles.pill, roomType === type.value && styles.pillSelected]}
                  >
                    <Text
                      style={[
                        styles.pillText,
                        roomType === type.value && styles.pillTextSelected
                      ]}
                    >
                      {type.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
              {roomType === "seedling" ? (
                <View style={styles.aiPanel}>
                  <Text
                    accessibilityRole="header"
                    aria-level={3}
                    style={styles.sectionTitle}
                  >
                    Seedling placement
                  </Text>
                  <Text style={styles.rowMeta}>
                    Use a dedicated seedling room, or track a seedling rack/zone inside a
                    veg room. This is a layout choice; GrowPath does not force either one.
                  </Text>
                  <View style={styles.pillRow}>
                    {[
                      ["dedicated_room", "Dedicated seedling room"],
                      ["rack_in_veg", "Rack / zone in veg room"]
                    ].map(([value, label]) => (
                      <Pressable
                        key={value}
                        accessibilityRole="radio"
                        accessibilityLabel={`Set seedling placement to ${label}`}
                        accessibilityState={{ checked: seedlingPlacement === value }}
                        onPress={() =>
                          editRoomDraft(() =>
                            setSeedlingPlacement(value as typeof seedlingPlacement)
                          )
                        }
                        style={[
                          styles.pill,
                          seedlingPlacement === value && styles.pillSelected
                        ]}
                      >
                        <Text
                          style={[
                            styles.pillText,
                            seedlingPlacement === value && styles.pillTextSelected
                          ]}
                        >
                          {label}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                  {seedlingPlacement === "rack_in_veg" ? (
                    <View style={styles.pillRow}>
                      {rooms
                        .filter((room) =>
                          /veg|vegetative/i.test(String(room.roomType || ""))
                        )
                        .map((room) => (
                          <Pressable
                            key={rowId(room)}
                            accessibilityRole="radio"
                            accessibilityLabel={`Use ${room.name} as seedling host room`}
                            accessibilityState={{
                              checked: seedlingHostRoomId === rowId(room)
                            }}
                            onPress={() =>
                              editRoomDraft(() => setSeedlingHostRoomId(rowId(room)))
                            }
                            style={[
                              styles.pill,
                              seedlingHostRoomId === rowId(room) && styles.pillSelected
                            ]}
                          >
                            <Text
                              style={[
                                styles.pillText,
                                seedlingHostRoomId === rowId(room) &&
                                  styles.pillTextSelected
                              ]}
                            >
                              {room.name}
                            </Text>
                          </Pressable>
                        ))}
                    </View>
                  ) : null}
                </View>
              ) : null}
              <View style={styles.pillRow}>
                {CYCLE_STAGES.filter((stage) => stage !== "complete").map((stage) => (
                  <Pressable
                    key={stage}
                    onPress={() =>
                      editRoomDraft(() =>
                        setRoomStage((current) => (current === stage ? "" : stage))
                      )
                    }
                    accessibilityRole="checkbox"
                    accessibilityLabel={`Set new room stage to ${stage}`}
                    accessibilityState={{ checked: roomStage === stage }}
                    style={[styles.pill, roomStage === stage && styles.pillSelected]}
                  >
                    <Text
                      style={[
                        styles.pillText,
                        roomStage === stage && styles.pillTextSelected
                      ]}
                    >
                      {stage}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <View style={styles.pillRow}>
                {TRACKING_MODES.map((mode) => (
                  <Pressable
                    key={mode}
                    onPress={() => editRoomDraft(() => setRoomTrackingMode(mode))}
                    accessibilityRole="radio"
                    accessibilityLabel={`Set new room tracking mode to ${mode}`}
                    accessibilityState={{ checked: roomTrackingMode === mode }}
                    style={[
                      styles.pill,
                      roomTrackingMode === mode && styles.pillSelected
                    ]}
                  >
                    <Text
                      style={[
                        styles.pillText,
                        roomTrackingMode === mode && styles.pillTextSelected
                      ]}
                    >
                      {mode}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <Pressable
                onPress={addRoom}
                disabled={saving || !roomName.trim()}
                accessibilityRole="button"
                accessibilityLabel="Create Room"
                accessibilityState={{ disabled: saving || !roomName.trim() }}
                style={[
                  styles.primaryBtn,
                  (saving || !roomName.trim()) && styles.disabled
                ]}
              >
                <Text style={styles.primaryText}>
                  {writeBusy ? "Saving..." : "Create Room"}
                </Text>
              </Pressable>
            </View>
          )}
        </View>

        <View style={styles.card}>
          <Text accessibilityRole="header" aria-level={2} style={styles.cardTitle}>
            Room Workspace
          </Text>
          {rooms.length ? (
            <View style={styles.pillRow}>
              {rooms.map((room) => {
                const id = rowId(room);
                const selected = id === activeRoomId;
                return (
                  <Pressable
                    key={id || room.name}
                    onPress={() => setActiveRoomId(id)}
                    accessibilityRole="button"
                    accessibilityLabel={`Select room ${room.name || "Room"}`}
                    accessibilityState={{ selected }}
                    style={[styles.pill, selected && styles.pillSelected]}
                  >
                    <Text style={[styles.pillText, selected && styles.pillTextSelected]}>
                      {room.name || "Room"}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ) : hasLoaded ? (
            <Text style={styles.muted}>No rooms yet.</Text>
          ) : null}

          {activeRoom ? (
            <View style={styles.detailBlock}>
              <Text accessibilityRole="header" aria-level={3} style={styles.detailTitle}>
                {activeRoom.name}
              </Text>
              <Text style={styles.muted}>
                Type: {activeRoom.roomType || "n/a"} | Tracking:{" "}
                {activeRoom.trackingMode || "batch"}
                {activeRoom.zoneName ? ` | Zone: ${activeRoom.zoneName}` : ""}
                {activeRoom.stage ? ` | Stage: ${activeRoom.stage}` : ""}
              </Text>
              <View style={styles.pillRow}>
                {TRACKING_MODES.map((mode) => (
                  <Pressable
                    key={mode}
                    onPress={() => saveTrackingMode(mode)}
                    disabled={!canEditRooms || saving}
                    accessibilityRole="radio"
                    accessibilityLabel={`Set room tracking mode to ${mode}`}
                    accessibilityState={{
                      checked: (activeRoom.trackingMode || "batch") === mode,
                      disabled: !canEditRooms || saving
                    }}
                    style={[
                      styles.pill,
                      (activeRoom.trackingMode || "batch") === mode && styles.pillSelected
                    ]}
                  >
                    <Text
                      style={[
                        styles.pillText,
                        (activeRoom.trackingMode || "batch") === mode &&
                          styles.pillTextSelected
                      ]}
                    >
                      {mode}
                    </Text>
                  </Pressable>
                ))}
              </View>
              {canDeleteRooms ? (
                <Pressable
                  onPress={removeRoom}
                  disabled={saving}
                  accessibilityRole="button"
                  accessibilityLabel="Delete Room"
                  accessibilityState={{ disabled: saving }}
                  style={[styles.dangerBtn, saving && styles.disabled]}
                >
                  <Text style={styles.dangerText}>Delete Room</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}
        </View>

        {activeRoom ? (
          <>
            <View style={styles.card}>
              <Text accessibilityRole="header" aria-level={3} style={styles.cardTitle}>
                Equipment
              </Text>
              {canManageEquipmentCycles ? (
                <View style={styles.form}>
                  <TextInput
                    value={equipmentName}
                    onChangeText={setEquipmentName}
                    style={styles.input}
                    accessibilityLabel="Equipment name"
                    placeholder="Equipment name"
                    placeholderTextColor={palette.textMuted}
                  />
                  <TextInput
                    value={equipmentType}
                    onChangeText={setEquipmentType}
                    style={styles.input}
                    accessibilityLabel="Equipment type"
                    placeholder="Equipment type"
                    placeholderTextColor={palette.textMuted}
                  />
                  <Pressable
                    onPress={addEquipment}
                    disabled={saving || !equipmentName.trim()}
                    accessibilityRole="button"
                    accessibilityLabel="Add Equipment"
                    accessibilityState={{
                      disabled: saving || !equipmentName.trim()
                    }}
                    style={[
                      styles.primaryBtn,
                      (saving || !equipmentName.trim()) && styles.disabled
                    ]}
                  >
                    <Text style={styles.primaryText}>Add Equipment</Text>
                  </Pressable>
                </View>
              ) : null}
              {!equipmentKnown ? (
                <Text style={styles.muted}>Equipment records unavailable.</Text>
              ) : null}
              {roomEquipment.length ? (
                roomEquipment.map((item) => (
                  <View key={rowId(item) || item.name} style={styles.row}>
                    <Text style={styles.rowTitle}>{item.name || "Equipment"}</Text>
                    <Text style={styles.rowMeta}>
                      {[
                        item.type || "type n/a",
                        item.status || "status n/a",
                        item.provider && `provider ${item.provider}`,
                        Array.isArray((item as any).metrics) &&
                          (item as any).metrics.length &&
                          `metrics ${(item as any).metrics.join(", ")}`
                      ]
                        .filter(Boolean)
                        .join(" | ")}
                    </Text>
                    <Text style={styles.rowMeta}>
                      {`Maintenance ${item.nextMaintenanceAt ? `due ${item.nextMaintenanceAt.slice(0, 10)}` : "due date not set"} | Calibration ${item.nextCalibrationAt ? `due ${item.nextCalibrationAt.slice(0, 10)}` : "due date not set"}`}
                    </Text>
                    <Text style={styles.rowMeta}>
                      {`${item.maintenanceLogs?.length || 0} maintenance records | ${item.calibrationLogs?.length || 0} calibration records`}
                    </Text>
                    {canManageEquipmentCycles ? (
                      <View style={styles.pillRow}>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Record maintenance for ${item.name || "equipment"}`}
                          onPress={() => {
                            setEquipmentActionId(rowId(item));
                            setEquipmentAction("maintenance");
                            setEquipmentActionResult("completed");
                          }}
                          style={styles.pill}
                        >
                          <Text style={styles.pillText}>Maintenance</Text>
                        </Pressable>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Record calibration for ${item.name || "equipment"}`}
                          onPress={() => {
                            setEquipmentActionId(rowId(item));
                            setEquipmentAction("calibration");
                            setEquipmentActionResult("unknown");
                          }}
                          style={styles.pill}
                        >
                          <Text style={styles.pillText}>Calibration</Text>
                        </Pressable>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Archive ${item.name || "equipment"}`}
                          onPress={() => removeEquipment(item)}
                          disabled={saving}
                          style={styles.pill}
                        >
                          <Text style={styles.pillText}>Archive</Text>
                        </Pressable>
                      </View>
                    ) : null}
                    {equipmentActionId === rowId(item) ? (
                      <View style={styles.form}>
                        <Text style={styles.muted}>
                          {equipmentAction === "maintenance"
                            ? "Maintenance"
                            : "Calibration"}{" "}
                          record
                        </Text>
                        <TextInput
                          value={equipmentActionDetails}
                          onChangeText={setEquipmentActionDetails}
                          style={styles.input}
                          accessibilityLabel={`${equipmentAction} details`}
                          placeholder="Work performed, result, or follow-up needed"
                          placeholderTextColor={palette.textMuted}
                          multiline
                        />
                        <View style={styles.pillRow}>
                          {(equipmentAction === "maintenance"
                            ? ["completed", "needs_follow_up", "out_of_service"]
                            : ["passed", "adjusted", "failed", "unknown"]
                          ).map((result) => (
                            <Pressable
                              key={result}
                              accessibilityRole="radio"
                              accessibilityLabel={`Set ${equipmentAction} result to ${result.replaceAll("_", " ")}`}
                              accessibilityState={{
                                checked: equipmentActionResult === result
                              }}
                              onPress={() => setEquipmentActionResult(result)}
                              style={[
                                styles.pill,
                                equipmentActionResult === result && styles.pillSelected
                              ]}
                            >
                              <Text
                                style={[
                                  styles.pillText,
                                  equipmentActionResult === result &&
                                    styles.pillTextSelected
                                ]}
                              >
                                {result.replaceAll("_", " ")}
                              </Text>
                            </Pressable>
                          ))}
                        </View>
                        <CalendarDateField
                          accessibilityLabel="Next due date"
                          disabled={saving}
                          label="Next due date (optional)"
                          onChange={setEquipmentNextDue}
                          placeholder="Choose next due date"
                          value={equipmentNextDue}
                        />
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Save ${equipmentAction} record`}
                          onPress={saveEquipmentAction}
                          disabled={saving || !equipmentActionDetails.trim()}
                          style={[
                            styles.primaryBtn,
                            (saving || !equipmentActionDetails.trim()) && styles.disabled
                          ]}
                        >
                          <Text style={styles.primaryText}>Save record</Text>
                        </Pressable>
                        {equipmentActionResult === "needs_follow_up" ||
                        equipmentActionResult === "out_of_service" ||
                        equipmentActionResult === "failed" ? (
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel="Open Facility Tasks for corrective follow-up"
                            onPress={() => router.push("/home/facility/tasks")}
                            style={styles.pill}
                          >
                            <Text style={styles.pillText}>
                              Open Tasks for corrective follow-up
                            </Text>
                          </Pressable>
                        ) : null}
                      </View>
                    ) : null}
                  </View>
                ))
              ) : equipmentKnown ? (
                <Text style={styles.muted}>No equipment linked to this room.</Text>
              ) : null}
            </View>

            <View style={styles.card}>
              <Text accessibilityRole="header" aria-level={3} style={styles.cardTitle}>
                Batch Cycles
              </Text>
              <View style={styles.summaryCard}>
                <View>
                  <Text style={styles.summaryValue}>
                    {cyclesKnown ? activeCycles : "—"}
                  </Text>
                  <Text style={styles.summaryLabel}>active cycles</Text>
                </View>
                <View>
                  <Text style={styles.summaryValue}>
                    {cyclesKnown ? completedCycles : "—"}
                  </Text>
                  <Text style={styles.summaryLabel}>complete cycles</Text>
                </View>
                <View>
                  <Text style={styles.summaryValue}>
                    {cyclesKnown ? estimatedPlants : "—"}
                  </Text>
                  <Text style={styles.summaryLabel}>estimated plants</Text>
                </View>
              </View>
              {canManageEquipmentCycles ? (
                <View style={styles.form}>
                  <TextInput
                    value={cycleName}
                    onChangeText={setCycleName}
                    style={styles.input}
                    accessibilityLabel="Batch cycle name"
                    placeholder="Cycle name"
                    placeholderTextColor={palette.textMuted}
                  />
                  <TextInput
                    value={cycleStage}
                    onChangeText={setCycleStage}
                    style={styles.input}
                    accessibilityLabel="Batch cycle stage"
                    placeholder="Stage"
                    placeholderTextColor={palette.textMuted}
                  />
                  <View style={styles.pillRow}>
                    {CYCLE_STAGES.map((stage) => (
                      <Pressable
                        key={stage}
                        onPress={() => setCycleStage(stage)}
                        accessibilityRole="radio"
                        accessibilityLabel={`Set batch cycle stage to ${stage}`}
                        accessibilityState={{ checked: cycleStage === stage }}
                        style={[styles.pill, cycleStage === stage && styles.pillSelected]}
                      >
                        <Text
                          style={[
                            styles.pillText,
                            cycleStage === stage && styles.pillTextSelected
                          ]}
                        >
                          {stage}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                  <View style={styles.pillRow}>
                    {CYCLE_STATUSES.map((status) => (
                      <Pressable
                        key={status}
                        onPress={() => setCycleStatus(status)}
                        accessibilityRole="radio"
                        accessibilityLabel={`Set batch cycle status to ${status}`}
                        accessibilityState={{ checked: cycleStatus === status }}
                        style={[
                          styles.pill,
                          cycleStatus === status && styles.pillSelected
                        ]}
                      >
                        <Text
                          style={[
                            styles.pillText,
                            cycleStatus === status && styles.pillTextSelected
                          ]}
                        >
                          {status}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                  <TextInput
                    value={estimatedPlantCount}
                    onChangeText={setEstimatedPlantCount}
                    style={styles.input}
                    accessibilityLabel="Batch cycle estimated plant count"
                    placeholder="Estimated plant count"
                    placeholderTextColor={palette.textMuted}
                    keyboardType="numeric"
                  />
                  <Pressable
                    onPress={addCycle}
                    disabled={saving || !cycleName.trim()}
                    accessibilityRole="button"
                    accessibilityLabel="Create Batch Cycle"
                    accessibilityState={{ disabled: saving || !cycleName.trim() }}
                    style={[
                      styles.primaryBtn,
                      (saving || !cycleName.trim()) && styles.disabled
                    ]}
                  >
                    <Text style={styles.primaryText}>Create Batch Cycle</Text>
                  </Pressable>
                </View>
              ) : null}
              {!cyclesKnown ? (
                <Text style={styles.muted}>Batch cycle records unavailable.</Text>
              ) : null}
              {roomCycles.length ? (
                roomCycles.map((cycle) => {
                  const id = rowId(cycle);
                  return (
                    <View key={id || cycle.name} style={styles.row}>
                      <Text style={styles.rowTitle}>{cycle.name || "Batch cycle"}</Text>
                      <Text style={styles.rowMeta}>
                        {cycle.stage || "stage n/a"} | {cycle.status || "status n/a"} |{" "}
                        {cycle.estimatedPlantCount ?? 0} plants
                      </Text>
                      <View style={styles.statusLine}>
                        <Text
                          style={[
                            styles.statusPill,
                            isActiveCycle(cycle)
                              ? styles.statusActive
                              : styles.statusComplete
                          ]}
                        >
                          {isActiveCycle(cycle)
                            ? "counts as active inventory"
                            : "completion evidence"}
                        </Text>
                        {cycle.startedAt ? (
                          <Text style={styles.rowMeta}>
                            Started {String(cycle.startedAt).slice(0, 10)}
                          </Text>
                        ) : null}
                      </View>
                      {canManageEquipmentCycles && id ? (
                        <Pressable
                          onPress={() => removeCycle(id)}
                          disabled={saving}
                          accessibilityRole="button"
                          accessibilityLabel={`Delete batch cycle ${cycle.name || id}`}
                          accessibilityState={{ disabled: saving }}
                          style={styles.inlineDanger}
                        >
                          <Text style={styles.dangerText}>Delete</Text>
                        </Pressable>
                      ) : null}
                    </View>
                  );
                })
              ) : cyclesKnown ? (
                <Text style={styles.muted}>No batch cycles linked to this room.</Text>
              ) : null}
            </View>
          </>
        ) : null}
      </ScrollView>
    </ScreenBoundary>
  );
}

const createStyles = (palette: ThemePalette) =>
  StyleSheet.create({
    container: { padding: 16, paddingBottom: 32, gap: 12 },
    headerRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center"
    },
    h1: { color: palette.text, fontSize: 22, fontWeight: "900" },
    muted: { color: palette.textMuted, lineHeight: 19 },
    card: {
      borderWidth: 1,
      borderColor: palette.border,
      borderRadius: radius.card,
      padding: 14,
      backgroundColor: palette.surface,
      gap: 10
    },
    cardTitle: { color: palette.text, fontSize: 16, fontWeight: "900" },
    sectionTitle: { color: palette.text, fontSize: 14, fontWeight: "900", marginTop: 2 },
    form: { gap: 8 },
    input: {
      borderWidth: 1,
      borderColor: palette.border,
      borderRadius: radius.card,
      padding: 10,
      backgroundColor: palette.surface,
      color: palette.text
    },
    textArea: { minHeight: 118, textAlignVertical: "top" },
    importPreviewList: { gap: 8, marginTop: 2 },
    importPreviewRow: {
      backgroundColor: palette.surfaceMuted,
      borderColor: palette.border,
      borderRadius: radius.card,
      borderWidth: 1,
      padding: 10
    },
    primaryBtn: {
      alignSelf: "flex-start",
      backgroundColor: palette.accent,
      borderRadius: radius.card,
      paddingHorizontal: 14,
      paddingVertical: 10
    },
    primaryText: { color: palette.accentText, fontWeight: "800" },
    dangerBtn: {
      alignSelf: "flex-start",
      borderWidth: 1,
      borderColor: palette.danger,
      borderRadius: radius.card,
      paddingHorizontal: 12,
      paddingVertical: 9
    },
    inlineDanger: { alignSelf: "flex-start", marginTop: 8 },
    dangerText: { color: palette.danger, fontWeight: "800" },
    disabled: { opacity: 0.55 },
    pillRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    pill: {
      borderWidth: 1,
      borderColor: palette.border,
      borderRadius: 999,
      paddingHorizontal: 11,
      paddingVertical: 7,
      backgroundColor: palette.surface
    },
    pillSelected: { backgroundColor: palette.accent, borderColor: palette.accent },
    pillText: { fontWeight: "800", color: palette.text },
    pillTextSelected: { color: palette.accentText },
    aiPanel: {
      backgroundColor: palette.accentSoft,
      borderColor: palette.accent,
      borderRadius: radius.card,
      borderWidth: 1,
      gap: 8,
      padding: 12
    },
    detailBlock: { gap: 8, marginTop: 4 },
    detailTitle: { color: palette.text, fontSize: 17, fontWeight: "900" },
    row: {
      borderTopWidth: 1,
      borderTopColor: palette.borderSoft,
      paddingTop: 10,
      gap: 3
    },
    roomWorkspace: { gap: 3 },
    openWorkspace: { color: palette.link, fontWeight: "800", marginTop: 3 },
    orderControls: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 7 },
    orderButton: {
      borderWidth: 1,
      borderColor: palette.border,
      borderRadius: radius.card,
      paddingHorizontal: 10,
      paddingVertical: 7,
      backgroundColor: palette.surfaceMuted
    },
    orderButtonText: { color: palette.text, fontWeight: "800" },
    rowTitle: { color: palette.text, fontWeight: "900" },
    rowMeta: { color: palette.textMuted },
    summaryCard: {
      borderWidth: 1,
      borderColor: palette.border,
      borderRadius: radius.card,
      padding: 12,
      backgroundColor: palette.surfaceMuted,
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 16
    },
    summaryValue: { color: palette.text, fontSize: 20, fontWeight: "900" },
    summaryLabel: { color: palette.textMuted, fontSize: 12, fontWeight: "800" },
    statusLine: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 4 },
    statusPill: {
      borderRadius: 999,
      overflow: "hidden",
      paddingHorizontal: 8,
      paddingVertical: 3,
      fontSize: 12,
      fontWeight: "900"
    },
    statusActive: { color: palette.warning, backgroundColor: palette.surfaceStrong },
    statusComplete: { color: palette.success, backgroundColor: palette.surfaceStrong },
    feedback: {
      color: palette.text,
      backgroundColor: palette.surfaceMuted,
      borderRadius: radius.card,
      padding: 9,
      fontWeight: "700"
    }
  });
