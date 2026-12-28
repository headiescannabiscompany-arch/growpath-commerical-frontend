import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useOptionalAuth } from "@/auth/AuthContext";
import { Link, useLocalSearchParams } from "expo-router";
import {
  ActivityIndicator,
  Alert,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View
} from "react-native";
import {
  createIntegrationAccessRequest,
  createIntegrationConnection,
  listIntegrationConnections,
  listIntegrationProviders,
  testIntegrationConnection,
  type IntegrationConnection,
  type IntegrationProvider
} from "@/api/integrations";
import {
  createTelemetrySource,
  listGrowlinkControllers,
  listTelemetrySources,
  pullGrowlinkCurrentReadings,
  pullGrowlinkHistoricalWindow,
  verifyGrowlinkCredentials
} from "@/api/telemetry";
import type { GrowlinkController, TelemetrySource } from "@/types/telemetry";
import CalendarDateField from "@/components/forms/CalendarDateField";
import PersonalFeedPlacement from "@/components/feed/PersonalFeedPlacement";
import GrowIntegrationBuildPanel from "@/components/integrations/GrowIntegrationBuildPanel";
import { listWorkspaceGrows } from "@/features/grows/workspaceData";
import type { PersonalGrow } from "@/api/grows";
import { useAppTheme, type ThemePalette } from "@/theme/appTheme";
import { radius } from "@/theme/theme";

function message(error: any) {
  return String(error?.message || error?.error?.message || "Request failed");
}

export function integrationEvidenceLines(connection?: IntegrationConnection | null) {
  if (!connection) return [];
  const lines = ["Read-only connection; GrowPath cannot change controller settings."];
  lines.push(
    connection.lastTestAt
      ? `Last connection test: ${new Date(connection.lastTestAt).toLocaleString()}.`
      : "Connection has not been tested yet."
  );
  const syncAt = connection.lastSync?.at;
  lines.push(
    syncAt
      ? `Last data sync: ${new Date(syncAt).toLocaleString()} (${connection.lastSync.status}). Review its age against the provider's actual reporting cadence.`
      : `Data sync: ${connection.lastSync?.status || "never"}; freshness is not established.`
  );
  const error = connection.error?.message || connection.lastError;
  if (error) lines.push(`Latest provider issue: ${error}`);
  return lines;
}

function paramString(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value || "";
}

function entityId(value: { id?: unknown; _id?: unknown } | null | undefined) {
  return String(value?.id || value?._id || "").trim();
}

function growLabel(grow: PersonalGrow) {
  const crop = String(grow.cropCommonName || grow.strain || grow.cultivar || "").trim();
  return crop && crop !== grow.name
    ? `${grow.name || "Unnamed grow"} · ${crop}`
    : grow.name || crop || "Unnamed grow";
}

function controllerLabel(controller: GrowlinkController) {
  const moduleCount = Array.isArray(controller.modules) ? controller.modules.length : 0;
  const details = [
    controller.serialNumber ? `SN ${controller.serialNumber}` : "",
    controller.timeZoneId || "",
    moduleCount ? `${moduleCount} modules` : ""
  ].filter(Boolean);
  return details.join(" / ");
}

type RoomImportPreview = {
  name: string;
  type: string;
  controllerName: string;
  devices: string[];
  metrics: string[];
  sensorStreams: Array<{
    providerMetricKey: string;
    normalizedMetric: string;
    suggestedRoomName: string;
    suggestedDeviceName: string;
  }>;
};

type SuggestedAutomationRule = {
  roomName: string;
  source: string;
  ruleType: string;
  suggestedToolType?: string;
  triggerMetric?: string;
  requiredMetrics?: string[];
  action: string;
};

const metricPatterns: Array<[RegExp, string]> = [
  [/temp|temperature/i, "air_temperature"],
  [/rh|humidity/i, "relative_humidity"],
  [/\bvpd\b/i, "vpd"],
  [/\bco2\b|carbon/i, "co2"],
  [/light|ppfd|par/i, "ppfd"],
  [/moisture|water content|vwc/i, "substrate_moisture"],
  [/\bec\b|conductivity/i, "substrate_ec"],
  [/\bph\b/i, "substrate_ph"],
  [/irrigation|pump|valve/i, "irrigation_event"]
];

function cleanRoomName(value: string) {
  const clean = value
    .replace(
      /\b(pulse|trolmaster|hydro\s*[- ]?\s*x\s*pro|hydro\s*[- ]?\s*x|growlink|aroya|sensorpush|ubibot|aranet|meter|zentra|hobolink|hobo|monnit)\b/gi,
      ""
    )
    .replace(/\b(temp|temperature|rh|humidity|vpd|co2|light|ppfd|par)\b/gi, "")
    .replace(/\b(sensor|probe|module|controller|device|channel|monitor)\b/gi, "")
    .replace(/\s*[-_/]\s*/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return clean || value.trim() || "Imported Room";
}

function inferRoomType(name: string) {
  if (/clone|prop|root/i.test(name)) return "clone";
  if (/veg|vegetative/i.test(name)) return "veg";
  if (/flower|bloom/i.test(name)) return "flower";
  if (/dry|cure/i.test(name)) return "dry/cure";
  if (/mother/i.test(name)) return "mother";
  return "room";
}

function valueText(value: any) {
  if (typeof value === "string") return value;
  if (typeof value === "number") return String(value);
  return "";
}

function moduleName(module: any) {
  return (
    valueText(module?.roomName) ||
    valueText(module?.zoneName) ||
    valueText(module?.name) ||
    valueText(module?.label) ||
    valueText(module?.displayName) ||
    valueText(module?.deviceName) ||
    valueText(module?.id)
  );
}

function inferMetrics(module: any, fallbackName: string) {
  const metricSource = [
    fallbackName,
    valueText(module?.type),
    valueText(module?.metric),
    ...(Array.isArray(module?.metrics) ? module.metrics.map(valueText) : []),
    ...(Array.isArray(module?.sensors) ? module.sensors.map(valueText) : []),
    ...(Array.isArray(module?.channels) ? module.channels.map(valueText) : [])
  ]
    .filter(Boolean)
    .join(" ");
  const metrics = metricPatterns
    .filter(([pattern]) => pattern.test(metricSource))
    .map(([, metric]) => metric);
  return Array.from(new Set(metrics));
}

function buildGrowlinkImportPreview(
  controllers: GrowlinkController[]
): RoomImportPreview[] {
  const rooms = new Map<string, RoomImportPreview>();

  controllers.forEach((controller) => {
    const controllerName = controller.name || controller.id || "Growlink controller";
    const modules = Array.isArray(controller.modules) ? controller.modules : [];
    const rows = modules.length ? modules : [{ name: controllerName, id: controller.id }];

    rows.forEach((module) => {
      const rawName = moduleName(module) || controllerName;
      const roomName = cleanRoomName(
        valueText(module?.roomName) || valueText(module?.zoneName) || rawName
      );
      const existing =
        rooms.get(roomName) ||
        ({
          name: roomName,
          type: inferRoomType(roomName),
          controllerName,
          devices: [],
          metrics: [],
          sensorStreams: []
        } satisfies RoomImportPreview);

      const moduleMetrics = inferMetrics(module, rawName);
      existing.devices = Array.from(new Set([...existing.devices, rawName]));
      existing.metrics = Array.from(new Set([...existing.metrics, ...moduleMetrics]));
      const nextStreams = moduleMetrics.map((metric) => ({
        providerMetricKey: metric,
        normalizedMetric: metric,
        suggestedRoomName: roomName,
        suggestedDeviceName: rawName
      }));
      existing.sensorStreams = Array.from(
        new Map(
          [...existing.sensorStreams, ...nextStreams].map((stream) => [
            `${stream.suggestedDeviceName}:${stream.normalizedMetric}`,
            stream
          ])
        ).values()
      );
      rooms.set(roomName, existing);
    });
  });

  return Array.from(rooms.values());
}

function buildSuggestedAutomationRules(
  rooms: RoomImportPreview[]
): SuggestedAutomationRule[] {
  return rooms.flatMap((room) => {
    const metrics = new Set(room.metrics);
    const base = {
      roomName: room.name,
      source: "growlink_account_structure"
    };
    const rules: SuggestedAutomationRule[] = [];

    if (metrics.has("air_temperature") && metrics.has("relative_humidity")) {
      rules.push(
        {
          ...base,
          ruleType: "tool_suggestion",
          suggestedToolType: "vpd_dew_point_guard",
          requiredMetrics: ["air_temperature", "relative_humidity"],
          action: "Use imported room readings in VPD and Dew Point Guard."
        },
        {
          ...base,
          ruleType: "alert_suggestion",
          triggerMetric: "relative_humidity",
          action: "Create high-humidity and dew-point-risk reminders after lights out."
        }
      );
    }

    if (metrics.has("substrate_moisture") || metrics.has("substrate_ec")) {
      rules.push({
        ...base,
        ruleType: "tool_suggestion",
        suggestedToolType: "watering_dryback_review",
        requiredMetrics: ["substrate_moisture", "substrate_ec"].filter((metric) =>
          metrics.has(metric)
        ),
        action: "Use imported root-zone readings for dryback and crop-steering review."
      });
    }

    if (metrics.has("irrigation_event")) {
      rules.push({
        ...base,
        ruleType: "task_suggestion",
        triggerMetric: "irrigation_event",
        action:
          "Create follow-up tasks from irrigation events when plant response is due."
      });
    }

    return rules;
  });
}

// Display suggestions stay on this device. The source API accepts only credentials and ID.
export function growlinkPreview(controllers: GrowlinkController[]) {
  const growlinkImportPreview = buildGrowlinkImportPreview(controllers);
  const importPreview = growlinkImportPreview.map((room) => ({
    ...room,
    permissionLevel: "read-only",
    provider: "growlink"
  }));
  const suggestedGrowSpaces = importPreview.map((room) => ({
    name: room.name,
    type: room.type,
    source: "growlink_account_structure",
    provider: "growlink",
    permissionLevel: "read-only",
    devices: room.devices,
    normalizedMetrics: room.metrics,
    sensorStreams: room.sensorStreams
  }));
  const suggestedAutomationRules =
    buildSuggestedAutomationRules(growlinkImportPreview);
  return {
    provider: "growlink",
    permissionLevel: "read-only",
    detectedRooms: importPreview.length,
    detectedDevices: importPreview.reduce((sum, room) => sum + room.devices.length, 0),
    detectedStreams: importPreview.reduce((sum, room) => sum + room.metrics.length, 0),
    suggestedGrowSpaces,
    suggestedAutomationRules,
    rooms: importPreview
  };
}

function defaultHistoryWindow() {
  const end = new Date();
  const start = new Date(end.getTime() - 24 * 60 * 60 * 1000);
  return {
    startIso: start.toISOString(),
    endIso: end.toISOString()
  };
}

function isValidHistoryWindow(startIso: string, endIso: string) {
  const startMs = Date.parse(startIso);
  const endMs = Date.parse(endIso);
  return Number.isFinite(startMs) && Number.isFinite(endMs) && endMs > startMs;
}

function belongsToPersonalGrow(source: TelemetrySource, growId: string) {
  return !!growId && source.type === "growlink" &&
    typeof source.id === "string" && !!source.id && source.id === source.id.trim() &&
    source.isActive === true && !source.deletedAt && !source.facilityId &&
    source.workspaceType === "personal" && source.targetType === "grow" &&
    source.growId === growId && source.targetRef === growId;
}

export type DataIntegrationsWorkspace = "personal" | "commercial";

export default function DataIntegrationsScreen({
  workspaceType = "personal",
  showHeading = true
}: {
  workspaceType?: DataIntegrationsWorkspace;
  showHeading?: boolean;
} = {}) {
  const { palette } = useAppTheme();
  const styles = useMemo(() => createDataIntegrationsStyles(palette), [palette]);
  const params = useLocalSearchParams<{ growId?: string }>();
  const [providers, setProviders] = useState<IntegrationProvider[]>([]);
  const [connections, setConnections] = useState<IntegrationConnection[]>([]);
  const [selected, setSelected] = useState<IntegrationProvider | null>(null);
  const [secret, setSecret] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [requestDraft, setRequestDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const requestedGrowId = paramString(params.growId).trim();
  const auth = useOptionalAuth();
  const accountId = auth?.user?.id || auth?.user?._id || "";
  const session = auth?.token;
  const growScope = useMemo(() => ({}), [accountId, session, requestedGrowId, workspaceType]);
  const [loadedScope, setLoadedScope] = useState<object | null>(null);
  const [grows, setGrows] = useState<PersonalGrow[]>([]);
  const [growsLoading, setGrowsLoading] = useState(true);
  const [growSelectionError, setGrowSelectionError] = useState("");
  const [growId, setGrowId] = useState("");
  const [growlinkUserName, setGrowlinkUserName] = useState("");
  const [growlinkPassword, setGrowlinkPassword] = useState("");
  const [growlinkControllers, setGrowlinkControllers] = useState<GrowlinkController[]>(
    []
  );
  const [selectedGrowlinkControllerId, setSelectedGrowlinkControllerId] = useState("");
  const [growlinkSourceName, setGrowlinkSourceName] = useState("Growlink Telemetry");
  const [growlinkSources, setGrowlinkSources] = useState<TelemetrySource[]>([]);
  const [growlinkStatus, setGrowlinkStatus] = useState("");
  const [growlinkBusy, setGrowlinkBusy] = useState(false);
  const [loadingGrowlinkSources, setLoadingGrowlinkSources] = useState(false);
  const [growlinkHistoryStartIso, setGrowlinkHistoryStartIso] = useState(
    () => defaultHistoryWindow().startIso
  );
  const [growlinkHistoryEndIso, setGrowlinkHistoryEndIso] = useState(
    () => defaultHistoryWindow().endIso
  );

  const byProvider = useMemo(
    () => new Map(connections.map((connection) => [connection.provider, connection])),
    [connections]
  );

  const selectedGrowlinkController = useMemo(
    () =>
      growlinkControllers.find(
        (controller) => controller.id === selectedGrowlinkControllerId
      ),
    [growlinkControllers, selectedGrowlinkControllerId]
  );
  const preview = useMemo(() => growlinkPreview(growlinkControllers), [growlinkControllers]);
  const growlinkImportPreview = preview.rooms;
  const accessRevision = React.useRef(0);
  const sourceRead = React.useRef(0);
  const activeRows = React.useRef<TelemetrySource[] | null>(null);
  const inFlight = React.useRef(false);
  const [verifiedRevision, setVerifiedRevision] = useState<number | null>(null);

  function clearDiscovery() {
    accessRevision.current += 1;
    setGrowlinkControllers([]);
    setSelectedGrowlinkControllerId("");
    setVerifiedRevision(null);
    setGrowlinkStatus("");
  }

  React.useLayoutEffect(() => {
    clearDiscovery();
    setGrowlinkPassword("");
    setGrowlinkSources([]);
    setLoadingGrowlinkSources(false);
    return () => {
      accessRevision.current += 1;
      sourceRead.current += 1;
      activeRows.current = null;
    };
  }, [growId, workspaceType, requestedGrowId, accountId, session]);

  // A saved handler must belong to this exact list, even after A -> B -> A.
  React.useLayoutEffect(() => {
    activeRows.current = growlinkSources;
    return () => { activeRows.current = null; };
  }, [growlinkSources]);

  function currentSource(source: TelemetrySource) {
    return workspaceType === "personal" && activeRows.current === growlinkSources &&
      growlinkSources.includes(source) && belongsToPersonalGrow(source, growId);
  }

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [providerRows, connectionRows] = await Promise.all([
        listIntegrationProviders(),
        listIntegrationConnections({ workspaceType })
      ]);
      setProviders(providerRows);
      setConnections(connectionRows);
    } catch (error) {
      Alert.alert("Integrations unavailable", message(error));
    } finally {
      setLoading(false);
    }
  }, [workspaceType]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    let active = true;
    setGrowsLoading(true);
    setGrowSelectionError("");
    setGrowId("");
    setGrowlinkSources([]);
    listWorkspaceGrows(workspaceType)
      .then((rows) => {
        if (!active) return;
        setGrows(rows);
        setLoadedScope(growScope);
        if (requestedGrowId) {
          const requested = rows.find((grow) => entityId(grow) === requestedGrowId);
          setGrowId(requested ? requestedGrowId : "");
          if (!requested) {
            setGrowSelectionError(
              "That grow is not available in this workspace. Choose one of your grows below."
            );
          }
        } else {
          setGrowId((current) =>
            rows.some((grow) => entityId(grow) === current) ? current : ""
          );
        }
      })
      .catch((error) => {
        if (!active) return;
        setGrows([]);
        setGrowId("");
        setGrowSelectionError(`Your grows could not be loaded: ${message(error)}`);
      })
      .finally(() => {
        if (active) setGrowsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [requestedGrowId, workspaceType, growScope]);

  useEffect(() => {
    if (workspaceType !== "personal" || !growId || growsLoading || loadedScope !== growScope) return;
    const read = ++sourceRead.current;
    setLoadingGrowlinkSources(true);
    void listTelemetrySources(growId, { workspaceType })
      .then((sources) => {
        if (read !== sourceRead.current) return;
        setGrowlinkSources(sources.filter((row) => belongsToPersonalGrow(row, growId)));
      })
      .catch(() => {
        if (read === sourceRead.current) setGrowlinkStatus("Could not load saved Growlink sources.");
      })
      .finally(() => {
        if (read === sourceRead.current) setLoadingGrowlinkSources(false);
      });
    return () => { sourceRead.current += 1; };
  }, [growId, growsLoading, workspaceType, growScope, loadedScope]);

  async function saveConnection() {
    if (!selected) return;
    if (
      (selected.contractStatus === "implemented" || selected.credentialRequired) &&
      !secret.trim()
    ) {
      return Alert.alert("Credential required", "Enter the provider API key or token.");
    }
    setBusy(true);
    try {
      const connection = await createIntegrationConnection({
        provider: selected.id,
        label: selected.name,
        credentials: secret.trim() ? { apiKey: secret.trim() } : undefined,
        workspaceType,
        config: baseUrl.trim() ? { baseUrl: baseUrl.trim() } : undefined
      });
      setConnections((rows) => [
        connection,
        ...rows.filter((row) => row.id !== connection.id)
      ]);
      setSecret("");
      Alert.alert("Connection saved", "Credentials were encrypted and stored.");
    } catch (error) {
      Alert.alert("Save failed", message(error));
    } finally {
      setBusy(false);
    }
  }

  async function testConnection(connection: IntegrationConnection) {
    setBusy(true);
    try {
      const updated = await testIntegrationConnection(connection.id);
      setConnections((rows) =>
        rows.map((row) => (row.id === updated.id ? updated : row))
      );
      Alert.alert("Connected", `${connection.label} credentials were accepted.`);
    } catch (error) {
      Alert.alert("Connection test failed", message(error));
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function prepareAccessRequest(provider: IntegrationProvider) {
    setBusy(true);
    try {
      const request = await createIntegrationAccessRequest(provider.id);
      setSelected(provider);
      setRequestDraft(`${request.subject}\n\n${request.body}`);
      if (request.requestUrl) await Linking.openURL(request.requestUrl);
    } catch (error) {
      Alert.alert("Request preparation failed", message(error));
    } finally {
      setBusy(false);
    }
  }

  const formRevision = accessRevision.current;

  async function verifyGrowlinkAndLoadControllers() {
    if (formRevision !== accessRevision.current) return;
    const userName = growlinkUserName.trim();
    const password = growlinkPassword.trim();
    if (!userName || !password) {
      return Alert.alert(
        "Growlink credentials required",
        "Enter the customer's Growlink email and password."
      );
    }

    if (!growId || inFlight.current) return;
    inFlight.current = true;
    clearDiscovery();
    const revision = accessRevision.current;
    setGrowlinkBusy(true);
    try {
      const verification = await verifyGrowlinkCredentials({ workspaceType, userName, password });
      if (revision !== accessRevision.current) return;
      if (verification?.ok !== true) {
        throw new Error("Check your Growlink credentials before choosing a controller.");
      }
      const controllers = await listGrowlinkControllers({
        workspaceType,
        userName,
        password
      });
      if (revision !== accessRevision.current) return;
      const ids = new Set<string>();
      for (const item of controllers) {
        const id = item?.id;
        if (typeof id !== "string" || !id || id.trim() !== id || ids.has(id)) {
          throw new Error("Growlink returned missing or duplicate controller IDs. Check the account and try again.");
        }
        ids.add(id);
      }
      setGrowlinkControllers(controllers);
      setVerifiedRevision(revision);
      const firstControllerId = controllers[0]?.id || "";
      const nextControllerId = selectedGrowlinkControllerId
        ? controllers.find((item) => item.id === selectedGrowlinkControllerId)?.id || ""
        : firstControllerId;
      setSelectedGrowlinkControllerId(nextControllerId);
      if (!controllers.length) {
        setGrowlinkStatus(
          "Growlink account verified. No controllers were returned, so a telemetry source cannot be created until hardware is attached or API access includes a controller."
        );
      } else if (!nextControllerId) {
        setGrowlinkStatus("Select a controller from the updated list.");
      } else {
        setGrowlinkStatus(
          `Growlink account verified. ${controllers.length} controller${controllers.length === 1 ? "" : "s"} available.`
        );
      }
    } catch (error) {
      if (revision !== accessRevision.current) return;
      Alert.alert("Growlink verify failed", message(error));
    } finally {
      inFlight.current = false;
      setGrowlinkBusy(false);
    }
  }

  async function createGrowlinkSource() {
    if (formRevision !== accessRevision.current) return;
    const nextGrowId = growId.trim();
    const userName = growlinkUserName.trim();
    const password = growlinkPassword.trim();
    const controllerId = selectedGrowlinkControllerId.trim();
    if (!nextGrowId) {
      return Alert.alert(
        "Grow required",
        "Choose one of your grows before creating a telemetry source."
      );
    }
    if (!userName || !password) {
      return Alert.alert(
        "Growlink credentials required",
        "Enter the customer's Growlink email and password."
      );
    }
    if (inFlight.current) return;
    if (!controllerId || !selectedGrowlinkController || verifiedRevision !== accessRevision.current) {
      return Alert.alert(
        "Controller required",
        "Verify Growlink and select a controller first."
      );
    }

    inFlight.current = true;
    const revision = accessRevision.current;
    setGrowlinkBusy(true);
    try {
      const created = await createTelemetrySource({
        growId: nextGrowId,
        type: "growlink",
        name: growlinkSourceName.trim() || "Growlink Telemetry",
        timezone: selectedGrowlinkController?.timeZoneId || "America/New_York",
        workspaceType,
        targetType: "grow",
        config: {
          growlink: {
            userName,
            password,
            controllerId
          }
        }
      });
      if (revision !== accessRevision.current) return;
      if (!belongsToPersonalGrow(created, nextGrowId)) {
        throw new Error("Could not confirm this source for the selected grow. Check saved sources before trying again.");
      }
      sourceRead.current += 1;
      setLoadingGrowlinkSources(false);
      clearDiscovery();
      setGrowlinkSources((rows) => [
        created,
        ...rows.filter((source) => source.id !== created.id)
      ]);
      setGrowlinkPassword("");
      Alert.alert(
        "Growlink source created",
        "Credentials were encrypted. GrowPath will only read telemetry data."
      );
      setGrowlinkStatus("Growlink source created. Current readings can be pulled now.");
    } catch (error) {
      if (revision !== accessRevision.current) return;
      Alert.alert("Create Growlink source failed", message(error));
    } finally {
      inFlight.current = false;
      setGrowlinkBusy(false);
    }
  }

  async function pullGrowlinkNow(source: TelemetrySource) {
    if (inFlight.current || !currentSource(source)) return;
    inFlight.current = true;
    setGrowlinkBusy(true);
    try {
      const result = await pullGrowlinkCurrentReadings(source.id);
      if (!currentSource(source)) return;
      Alert.alert("Growlink pull complete", `Pulled ${result.pulled} current readings.`);
    } catch (error) {
      if (!currentSource(source)) return;
      Alert.alert("Growlink pull failed", message(error));
    } finally {
      inFlight.current = false;
      setGrowlinkBusy(false);
    }
  }

  async function pullGrowlinkHistory(source: TelemetrySource) {
    if (inFlight.current || !currentSource(source)) return;
    const startIso = growlinkHistoryStartIso.trim();
    const endIso = growlinkHistoryEndIso.trim();
    if (!isValidHistoryWindow(startIso, endIso)) {
      return Alert.alert(
        "Invalid history window",
        "Enter valid start and end ISO timestamps, with end after start."
      );
    }

    inFlight.current = true;
    setGrowlinkBusy(true);
    try {
      const result = await pullGrowlinkHistoricalWindow(source.id, startIso, endIso);
      if (!currentSource(source)) return;
      const saved =
        Number(result.ingested === undefined ? 0 : result.ingested) +
        Number(result.updated || 0);
      Alert.alert(
        "Growlink history pull complete",
        `Pulled ${result.pulled} readings. Saved ${saved} telemetry points.`
      );
    } catch (error) {
      if (!currentSource(source)) return;
      Alert.alert("Growlink history pull failed", message(error));
    } finally {
      inFlight.current = false;
      setGrowlinkBusy(false);
    }
  }

  const selectedGrow = grows.find((grow) => entityId(grow) === growId);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={palette.accent} />
      </View>
    );
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.container}>
      {showHeading ? (
        <Text
          accessibilityLabel="Data Integrations"
          accessibilityRole="header"
          aria-level={1}
          style={styles.title}
        >
          Data Integrations
        </Text>
      ) : null}
      <Text style={styles.subtitle}>
        Connect grow sensors, controllers, irrigation, and environmental data. Imported
        account structure can suggest tents, rooms, devices, and streams before any data
        is saved.
      </Text>
      <PersonalFeedPlacement
        placement="top"
        routeKey={`${workspaceType}_tools_integrations`}
        longContent
      />

      <View style={styles.growPicker}>
        <Text style={styles.sectionTitle}>Choose a grow</Text>
        <Text style={styles.meta}>
          Imported structure and history are scoped to the grow you select. Provider
          credentials stay in this {workspaceType} workspace, and GrowPath only shows
          grows you can access here.
        </Text>
        {growsLoading ? <ActivityIndicator color={palette.accent} size="small" /> : null}
        {growSelectionError ? (
          <Text accessibilityRole="alert" style={styles.warningNotice}>
            {growSelectionError}
          </Text>
        ) : null}
        {!growsLoading && !grows.length ? (
          <View style={styles.emptyGrowState}>
            <Text style={styles.meta}>No grows are available in this workspace yet.</Text>
            <Link href={`/home/${workspaceType}/grows`} style={styles.linkText}>
              Open Grows
            </Link>
          </View>
        ) : null}
        <View style={styles.growChoices}>
          {grows.map((grow) => {
            const id = entityId(grow);
            const isSelected = id === growId;
            return (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
                key={id}
                onPress={() => {
                  if (id === growId) return;
                  activeRows.current = null;
                  sourceRead.current += 1;
                  setGrowId(id);
                  setGrowSelectionError("");
                }}
                style={[styles.growChoice, isSelected ? styles.growChoiceSelected : null]}
              >
                <Text
                  style={
                    isSelected ? styles.growChoiceTextSelected : styles.growChoiceText
                  }
                >
                  {growLabel(grow)}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {growId ? (
        <>
          <GrowIntegrationBuildPanel mode={workspaceType} targetRef={growId} />
          <View style={styles.growlinkPanel}>
            <Text style={styles.sectionTitle}>Import controller history file</Text>
            <Text style={styles.meta}>
              Review an AC Infinity, Bluelab, or compatible telemetry CSV before it
              creates a read-only source. Confirm the provider, grow, room or space,
              timezone, file identity, and column mapping first.
            </Text>
            <Link
              asChild
              href={
                {
                  pathname: "/home/personal/tools/history-import",
                  params: {
                    growId,
                    growName: selectedGrow ? growLabel(selectedGrow) : "Selected grow"
                  }
                } as any
              }
            >
              <Pressable
                accessibilityRole="link"
                accessibilityLabel="Open reviewed controller history import"
                style={styles.primaryButton}
              >
                <Text style={styles.primaryText}>Open reviewed CSV import</Text>
              </Pressable>
            </Link>
          </View>
        </>
      ) : (
        <Text style={styles.selectionPrompt}>
          Choose a grow to review provider mapping and import telemetry.
        </Text>
      )}

      {workspaceType === "commercial" ? (
        <View style={styles.growlinkPanel}>
          <Text style={styles.sectionTitle}>Commercial Growlink connection</Text>
          <Text style={styles.meta}>
            Use the Commercial workspace mapping panel above. The legacy Personal
            quick-connect path is disabled here so a Commercial grow can never write to
            Personal telemetry storage.
          </Text>
        </View>
      ) : (
        <View style={styles.growlinkPanel}>
          <View style={styles.row}>
            <View style={styles.titleBlock}>
              <Text style={styles.sectionTitle}>Growlink read-only telemetry</Text>
              <Text style={styles.meta}>
                Imports controllers, sensors, devices, and current readings. No setpoint,
                rule, or equipment control actions are exposed.
              </Text>
            </View>
            <Text style={styles.readOnlyBadge}>READ ONLY</Text>
          </View>
          {!growId ? (
            <Text style={styles.selectionPrompt}>
              Choose a grow above before connecting Growlink.
            </Text>
          ) : null}
          <TextInput
            style={styles.input}
            value={growlinkSourceName}
            onChangeText={setGrowlinkSourceName}
            placeholder="Source name"
            placeholderTextColor={palette.textMuted}
            selectionColor={palette.accent}
          />
          <TextInput
            style={styles.input}
            value={growlinkUserName}
            onChangeText={(text) => {
              clearDiscovery();
              setGrowlinkUserName(text);
            }}
            placeholder="Growlink email"
            placeholderTextColor={palette.textMuted}
            selectionColor={palette.accent}
            autoCapitalize="none"
            keyboardType="email-address"
          />
          <TextInput
            style={styles.input}
            value={growlinkPassword}
            onChangeText={(text) => {
              clearDiscovery();
              setGrowlinkPassword(text);
            }}
            placeholder="Growlink password"
            placeholderTextColor={palette.textMuted}
            selectionColor={palette.accent}
            secureTextEntry
            autoCapitalize="none"
          />
          <View style={styles.actions}>
            <Pressable
              style={[
                styles.button,
                growlinkBusy || !growId ? styles.disabledButton : null
              ]}
              onPress={verifyGrowlinkAndLoadControllers}
              disabled={growlinkBusy || !growId}
            >
              <Text style={styles.buttonText}>
                {growlinkBusy ? "Working..." : "Verify + preview controllers"}
              </Text>
            </Pressable>
            <Pressable
              style={[
                styles.primaryButton,
                growlinkBusy || !growId ? styles.disabledButton : null
              ]}
              onPress={createGrowlinkSource}
              disabled={growlinkBusy || !growId}
            >
              <Text style={styles.primaryText}>Create read-only source</Text>
            </Pressable>
          </View>

          {growlinkStatus ? <Text style={styles.notice}>{growlinkStatus}</Text> : null}

          {growlinkControllers.length ? (
            <View style={styles.controllerList}>
              {growlinkControllers.map((controller) => {
                const selectedController = controller.id === selectedGrowlinkControllerId;
                return (
                  <Pressable
                    key={controller.id}
                    style={[
                      styles.controllerOption,
                      selectedController ? styles.controllerSelected : null
                    ]}
                    onPress={() => {
                      if (!inFlight.current && verifiedRevision === accessRevision.current) {
                        setSelectedGrowlinkControllerId(controller.id);
                      }
                    }}
                  >
                    <Text style={styles.controllerName}>
                      {controller.name || "Unnamed controller"}
                    </Text>
                    <Text style={styles.meta}>{controllerLabel(controller)}</Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}

          {growlinkImportPreview.length ? (
            <View style={styles.importPreview}>
              <Text style={styles.sourceListTitle}>Room import preview</Text>
              <Text style={styles.meta}>
                Review this mapping before saving. GrowPath can use it to suggest personal
                grow spaces now, tool/alert handoffs for VPD and dew point, and facility
                rooms/devices/streams during onboarding. Read-only data sync stays
                separate from write/control actions.
              </Text>
              <Text style={styles.meta}>
                Permission: read-only / Detected rooms: {preview.detectedRooms} /
                Detected devices: {preview.detectedDevices} / Detected streams:{" "}
                {preview.detectedStreams || "manual mapping needed"}
              </Text>
              {growlinkImportPreview.map((room) => (
                <View
                  key={`${room.controllerName}-${room.name}`}
                  style={styles.previewRoom}
                >
                  <Text style={styles.previewTitle}>Suggested room: {room.name}</Text>
                  <Text style={styles.meta}>
                    Type: {room.type} / Controller: {room.controllerName}
                  </Text>
                  <Text style={styles.meta}>Devices: {room.devices.join(", ")}</Text>
                  <Text style={styles.meta}>
                    Streams:{" "}
                    {room.metrics.length
                      ? room.metrics.join(", ")
                      : "manual mapping needed"}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}

          {growlinkSources.length || loadingGrowlinkSources ? (
            <View style={styles.sourceList}>
              <View style={styles.row}>
                <Text style={styles.sourceListTitle}>Existing Growlink sources</Text>
                {loadingGrowlinkSources ? (
                  <ActivityIndicator color={palette.accent} size="small" />
                ) : null}
              </View>
              <View style={styles.historyWindow}>
                <View style={styles.historyInput}>
                  <CalendarDateField
                    accessibilityLabel="Growlink history start"
                    label="History start"
                    mode="datetime"
                    onChange={setGrowlinkHistoryStartIso}
                    optional={false}
                    value={growlinkHistoryStartIso}
                  />
                </View>
                <View style={styles.historyInput}>
                  <CalendarDateField
                    accessibilityLabel="Growlink history end"
                    label="History end"
                    mode="datetime"
                    onChange={setGrowlinkHistoryEndIso}
                    optional={false}
                    value={growlinkHistoryEndIso}
                  />
                </View>
              </View>
              {growlinkSources.map((source) => (
                <View key={source.id} style={styles.sourceRow}>
                  <View style={styles.titleBlock}>
                    <Text style={styles.sourceName}>{source.name}</Text>
                    <Text style={styles.meta}>
                      {source.config?.growlink?.controllerId || "Controller configured"}
                    </Text>
                  </View>
                  <Pressable
                    style={[styles.button, growlinkBusy ? styles.disabledButton : null]}
                    onPress={() => pullGrowlinkNow(source)}
                    disabled={growlinkBusy}
                  >
                    <Text style={styles.buttonText}>Pull now</Text>
                  </Pressable>
                  <Pressable
                    style={[styles.button, growlinkBusy ? styles.disabledButton : null]}
                    onPress={() => pullGrowlinkHistory(source)}
                    disabled={growlinkBusy}
                  >
                    <Text style={styles.buttonText}>Pull history</Text>
                  </Pressable>
                </View>
              ))}
            </View>
          ) : null}
        </View>
      )}

      <PersonalFeedPlacement
        placement="middle"
        routeKey={`${workspaceType}_tools_integrations`}
        longContent
      />

      {providers.map((provider) => {
        const connection = byProvider.get(provider.id);
        return (
          <Pressable
            key={provider.id}
            style={styles.provider}
            onPress={() => {
              setSelected(provider);
              setRequestDraft("");
            }}
          >
            <View style={styles.row}>
              <Text style={styles.providerName}>{provider.name}</Text>
              <Text style={styles.status}>
                {connection?.status || provider.contractStatus}
              </Text>
            </View>
            <Text style={styles.meta}>{provider.capabilities.join(" / ")}</Text>
            {connection
              ? integrationEvidenceLines(connection).map((line) => (
                  <Text key={line} style={styles.meta}>
                    {line}
                  </Text>
                ))
              : null}
            <View style={styles.actions}>
              {connection && provider.contractStatus === "implemented" ? (
                <Pressable
                  style={styles.button}
                  onPress={() => testConnection(connection)}
                  disabled={busy}
                >
                  <Text style={styles.buttonText}>Test</Text>
                </Pressable>
              ) : null}
              {provider.contractStatus !== "implemented" ? (
                <Pressable
                  style={styles.button}
                  onPress={() => prepareAccessRequest(provider)}
                  disabled={busy}
                >
                  <Text style={styles.buttonText}>Request access</Text>
                </Pressable>
              ) : null}
            </View>
          </Pressable>
        );
      })}

      {selected ? (
        <View style={styles.editor}>
          <Text style={styles.editorTitle}>{selected.name}</Text>
          {selected.setupNote ? (
            <Text style={styles.meta}>{selected.setupNote}</Text>
          ) : null}
          <TextInput
            style={styles.input}
            value={secret}
            onChangeText={setSecret}
            placeholder="API key or access token"
            placeholderTextColor={palette.textMuted}
            selectionColor={palette.accent}
            secureTextEntry
            autoCapitalize="none"
          />
          <TextInput
            style={styles.input}
            value={baseUrl}
            onChangeText={setBaseUrl}
            placeholder="Base URL or local host (optional)"
            placeholderTextColor={palette.textMuted}
            selectionColor={palette.accent}
            autoCapitalize="none"
          />
          <Pressable
            style={styles.primaryButton}
            onPress={saveConnection}
            disabled={busy}
          >
            <Text style={styles.primaryText}>
              {busy ? "Working..." : "Save encrypted connection"}
            </Text>
          </Pressable>
          {requestDraft ? (
            <Text selectable style={styles.requestDraft}>
              {requestDraft}
            </Text>
          ) : null}
        </View>
      ) : null}

      <PersonalFeedPlacement
        placement="bottom"
        routeKey={`${workspaceType}_tools_integrations`}
        longContent
      />
    </ScrollView>
  );
}

export const createDataIntegrationsStyles = (palette: ThemePalette) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: palette.page },
    center: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: palette.page
    },
    container: { padding: 16, paddingBottom: 40, backgroundColor: palette.page },
    title: { color: palette.text, fontSize: 24, fontWeight: "700", marginBottom: 4 },
    subtitle: { color: palette.textMuted, marginBottom: 16 },
    provider: {
      borderWidth: 1,
      borderColor: palette.border,
      borderRadius: radius.card,
      backgroundColor: palette.surface,
      padding: 14,
      marginBottom: 10
    },
    row: { flexDirection: "row", justifyContent: "space-between", gap: 12 },
    providerName: { color: palette.text, flex: 1, fontSize: 16, fontWeight: "700" },
    status: { color: palette.success, fontSize: 12, textTransform: "uppercase" },
    meta: { color: palette.textMuted, marginTop: 6 },
    titleBlock: { flex: 1 },
    sectionTitle: {
      color: palette.text,
      fontSize: 18,
      fontWeight: "700",
      marginBottom: 4
    },
    growlinkPanel: {
      borderWidth: 1,
      borderColor: palette.border,
      borderRadius: radius.card,
      padding: 14,
      marginBottom: 16,
      backgroundColor: palette.surfaceMuted
    },
    growPicker: {
      backgroundColor: palette.surface,
      borderColor: palette.border,
      borderRadius: radius.card,
      borderWidth: 1,
      gap: 10,
      marginBottom: 16,
      padding: 14
    },
    growChoices: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    growChoice: {
      backgroundColor: palette.surfaceMuted,
      borderColor: palette.border,
      borderRadius: 999,
      borderWidth: 1,
      paddingHorizontal: 12,
      paddingVertical: 8
    },
    growChoiceSelected: {
      backgroundColor: palette.accent,
      borderColor: palette.accent
    },
    growChoiceText: { color: palette.text, fontWeight: "700" },
    growChoiceTextSelected: { color: palette.accentText, fontWeight: "800" },
    emptyGrowState: { alignItems: "flex-start", gap: 8 },
    linkText: { color: palette.link, fontWeight: "800" },
    selectionPrompt: {
      color: palette.textMuted,
      marginBottom: 16
    },
    warningNotice: {
      backgroundColor: palette.surfaceMuted,
      borderColor: palette.warning,
      borderRadius: radius.card,
      borderWidth: 1,
      color: palette.warning,
      padding: 10
    },
    readOnlyBadge: {
      alignSelf: "flex-start",
      backgroundColor: palette.accentSoft,
      color: palette.success,
      fontSize: 11,
      fontWeight: "700",
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 999
    },
    actions: { flexDirection: "row", gap: 8, marginTop: 10 },
    button: {
      borderWidth: 1,
      borderColor: palette.accent,
      borderRadius: radius.card,
      backgroundColor: palette.surface,
      paddingHorizontal: 12,
      paddingVertical: 8
    },
    buttonText: { color: palette.link, fontWeight: "700" },
    disabledButton: { opacity: 0.6 },
    notice: {
      backgroundColor: palette.surfaceStrong,
      borderColor: palette.success,
      borderRadius: radius.card,
      borderWidth: 1,
      color: palette.success,
      marginTop: 12,
      padding: 10
    },
    controllerList: { gap: 8, marginTop: 12 },
    controllerOption: {
      borderWidth: 1,
      borderColor: palette.border,
      borderRadius: radius.card,
      padding: 10,
      backgroundColor: palette.surface
    },
    controllerSelected: {
      borderColor: palette.accent,
      backgroundColor: palette.accentSoft
    },
    controllerName: { color: palette.text, fontWeight: "700" },
    sourceList: {
      borderTopWidth: 1,
      borderTopColor: palette.border,
      marginTop: 14,
      paddingTop: 12
    },
    sourceListTitle: { color: palette.text, fontWeight: "700" },
    importPreview: {
      backgroundColor: palette.accentSoft,
      borderColor: palette.accent,
      borderRadius: radius.card,
      borderWidth: 1,
      gap: 8,
      marginTop: 10,
      padding: 10
    },
    previewRoom: {
      backgroundColor: palette.surface,
      borderColor: palette.border,
      borderRadius: radius.card,
      borderWidth: 1,
      padding: 10
    },
    previewTitle: { color: palette.text, fontWeight: "900" },
    sourceRow: {
      flexDirection: "row",
      alignItems: "center",
      flexWrap: "wrap",
      gap: 12,
      paddingVertical: 10
    },
    historyWindow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 },
    historyInput: { flex: 1, marginBottom: 0, minWidth: 220 },
    sourceName: { color: palette.text, fontWeight: "700" },
    editor: {
      borderTopWidth: 1,
      borderTopColor: palette.border,
      marginTop: 12,
      paddingTop: 16
    },
    editorTitle: {
      color: palette.text,
      fontSize: 18,
      fontWeight: "700",
      marginBottom: 10
    },
    input: {
      borderWidth: 1,
      borderColor: palette.border,
      borderRadius: radius.card,
      backgroundColor: palette.surface,
      color: palette.text,
      padding: 12,
      marginBottom: 10
    },
    primaryButton: {
      backgroundColor: palette.accent,
      borderRadius: radius.card,
      padding: 12,
      alignItems: "center"
    },
    primaryText: { color: palette.accentText, fontWeight: "700" },
    requestDraft: {
      backgroundColor: palette.surfaceMuted,
      color: palette.textSoft,
      padding: 12,
      marginTop: 12
    }
  });
