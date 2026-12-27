import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Linking, Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import {
  autoBuildIntegrationSpaces,
  confirmIntegrationMapping,
  createIntegrationConnection,
  fetchIntegrationStructure,
  importIntegrationHistory,
  listIntegrationConnections,
  listIntegrationProviders,
  listIntegrationSpaces,
  previewIntegrationMapping,
  readTrolMasterCurrent,
  type TrolMasterModel,
  testIntegrationConnection,
  type IntegrationConnection,
  type IntegrationDeviceMapping,
  type IntegrationGrowSpace,
  type IntegrationProvider
} from "@/api/integrations";
import {
  readingChoices,
  readFirstStoredPoint,
  type ReadingChoice
} from "@/api/firstIntegrationReading";
import { useAuth } from "@/auth/AuthContext";
import { useAppTheme, type ThemePalette } from "@/theme/appTheme";
import { radius } from "@/theme/theme";

type WorkspaceMode = "personal" | "commercial" | "facility";

function errorMessage(error: any) {
  return String(
    error?.message || error?.error?.message || "The integration request failed."
  );
}

function availableSetup(rows: IntegrationProvider[], selected?: string) {
  if (!selected) {
    return rows.filter(
      (row) => row.contractStatus === "implemented" || row.credentialRequired
    );
  }
  // Never substitute another provider when a selected service is unavailable.
  const matches = rows.filter((row) => row.id === selected);
  if (matches.length !== 1) return [];
  const [row] = matches;
  if (row.readOnly !== true || row.permissionLevel !== "read_only") return [];
  if (selected === "trolmaster") {
    return row.contractStatus === "access_required" && row.credentialRequired ? matches : [];
  }
  return row.contractStatus === "implemented" ? matches : [];
}

export default function GrowIntegrationBuildPanel({
  mode,
  setupProvider,
  targetRef,
  facilityId,
  canConfigure = true,
  onBusyChange,
  unavailableReason
}: {
  mode: WorkspaceMode;
  setupProvider?: "pulse" | "trolmaster" | "ubibot" | "zentra";
  targetRef: string;
  facilityId?: string;
  canConfigure?: boolean;
  onBusyChange?: (busy: boolean) => void;
  unavailableReason?: string;
}) {
  const auth = useAuth();
  const { palette } = useAppTheme();
  const styles = useMemo(() => createStyles(palette), [palette]);
  const [connections, setConnections] = useState<IntegrationConnection[]>([]);
  const [providers, setProviders] = useState<IntegrationProvider[]>([]);
  const [spaces, setSpaces] = useState<IntegrationGrowSpace[]>([]);
  const [connectionId, setConnectionId] = useState("");
  const [sourceRevision, setSourceRevision] = useState<string>();
  const connectionIdRef = useRef(connectionId);
  connectionIdRef.current = connectionId;
  const [mappings, setMappings] = useState<IntegrationDeviceMapping[]>([]);
  const [confirmed, setConfirmed] = useState<false | { confirmationId?: string }>(false);
  const [busy, setBusyState] = useState(false);
  function requestMessage(error: unknown) {
    return setupProvider
      ? "The request could not be verified. Refresh the saved records before trying again."
      : errorMessage(error);
  }
  const [firstReading, setFirstReading] = useState<{
    sourceId: string;
    connectionId: string;
    point?: { timestamp: string; values: string[] };
  } | null>(null);
  const [status, setStatus] = useState("");
  const [selectedProviderId, setSelectedProviderId] = useState("");
  const selectedProviderRef = useRef(selectedProviderId);
  selectedProviderRef.current = selectedProviderId;
  const [credential, setCredential] = useState("");
  const [readState, setReadState] = useState<"loading" | "ready" | "error">("loading");
  const [readError, setReadError] = useState("");
  const accountId = auth.user?.id || auth.user?._id;
  const context = useMemo(
    () => ({
      mode,
      setupProvider,
      targetRef,
      facilityId,
      canConfigure,
      accountId,
      session: auth.token,
      isHydrating: auth.isHydrating,
      isAuthed: auth.isAuthed
    }),
    [
      mode,
      setupProvider,
      targetRef,
      facilityId,
      canConfigure,
      accountId,
      auth.token,
      auth.isHydrating,
      auth.isAuthed
    ]
  );
  const [snapshotContext, setSnapshotContext] = useState<typeof context | null>(null);
  const currentContextRef = useRef(context);
  currentContextRef.current = context;
  const mountedRef = useRef(false);
  const readLockRef = useRef<object | null>(null);
  const operationRef = useRef<object | null>(null);
  const readyContextRef = useRef<typeof context | null>(null);
  const actionGenerationRef = useRef(0);
  const actionGeneration = actionGenerationRef.current;
  const busyCallbackRef = useRef(onBusyChange);
  busyCallbackRef.current = onBusyChange;
  const workspaceScope = useMemo(
    () => ({
      workspaceType: mode,
      ...(mode === "facility" && facilityId ? { facilityId } : {})
    }),
    [facilityId, mode]
  );
  const workspaceScopeReady = mode !== "facility" || Boolean(facilityId);
  const sessionReady = Boolean(
    accountId && auth.token && auth.isAuthed && !auth.isHydrating
  );
  const canRead = Boolean(targetRef && workspaceScopeReady && sessionReady);
  const isCurrent = useCallback(
    () => mountedRef.current && currentContextRef.current === context,
    [context]
  );
  const isOperationCurrent = (operation: object) =>
    isCurrent() && operationRef.current === operation;
  const setBusy = (value: boolean) => {
    setBusyState(value);
    busyCallbackRef.current?.(value);
  };

  const load = useCallback(
    async (operation?: object) => {
      // Check the captured context before touching shared locks: an old handler must
      // not invalidate a newer workspace's in-flight read.
      if (
        !isCurrent() ||
        !canRead ||
        readLockRef.current ||
        (operation ? operationRef.current !== operation : operationRef.current)
      )
        return;
      const read = {};
      readLockRef.current = read;
      readyContextRef.current = null;
      actionGenerationRef.current += 1;
      setFirstReading(null);
      setReadState("loading");
      setReadError("");
      setConfirmed(false);
      busyCallbackRef.current?.(true);
      const readIsCurrent = () => isCurrent() && readLockRef.current === read;
      try {
        const [connectionRows, spaceRows, providerRows] = await Promise.all([
          listIntegrationConnections(workspaceScope),
          listIntegrationSpaces({ ...workspaceScope, targetRef, targetType: "grow" }),
          listIntegrationProviders()
        ]);
        if (!readIsCurrent()) return;
        if (
          !Array.isArray(connectionRows) ||
          !Array.isArray(spaceRows) ||
          !Array.isArray(providerRows)
        ) {
          throw new Error(
            "Integration data is unavailable. Retry to verify the saved records."
          );
        }
        setConnections(connectionRows);
        setSpaces(spaceRows);
        setProviders(providerRows);
        if (
          connectionIdRef.current &&
          !connectionRows.some((row) => row.id === connectionIdRef.current)
        ) {
          setConnectionId("");
          setSourceRevision(undefined);
          setMappings([]);
        }
        const connectable = availableSetup(providerRows, setupProvider);
        const nextProviderId = connectable.some(
          (provider) => provider.id === selectedProviderRef.current
        )
          ? selectedProviderRef.current
          : connectable[0]?.id || "";
        if (nextProviderId !== selectedProviderRef.current) setCredential("");
        setSelectedProviderId(nextProviderId);
        setSnapshotContext(context);
        readyContextRef.current = context;
        setReadState("ready");
      } catch (error) {
        if (!readIsCurrent()) return;
        setReadError(requestMessage(error));
        setReadState("error");
      } finally {
        if (readIsCurrent()) {
          readLockRef.current = null;
          if (!operationRef.current) busyCallbackRef.current?.(false);
        }
      }
    },
    [canRead, context, isCurrent, setupProvider, targetRef, workspaceScope]
  );

  useEffect(() => {
    mountedRef.current = true;
    readLockRef.current = null;
    operationRef.current = null;
    readyContextRef.current = null;
    actionGenerationRef.current += 1;
    setConnections([]);
    setProviders([]);
    setSpaces([]);
    setSnapshotContext(null);
    setConnectionId("");
    setSourceRevision(undefined);
    setMappings([]);
    setConfirmed(false);
    setCredential("");
    setSelectedProviderId("");
    setStatus("");
    setReadError("");
    setReadState("loading");
    setBusyState(false);
    busyCallbackRef.current?.(false);
    void load();
    return () => {
      mountedRef.current = false;
      readLockRef.current = null;
      operationRef.current = null;
      readyContextRef.current = null;
      actionGenerationRef.current += 1;
      busyCallbackRef.current?.(false);
    };
  }, [load]);

  const hasSnapshot = snapshotContext === context;
  const matchesSetup = (row: IntegrationConnection) =>
    !setupProvider ||
    (row?.provider === setupProvider &&
      row.workspaceType === "facility" &&
      !!facilityId && row.facilityId === facilityId &&
      row.readOnly === true && row.permissionLevel === "read_only" &&
      typeof row.id === "string" && !!row.id.trim());
  const visibleConnections = hasSnapshot ? connections.filter(matchesSetup) : [];
  const visibleSpaces = hasSnapshot
    ? spaces.filter((space) =>
        !setupProvider ||
        (space.provider === setupProvider && space.growId === targetRef &&
          space.permissionLevel === "read_only" &&
          visibleConnections.some((row) => row.id === space.connectionId))
      )
    : [];
  const connectableProviders = availableSetup(hasSnapshot ? providers : [], setupProvider);
  const selectedProvider = connectableProviders.find(
    (provider) => provider.id === selectedProviderId
  );
  const recordsReady = canRead && hasSnapshot && readState === "ready";
  const hasAdapter = !setupProvider || selectedProvider?.contractStatus === "implemented";
  const readingOptions = mode === "facility" && facilityId && setupProvider &&
    selectedProvider?.id === setupProvider && hasAdapter && recordsReady && canConfigure
      ? visibleConnections.flatMap(row => readingChoices(row, visibleSpaces, facilityId, targetRef))
      : [];
  const controlsDisabled = busy || !canConfigure || !recordsReady;
  const canAct = () =>
    isCurrent() &&
    canRead &&
    canConfigure &&
    readyContextRef.current === context &&
    !readLockRef.current &&
    !operationRef.current &&
    actionGeneration === actionGenerationRef.current;
  const beginOperation = () => {
    if (!canAct()) return null;
    const operation = {};
    setFirstReading(null);
    operationRef.current = operation;
    actionGenerationRef.current += 1;
    setBusy(true);
    return operation;
  };
  const finishOperation = (operation: object) => {
    if (!isOperationCurrent(operation)) return;
    operationRef.current = null;
    setBusy(false);
  };

  async function saveProviderConnection() {
    if (!selectedProvider || !credential.trim() || !canAct()) return;
    const operation = beginOperation();
    if (!operation) return;
    let saved = false;
    setStatus(`Saving ${selectedProvider.name} connection...`);
    try {
      const connection = await createIntegrationConnection({
        provider: selectedProvider.id,
        label: selectedProvider.name,
        credentials: { apiKey: credential.trim() },
        workspaceType: mode,
        ...(mode === "facility" && facilityId ? { facilityId } : {}),
        config: mode === "facility" && facilityId ? { facilityId } : undefined
      });
      if (!isOperationCurrent(operation)) return;
      if (!matchesSetup(connection)) {
        setCredential("");
        throw new Error("The saved connection could not be verified.");
      }
      saved = true;
      setCredential("");
      setConnections((rows) => [
        connection,
        ...rows.filter((row) => row.id !== connection.id)
      ]);
      if (selectedProvider.contractStatus === "implemented") {
        const tested = await testIntegrationConnection(connection.id);
        if (!isOperationCurrent(operation)) return;
        if (!matchesSetup(tested) || tested.id !== connection.id)
          throw new Error(
            "Connection test returned an unavailable record. Retry to verify the saved connection."
          );
        setConnections((rows) => [tested, ...rows.filter((row) => row.id !== tested.id)]);
        setStatus(
          tested.status === "connected"
            ? `${selectedProvider.name} access test returned successfully. Confirm devices and dated readings separately.`
            : `${selectedProvider.name} key saved securely, but the connection test did not confirm a connected state. Review its status before discovering devices.`
        );
      } else {
        setConnections((rows) => [
          connection,
          ...rows.filter((row) => row.id !== connection.id)
        ]);
        setStatus(
          `${selectedProvider.name} key saved securely. Saving a key does not read a device. Check Available connections for preview options.`
        );
      }
    } catch (error) {
      if (!isOperationCurrent(operation)) return;
      setStatus(
        saved
          ? `Key saved securely, but connection verification failed. ${requestMessage(error)}`
          : requestMessage(error)
      );
      await load(operation);
    } finally {
      finishOperation(operation);
    }
  }

  async function discover(connection: IntegrationConnection) {
    if (!hasAdapter || !visibleConnections.some((row) => row.id === connection.id)) return;
    const operation = beginOperation();
    if (!operation) return;
    setStatus(`Testing ${connection.label} and discovering its devices...`);
    setConfirmed(false);
    setConnectionId("");
    setSourceRevision(undefined);
    setMappings([]);
    try {
      const tested = await testIntegrationConnection(connection.id);
      if (!isOperationCurrent(operation)) return;
      if (!matchesSetup(tested) || tested.id !== connection.id)
        throw new Error(
          "Connection test returned an unavailable record. Retry to verify the saved connection."
        );
      setConnections((rows) => [tested, ...rows.filter((row) => row.id !== tested.id)]);
      if (tested.status !== "connected") {
        setStatus(
          "Connection testing did not confirm a connected state. No devices were discovered; review the connection status and try again."
        );
        return;
      }
      const structure = await fetchIntegrationStructure(connection.id);
      if (!isOperationCurrent(operation)) return;
      if (mode === "facility" && structure.sourceRevision !== undefined &&
          (typeof structure.sourceRevision !== "string" || !structure.sourceRevision.trim())) {
        clearOutdatedDevices();
        return;
      }
      setSourceRevision(mode === "facility" ? structure.sourceRevision : undefined);
      setConnectionId(connection.id);
      setMappings(structure.suggestedMappings);
      setStatus(
        structure.suggestedMappings.length
          ? "Review every suggested space and zone. Nothing has been created yet."
          : "The connection worked, but the provider returned no devices to map."
      );
    } catch (error) {
      if (!isOperationCurrent(operation)) return;
      setStatus(requestMessage(error));
    } finally {
      finishOperation(operation);
    }
  }

  function updateMapping(index: number, field: "roomName" | "zoneName", value: string) {
    if (!canAct()) return;
    actionGenerationRef.current += 1;
    setMappings((current) =>
      current.map((mapping, mappingIndex) =>
        mappingIndex === index ? { ...mapping, [field]: value } : mapping
      )
    );
    setConfirmed(false);
  }

  function clearOutdatedDevices() {
    setConfirmed(false);
    setConnectionId("");
    setSourceRevision(undefined);
    setMappings([]);
    setStatus("The connection changed. Choose Discover devices again to load its current devices.");
  }

  async function confirm() {
    if (
      !connectionId ||
      !mappings.length ||
      !visibleConnections.some((connection) => connection.id === connectionId)
    )
      return;
    const operation = beginOperation();
    if (!operation) return;
    setConfirmed(false);
    setStatus("Reviewing grow space mappings...");
    try {
      const destination = mode === "facility" ? {
        targetRef,
        targetType: "grow" as const,
        ...(sourceRevision ? { sourceRevision } : {})
      } : undefined;
      const preview = destination
        ? await previewIntegrationMapping(connectionId, mappings, destination)
        : await previewIntegrationMapping(connectionId, mappings);
      if (!isOperationCurrent(operation)) return;
      if (destination && preview.sourceRevision !== sourceRevision) {
        clearOutdatedDevices();
        return;
      }
      if (destination && (preview.requestedTargetRef !== targetRef || preview.targetType !== "grow")) {
        throw new Error("Mapping review did not confirm the selected grow. Review the mapping again.");
      }
      const saved = destination
        ? await confirmIntegrationMapping(connectionId, preview.mappings, destination)
        : await confirmIntegrationMapping(connectionId, preview.mappings);
      if (!isOperationCurrent(operation)) return;
      const confirmation = saved?.mappingConfirmation;
      if (destination && confirmation?.sourceRevision !== sourceRevision) {
        clearOutdatedDevices();
        return;
      }
      if (destination && (saved?.id !== connectionId || !confirmation?.id ||
          confirmation.requestedTargetRef !== targetRef || confirmation.targetType !== "grow" ||
          confirmation.targetRef !== preview.targetRef)) {
        throw new Error("Mapping confirmation did not match the selected grow. Review the mapping again.");
      }
      setMappings(preview.mappings);
      setConfirmed({ ...(destination ? { confirmationId: confirmation?.id } : {}) });
      setStatus(
        `Reviewed ${preview.deviceCount} device${preview.deviceCount === 1 ? "" : "s"} across ${preview.roomCount} space${preview.roomCount === 1 ? "" : "s"}. Confirm below to create or update them.`
      );
    } catch (error) {
      if (!isOperationCurrent(operation)) return;
      if (mode === "facility" && (error as { code?: string })?.code === "MAPPING_SOURCE_CHANGED") {
        clearOutdatedDevices();
        return;
      }
      setStatus(requestMessage(error));
    } finally {
      finishOperation(operation);
    }
  }

  async function build() {
    if (
      !confirmed ||
      !connectionId ||
      !visibleConnections.some((connection) => connection.id === connectionId)
    )
      return;
    const operation = beginOperation();
    if (!operation) return;
    setStatus("Creating or updating reviewed grow spaces...");
    try {
      const result = await autoBuildIntegrationSpaces(connectionId, {
        mode,
        targetRef,
        targetType: "grow",
        ...(mode === "facility" && confirmed.confirmationId ? { confirmationId: confirmed.confirmationId } : {})
      });
      if (!isOperationCurrent(operation)) return;
      setStatus(
        `Created or updated ${result.createdOrUpdated} read-only grow space${result.createdOrUpdated === 1 ? "" : "s"}. Running this again will update the same spaces instead of duplicating them.`
      );
      setConfirmed(false);
      await load(operation);
    } catch (error) {
      if (!isOperationCurrent(operation)) return;
      if (mode === "facility" && (error as { code?: string })?.code === "MAPPING_REVIEW_REQUIRED") {
        setConfirmed(false);
        setStatus("This mapping changed or no longer matches your selected grow. Review the mapping again before building.");
      } else {
        setStatus(requestMessage(error));
      }
    } finally {
      finishOperation(operation);
    }
  }

  async function viewReading(choice: ReadingChoice) {
    const operation = beginOperation();
    if (!operation) return;
    const current = () => isOperationCurrent(operation);
    try {
      const point = await readFirstStoredPoint(choice, current);
      if (current()) setFirstReading({ connectionId: choice.connectionId, sourceId: choice.sourceId, point });
    } catch {
      if (current()) setFirstReading({ connectionId: choice.connectionId, sourceId: choice.sourceId });
    } finally {
      finishOperation(operation);
    }
  }

  async function importHistory(connection: IntegrationConnection, days: number) {
    if (
      !visibleConnections.some((row) => row.id === connection.id) ||
      !hasAdapter ||
      !visibleSpaces.some((space) => space.connectionId === connection.id)
    )
      return;
    const operation = beginOperation();
    if (!operation) return;
    const end = new Date();
    const start = new Date(end.getTime() - days * 24 * 60 * 60 * 1000);
    setStatus(`Importing ${days} days of ${connection.label} history...`);
    try {
      const summary = await importIntegrationHistory(connection.id, {
        mode,
        targetRef,
        targetType: "grow",
        startIso: start.toISOString(),
        endIso: end.toISOString(),
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"
      });
      if (!isOperationCurrent(operation)) return;
      setStatus(
        summary.failures
          ? `Imported ${summary.ingested} new and ${summary.updated} updated readings; ${summary.failures} of ${summary.devices} devices need attention.`
          : `Imported ${summary.ingested} new and ${summary.updated} updated readings from ${summary.devices} device${summary.devices === 1 ? "" : "s"}.`
      );
      await load(operation);
    } catch (error) {
      if (!isOperationCurrent(operation)) return;
      setStatus(requestMessage(error));
    } finally {
      finishOperation(operation);
    }
  }

  return (
    <View style={styles.card}>
      <Text accessibilityRole="header" aria-level={2} style={styles.title}>
        Devices, rooms, and imported history
      </Text>
      <Text style={styles.body}>
        Connect a supported controller or monitor, discover its devices, review the room
        and zone mapping, then create read-only spaces for this grow. Imported readings
        keep their provider, device, timestamp, metric, and unit provenance.
      </Text>
      {!targetRef ? (
        <Text style={styles.warning}>
          Select or create a grow before connecting devices or importing history.
        </Text>
      ) : null}
      {mode === "facility" && !facilityId ? (
        <Text style={styles.warning}>
          Select a Facility before loading connections or changing grow mappings.
        </Text>
      ) : null}
      {!sessionReady ? (
        <Text style={styles.warning}>
          Sign in and wait for your workspace to load before viewing integration data.
        </Text>
      ) : null}

      {canRead ? (
        <View style={styles.section}>
          {readState === "loading" ? (
            <Text accessibilityLiveRegion="polite" style={styles.body}>
              {hasSnapshot
                ? "Refreshing integrations… Previously loaded data is shown until verification finishes."
                : "Loading integration connections, providers, and grow spaces…"}
            </Text>
          ) : null}
          {readState === "error" ? (
            <>
              <Text accessibilityRole="alert" style={styles.warning}>
                {hasSnapshot
                  ? "Previously loaded integration data is shown. Setup, mapping, and history actions are paused until Retry succeeds."
                  : "Integration data is unavailable. Retry to verify connections, providers, and grow spaces."}
              </Text>
              <Text style={styles.warning}>{readError}</Text>
            </>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: busy || readState === "loading" }}
            disabled={busy || readState === "loading"}
            onPress={() => void load()}
            style={[
              styles.secondaryButton,
              (busy || readState === "loading") && styles.disabled
            ]}
          >
            <Text style={styles.secondaryButtonText}>
              {readState === "error" ? "Retry integrations" : "Refresh integrations"}
            </Text>
          </Pressable>
        </View>
      ) : null}

      {setupProvider && canConfigure && recordsReady && !selectedProvider ? (
        <Text accessibilityRole="alert" style={styles.body}>
          Setup is unavailable for the selected provider. Refresh to check availability.
        </Text>
      ) : null}
      {canConfigure && targetRef && workspaceScopeReady && connectableProviders.length ? (
        <View style={styles.section}>
          <Text style={styles.subtitle}>Add a controller or monitor</Text>
          <Text style={styles.body}>
            Choose the provider and enter the key or token issued to this customer.
            GrowPath encrypts it and starts read only.
          </Text>
          <View style={styles.providerChoices}>
            {connectableProviders.map((provider) => (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{
                  selected: selectedProviderId === provider.id,
                  disabled: controlsDisabled
                }}
                disabled={controlsDisabled}
                key={provider.id}
                onPress={() => {
                  if (!canAct() || selectedProviderId === provider.id) return;
                  actionGenerationRef.current += 1;
                  setSelectedProviderId(provider.id);
                  setCredential("");
                }}
                style={[
                  styles.providerChoice,
                  selectedProviderId === provider.id && styles.providerChoiceSelected,
                  controlsDisabled && styles.disabled
                ]}
              >
                <Text style={styles.secondaryButtonText}>{provider.name}</Text>
              </Pressable>
            ))}
          </View>
          {selectedProvider?.setupNote ? (
            <Text style={styles.body}>{selectedProvider.setupNote}</Text>
          ) : null}
          <TextInput
            accessibilityLabel={`${selectedProvider?.name || "Provider"} API key or token`}
            autoCapitalize="none"
            editable={!controlsDisabled}
            onChangeText={(value) => {
              if (!canAct() || value === credential) return;
              actionGenerationRef.current += 1;
              setCredential(value);
            }}
            placeholder="API key or token"
            placeholderTextColor={palette.textMuted}
            secureTextEntry
            style={styles.input}
            value={credential}
          />
          <View style={styles.connectionActions}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: controlsDisabled || !credential.trim() }}
              disabled={controlsDisabled || !credential.trim()}
              onPress={() => void saveProviderConnection()}
              style={[
                styles.primaryButton,
                (controlsDisabled || !credential.trim()) && styles.disabled
              ]}
            >
              <Text style={styles.primaryButtonText}>
                {selectedProvider?.contractStatus === "implemented"
                  ? "Save and test connection"
                  : "Save key only"}
              </Text>
            </Pressable>
            {selectedProvider?.requestUrl ? (
              <Pressable
                accessibilityRole="link"
                onPress={() => void Linking.openURL(selectedProvider.requestUrl || "")}
                style={styles.secondaryButton}
              >
                <Text style={styles.secondaryButtonText}>Open provider API setup</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      ) : null}

      {visibleSpaces.length ? (
        <View style={styles.section}>
          <Text style={styles.subtitle}>{setupProvider ? "Mapped grow spaces" : "Connected grow spaces"}</Text>
          {visibleSpaces.map((space) => (
            <View key={space.id} style={styles.spaceRow}>
              <Text style={styles.spaceName}>
                {space.name}
                {space.zoneName ? ` / ${space.zoneName}` : ""}
              </Text>
              <Text style={styles.body}>
                {space.provider} · {space.devices.length} device
                {space.devices.length === 1 ? "" : "s"} · read only
              </Text>
            </View>
          ))}
        </View>
      ) : null}

      <View style={styles.section}>
        <Text style={styles.subtitle}>Available connections</Text>
        {visibleConnections.length ? (
          visibleConnections.map((connection) => (
            <View key={connection.id} style={styles.connectionRow}>
              <View style={styles.connectionCopy}>
                <Text style={styles.spaceName}>{connection.label}</Text>
                <Text style={styles.body}>
                  {connection.provider} · {connection.status === "connected"
                    ? "saved connection"
                    : connection.status} · read only
                </Text>
              </View>
              {mode === "facility" && setupProvider === "trolmaster" &&
                selectedProvider?.id === "trolmaster" && canConfigure &&
                recordsReady && facilityId && !credential && connection.hasCredentials === true &&
                connection.auth?.encrypted === true && connection.auth?.configured === true &&
                typeof connection.connectionRevision === "string" &&
                /^[a-f0-9]{64}$/.test(connection.connectionRevision) ? (
                  <TrolMasterPreview
                    key={connection.connectionRevision}
                    facilityId={facilityId}
                    targetRef={targetRef}
                    connectionId={connection.id}
                    connectionRevision={connection.connectionRevision}
                    busy={busy}
                    beginOperation={beginOperation}
                    isOperationCurrent={isOperationCurrent}
                    finishOperation={finishOperation}
                  />
                ) : null}
              {hasAdapter ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Discover devices from ${connection.label}`}
                accessibilityState={{ disabled: controlsDisabled }}
                disabled={controlsDisabled}
                onPress={() => void discover(connection)}
                style={[styles.secondaryButton, controlsDisabled && styles.disabled]}
              >
                <Text style={styles.secondaryButtonText}>Discover devices</Text>
              </Pressable>
              ) : null}
              {hasAdapter && visibleSpaces.some((space) => space.connectionId === connection.id) ? (
                <View style={styles.historyActions}>
                  {[7, 30, 90].map((days) => (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Import the last ${days} days from ${connection.label}`}
                      accessibilityState={{ disabled: controlsDisabled }}
                      disabled={controlsDisabled}
                      key={days}
                      onPress={() => void importHistory(connection, days)}
                      style={[
                        styles.secondaryButton,
                        controlsDisabled && styles.disabled
                      ]}
                    >
                      <Text style={styles.secondaryButtonText}>{days} day history</Text>
                    </Pressable>
                  ))}
                </View>
              ) : null}
            </View>
          ))
        ) : recordsReady ? (
          <Text style={styles.body}>
            No controller connection is saved yet. Select a supported provider
            and use the key issued for your account.
          </Text>
        ) : null}
      </View>

      {readingOptions.length ? (
        <View style={styles.section}>
          <Text accessibilityRole="header" aria-level={2} style={styles.subtitle}>
            Check saved readings
          </Text>
          <Text style={styles.body}>
            View the first saved reading in the last successful import window for a device.
            This reads saved data without contacting the provider. Compare the time and
            values with the provider. Check missing units there before using the data.
          </Text>
          {readingOptions.map(choice => {
            const result = firstReading?.sourceId === choice.sourceId &&
              firstReading.connectionId === choice.connectionId ? firstReading : null;
            return (
              <View key={choice.connectionId + "/" + choice.sourceId} style={styles.mappingRow}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ disabled: controlsDisabled }}
                  disabled={controlsDisabled}
                  onPress={() => void viewReading(choice)}
                  style={[styles.secondaryButton, controlsDisabled && styles.disabled]}
                >
                  <Text style={styles.secondaryButtonText}>
                    View first saved reading for {choice.label}
                  </Text>
                </Pressable>
                {result ? (
                  <View accessibilityLiveRegion="polite" style={styles.mappingRow}>
                    {result.point ? (
                      <>
                        <Text style={styles.spaceName}>{result.point.timestamp}</Text>
                        {result.point.values.map(value => (
                          <Text key={value} style={styles.body}>{value}</Text>
                        ))}
                      </>
                    ) : (
                      <Text style={styles.body}>
                        Could not verify a saved reading for this device and time window.
                        Refresh integrations and check the selected grow.
                      </Text>
                    )}
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      ) : null}

      {hasSnapshot && mappings.length ? (
        <View style={styles.section}>
          <Text style={styles.subtitle}>Review mapping</Text>
          {mappings.map((mapping, index) => (
            <View key={mapping.deviceId} style={styles.mappingRow}>
              <Text style={styles.spaceName}>{mapping.deviceName}</Text>
              <Text style={styles.body}>
                {mapping.metrics.join(", ") || "Provider metrics need manual review"}
              </Text>
              <TextInput
                accessibilityLabel={`Space name for ${mapping.deviceName}`}
                editable={!controlsDisabled}
                onChangeText={(value) => updateMapping(index, "roomName", value)}
                placeholder="Room, tent, greenhouse, or outdoor area"
                placeholderTextColor={palette.textMuted}
                style={styles.input}
                value={mapping.roomName}
              />
              <TextInput
                accessibilityLabel={`Zone name for ${mapping.deviceName}`}
                editable={!controlsDisabled}
                onChangeText={(value) => updateMapping(index, "zoneName", value)}
                placeholder="Optional zone"
                placeholderTextColor={palette.textMuted}
                style={styles.input}
                value={mapping.zoneName}
              />
            </View>
          ))}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Confirm reviewed grow space mappings"
            accessibilityState={{ disabled: controlsDisabled }}
            disabled={controlsDisabled}
            onPress={() => void confirm()}
            style={[styles.primaryButton, controlsDisabled && styles.disabled]}
          >
            <Text style={styles.primaryButtonText}>Review mapping summary</Text>
          </Pressable>
          {confirmed ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Create or update the confirmed grow spaces"
              accessibilityState={{ disabled: controlsDisabled }}
              disabled={controlsDisabled}
              onPress={() => void build()}
              style={[styles.primaryButton, controlsDisabled && styles.disabled]}
            >
              <Text style={styles.primaryButtonText}>Create / update grow spaces</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {hasSnapshot && status ? (
        <Text accessibilityLiveRegion="polite" style={styles.status}>
          {status}
        </Text>
      ) : null}
      {!canConfigure ? (
        <Text style={styles.warning}>
          {unavailableReason ||
            "You can review connected data, but this workspace role cannot change device mappings."}
        </Text>
      ) : null}
    </View>
  );
}

export function createStyles(palette: ThemePalette) {
  return StyleSheet.create({
    card: {
      backgroundColor: palette.card,
      borderColor: palette.border,
      borderRadius: radius.card,
      borderWidth: 1,
      gap: 12,
      padding: 14
    },
    title: { color: palette.text, fontSize: 19, fontWeight: "900" },
    subtitle: { color: palette.text, fontSize: 16, fontWeight: "900" },
    body: { color: palette.textMuted, fontSize: 14, lineHeight: 20 },
    warning: { color: palette.warning, fontSize: 14, lineHeight: 20 },
    status: { color: palette.link, fontSize: 14, fontWeight: "700", lineHeight: 20 },
    section: { gap: 9 },
    providerChoices: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    providerChoice: {
      borderColor: palette.border,
      borderRadius: radius.pill,
      borderWidth: 1,
      justifyContent: "center",
      minHeight: 40,
      paddingHorizontal: 12,
      paddingVertical: 8
    },
    providerChoiceSelected: {
      backgroundColor: palette.accentSoft,
      borderColor: palette.accent
    },
    connectionActions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    spaceRow: {
      backgroundColor: palette.surface,
      borderColor: palette.border,
      borderRadius: radius.card,
      borderWidth: 1,
      gap: 3,
      padding: 11
    },
    spaceName: { color: palette.text, fontSize: 14, fontWeight: "800" },
    connectionRow: {
      alignItems: "center",
      backgroundColor: palette.surface,
      borderColor: palette.border,
      borderRadius: radius.card,
      borderWidth: 1,
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 10,
      justifyContent: "space-between",
      padding: 11
    },
    connectionCopy: { flex: 1, minWidth: 180 },
    historyActions: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
    mappingRow: {
      backgroundColor: palette.surface,
      borderColor: palette.border,
      borderRadius: radius.card,
      borderWidth: 1,
      gap: 7,
      padding: 11
    },
    input: {
      backgroundColor: palette.surface,
      borderColor: palette.border,
      borderRadius: radius.pill,
      borderWidth: 1,
      color: palette.text,
      minHeight: 44,
      paddingHorizontal: 12,
      paddingVertical: 9
    },
    primaryButton: {
      alignItems: "center",
      backgroundColor: palette.accent,
      borderRadius: radius.pill,
      minHeight: 44,
      justifyContent: "center",
      paddingHorizontal: 14,
      paddingVertical: 10
    },
    primaryButtonText: { color: palette.accentText, fontWeight: "900" },
    secondaryButton: {
      alignItems: "center",
      borderColor: palette.accent,
      borderRadius: radius.pill,
      borderWidth: 1,
      minHeight: 42,
      justifyContent: "center",
      paddingHorizontal: 12,
      paddingVertical: 9
    },
    secondaryButtonText: { color: palette.link, fontWeight: "800" },
    disabled: { opacity: 0.5 }
  });
}

const sensorFields = {
  "HCS-1": ["hy", "co2", "lp", "vpd", "tp"],
  "HCS-2": ["hy", "co2", "lp", "vpd", "tp", "mst"],
  "NFS-1": ["ph", "wc", "ec", "tp"]
};
const sensorNames: Record<string, string> = {
  hy: "Humidity", co2: "CO₂", lp: "LP", vpd: "VPD", tp: "Temperature",
  mst: "MST", ph: "pH", wc: "WC", ec: "EC"
};

function sensorRows(value: unknown, model: TrolMasterModel) {
  function check(ok: unknown): asserts ok {
    if (!ok) throw new Error("Invalid sensor report");
  }
  function object(v: unknown): asserts v is Record<string, unknown> {
    check(v && typeof v === "object" && !Array.isArray(v));
  }
  function decimal(v: unknown) {
    check(typeof v === "string" && v.length <= 32 && /^-?\d+(?:\.\d+)?$/.test(v));
    return v;
  }
  object(value);
  check(value.model === model && value.kind === "current" && Array.isArray(value.samples));
  if (value.status === "no_readings" && !value.samples.length) return [];
  check(value.status === "parsed" && value.samples.length === 1);
  const sample: unknown = value.samples[0];
  object(sample);
  check(sample.timeField === (model === "HCS-2" ? "t_stamp" : "timestamp"));
  check(typeof sample.timestamp === "number" && Number.isInteger(sample.timestamp) &&
    sample.timestamp >= 1e9 && sample.timestamp < 1e10);
  const rows = [["Device timestamp", String(sample.timestamp)]];
  const metrics = sample.measurements;
  object(metrics);
  check(Object.keys(metrics).length === sensorFields[model].length);
  for (const field of sensorFields[model]) {
    const metric = metrics[field];
    object(metric);
    const label = sensorNames[field];
    if ("scalar" in metric) {
      check(Object.keys(metric).length === 1);
      rows.push([label, decimal(metric.scalar)]);
    } else {
      check(model === "HCS-2" || (model === "HCS-1" && field === "vpd"));
      check(Object.keys(metric).length === 2 && Array.isArray(metric.zones) &&
        metric.zones.length > 0 && metric.zones.length <= 512);
      rows.push([label + " · first value", decimal(metric.leading)]);
      const seen = new Set<string>();
      for (const zone of metric.zones as unknown[]) {
        object(zone);
        const id = zone.zone;
        check(typeof id === "string" && /^[1-9]\d{0,5}$/.test(id) && !seen.has(id));
        seen.add(id);
        rows.push([label + " · zone " + id, decimal(zone.value)]);
      }
    }
  }
  return rows;
}

function TrolMasterPreview({
  facilityId, targetRef, connectionId, connectionRevision, busy,
  beginOperation, isOperationCurrent, finishOperation
}: {
  facilityId: string;
  targetRef: string;
  connectionId: string;
  connectionRevision: string;
  busy: boolean;
  beginOperation: () => object | null;
  isOperationCurrent: (operation: object) => boolean;
  finishOperation: (operation: object) => void;
}) {
  const { palette } = useAppTheme();
  const styles = useMemo(() => createStyles(palette), [palette]);
  const [model, setModel] = useState<TrolMasterModel>();
  const [controllerId, setControllerId] = useState("");
  const [rows, setRows] = useState<string[][]>([]);
  const [message, setMessage] = useState("");
  const generation = useRef(0);
  const version = generation.current;
  useEffect(() => () => { generation.current += 1; }, []);
  const disabled = busy || !model || !/^[0-9A-F]{16}$/.test(controllerId);
  function clearResult() {
    generation.current += 1;
    setMessage("");
    setRows([]);
  }
  async function readOnce() {
    if (!model || disabled || version !== generation.current) return;
    const operation = beginOperation();
    if (!operation) return;
    clearResult();
    const started = generation.current;
    const current = () => isOperationCurrent(operation) && started === generation.current;
    setMessage("Reading sensors…");
    try {
      const value = await readTrolMasterCurrent({
        facilityId, connectionId, connectionRevision, model, controllerId,
        targetType: "grow", targetRef
      });
      if (!current()) return;
      const readings = sensorRows(value, model);
      setRows(readings);
      setMessage(readings.length ? "Current sensor data" : "No current readings returned.");
    } catch (error) {
      if (!current()) return;
      const code = (error as { code?: string })?.code;
      setMessage(code === "TROLMASTER_COOLDOWN"
        ? "Please wait 10 minutes before trying this key again."
        : code === "TROLMASTER_CONNECTION_CHANGED" || code === "TROLMASTER_ACCESS_DENIED"
          ? "Refresh integrations and check your Facility permissions."
          : "Could not verify readings. Check the model, controller ID and API access.");
    } finally {
      finishOperation(operation);
    }
  }
  return (
    <View style={{ width: "100%", gap: 10 }}>
      <Text style={styles.subtitle}>TrolMaster · In testing</Text>
      <Text style={styles.body}>
        Choose your model and enter the 16 hexadecimal characters of its controller ID.
        This sends one read request using the saved key. Allow 10 minutes between reads.
        The preview does not save readings or change equipment.
      </Text>
      <View style={styles.providerChoices}>
        {(["HCS-1", "HCS-2", "NFS-1"] as const).map((id) => (
          <Pressable key={id} accessibilityRole="button" disabled={busy}
            accessibilityState={{ selected: model === id, disabled: busy }}
            style={[styles.providerChoice, model === id && styles.providerChoiceSelected]}
            onPress={() => {
              if (busy || model === id) return;
              clearResult();
              setModel(id);
              setControllerId("");
            }}>
            <Text style={styles.secondaryButtonText}>{id}</Text>
          </Pressable>
        ))}
      </View>
      <TextInput accessibilityLabel="Controller ID" placeholder="Controller ID"
        placeholderTextColor={palette.textMuted} style={styles.input} value={controllerId}
        autoCorrect={false} autoComplete="off" autoCapitalize="characters"
        secureTextEntry editable={!busy && !!model}
        onChangeText={(v) => {
          if (busy) return;
          clearResult();
          setControllerId(v.trim().toUpperCase());
        }} />
      <Pressable accessibilityRole="button" disabled={disabled}
        accessibilityState={{ disabled }} onPress={() => void readOnce()}
        style={[styles.primaryButton, disabled && styles.disabled]}>
        <Text style={styles.primaryButtonText}>Read current sensors</Text>
      </Pressable>
      {message ? <Text accessibilityLiveRegion="polite" style={styles.spaceName}>{message}</Text> : null}
      {rows.length ? (
        <Text style={styles.body}>
          Raw provider values. Compare each reading and timestamp with TrolMaster.
          Units, scale and freshness are unverified.
        </Text>
      ) : null}
      {rows.map(([label, value]) => (
        <View key={label} style={styles.providerChoices}>
          <Text style={styles.body}>{label}</Text>
          <Text style={styles.spaceName}>{value}</Text>
        </View>
      ))}
    </View>
  );
}
