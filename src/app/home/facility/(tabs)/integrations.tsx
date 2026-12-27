import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View
} from "react-native";
import { useRouter } from "expo-router";

import { apiRequest } from "@/api/apiRequest";
import { endpoints } from "@/api/endpoints";
import { previewSensorCsv, type ProbeFormat } from "@/utils/previewSensorCsv";
import { ScreenBoundary } from "@/components/ScreenBoundary";
import GrowIntegrationBuildPanel from "@/components/integrations/GrowIntegrationBuildPanel";
import { useAppTheme, type ThemePalette } from "@/theme/appTheme";
import { radius } from "@/theme/theme";
import { useEntitlements } from "@/entitlements";
import { useFacility } from "@/state/useFacility";
import { useFacilityRecordScope } from "@/features/facility/useFacilityRecordRead";

const SETUP_OPTIONS = [
  ["pulse", "Pulse", "Read-only setup available"],
  ["ubibot", "UbiBot", "Read-only setup · account key"],
  ["zentra", "METER / ZENTRA", "Read-only setup · API token"],
  ["trolmaster", "TrolMaster", "Read-only preview · API access required"]
] as const;
type SetupProvider = (typeof SETUP_OPTIONS)[number][0];

const PLANNED = ["AROYA", "SensorPush", "Aranet", "HOBOlink", "Monnit"];

function growRows(response: any) {
  if (response?.success === false || response?.ok === false)
    throw new Error(
      "Facility grow choices are unavailable. Retry to verify the destination."
    );
  const rows =
    response?.grows ??
    response?.items ??
    response?.data?.grows ??
    response?.data?.items ??
    response?.data ??
    response;
  if (!Array.isArray(rows) || rows.some((row) => !growId(row)))
    throw new Error(
      "Facility grow choices are unavailable. Retry to verify the destination."
    );
  const ids = rows.map(growId);
  if (new Set(ids).size !== ids.length)
    throw new Error(
      "Facility grow choices are ambiguous. Retry to verify the destination."
    );
  return rows;
}

function growId(row: any) {
  const id = row?.id || row?._id || row?.growId;
  return typeof id === "string" && id.trim() === id ? id : "";
}

function growName(row: any) {
  return String(row?.name || row?.title || row?.strain || "Facility grow");
}

function ProbeCsvPreview({ styles }: { styles: ReturnType<typeof createFacilityIntegrationsStyles> }) {
  const [lines, setLines] = useState<string[]>([]);
  const version = useRef(0);
  React.useLayoutEffect(() => {
    version.current = 0;
    return () => { version.current = -1; };
  }, []);

  function choose(format: ProbeFormat) {
    if (version.current < 0) return;
    const ticket = ++version.current;
    setLines([]);
    try {
      const picker = document.createElement("input");
      picker.type = "file";
      picker.accept = ".csv";
      picker.onchange = async () => {
        if (ticket !== version.current) return;
        const file = picker.files?.[0];
        picker.value = "";
        if (!file) return;
        setLines(["Checking file…"]);
        const next = await previewSensorCsv(format, file);
        if (ticket === version.current) setLines(next);
      };
      picker.click();
    } catch {
      setLines(["Couldn’t open the file picker. Try again in your browser."]);
    }
  }

  return (
    <View style={styles.card}>
      <Text accessibilityRole="header" aria-level={2} style={styles.cardTitle}>
        In testing · Local probe CSV preview
      </Text>
      <Text style={styles.body}>
        Preview up to three readings in this browser. No upload, import or cloud connection.
        Use a normalized file from one probe. Raw vendor exports haven’t been verified.
      </Text>
      <Text style={styles.body}>
        Use plain UTF-8 CSV without quotes. Start with timestamp, then include at least one
        measurement below. Use an ISO time with Z or a UTC offset, and a number in every
        measurement cell. Limit the file to 500 readings and 64,000 characters.
      </Text>
      <Text style={styles.body}>
        Check the time zone and units first. Use °C for temperature, mS/cm for EC and
        percent for water. GrowPath does not convert the measurements.
      </Text>
      <Text selectable style={styles.body}>timestamp,ph,ecMsCm,solutionTempC</Text>
      <Pressable accessibilityRole="button" style={[styles.secondaryAction, { maxWidth: "100%" }]} onPress={() => choose("bluelab")}>
        <Text style={styles.secondaryActionText}>Preview Bluelab / Edenic CSV</Text>
      </Pressable>
      <Text selectable style={styles.body}>timestamp,waterPct,ecMsCm,rootTempC</Text>
      <Pressable accessibilityRole="button" style={[styles.secondaryAction, { maxWidth: "100%" }]} onPress={() => choose("grodan")}>
        <Text style={styles.secondaryActionText}>Preview Grodan GroSens CSV</Text>
      </Pressable>
      {lines.length ? (
        <View style={styles.growChoices} accessibilityLiveRegion="polite">
          {lines.map((line, index) => <Text key={index} style={styles.body}>{line}</Text>)}
          <Pressable
            accessibilityRole="button"
            style={styles.secondaryAction}
            onPress={() => {
              if (version.current < 0) return;
              version.current++;
              setLines([]);
            }}
          >
            <Text style={styles.secondaryActionText}>Clear probe preview</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

export default function FacilityIntegrationsRoute() {
  const ent = useEntitlements();
  const scope = useFacilityRecordScope([
    "integrations",
    ent.selectedFacilityId,
    ent.facilityId
  ]);
  return <FacilityIntegrationsContent key={scope} />;
}

function FacilityIntegrationsContent() {
  const router = useRouter();
  const { palette } = useAppTheme();
  const styles = useMemo(() => createFacilityIntegrationsStyles(palette), [palette]);
  const entitlements = useEntitlements();
  const { selectedId: selectedFacilityId } = useFacility();
  const role = String(entitlements.facilityRole || "VIEWER").toUpperCase();
  const facilityId = String(
    selectedFacilityId || entitlements.selectedFacilityId || entitlements.facilityId || ""
  );
  const canConfigure = role === "OWNER" || role === "MANAGER";
  const [selected, setSelected] = useState<SetupProvider>("pulse");
  const [grows, setGrows] = useState<any[]>([]);
  const [selectedGrowId, setSelectedGrowId] = useState("");
  const [loadingGrows, setLoadingGrows] = useState(!!facilityId);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [panelBusy, setPanelBusy] = useState(false);
  const [growError, setGrowError] = useState("");
  const growLoadInFlight = useRef(false);
  const generation = useRef(0);

  const loadGrows = useCallback(async () => {
    if (!facilityId || growLoadInFlight.current) return;
    growLoadInFlight.current = true;
    const request = ++generation.current;
    setLoadingGrows(true);
    setGrowError("");
    try {
      const response = await apiRequest(endpoints.grows(facilityId), {
        method: "GET",
        cache: "no-store"
      });
      const rows = growRows(response);
      if (generation.current !== request) return;
      setGrows(rows);
      setHasLoaded(true);
      setSelectedGrowId((current) =>
        rows.some((row) => growId(row) === current) ? current : ""
      );
    } catch (error: any) {
      if (generation.current !== request) return;
      setGrowError(error?.message || "Unable to load Facility grows.");
    } finally {
      if (generation.current === request) {
        growLoadInFlight.current = false;
        setLoadingGrows(false);
      }
    }
  }, [facilityId]);

  const cancelRead = useCallback(() => {
    generation.current++;
    growLoadInFlight.current = false;
  }, []);
  useEffect(() => {
    void loadGrows();
    return cancelRead;
  }, [loadGrows, cancelRead]);

  function requestProvider(provider: string) {
    Alert.alert(
      `${provider} is not enabled yet`,
      "Email GrowPath to request this integration for your facility.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Email GrowPath",
          onPress: () =>
            Linking.openURL(
              `mailto:support@growpathai.com?subject=${encodeURIComponent(`${provider} facility integration`)}`
            )
        }
      ]
    );
  }

  const selectedGrow = grows.find((row) => growId(row) === selectedGrowId);
  const choicesReady = !!facilityId && hasLoaded && !loadingGrows && !growError;

  return (
    <ScreenBoundary
      title="Integrations"
      showBack
      backFallbackHref="/home/facility/dashboard"
    >
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.header}>
          <Text style={styles.kicker}>Facility setup</Text>
          <Text accessibilityRole="header" aria-level={1} style={styles.title}>
            Connect rooms and sensor data
          </Text>
          <Text style={styles.subtitle}>
            Choose the destination grow before mapping devices or importing readings.
            Supported connections stay read-only; provider structure, room names, zones,
            and history remain review steps instead of automatic guesses.
          </Text>
        </View>

        <View style={styles.card}>
          <Text accessibilityRole="header" aria-level={2} style={styles.cardTitle}>
            In testing
          </Text>
          <Text style={styles.body}>
            You can try a read-only check with your Pulse, UbiBot or METER / ZENTRA
            device. TrolMaster previews require a supported controller and an enabled account.
          </Text>
          <Text style={styles.body}>
            Before using the first reading, compare its value, unit and time with
            what your provider shows.
          </Text>
          <Text style={styles.body}>
            If you use Report Bug, describe the model and any mismatch.
            Leave out keys, tokens, IDs and private data.
          </Text>
        </View>

        <View style={styles.choiceRow}>
          {SETUP_OPTIONS.map(([provider, name, detail]) => (
            <Pressable
              key={provider}
              accessibilityRole="button"
              accessibilityLabel={`Select ${provider} integration`}
              accessibilityState={{ selected: selected === provider, disabled: panelBusy }}
              disabled={panelBusy}
              onPress={() => setSelected(provider)}
              style={[
                styles.providerChoice,
                selected === provider && styles.providerChoiceActive
              ]}
            >
              <Text style={styles.providerChoiceTitle}>
                {name}
              </Text>
              <Text style={styles.providerChoiceText}>
                {detail}
              </Text>
            </Pressable>
          ))}
        </View>

        {selected === "pulse" ? (
          <View style={styles.card}>
            <Text accessibilityRole="header" aria-level={2} style={styles.cardTitle}>
              Pulse read-only telemetry
            </Text>
            <Text style={styles.body}>
              Verify a Pulse API key, choose devices, create telemetry sources, and pull
              environment history.
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Connect Facility Pulse"
              disabled={!canConfigure}
              style={[styles.primaryAction, !canConfigure && styles.disabled]}
              onPress={() => router.push("/home/facility/tools/pulse" as any)}
            >
              <Text style={styles.primaryActionText}>Connect Pulse</Text>
            </Pressable>
            {!canConfigure ? (
              <Text style={styles.body}>
                Owners and managers can add connections. Your role can view connected
                facility data.
              </Text>
            ) : null}
          </View>
        ) : selected === "ubibot" || selected === "zentra" ? (
          <View style={styles.card}>
            <Text accessibilityRole="header" aria-level={2} style={styles.cardTitle}>
              {selected === "ubibot" ? "UbiBot account key" : "METER / ZENTRA API token"}
            </Text>
            <Text style={styles.body}>
              {canConfigure
                ? "Choose the destination grow below. Check the provider before entering a key or token."
                : "Only Facility owners and managers can set up this provider."}
            </Text>
            <Text style={styles.body}>
              Saving a key or testing access does not confirm readings. Review the device,
              grow and timestamp before relying on imported history.
            </Text>
          </View>
        ) : (
          <View style={styles.card}>
            <Text accessibilityRole="header" aria-level={2} style={styles.cardTitle}>
              TrolMaster developer access
            </Text>
            <Text style={styles.body}>
              Save your API key for a Facility grow. If Read current sensors appears
              under Available connections, you can try one reading from an HCS-1,
              HCS-2 or NFS-1. Otherwise only key storage is available.
            </Text>
            <Pressable
              accessibilityRole="link"
              accessibilityLabel="Open the TrolMaster developer portal"
              style={styles.primaryAction}
              onPress={() => Linking.openURL("https://developer.trolmaster.com/")}
            >
              <Text style={styles.primaryActionText}>Open developer portal</Text>
            </Pressable>
          </View>
        )}

        <View style={styles.card}>
          <Text accessibilityRole="header" aria-level={2} style={styles.cardTitle}>
            Choose the destination grow
          </Text>
          <Text style={styles.body}>
            A Facility is the ownership boundary, not a grow-history destination. Select
            the exact grow before discovering mappings, creating spaces, or importing
            readings.
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Refresh Facility grow choices for integrations"
            accessibilityState={{
              disabled: !facilityId || loadingGrows || panelBusy,
              busy: loadingGrows
            }}
            disabled={!facilityId || loadingGrows || panelBusy}
            onPress={() => void loadGrows()}
            style={styles.secondaryAction}
          >
            <Text style={styles.secondaryActionText}>
              {loadingGrows
                ? "Refreshing grow choices..."
                : growError
                  ? "Retry grow choices"
                  : "Refresh grow choices"}
            </Text>
          </Pressable>
          {loadingGrows ? (
            <View
              accessibilityLabel="Loading Facility grows for integrations"
              accessibilityRole="progressbar"
              style={styles.loadingRow}
            >
              <ActivityIndicator color={palette.accent} />
              <Text style={styles.body}>Loading grows...</Text>
            </View>
          ) : null}
          {growError ? (
            <View accessibilityRole="alert" style={styles.errorPanel}>
              <Text style={styles.errorText}>{growError}</Text>
            </View>
          ) : null}
          {hasLoaded && (loadingGrows || growError) ? (
            <Text style={styles.body}>
              Previously loaded grow choices shown. Destination actions wait for a
              successful refresh.
            </Text>
          ) : null}
          {!facilityId ? <Text style={styles.body}>Select a Facility first.</Text> : null}
          <View style={styles.growChoices}>
            {grows.map((grow) => {
              const id = growId(grow);
              const name = growName(grow);
              return (
                <Pressable
                  accessibilityLabel={`Use ${name} for Facility integrations`}
                  accessibilityRole="button"
                  accessibilityState={{
                    selected: selectedGrowId === id,
                    disabled: !choicesReady || panelBusy
                  }}
                  disabled={!choicesReady || panelBusy}
                  key={id}
                  onPress={() => setSelectedGrowId(id)}
                  style={[
                    styles.growChoice,
                    selectedGrowId === id && styles.growChoiceSelected
                  ]}
                >
                  <Text style={styles.connectionTitle}>{name}</Text>
                  <Text style={styles.body}>
                    {grow.roomName || grow.stage || grow.status || "Facility grow"}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          {choicesReady && !grows.length ? (
            <>
              <Text style={styles.body}>
                No Facility grows are available. Create a grow before building device
                spaces or importing history.
              </Text>
              <Pressable
                accessibilityRole="link"
                accessibilityLabel="Open Facility grows"
                onPress={() => router.push("/home/facility/grows" as any)}
                style={styles.secondaryAction}
              >
                <Text style={styles.secondaryActionText}>Open Grows</Text>
              </Pressable>
            </>
          ) : null}
        </View>

        {selectedGrowId ? (
          <View style={styles.selectedGrowSection}>
            <Text style={styles.status}>
              Destination: {selectedGrow ? growName(selectedGrow) : "Selected grow"}
            </Text>
            <GrowIntegrationBuildPanel
              key={JSON.stringify([selectedGrowId, selected])}
              setupProvider={selected}
              mode="facility"
              targetRef={selectedGrowId}
              facilityId={facilityId}
              canConfigure={canConfigure && !!choicesReady}
              onBusyChange={setPanelBusy}
              unavailableReason={
                canConfigure && !choicesReady
                  ? "Verify the destination grow with Refresh/Retry before changing mappings or importing history."
                  : undefined
              }
            />
          </View>
        ) : (
          <Text accessibilityRole="alert" style={styles.status}>
            No grow selected. Connection setup may be opened above, but mapping, build,
            and history actions stay unavailable until you choose a grow.
          </Text>
        )}

        <View style={styles.card}>
          <Text accessibilityRole="header" aria-level={2} style={styles.cardTitle}>
            Import controller and grow history
          </Text>
          <Text style={styles.body}>
            Upload an exported CSV, map its timestamp, temperature, and humidity columns,
            then save the readings to the selected grow. This works without sharing a
            manufacturer password and preserves older grow records for environment
            analysis.
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Import Facility grow history"
            disabled={!canConfigure || !choicesReady || panelBusy}
            accessibilityState={{ disabled: !canConfigure || !choicesReady || panelBusy }}
            style={[
              styles.primaryAction,
              (!canConfigure || !choicesReady || panelBusy) && styles.disabled
            ]}
            onPress={() =>
              router.push(
                selectedGrowId
                  ? ({
                      pathname: "/home/facility/tools/history-import",
                      params: {
                        growId: selectedGrowId,
                        growName: selectedGrow ? growName(selectedGrow) : "Facility grow",
                        roomId: String(selectedGrow?.roomId || ""),
                        roomName: String(selectedGrow?.roomName || "")
                      }
                    } as any)
                  : ("/home/facility/tools/history-import" as any)
              )
            }
          >
            <Text style={styles.primaryActionText}>Import grow history</Text>
          </Pressable>
          {!canConfigure ? (
            <Text style={styles.body}>
              Owners and managers can import controller history. Your role can review
              saved Facility records.
            </Text>
          ) : null}
          <Text style={styles.body}>Import methods:</Text>
          <View style={styles.providerGrid}>
            <View style={styles.importProvider}>
              <Text style={styles.importProviderText}>Controller CSV</Text>
              <Text style={styles.importStatus}>Available · review required</Text>
            </View>
            <View style={styles.importProvider}>
              <Text style={styles.importProviderText}>PDF source document</Text>
              <Text style={styles.comingSoon}>Reviewed extraction planned</Text>
            </View>
          </View>
          <Text style={styles.body}>
            CSV is the verified structured-data path today. GrowPath detects supported
            layouts when possible and still lets you map unknown controller exports
            manually. PDF reports can be retained as source evidence once reviewed
            extraction is enabled.
          </Text>
        </View>

        <View style={styles.card}>
          <Text accessibilityRole="header" aria-level={2} style={styles.cardTitle}>
            Growlink, Bluelab and Grodan
          </Text>
          <Text style={styles.body}>
            Growlink requires customer API access. Controller discovery and a 24-hour
            history check are still pending for this Facility setup.
          </Text>
          <Text style={styles.body}>
            Bluelab / Edenic and Grodan GroSens probe imports are unavailable.
            The general CSV importer above is for temperature and humidity.
          </Text>
        </View>

        {Platform.OS === "web" && !!facilityId ? (
          <ProbeCsvPreview key={selectedGrowId} styles={styles} />
        ) : null}

        <View style={styles.card}>
          <Text accessibilityRole="header" aria-level={2} style={styles.cardTitle}>
            More providers
          </Text>
          <Text style={styles.body}>
            These connectors are visible for planning but disabled until their production
            contract is enabled.
          </Text>
          <View style={styles.providerGrid}>
            {PLANNED.map((provider) => (
              <Pressable
                key={provider}
                accessibilityRole="button"
                accessibilityLabel={`Request the ${provider} Facility integration`}
                onPress={() => requestProvider(provider)}
                style={styles.disabledProvider}
              >
                <Text style={styles.disabledProviderText}>{provider}</Text>
                <Text style={styles.comingSoon}>Email to request</Text>
              </Pressable>
            ))}
          </View>
        </View>
      </ScrollView>
    </ScreenBoundary>
  );
}

export function createFacilityIntegrationsStyles(palette: ThemePalette) {
  return StyleSheet.create({
    container: { backgroundColor: palette.page, gap: 14, padding: 16, paddingBottom: 32 },
    header: { gap: 6 },
    kicker: {
      color: palette.textMuted,
      fontSize: 12,
      fontWeight: "800",
      textTransform: "uppercase"
    },
    title: { color: palette.text, fontSize: 28, fontWeight: "900" },
    subtitle: { color: palette.textMuted, fontSize: 15, lineHeight: 22, maxWidth: 820 },
    choiceRow: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
    providerChoice: {
      backgroundColor: palette.surface,
      borderColor: palette.border,
      borderRadius: radius.card,
      borderWidth: 1,
      minWidth: 180,
      padding: 14
    },
    providerChoiceActive: { borderColor: palette.accent, borderWidth: 2 },
    providerChoiceTitle: { color: palette.text, fontSize: 18, fontWeight: "900" },
    providerChoiceText: {
      color: palette.link,
      fontSize: 12,
      fontWeight: "800",
      marginTop: 4
    },
    card: {
      backgroundColor: palette.card,
      borderColor: palette.border,
      borderRadius: radius.card,
      borderWidth: 1,
      gap: 10,
      padding: 14
    },
    cardTitle: { color: palette.text, fontSize: 18, fontWeight: "900" },
    body: { color: palette.textMuted, fontSize: 14, lineHeight: 20 },
    input: {
      backgroundColor: palette.surface,
      borderColor: palette.border,
      borderRadius: radius.card,
      borderWidth: 1,
      color: palette.text,
      paddingHorizontal: 12,
      paddingVertical: 11
    },
    primaryAction: {
      alignItems: "center",
      alignSelf: "flex-start",
      backgroundColor: palette.accent,
      borderRadius: radius.card,
      paddingHorizontal: 16,
      paddingVertical: 11
    },
    primaryActionText: { color: palette.accentText, fontWeight: "900" },
    secondaryAction: {
      alignSelf: "flex-start",
      borderColor: palette.accent,
      borderRadius: radius.card,
      borderWidth: 1,
      paddingHorizontal: 14,
      paddingVertical: 10
    },
    secondaryActionText: { color: palette.link, fontWeight: "900" },
    status: {
      backgroundColor: palette.accentSoft,
      borderRadius: radius.card,
      color: palette.link,
      fontWeight: "800",
      padding: 12
    },
    selectedGrowSection: { gap: 10 },
    growChoices: { gap: 8 },
    growChoice: {
      backgroundColor: palette.surface,
      borderColor: palette.border,
      borderRadius: radius.card,
      borderWidth: 1,
      gap: 3,
      padding: 12
    },
    growChoiceSelected: {
      backgroundColor: palette.accentSoft,
      borderColor: palette.accent,
      borderWidth: 2
    },
    loadingRow: { alignItems: "center", flexDirection: "row", gap: 8 },
    errorPanel: { alignItems: "flex-start", gap: 8 },
    connectionRow: {
      borderBottomColor: palette.borderSoft,
      borderBottomWidth: 1,
      paddingVertical: 8
    },
    connectionTitle: { color: palette.text, fontWeight: "900" },
    errorText: { color: palette.danger, fontSize: 13, marginTop: 4 },
    wizardPanel: {
      borderTopColor: palette.border,
      borderTopWidth: 1,
      gap: 10,
      paddingTop: 12
    },
    mappingRow: { gap: 6 },
    providerGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    disabledProvider: {
      backgroundColor: palette.surfaceStrong,
      borderRadius: radius.card,
      opacity: 0.7,
      paddingHorizontal: 12,
      paddingVertical: 9
    },
    disabledProviderText: { color: palette.textMuted, fontWeight: "800" },
    importProvider: {
      backgroundColor: palette.accentSoft,
      borderColor: palette.borderSoft,
      borderRadius: radius.card,
      borderWidth: 1,
      paddingHorizontal: 12,
      paddingVertical: 9
    },
    importProviderText: { color: palette.text, fontWeight: "800" },
    importStatus: { color: palette.success, fontSize: 10, marginTop: 2 },
    comingSoon: { color: palette.textMuted, fontSize: 10, marginTop: 2 },
    disabled: { opacity: 0.5 }
  });
}
