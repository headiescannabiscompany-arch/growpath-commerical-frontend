import fs from "fs";
import path from "path";
import React from "react";
import { Alert } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";

import DewPointGuard, {
  createDewPointGuardStyles
} from "@/app/home/personal/(tabs)/tools/dew-point-guard";
import { getThemePalette } from "@/theme/appTheme";

jest.setTimeout(20000);

const mockSaveToolRunAndOpenJournal = jest.fn(async () => ({
  ok: true,
  toolRunId: "tr1"
}));
const mockSaveToolRunAndCreateTask = jest.fn(async () => ({
  ok: true,
  toolRunId: "tr1",
  taskId: "task-1"
}));
const mockListPersonalPlants = jest.fn();
const mockGetDocumentAsync = jest.fn();
let mockCsvAccount = "csv-owner";
let mockPulseGrow = "g1";
let mockPulseSession = "test-session";
jest.mock("@/auth/AuthContext", () => ({
  ...jest.requireActual("@/auth/AuthContext"),
  useOptionalAuth: () => ({ user: { id: mockCsvAccount }, token: mockPulseSession })
}));
const mockReadAsStringAsync = jest.fn();

jest.mock("expo-router", () => ({
  useLocalSearchParams: () => ({ growId: mockPulseGrow, plantId: "plant-blueberry-1" }),
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() })
}));

jest.mock("expo-document-picker", () => ({
  getDocumentAsync: (...args: any[]) => mockGetDocumentAsync(...args)
}));

jest.mock("expo-file-system/legacy", () => ({
  readAsStringAsync: (...args: any[]) => mockReadAsStringAsync(...args)
}));

jest.mock("@react-native-async-storage/async-storage", () => ({
  getItem: jest.fn(async () => null),
  setItem: jest.fn(async () => undefined),
  removeItem: jest.fn(async () => undefined)
}));

jest.mock("@/features/personal/tools/saveToolRunAndOpenJournal", () => ({
  saveToolRunAndOpenJournal: (...args: any[]) =>
    mockSaveToolRunAndOpenJournal.apply(null, args),
  saveToolRunAndCreateTask: (...args: any[]) =>
    mockSaveToolRunAndCreateTask.apply(null, args)
}));

jest.mock("@/api/plants", () => ({
  listPersonalPlants: (...args: any[]) => mockListPersonalPlants(...args)
}));

const mockListTelemetrySources = jest.fn();
const mockGetTelemetryPoints = jest.fn();
const mockBulkIngestTelemetryPoints = jest.fn();
const mockPullPulseWindow = jest.fn();
const mockCreateTelemetrySource = jest.fn();
const mockDeleteTelemetrySource = jest.fn();
const mockVerifyPulseApiKey = jest.fn();
const mockListPulseDevices = jest.fn();

jest.mock("@/api/telemetry", () => ({
  listTelemetrySources: (...args: any[]) => mockListTelemetrySources(...args),
  getTelemetryPoints: (...args: any[]) => mockGetTelemetryPoints(...args),
  bulkIngestTelemetryPoints: (...args: any[]) => mockBulkIngestTelemetryPoints(...args),
  pullPulseWindow: (...args: any[]) => mockPullPulseWindow(...args),
  createTelemetrySource: (...args: any[]) => mockCreateTelemetrySource(...args),
  deleteTelemetrySource: (...args: any[]) => mockDeleteTelemetrySource(...args),
  verifyPulseApiKey: (...args: any[]) => mockVerifyPulseApiKey(...args),
  listPulseDevices: (...args: any[]) => mockListPulseDevices(...args)
}));

describe("Dew Point Guard CSV flow", () => {
  beforeEach(() => {
    jest.resetAllMocks();
    mockCsvAccount = "csv-owner";
    mockPulseGrow = "g1";
    mockPulseSession = "test-session";
    const storage = new Map<string, string>();
    jest
      .mocked(AsyncStorage.getItem)
      .mockImplementation(async (key) => storage.get(key) ?? null);
    jest.mocked(AsyncStorage.setItem).mockImplementation(async (key, value) => {
      storage.set(key, value);
    });
    jest.mocked(AsyncStorage.removeItem).mockImplementation(async (key) => {
      storage.delete(key);
    });
    mockGetDocumentAsync.mockResolvedValue({ canceled: true });
    mockReadAsStringAsync.mockResolvedValue("");
    mockSaveToolRunAndOpenJournal.mockResolvedValue({ ok: true, toolRunId: "tr1" });
    mockSaveToolRunAndCreateTask.mockResolvedValue({
      ok: true,
      toolRunId: "tr1",
      taskId: "task-1"
    });
    mockListPersonalPlants.mockResolvedValue([
      {
        id: "plant-blueberry-1",
        growId: "g1",
        name: "Blueberry row A",
        cropCommonName: "Blueberry",
        scientificName: "Vaccinium corymbosum",
        cultivar: "Duke",
        cropProfileId: "crop-blueberry-1",
        stage: "fruiting",
        medium: "soil",
        growthProfile: {
          phenoLabel: "early-fruiting",
          sizeMetrics: { canopyWidthCm: 120 },
          timingAdjustments: { fruitingDaysOffset: -4 },
          waterUseProfile: { observedDemand: "medium" }
        }
      }
    ]);

    mockListTelemetrySources.mockResolvedValue([
      {
        id: "s-upload",
        growId: "g1",
        type: "upload",
        name: "Upload Telemetry",
        timezone: "America/New_York",
        isActive: true,
        workspaceType: "personal",
        config: {
          provider: "generic",
          workspaceType: "personal",
          importReview: {
            provider: "generic",
            growId: "g1",
            workspaceType: "personal",
            roomId: null,
            roomName: "Tent 1",
            timezone: "America/New_York"
          }
        }
      }
    ]);

    mockGetTelemetryPoints.mockResolvedValue({
      sourceId: "s-upload",
      startIso: "2026-02-27T00:00:00.000Z",
      endIso: "2026-02-27T12:00:00.000Z",
      points: []
    });

    mockBulkIngestTelemetryPoints.mockImplementation(async ({ points }) => ({
      ingested: points.length,
      updated: 0,
      skipped: 0,
      acknowledged: points.length
    }));
    mockPullPulseWindow.mockResolvedValue({
      sourceId: "s-upload",
      pulled: 0,
      updated: 0,
      startIso: "",
      endIso: ""
    });
    mockVerifyPulseApiKey.mockResolvedValue({ ok: true });
    mockListPulseDevices.mockResolvedValue([]);
    mockCreateTelemetrySource.mockImplementation(async (input: any) => ({
      id: input.type === "pulse" ? "s-pulse" : "s-upload-created",
      isActive: true,
      ...input
    }));
    mockDeleteTelemetrySource.mockResolvedValue({
      sourceId: "s-upload",
      deletedAt: "2026-08-25T18:00:00.000Z",
      deletedPointCount: 119
    });
  });

  async function prepareReviewedGenericCsv(
    screen: ReturnType<typeof render>,
    csv = [
      "ts,tempF,rh",
      "2026-02-27T05:00:00.000Z,70,60",
      "2026-02-27T05:10:00.000Z,69,62"
    ].join("\n")
  ) {
    fireEvent.press(screen.getByTestId("dpg-mode-source"));
    fireEvent.press(screen.getByTestId("dpg-load-sources"));
    await waitFor(() => expect(mockListTelemetrySources).toHaveBeenCalled());
    fireEvent.changeText(screen.getByTestId("dpg-source-timezone"), "America/New_York");
    fireEvent.changeText(screen.getByTestId("dpg-csv-paste"), csv);
    fireEvent.press(screen.getByTestId("dpg-csv-parse"));
    await waitFor(() => expect(screen.getByTestId("dpg-csv-preview-count")).toBeTruthy());
    fireEvent.changeText(screen.getByTestId("dpg-csv-room-name"), "Tent 1");
    fireEvent.press(screen.getByTestId("dpg-confirm-csv-review"));
    await waitFor(() =>
      expect(screen.getByTestId("dpg-csv-review-confirmed")).toBeTruthy()
    );
    await waitFor(() => expect(screen.getByTestId("dpg-csv-ingest")).not.toBeDisabled());
  }

  function historyFixture(count: number) {
    const start = Date.UTC(2026, 0, 1);
    return [
      "timestamp,tempF,rh",
      ...Array.from(
        { length: count },
        (_, index) => new Date(start + index * 60_000).toISOString() + ",70,60"
      )
    ].join("\n");
  }

  it("imports the full reviewed 5,001 timestamps and counts duplicate and invalid rows", async () => {
    const csv = historyFixture(5001) + "\n2026-01-01T00:00:00.000Z,78,62\nbad-date,90,60";
    const screen = render(<DewPointGuard />);
    await prepareReviewedGenericCsv(screen, csv);
    expect(screen.getByTestId("dpg-csv-plan")).toHaveTextContent(
      /5001 unique readings from 5003 rows/
    );
    expect(screen.getByTestId("dpg-csv-plan")).toHaveTextContent(/1 invalid/);
    expect(screen.getByTestId("dpg-csv-plan")).toHaveTextContent(/1 duplicate/);
    fireEvent.press(screen.getByTestId("dpg-csv-ingest"));
    await waitFor(
      () =>
        expect(screen.getByTestId("dpg-csv-progress")).toHaveTextContent(/5001 of 5001/),
      { timeout: 5000 }
    );
    const calls = mockBulkIngestTelemetryPoints.mock.calls.map(([input]) => input);
    expect(calls.map((input) => input.points.length)).toEqual([
      ...Array(10).fill(500),
      1
    ]);
    expect(calls[0].points[0].ts).toBe("2026-01-01T00:00:00.000Z");
    expect(calls[0].points[0].rh).toBe(62);
    expect(calls[10].points[0].ts).toBe(
      new Date(Date.UTC(2026, 0, 1) + 5000 * 60000).toISOString()
    );
    expect(
      new Set(calls.flatMap((input) => input.points.map((point: any) => point.ts))).size
    ).toBe(5001);
    const savedOffsets = jest
      .mocked(AsyncStorage.setItem)
      .mock.calls.filter(([key]) => key.startsWith("gp:history-csv:"));
    expect(savedOffsets.map(([, value]) => value)).toEqual(
      Array.from({ length: 10 }, (_, i) => String((i + 1) * 500))
    );
    expect(savedOffsets[0][0]).toMatch(/^gp:history-csv:v1:[0-9a-f]{64}$/);
  });

  it("resumes only confirmed readings after a failed batch, unmount and exact re-selection", async () => {
    const csv = historyFixture(1001);
    mockBulkIngestTelemetryPoints
      .mockResolvedValueOnce({ acknowledged: 500, ingested: 500, updated: 0, skipped: 0 })
      .mockRejectedValueOnce(new Error("temporary network failure"));
    const first = render(<DewPointGuard />);
    await prepareReviewedGenericCsv(first, csv);
    fireEvent.press(first.getByTestId("dpg-csv-ingest"));
    await waitFor(() => expect(first.getByText("Resume import")).toBeTruthy());
    expect(first.getByTestId("dpg-csv-progress")).toHaveTextContent(/500 of 1001/);
    first.unmount();

    const resumed = render(<DewPointGuard />);
    await prepareReviewedGenericCsv(resumed, csv);
    expect(resumed.getByTestId("dpg-csv-progress")).toHaveTextContent(/500 of 1001/);
    fireEvent.press(resumed.getByTestId("dpg-csv-ingest"));
    await waitFor(() =>
      expect(resumed.getByTestId("dpg-csv-progress")).toHaveTextContent(/1001 of 1001/)
    );
    const batches = mockBulkIngestTelemetryPoints.mock.calls.map(
      ([input]) => input.points
    );
    expect(batches.map((points) => points.length)).toEqual([500, 500, 500, 1]);
    expect(batches[1][0].ts).toBe(batches[2][0].ts);
  });

  it("starts at the first row for revised file contents even with the same file length, name and mapping", async () => {
    const csv = historyFixture(501);
    mockBulkIngestTelemetryPoints
      .mockResolvedValueOnce({ acknowledged: 500, ingested: 500, updated: 0, skipped: 0 })
      .mockRejectedValueOnce(new Error("disconnected"));
    const screen = render(<DewPointGuard />);
    await prepareReviewedGenericCsv(screen, csv);
    fireEvent.press(screen.getByTestId("dpg-csv-ingest"));
    await waitFor(() => expect(screen.getByText("Resume import")).toBeTruthy());
    const revised = csv.replace(",70,60", ",70,61");
    fireEvent.changeText(screen.getByTestId("dpg-csv-paste"), revised);
    expect(screen.queryByTestId("dpg-csv-review-confirmed")).toBeNull();
    expect(screen.queryByTestId("dpg-csv-ingest")).toBeNull();
    fireEvent.press(screen.getByTestId("dpg-csv-parse"));
    fireEvent.press(screen.getByTestId("dpg-confirm-csv-review"));
    await waitFor(() => expect(screen.getByTestId("dpg-csv-ingest")).not.toBeDisabled());
    fireEvent.press(screen.getByTestId("dpg-csv-ingest"));
    await waitFor(() =>
      expect(screen.getByTestId("dpg-csv-progress")).toHaveTextContent(/501 of 501/)
    );
    expect(mockBulkIngestTelemetryPoints.mock.calls[2][0].points[0]).toMatchObject({
      ts: "2026-01-01T00:00:00.000Z",
      rh: 61
    });
  });

  it("pauses at an acknowledged boundary and prevents overlapping starts", async () => {
    let resolveFirst!: (value: any) => void;
    mockBulkIngestTelemetryPoints.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveFirst = resolve;
        })
    );
    const screen = render(<DewPointGuard />);
    await prepareReviewedGenericCsv(screen, historyFixture(501));
    const button = screen.getByTestId("dpg-csv-ingest");
    fireEvent.press(button);
    fireEvent.press(button);
    await waitFor(() => expect(screen.getByTestId("dpg-csv-pause")).toBeTruthy());
    fireEvent.press(screen.getByTestId("dpg-csv-pause"));
    await act(async () => {
      resolveFirst({ acknowledged: 500, ingested: 500, updated: 0, skipped: 0 });
    });
    await waitFor(() => expect(screen.getByText("Resume import")).toBeTruthy());
    expect(mockBulkIngestTelemetryPoints).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("dpg-csv-progress")).toHaveTextContent(/500 of 501/);
    fireEvent.press(screen.getByTestId("dpg-csv-ingest"));
    await waitFor(() =>
      expect(screen.getByTestId("dpg-csv-progress")).toHaveTextContent(/501 of 501/)
    );
  });

  it("will not guess confirmation from an older response or send the next batch", async () => {
    mockBulkIngestTelemetryPoints.mockResolvedValue({
      ingested: 500,
      updated: 0,
      skipped: 0
    });
    const screen = render(<DewPointGuard />);
    await prepareReviewedGenericCsv(screen, historyFixture(501));
    fireEvent.press(screen.getByTestId("dpg-csv-ingest"));
    await waitFor(() => expect(screen.getByText("Resume import")).toBeTruthy());
    expect(screen.getByTestId("dpg-csv-progress")).toHaveTextContent(/0 of 501/);
    expect(mockBulkIngestTelemetryPoints).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/Import complete/)).toBeNull();
  });

  it("stops sending after an in-flight request when the account or file changes", async () => {
    let acknowledge!: (value: any) => void;
    mockBulkIngestTelemetryPoints.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          acknowledge = resolve;
        })
    );
    const screen = render(<DewPointGuard />);
    await prepareReviewedGenericCsv(screen, historyFixture(501));
    fireEvent.press(screen.getByTestId("dpg-csv-ingest"));
    await waitFor(() => expect(mockBulkIngestTelemetryPoints).toHaveBeenCalledTimes(1));
    mockCsvAccount = "second-user";
    screen.rerender(<DewPointGuard />);
    fireEvent.changeText(
      screen.getByTestId("dpg-csv-paste"),
      "timestamp,tempF,rh\n2026-03-01T00:00:00Z,69,60"
    );
    await act(async () => {
      acknowledge({ acknowledged: 500, ingested: 500, updated: 0, skipped: 0 });
    });
    expect(mockBulkIngestTelemetryPoints).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId("dpg-csv-progress")).toBeNull();
    expect(screen.queryByTestId("dpg-csv-review-confirmed")).toBeNull();
  });

  it("themes every Dew Point Guard surface and input in Night and Day modes", () => {
    const nightPalette = getThemePalette("night", "dark");
    const dayPalette = getThemePalette("day", "light");
    const nightStyles = createDewPointGuardStyles(nightPalette);
    const dayStyles = createDewPointGuardStyles(dayPalette);

    expect(nightStyles.screen.backgroundColor).toBe(nightPalette.page);
    expect(nightStyles.input).toEqual(
      expect.objectContaining({
        backgroundColor: nightPalette.surface,
        borderColor: nightPalette.border,
        color: nightPalette.text
      })
    );
    expect(nightStyles.panel).toEqual(
      expect.objectContaining({
        backgroundColor: nightPalette.surfaceMuted,
        borderColor: nightPalette.border
      })
    );
    expect(nightStyles.chip.backgroundColor).toBe(nightPalette.surface);
    expect(nightStyles.chipActive.backgroundColor).toBe(nightPalette.accent);
    expect(nightStyles.chipTextActive.color).toBe(nightPalette.accentText);
    expect(nightStyles.primaryButton.backgroundColor).toBe(nightPalette.accent);
    expect(nightStyles.primaryButtonText.color).toBe(nightPalette.accentText);
    expect(nightStyles.secondaryButton.backgroundColor).toBe(nightPalette.surface);
    expect(nightStyles.secondaryButtonText.color).toBe(nightPalette.link);
    expect(nightStyles.selectCardActive.backgroundColor).toBe(nightPalette.accentSoft);
    expect(nightStyles.summaryPanel.backgroundColor).toBe(nightPalette.surfaceMuted);
    expect(nightStyles.successText.color).toBe(nightPalette.success);
    expect(nightStyles.warningText.color).toBe(nightPalette.warning);
    expect(nightStyles.errorText.color).toBe(nightPalette.danger);

    expect(dayStyles.screen.backgroundColor).toBe(dayPalette.page);
    expect(dayStyles.input.backgroundColor).toBe(dayPalette.surface);
    expect(dayStyles.sectionTitle.color).toBe(dayPalette.text);
    expect(dayStyles.mutedText.color).toBe(dayPalette.textMuted);
    expect(dayStyles.primaryButton.backgroundColor).toBe(dayPalette.accent);
  });

  it("keeps every Dew Point Guard input and source color palette-aware", () => {
    const source = fs.readFileSync(
      path.join(process.cwd(), "src/app/home/personal/(tabs)/tools/dew-point-guard.tsx"),
      "utf8"
    );
    const inputs = source.match(/<TextInput\b/g) || [];

    expect(inputs).toHaveLength(4);
    expect(source.match(/placeholderTextColor={palette\.textMuted}/g) || []).toHaveLength(
      inputs.length
    );
    expect(source.match(/selectionColor={palette\.accent}/g) || []).toHaveLength(
      inputs.length
    );
    expect(source).not.toMatch(/#[0-9a-f]{3,8}|rgba?\(|\b(?:white|black)\b/i);
  });

  it("requires confirmation and removes the selected source with its imported history", async () => {
    const screen = render(<DewPointGuard />);
    fireEvent.press(screen.getByTestId("dpg-mode-source"));
    fireEvent.press(screen.getByTestId("dpg-load-sources"));
    await waitFor(() => expect(screen.getByTestId("dpg-source-s-upload")).toBeTruthy());

    fireEvent.press(screen.getByTestId("dpg-remove-selected-source"));
    expect(mockDeleteTelemetrySource).not.toHaveBeenCalled();
    expect(screen.getByTestId("dpg-remove-source-confirmation")).toBeTruthy();
    fireEvent.press(screen.getByTestId("dpg-confirm-remove-source"));

    await waitFor(() =>
      expect(mockDeleteTelemetrySource).toHaveBeenCalledWith("s-upload")
    );
    await waitFor(() => expect(screen.queryByTestId("dpg-source-s-upload")).toBeNull());
  });

  it("can cancel source removal without deleting data", async () => {
    const screen = render(<DewPointGuard />);
    fireEvent.press(screen.getByTestId("dpg-mode-source"));
    fireEvent.press(screen.getByTestId("dpg-load-sources"));
    await waitFor(() => expect(screen.getByTestId("dpg-source-s-upload")).toBeTruthy());

    fireEvent.press(screen.getByTestId("dpg-remove-selected-source"));
    fireEvent.press(screen.getByTestId("dpg-cancel-remove-source"));

    expect(mockDeleteTelemetrySource).not.toHaveBeenCalled();
    expect(screen.queryByTestId("dpg-remove-source-confirmation")).toBeNull();
  });

  it("parses pasted CSV, maps columns, ingests, and refreshes window", async () => {
    const { getByTestId } = render(<DewPointGuard />);

    fireEvent.press(getByTestId("dpg-mode-source"));
    fireEvent.press(getByTestId("dpg-load-sources"));
    await waitFor(() => expect(mockListTelemetrySources).toHaveBeenCalled());

    fireEvent.press(getByTestId("dpg-source-s-upload"));

    const csv =
      "ts,tempF,rh\n" +
      "2026-02-27T05:00:00.000Z,70,60\n" +
      "2026-02-27T05:10:00.000Z,69,62\n" +
      "2026-02-27T05:20:00,68,61\n";

    fireEvent.changeText(getByTestId("dpg-csv-paste"), csv);
    fireEvent.press(getByTestId("dpg-csv-parse"));

    await waitFor(() => expect(getByTestId("dpg-csv-preview-count")).toBeTruthy());

    fireEvent.press(getByTestId("dpg-unit-f"));

    fireEvent.press(getByTestId("dpg-map-ts"));
    fireEvent.press(getByTestId("dpg-col-0"));
    fireEvent.press(getByTestId("dpg-map-temp"));
    fireEvent.press(getByTestId("dpg-col-1"));
    fireEvent.press(getByTestId("dpg-map-rh"));
    fireEvent.press(getByTestId("dpg-col-2"));

    fireEvent.changeText(getByTestId("dpg-source-timezone"), "America/New_York");
    fireEvent.changeText(getByTestId("dpg-csv-room-name"), "Tent 1");
    fireEvent.press(getByTestId("dpg-confirm-csv-review"));
    await waitFor(() => expect(getByTestId("dpg-csv-review-confirmed")).toBeTruthy());
    await waitFor(() => expect(getByTestId("dpg-csv-ingest")).not.toBeDisabled());

    fireEvent.press(getByTestId("dpg-csv-ingest"));
    await waitFor(() => expect(mockBulkIngestTelemetryPoints).toHaveBeenCalled());

    const call = mockBulkIngestTelemetryPoints.mock.calls[0][0];
    expect(call.sourceId).toBe("s-upload");
    expect(call.points).toHaveLength(3);
    expect(call.points[0].ts).toBe("2026-02-27T05:00:00.000Z");
    expect(call.points[0].rh).toBe(60);
    expect(Math.abs(call.points[0].airTempC - 21.1111)).toBeLessThan(0.02);
    expect(call.points[2].ts).toBe("2026-02-27T10:20:00.000Z");

    await waitFor(() => expect(mockGetTelemetryPoints).toHaveBeenCalled());
  });

  it("reads a native document URI through Expo FileSystem without retaining the URI", async () => {
    mockGetDocumentAsync.mockResolvedValueOnce({
      canceled: false,
      assets: [
        {
          uri: "content://document/provider/private-history.csv",
          name: "controller-history.csv",
          size: 88,
          mimeType: "text/csv"
        }
      ]
    });
    mockReadAsStringAsync.mockResolvedValueOnce(
      "timestamp,tempF,rh\n2026-02-27T05:00:00.000Z,70,60"
    );
    const screen = render(<DewPointGuard />);
    fireEvent.press(screen.getByTestId("dpg-mode-source"));
    fireEvent.press(screen.getByTestId("dpg-pick-csv"));

    await waitFor(() =>
      expect(mockReadAsStringAsync).toHaveBeenCalledWith(
        "content://document/provider/private-history.csv"
      )
    );
    await waitFor(() =>
      expect(screen.getByTestId("dpg-csv-review-file").props.children.join("")).toContain(
        "controller-history.csv"
      )
    );
    expect(screen.queryByText(/content:\/\/document\/provider/)).toBeNull();

    fireEvent.changeText(screen.getByTestId("dpg-source-timezone"), "America/New_York");
    fireEvent.changeText(screen.getByTestId("dpg-csv-room-name"), "Greenhouse A");
    fireEvent.press(screen.getByTestId("dpg-confirm-csv-review"));
    await waitFor(() =>
      expect(screen.getByTestId("dpg-csv-review-confirmed")).toBeTruthy()
    );
    fireEvent.press(screen.getByTestId("dpg-create-source-from-csv"));
    await waitFor(() => expect(mockCreateTelemetrySource).toHaveBeenCalled());
    const createInput = mockCreateTelemetrySource.mock.calls[0][0];
    expect(createInput.config.sourceFileIdentity).toMatchObject({
      name: "controller-history.csv",
      mimeType: "text/csv",
      uriScheme: "content"
    });
    expect(JSON.stringify(createInput)).not.toContain("content://document/provider");
  });

  it("passes explicit Facility workspace scope when loading history sources", async () => {
    const screen = render(
      <DewPointGuard
        historyImportMode
        workspaceType="facility"
        facilityId="facility-1"
        growLabel="Flower Cycle 12"
        initialRoomName="Flower A"
      />
    );
    fireEvent.press(screen.getByTestId("dpg-load-sources"));

    await waitFor(() =>
      expect(mockListTelemetrySources).toHaveBeenCalledWith("g1", {
        workspaceType: "facility",
        facilityId: "facility-1",
        targetType: "grow"
      })
    );
  });

  it("blocks an AC Infinity file from an unrelated generic upload source", async () => {
    const screen = render(<DewPointGuard />);
    fireEvent.press(screen.getByTestId("dpg-mode-source"));
    fireEvent.press(screen.getByTestId("dpg-load-sources"));
    await waitFor(() => expect(mockListTelemetrySources).toHaveBeenCalled());
    fireEvent.changeText(screen.getByTestId("dpg-source-timezone"), "America/New_York");
    fireEvent.changeText(
      screen.getByTestId("dpg-csv-paste"),
      [
        '"Device ID","Test Controller","",""',
        '"Sample Frequency","10 MIN","",""',
        '"Start Time","03/18/2026 1:28:00 AM","",""',
        '"End Time","03/18/2026 1:38:00 AM","",""',
        '"Temperature Units","°F","",""',
        '"Time","Inside Temperature","Inside Relative Humidity"',
        '"03/18/2026 1:28 AM","64.7","41.2"'
      ].join("\n")
    );
    fireEvent.press(screen.getByTestId("dpg-csv-parse"));
    await waitFor(() => expect(screen.getByTestId("dpg-csv-preview-count")).toBeTruthy());
    fireEvent.changeText(screen.getByTestId("dpg-csv-room-name"), "Tent 1");
    fireEvent.press(screen.getByTestId("dpg-confirm-csv-review"));
    await waitFor(() =>
      expect(screen.getByTestId("dpg-csv-review-confirmed")).toBeTruthy()
    );

    expect(screen.getByTestId("dpg-csv-source-mismatch")).toBeTruthy();
    expect(screen.getByTestId("dpg-csv-ingest")).toBeDisabled();
    fireEvent.press(screen.getByTestId("dpg-csv-ingest"));
    expect(mockBulkIngestTelemetryPoints).not.toHaveBeenCalled();
  });

  it("rejects an invalid source timezone during review", async () => {
    const alertSpy = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    const screen = render(<DewPointGuard />);
    fireEvent.press(screen.getByTestId("dpg-mode-source"));
    fireEvent.changeText(
      screen.getByTestId("dpg-csv-paste"),
      "timestamp,tempF,rh\n2026-02-27T05:00:00.000Z,70,60"
    );
    fireEvent.press(screen.getByTestId("dpg-csv-parse"));
    await waitFor(() => expect(screen.getByTestId("dpg-csv-preview-count")).toBeTruthy());
    fireEvent.changeText(screen.getByTestId("dpg-csv-room-name"), "Tent 1");
    fireEvent.changeText(screen.getByTestId("dpg-source-timezone"), "Moon/Sea");
    fireEvent.press(screen.getByTestId("dpg-confirm-csv-review"));

    expect(alertSpy).toHaveBeenCalledWith(
      "Timezone not recognized",
      expect.stringContaining("IANA timezone")
    );
    expect(screen.queryByTestId("dpg-csv-review-confirmed")).toBeNull();
    expect(screen.getByTestId("dpg-csv-ingest")).toBeDisabled();
  });

  it("re-imports matching timestamps through duplicate-safe upsert", async () => {
    const screen = render(<DewPointGuard />);
    await prepareReviewedGenericCsv(screen);

    fireEvent.press(screen.getByTestId("dpg-csv-ingest"));
    await waitFor(() => expect(mockBulkIngestTelemetryPoints).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.getByTestId("dpg-csv-ingest")).not.toBeDisabled());
    fireEvent.press(screen.getByTestId("dpg-csv-ingest"));
    await waitFor(() => expect(mockBulkIngestTelemetryPoints).toHaveBeenCalledTimes(2));

    const [first, second] = mockBulkIngestTelemetryPoints.mock.calls.map(
      ([input]) => input
    );
    expect(first.mode).toBe("upsert");
    expect(second.mode).toBe("upsert");
    expect(second.sourceId).toBe(first.sourceId);
    expect(second.points.map((point: any) => point.ts)).toEqual(
      first.points.map((point: any) => point.ts)
    );
    expect(mockCreateTelemetrySource).not.toHaveBeenCalled();
  });

  it("detects an AC Infinity export, creates a sanitized source, and preserves optional channels", async () => {
    mockListTelemetrySources.mockResolvedValueOnce([]);
    const screen = render(<DewPointGuard />);
    fireEvent.press(screen.getByTestId("dpg-mode-source"));
    fireEvent.press(screen.getByTestId("dpg-load-sources"));
    await waitFor(() => expect(mockListTelemetrySources).toHaveBeenCalled());
    fireEvent.changeText(screen.getByTestId("dpg-source-timezone"), "America/New_York");

    const csv = [
      '"Device ID","Test Controller","",""',
      '"Sample Frequency","24 HRS","",""',
      '"Start Time","03/18/2026 1:28:00 AM","",""',
      '"End Time","03/19/2026 1:28:00 AM","",""',
      '"Temperature Units","°F","",""',
      '"Time","CO₂ (Sensor 1)","LIGHT (Sensor 1)","Inside Temperature","Inside Relative Humidity","Inside VPD","Outside Temperature","Outside Relative Humidity"',
      '"03/18/2026 1:28 AM","606","2.5","64.7","41.2","1.22","69.9","30.6"',
      '"03/19/2026 1:28 AM","620","3.0","65.1","42.0","1.20","70.1","31.2"'
    ].join("\n");
    fireEvent.changeText(screen.getByTestId("dpg-csv-paste"), csv);
    fireEvent.press(screen.getByTestId("dpg-csv-parse"));

    expect(screen.getByTestId("dpg-csv-import-summary").props.children).toContain(
      "AC Infinity export detected"
    );
    expect(screen.getByTestId("dpg-csv-warning").props.children).toContain(
      "one sample per day"
    );
    fireEvent.changeText(screen.getByTestId("dpg-csv-room-name"), "Flower A");
    fireEvent.press(screen.getByTestId("dpg-csv-light-controller-state"));
    expect(screen.getByTestId("dpg-csv-light-state-note").props.children).toBeTruthy();
    fireEvent.press(screen.getByTestId("dpg-confirm-csv-review"));
    await waitFor(() =>
      expect(screen.getByTestId("dpg-csv-review-confirmed")).toBeTruthy()
    );
    fireEvent.press(screen.getByTestId("dpg-create-source-from-csv"));
    await waitFor(() => expect(mockCreateTelemetrySource).toHaveBeenCalled());
    expect(mockCreateTelemetrySource).toHaveBeenCalledWith(
      expect.objectContaining({
        growId: "g1",
        type: "upload",
        name: "AC Infinity CSV History",
        timezone: "America/New_York",
        workspaceType: "personal",
        targetType: "grow",
        config: expect.objectContaining({
          provider: "ac_infinity",
          importMode: "csv",
          temperatureUnit: "F",
          importReview: expect.objectContaining({
            provider: "ac_infinity",
            growId: "g1",
            roomName: "Flower A",
            workspaceType: "personal",
            timezone: "America/New_York",
            lightingColumnMeaning: "controller_state"
          }),
          columns: expect.arrayContaining([
            "Inside Temperature",
            "Inside Relative Humidity"
          ])
        })
      })
    );

    await waitFor(() =>
      expect(screen.queryByTestId("dpg-csv-source-mismatch")).toBeNull()
    );
    await waitFor(() => expect(screen.getByTestId("dpg-csv-ingest")).not.toBeDisabled());

    fireEvent.press(screen.getByTestId("dpg-csv-ingest"));
    await waitFor(() => expect(mockBulkIngestTelemetryPoints).toHaveBeenCalled());
    expect(mockBulkIngestTelemetryPoints.mock.calls[0][0].points[0]).toEqual(
      expect.objectContaining({
        ts: "2026-03-18T05:28:00.000Z",
        rh: 41.2,
        vpdKpa: 1.22,
        co2Ppm: 606,
        lightValue: 2.5,
        lightUnit: "controller_reported_lighting_state"
      })
    );
  });

  it("verifies Pulse credentials, loads devices, and creates a Pulse telemetry source", async () => {
    mockListPulseDevices.mockResolvedValue([
      { id: "pulse-1", name: "Flower Room", model: "Pulse Pro" }
    ]);

    const { getByTestId, getByText } = render(<DewPointGuard />);

    fireEvent.press(getByTestId("dpg-mode-source"));
    fireEvent.changeText(getByTestId("dpg-pulse-api-key"), "PULSE-SECRET");
    expect(getByTestId("dpg-pulse-api-key").props.accessibilityLabel).toBe(
      "Pulse API key"
    );
    expect(getByTestId("dpg-pulse-api-key").props.secureTextEntry).toBe(true);
    fireEvent.press(getByTestId("dpg-pulse-verify-devices"));

    await waitFor(() =>
      expect(mockVerifyPulseApiKey).toHaveBeenCalledWith({
        workspaceType: "personal",
        apiKey: "PULSE-SECRET"
      })
    );
    await waitFor(() =>
      expect(mockListPulseDevices).toHaveBeenCalledWith({
        workspaceType: "personal",
        apiKey: "PULSE-SECRET"
      })
    );
    await waitFor(() => expect(getByText("Flower Room")).toBeTruthy());

    fireEvent.press(getByTestId("dpg-pulse-device-pulse-1"));
    fireEvent.press(getByTestId("dpg-create-pulse-source"));

    await waitFor(() =>
      expect(mockCreateTelemetrySource).toHaveBeenCalledWith({
        growId: "g1",
        type: "pulse",
        name: "Pulse Flower Room",
        timezone: "America/New_York",
        workspaceType: "personal",
        targetType: "grow",
        config: {
          pulse: {
            apiKey: "PULSE-SECRET",
            deviceId: "pulse-1"
          }
        }
      })
    );
    await waitFor(() => expect(getByTestId("dpg-pulse-api-key").props.value).toBe(""));
  });

  it("passes the selected Facility scope when checking Pulse credentials", async () => {
    const { getByTestId } = render(
      <DewPointGuard historyImportMode workspaceType="facility" facilityId="facility-2" />
    );

    fireEvent.changeText(getByTestId("dpg-pulse-api-key"), "FACILITY-PULSE-SECRET");
    fireEvent.press(getByTestId("dpg-pulse-verify-devices"));

    await waitFor(() =>
      expect(mockVerifyPulseApiKey).toHaveBeenCalledWith({
        workspaceType: "facility",
        facilityId: "facility-2",
        apiKey: "FACILITY-PULSE-SECRET"
      })
    );
    await waitFor(() =>
      expect(mockListPulseDevices).toHaveBeenCalledWith({
        workspaceType: "facility",
        facilityId: "facility-2",
        apiKey: "FACILITY-PULSE-SECRET"
      })
    );
  });

  describe("Pulse setup scope", () => {
    const first = { id: "probe-a", name: "First" };
    const chosen = { id: "probe-b", name: "Chosen" };

    function setup() {
      const screen = render(<DewPointGuard />);
      fireEvent.press(screen.getByTestId("dpg-mode-source"));
      const edit = (key: string) =>
        fireEvent.changeText(screen.getByTestId("dpg-pulse-api-key"), key);
      const verify = () => fireEvent.press(screen.getByTestId("dpg-pulse-verify-devices"));
      const create = () => fireEvent.press(screen.getByTestId("dpg-create-pulse-source"));
      const choose = (id: string) =>
        fireEvent.press(screen.getByTestId("dpg-pulse-device-" + id));
      edit("synthetic-A");
      return { screen, edit, verify, create, choose };
    }

    it("keeps the chosen Pulse device across a reordered refresh for the same key", async () => {
      mockListPulseDevices.mockResolvedValueOnce([first, chosen]).mockResolvedValueOnce([
        { id: "probe-c", name: "New" }, { ...chosen, name: "Updated" }, first
      ]);
      const { screen, verify, choose, create } = setup();
      verify();
      await screen.findByText("Chosen");
      choose(chosen.id);
      verify();
      await screen.findByText("Updated");
      create();
      await waitFor(() => expect(mockCreateTelemetrySource).toHaveBeenCalledTimes(1));
      expect(mockCreateTelemetrySource.mock.calls[0][0].name).toBe("Pulse Updated");
      expect(mockCreateTelemetrySource.mock.calls[0][0].config).toStrictEqual({
        pulse: { apiKey: "synthetic-A", deviceId: chosen.id }
      });
    });

    it("blocks an obsolete Pulse selection during rediscovery and until a replacement is chosen", async () => {
      let finish!: () => void;
      mockListPulseDevices.mockResolvedValueOnce([first, chosen]).mockImplementationOnce(
        () => new Promise((resolve) => { finish = () => resolve([first]); })
      );
      const { screen, verify, choose, create } = setup();
      verify();
      await screen.findByText("Chosen");
      choose(chosen.id);
      verify();
      await waitFor(() => expect(mockListPulseDevices).toHaveBeenCalledTimes(2));
      expect(screen.queryByText("Chosen")).toBeNull();
      expect(screen.getByTestId("dpg-create-pulse-source")).toBeDisabled();
      create();
      await act(async () => { finish(); });
      expect(screen.getByTestId("dpg-create-pulse-source")).toBeDisabled();
      create();
      expect(mockCreateTelemetrySource).not.toHaveBeenCalled();
      choose(first.id);
      create();
      await waitFor(() => expect(mockCreateTelemetrySource).toHaveBeenCalledTimes(1));
      expect(mockCreateTelemetrySource.mock.calls[0][0].config.pulse.deviceId).toBe(first.id);
    });

    it("rejects a late Pulse verification after a key changes away and back", async () => {
      let finish!: () => void;
      mockVerifyPulseApiKey.mockImplementationOnce(
        () => new Promise((resolve) => { finish = () => resolve({ ok: true }); })
      );
      const { screen, edit, verify } = setup();
      verify();
      edit("synthetic-B");
      edit("synthetic-A");
      await act(async () => { finish(); });
      expect(mockListPulseDevices).not.toHaveBeenCalled();
      expect(screen.getByTestId("dpg-create-pulse-source")).toBeDisabled();
      expect(screen.getByTestId("dpg-pulse-verify-devices")).not.toBeDisabled();
    });

    it("discards old Pulse devices and ignores a late list after changing credentials", async () => {
      let finish!: () => void;
      mockListPulseDevices.mockResolvedValueOnce([first]).mockImplementationOnce(
        () => new Promise((resolve) => { finish = () => resolve([first]); })
      ).mockResolvedValueOnce([chosen]);
      const { screen, edit, verify, choose, create } = setup();
      verify();
      await screen.findByText("First");
      choose(first.id);
      edit("synthetic-B");
      expect(screen.queryByText("First")).toBeNull();
      expect(screen.getByTestId("dpg-create-pulse-source")).toBeDisabled();
      verify();
      await waitFor(() => expect(mockListPulseDevices).toHaveBeenCalledTimes(2));
      edit("synthetic-C");
      verify();
      await screen.findByText("Chosen");
      choose(chosen.id);
      await act(async () => { finish(); });
      expect(screen.queryByText("First")).toBeNull();
      create();
      await waitFor(() => expect(mockCreateTelemetrySource).toHaveBeenCalledTimes(1));
      expect(mockCreateTelemetrySource.mock.calls[0][0].config.pulse).toEqual({
        apiKey: "synthetic-C", deviceId: chosen.id
      });
    });

    it("clears Pulse credentials and ignores an old list on account and grow changes", async () => {
      let finish!: () => void;
      mockListPulseDevices.mockResolvedValueOnce([first]).mockImplementationOnce(
        () => new Promise((resolve) => { finish = () => resolve([chosen]); })
      );
      const { screen, edit, verify, choose } = setup();
      verify();
      await screen.findByText("First");
      choose(first.id);
      mockCsvAccount = "different-owner";
      screen.rerender(<DewPointGuard />);
      expect(screen.getByTestId("dpg-pulse-api-key").props.value).toBe("");
      expect(screen.queryByText("First")).toBeNull();
      edit("synthetic-B");
      verify();
      await waitFor(() => expect(mockListPulseDevices).toHaveBeenCalledTimes(2));
      mockPulseGrow = "g2";
      screen.rerender(<DewPointGuard />);
      await act(async () => { finish(); });
      expect(screen.getByTestId("dpg-pulse-api-key").props.value).toBe("");
      expect(screen.queryByText("Chosen")).toBeNull();
      expect(screen.getByTestId("dpg-create-pulse-source")).toBeDisabled();
      expect(mockCreateTelemetrySource).not.toHaveBeenCalled();
    });

    it("does not select an old Pulse source or clear a new key after a session change", async () => {
      let finish!: () => void;
      mockListPulseDevices.mockResolvedValueOnce([first]);
      mockCreateTelemetrySource.mockImplementationOnce(
        () => new Promise((resolve) => {
          finish = () => resolve({ id: "old-pulse", name: "Old", type: "pulse" });
        })
      );
      const { screen, edit, verify, choose, create } = setup();
      verify();
      await screen.findByText("First");
      choose(first.id);
      create();
      expect(mockCreateTelemetrySource).toHaveBeenCalledTimes(1);
      mockPulseSession = "new-session";
      screen.rerender(<DewPointGuard />);
      edit("synthetic-C");
      await act(async () => { finish(); });
      expect(screen.queryByTestId("dpg-source-old-pulse")).toBeNull();
      expect(screen.getByTestId("dpg-pulse-api-key").props.value).toBe("synthetic-C");
      expect(screen.getByTestId("dpg-create-pulse-source")).toBeDisabled();
    });

    it("stops Pulse discovery on missing or unverified API data", async () => {
      const api = jest.requireActual<typeof import("@/api/apiRequest")>("@/api/apiRequest");
      const request = jest.spyOn(api, "apiRequest");
      try {
        const real = jest.requireActual<typeof import("@/api/telemetry")>("@/api/telemetry");
        mockVerifyPulseApiKey.mockImplementation(real.verifyPulseApiKey);
        const { screen, verify } = await setup();
        for (const response of [undefined, { ok: true, data: { verified: false } }]) {
          request.mockImplementation(async (url) => {
            if (url === "/api/telemetry/pulse/verify") return response;
            return undefined;
          });
          await act(async () => { await verify(); });
          expect(mockListPulseDevices).not.toHaveBeenCalled();
          expect(screen.getByTestId("dpg-create-pulse-source")).toBeDisabled();
        }
        const verifications = request.mock.calls.filter(([url]) => url === "/api/telemetry/pulse/verify");
        expect(verifications).toHaveLength(2);
        for (const [, options] of verifications) {
          expect(options).toEqual(expect.objectContaining({ method: "POST", expectedStatus: 200, retries: 0 }));
        }
      } finally {
        request.mockRestore();
      }
    });

    it("does not list devices if Pulse verification returns false", async () => {
      mockVerifyPulseApiKey.mockResolvedValueOnce({ ok: false });
      const { screen, verify } = setup();
      await act(async () => { verify(); });
      expect(mockVerifyPulseApiKey).toHaveBeenCalledTimes(1);
      expect(mockListPulseDevices).not.toHaveBeenCalled();
      expect(screen.getByTestId("dpg-create-pulse-source")).toBeDisabled();
    });

    it("refuses an ambiguous Pulse discovery without keeping an earlier selection", async () => {
      mockListPulseDevices.mockResolvedValueOnce([first]).mockResolvedValueOnce([
        { ...first, id: 42 }, { ...chosen, id: "42" }
      ]);
      const { screen, verify, choose, create } = setup();
      verify();
      await screen.findByText("First");
      choose(first.id);
      await act(async () => { verify(); });
      expect(mockListPulseDevices).toHaveBeenCalledTimes(2);
      expect(screen.queryByText("First")).toBeNull();
      expect(screen.getByTestId("dpg-create-pulse-source")).toBeDisabled();
      create();
      expect(mockCreateTelemetrySource).not.toHaveBeenCalled();
    });
  });

  describe("Pulse reading scope", () => {
    const first = "pulse-room-a";
    const second = "pulse-room-b";

    function sample(query: { sourceId: string; startIso: string; endIso: string }) {
      const { sourceId, startIso, endIso } = query;
      return {
        sourceId, startIso, endIso,
        points: [0, 1, 2].map((minutes) => ({
          sourceId, ts: new Date(Date.parse(startIso) + minutes * 60000).toISOString(),
          airTempC: 22, rh: 65
        }))
      };
    }

    async function openPulse() {
      mockListTelemetrySources.mockResolvedValue([first, second].map((id) => ({
        id, growId: "g1", type: "pulse", name: id, isActive: true, timezone: "UTC"
      })));
      mockGetTelemetryPoints.mockImplementation(async (query) => sample(query));
      const screen = render(<DewPointGuard />);
      fireEvent.press(screen.getByTestId("dpg-mode-source"));
      fireEvent.press(screen.getByTestId("dpg-load-sources"));
      await waitFor(() => expect(screen.getByTestId("dpg-source-" + first)).toBeTruthy());
      fireEvent.press(screen.getByText("Last 24h"));
      return screen;
    }

    it("uses one exact range for a delayed pull, read, Journal and inspection task", async () => {
      const screen = await openPulse();
      const at = Date.parse("2026-12-17T17:10:00.000Z");
      jest.useFakeTimers({ now: at });
      try {
        mockPullPulseWindow.mockImplementationOnce(async (sourceId, startIso, endIso) => {
          jest.setSystemTime(at + 90000);
          return { sourceId, startIso, endIso, pulled: 3, updated: 0 };
        });
        await act(async () => { fireEvent.press(screen.getByText("Pull + Fetch Window")); });
        const range = {
          startIso: "2026-12-16T17:10:00.000Z", endIso: "2026-12-17T17:10:00.000Z"
        };
        expect(mockPullPulseWindow).toHaveBeenCalledWith(first, range.startIso, range.endIso);
        expect(mockGetTelemetryPoints).toHaveBeenCalledWith(
          expect.objectContaining({ sourceId: first, ...range })
        );
        jest.setSystemTime(at + 180000);
        await act(async () => { fireEvent.press(screen.getByLabelText("Save and Open Journal")); });
        await act(async () => { fireEvent.press(screen.getByLabelText("Create Inspection Task")); });
        for (const save of [mockSaveToolRunAndOpenJournal, mockSaveToolRunAndCreateTask]) {
          expect(save).toHaveBeenCalledTimes(1);
          expect(save).toHaveBeenCalledWith(expect.objectContaining({
            input: expect.objectContaining({ sourceId: first, window: { mode: "last24h", ...range } }),
            output: expect.objectContaining({ summary: expect.objectContaining({ pointsAnalyzed: 3 }) })
          }));
        }
      } finally {
        jest.useRealTimers();
      }
    });

    it("clears a loaded result on source and window changes before either save", async () => {
      const screen = await openPulse();
      await act(async () => { fireEvent.press(screen.getByText("Fetch Telemetry Window")); });
      expect(screen.getByLabelText("Save and Open Journal")).not.toBeDisabled();
      fireEvent.press(screen.getByTestId("dpg-source-" + second));
      expect(screen.getByLabelText("Save and Open Journal")).toBeDisabled();
      expect(screen.getByLabelText("Create Inspection Task")).toBeDisabled();
      expect(screen.queryByText(/Points analyzed: 3/)).toBeNull();
      await act(async () => { fireEvent.press(screen.getByText("Fetch Telemetry Window")); });
      expect(screen.getByLabelText("Create Inspection Task")).not.toBeDisabled();
      fireEvent.press(screen.getByText("Last night"));
      expect(screen.getByLabelText("Save and Open Journal")).toBeDisabled();
      expect(screen.getByLabelText("Create Inspection Task")).toBeDisabled();
    });

    it("drops a pending room read after changing away and back", async () => {
      const screen = await openPulse();
      let finish!: () => void;
      mockGetTelemetryPoints.mockImplementationOnce((query) => new Promise((resolve) => {
        finish = () => resolve(sample(query));
      }));
      fireEvent.press(screen.getByText("Fetch Telemetry Window"));
      fireEvent.press(screen.getByTestId("dpg-source-" + second));
      fireEvent.press(screen.getByTestId("dpg-source-" + first));
      await act(async () => { finish(); });
      expect(screen.queryByText(/Points analyzed: 3/)).toBeNull();
      expect(screen.getByLabelText("Save and Open Journal")).toBeDisabled();
    });

    it("does not fetch the previous room after a delayed Pulse pull", async () => {
      const screen = await openPulse();
      let finish!: () => void;
      mockPullPulseWindow.mockImplementationOnce((sourceId, startIso, endIso) =>
        new Promise((resolve) => {
          finish = () => resolve({ sourceId, startIso, endIso, pulled: 0, updated: 0 });
        })
      );
      fireEvent.press(screen.getByText("Pull + Fetch Window"));
      fireEvent.press(screen.getByTestId("dpg-source-" + second));
      await act(async () => { finish(); });
      expect(mockGetTelemetryPoints).not.toHaveBeenCalled();
      expect(screen.getByLabelText("Create Inspection Task")).toBeDisabled();
    });

    it("does not save missing readings as a low-risk result", async () => {
      const screen = await openPulse();
      const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
      try {
        mockGetTelemetryPoints.mockImplementationOnce(async (query) => ({ ...sample(query), points: [] }));
        await act(async () => { fireEvent.press(screen.getByText("Fetch Telemetry Window")); });
        expect(alert).toHaveBeenCalledWith("No telemetry points found", expect.any(String));
        expect(screen.getByLabelText("Save and Open Journal")).toBeDisabled();
        expect(screen.getByLabelText("Create Inspection Task")).toBeDisabled();
        expect(screen.queryByText("LOW")).toBeNull();
        expect(mockSaveToolRunAndOpenJournal).not.toHaveBeenCalled();
        expect(mockSaveToolRunAndCreateTask).not.toHaveBeenCalled();
      } finally {
        alert.mockRestore();
      }
    });

    it("rejects readings mixed in from another source", async () => {
      const screen = await openPulse();
      const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
      try {
        mockGetTelemetryPoints.mockImplementationOnce(async (query) => {
          const reply = sample(query);
          reply.points[1].sourceId = second;
          return reply;
        });
        await act(async () => { fireEvent.press(screen.getByText("Fetch Telemetry Window")); });
        expect(screen.getByLabelText("Save and Open Journal")).toBeDisabled();
        expect(screen.getByLabelText("Create Inspection Task")).toBeDisabled();
        expect(alert).toHaveBeenCalledWith("Readings do not match", expect.any(String));
      } finally {
        alert.mockRestore();
      }
    });

    describe("Full history", () => {
      type Query = { sourceId: string; startIso: string; endIso: string };
      function batch(q: Query, throughEnd = false) {
        const firstTime = Date.parse(q.startIso);
        const lastTime = Date.parse(q.endIso);
        return {
          ...q,
          points: Array.from({ length: 5000 }, (_, i) => ({
            sourceId: q.sourceId,
            ts: new Date(throughEnd && i === 4999 ? lastTime : firstTime + i * 1000).toISOString(),
            airTempC: 22,
            rh: 55
          }))
        };
      }

      function tail(q: Query) {
        return {
          ...q,
          points: [
            { sourceId: q.sourceId, ts: q.startIso, airTempC: 22, rh: 55 },
            { sourceId: q.sourceId, ts: q.endIso, airTempC: 22, rh: 100 }
          ]
        };
      }

      async function firstPage() {
        const screen = await openPulse();
        mockGetTelemetryPoints.mockImplementationOnce(async (q) => batch(q));
        await act(async () => { fireEvent.press(screen.getByText("Fetch Telemetry Window")); });
        return screen;
      }

      it("includes the last high reading and counts the shared timestamp once", async () => {
        const screen = await firstPage();
        const original = mockGetTelemetryPoints.mock.calls[0][0];
        fireEvent.press(screen.getByLabelText("Save and Open Journal"));
        fireEvent.press(screen.getByLabelText("Create Inspection Task"));
        expect(mockSaveToolRunAndOpenJournal).not.toHaveBeenCalled();
        expect(mockSaveToolRunAndCreateTask).not.toHaveBeenCalled();
        expect(screen.queryByText("LOW")).toBeNull();
        mockGetTelemetryPoints.mockImplementationOnce(async (q) => tail(q));
        await act(async () => { fireEvent.press(screen.getByLabelText("Load next readings")); });
        expect(mockGetTelemetryPoints).toHaveBeenCalledTimes(2);
        expect(mockGetTelemetryPoints).toHaveBeenLastCalledWith({
          ...original,
          startIso: new Date(Date.parse(original.startIso) + 4999000).toISOString()
        });
        expect(mockPullPulseWindow).not.toHaveBeenCalled();
        expect(screen.queryByLabelText("Load next readings")).toBeNull();
        await act(async () => { fireEvent.press(screen.getByLabelText("Save and Open Journal")); });
        await act(async () => { fireEvent.press(screen.getByLabelText("Create Inspection Task")); });
        for (const save of [mockSaveToolRunAndOpenJournal, mockSaveToolRunAndCreateTask]) {
          expect(save).toHaveBeenCalledTimes(1);
          expect(save).toHaveBeenCalledWith(expect.objectContaining({
            input: expect.objectContaining({ sourceId: first, window: {
              mode: "last24h", startIso: original.startIso, endIso: original.endIso
            } }),
            output: expect.objectContaining({ summary: expect.objectContaining({
              pointsAnalyzed: 5001, maxRh: 100, riskBand: "high", minMarginAtIso: original.endIso
            }) })
          }));
        }
      });

      it("finishes at the exact end without an unnecessary read", async () => {
        const screen = await openPulse();
        mockGetTelemetryPoints.mockImplementationOnce(async (q) => batch(q, true));
        await act(async () => { fireEvent.press(screen.getByText("Fetch Telemetry Window")); });
        expect(screen.getByLabelText("Save and Open Journal")).not.toBeDisabled();
        expect(screen.queryByLabelText("Load next readings")).toBeNull();
        expect(mockGetTelemetryPoints).toHaveBeenCalledTimes(1);
      });

      it("keeps a failed page retryable and accepts a final boundary with no new readings", async () => {
        const screen = await firstPage();
        const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
        try {
          mockGetTelemetryPoints.mockRejectedValueOnce(new Error("Synthetic interruption"));
          await act(async () => { fireEvent.press(screen.getByLabelText("Load next readings")); });
          expect(screen.getByLabelText("Save and Open Journal")).toBeDisabled();
          mockGetTelemetryPoints.mockImplementationOnce(async (q) => ({
            ...q, points: [tail(q).points[0]]
          }));
          await act(async () => { fireEvent.press(screen.getByLabelText("Load next readings")); });
          expect(mockGetTelemetryPoints.mock.calls[2]).toEqual(mockGetTelemetryPoints.mock.calls[1]);
          expect(screen.queryByLabelText("Load next readings")).toBeNull();
          expect(screen.getByLabelText("Save and Open Journal")).not.toBeDisabled();
          expect(screen.getByText(/Points analyzed: 5000/)).toBeTruthy();
        } finally {
          alert.mockRestore();
        }
      });

      it("does not join a boundary reading that changed", async () => {
        const screen = await firstPage();
        const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
        try {
          mockGetTelemetryPoints.mockImplementationOnce(async (q) => {
            const page = tail(q);
            page.points[0].rh = 10;
            return page;
          });
          await act(async () => { fireEvent.press(screen.getByLabelText("Load next readings")); });
          expect(alert).toHaveBeenCalledWith("Readings do not match", expect.any(String));
          expect(screen.getByLabelText("Create Inspection Task")).toBeDisabled();
          expect(screen.queryByLabelText("Load next readings")).toBeNull();
          expect(screen.queryByText(/Points analyzed:/)).toBeNull();
        } finally {
          alert.mockRestore();
        }
      });

      it("drops a delayed next page on room changes and blocks a duplicate click", async () => {
        const screen = await firstPage();
        let finish!: () => void;
        mockGetTelemetryPoints.mockImplementationOnce((q) => new Promise((resolve) => {
          finish = () => resolve(tail(q));
        }));
        const next = screen.getByLabelText("Load next readings");
        act(() => { fireEvent.press(next); fireEvent.press(next); });
        expect(mockGetTelemetryPoints).toHaveBeenCalledTimes(2);
        fireEvent.press(screen.getByTestId("dpg-source-" + second));
        await act(async () => { finish(); });
        expect(screen.queryByText(/Points analyzed:/)).toBeNull();
        expect(screen.getByLabelText("Save and Open Journal")).toBeDisabled();
        expect(screen.queryByLabelText("Load next readings")).toBeNull();
      });
    });
  });

  it("saves manual runs with selected plant and crop context", async () => {
    const { getByLabelText } = render(<DewPointGuard />);

    await waitFor(() =>
      expect(mockListPersonalPlants).toHaveBeenCalledWith({ growId: "g1", throwOnError: true })
    );

    fireEvent.press(getByLabelText("Save and Open Journal"));

    await waitFor(() => expect(mockSaveToolRunAndOpenJournal).toHaveBeenCalled());
    expect(mockSaveToolRunAndOpenJournal).toHaveBeenCalledWith(
      expect.objectContaining({
        growId: "g1",
        plantId: "plant-blueberry-1",
        cropProfileId: "crop-blueberry-1",
        selectedPlantContext: expect.objectContaining({
          cropCommonName: "Blueberry",
          scientificName: "Vaccinium corymbosum",
          growthProfile: expect.objectContaining({
            phenoLabel: "early-fruiting"
          })
        }),
        toolKey: "dew-point-guard"
      })
    );
  });

  it("creates dew point inspection tasks with shared Schedule metadata", async () => {
    const { getByLabelText } = render(<DewPointGuard />);

    await waitFor(() =>
      expect(mockListPersonalPlants).toHaveBeenCalledWith({ growId: "g1", throwOnError: true })
    );

    fireEvent.press(getByLabelText("Create Inspection Task"));

    await waitFor(() => expect(mockSaveToolRunAndCreateTask).toHaveBeenCalled());
    expect(mockSaveToolRunAndCreateTask).toHaveBeenCalledWith(
      expect.objectContaining({
        growId: "g1",
        plantId: "plant-blueberry-1",
        cropProfileId: "crop-blueberry-1",
        toolKey: "dew-point-guard",
        title: "Review dew point risk window",
        priority: "medium",
        allDay: true,
        calendarType: "dew_point_guard_followup",
        sourceStage: "dew_point_window_review",
        reminderPlan: expect.objectContaining({
          channels: ["in_app"],
          reminders: [expect.objectContaining({ offsetMinutes: -720 })]
        }),
        description: expect.stringContaining("Dew Point Guard risk")
      })
    );
  });
});
