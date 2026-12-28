import React from "react";
import { Alert } from "react-native";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";

import DataIntegrationsScreen, { growlinkPreview } from "@/app/home/personal/(tabs)/tools/integrations";

let mockSourceSession = "first";
jest.mock("@/auth/AuthContext", () => ({
  ...jest.requireActual("@/auth/AuthContext"),
  useOptionalAuth: () => ({ user: { id: "fixture" }, token: mockSourceSession })
}));

let mockSearchParams: { growId?: string } = { growId: "grow-1" };

jest.mock("expo-router", () => ({
  useLocalSearchParams: () => mockSearchParams,
  Link: ({ children }: any) => children
}));

const mockListIntegrationProviders = jest.fn();
const mockListIntegrationConnections = jest.fn();
const mockCreateIntegrationConnection = jest.fn();
const mockTestIntegrationConnection = jest.fn();
const mockCreateIntegrationAccessRequest = jest.fn();
const mockGrowIntegrationBuildPanel = jest.fn((_props: any) => null);
const mockListWorkspaceGrows = jest.fn();

jest.mock("@/components/integrations/GrowIntegrationBuildPanel", () => ({
  __esModule: true,
  default: (props: any) => mockGrowIntegrationBuildPanel(props)
}));

jest.mock("@/features/grows/workspaceData", () => ({
  listWorkspaceGrows: (...args: any[]) => mockListWorkspaceGrows(...args)
}));

jest.mock("@/api/integrations", () => ({
  listIntegrationProviders: (...args: any[]) => mockListIntegrationProviders(...args),
  listIntegrationConnections: (...args: any[]) => mockListIntegrationConnections(...args),
  createIntegrationConnection: (...args: any[]) =>
    mockCreateIntegrationConnection(...args),
  testIntegrationConnection: (...args: any[]) => mockTestIntegrationConnection(...args),
  createIntegrationAccessRequest: (...args: any[]) =>
    mockCreateIntegrationAccessRequest(...args)
}));

const mockCreateTelemetrySource = jest.fn();
const mockListGrowlinkControllers = jest.fn();
const mockListTelemetrySources = jest.fn();
const mockPullGrowlinkCurrentReadings = jest.fn();
const mockPullGrowlinkHistoricalWindow = jest.fn();
const mockVerifyGrowlinkCredentials = jest.fn();

jest.mock("@/api/telemetry", () => ({
  createTelemetrySource: (...args: any[]) => mockCreateTelemetrySource(...args),
  listGrowlinkControllers: (...args: any[]) => mockListGrowlinkControllers(...args),
  listTelemetrySources: (...args: any[]) => mockListTelemetrySources(...args),
  pullGrowlinkCurrentReadings: (...args: any[]) =>
    mockPullGrowlinkCurrentReadings(...args),
  pullGrowlinkHistoricalWindow: (...args: any[]) =>
    mockPullGrowlinkHistoricalWindow(...args),
  verifyGrowlinkCredentials: (...args: any[]) => mockVerifyGrowlinkCredentials(...args)
}));

describe("Data Integrations Growlink flow", () => {
  beforeEach(() => {
    jest.resetAllMocks();
    mockSourceSession = "first";
    jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    mockSearchParams = { growId: "grow-1" };

    mockListIntegrationProviders.mockResolvedValue([]);
    mockListIntegrationConnections.mockResolvedValue([]);
    mockListWorkspaceGrows.mockResolvedValue([
      {
        id: "grow-1",
        name: "Tomato Patio Grow",
        cropCommonName: "Tomato"
      }
    ]);
    mockListTelemetrySources.mockResolvedValue([
      {
        id: "source-existing",
        growId: "grow-1",
        workspaceType: "personal", targetType: "grow", targetRef: "grow-1",
        type: "growlink",
        name: "Growlink Existing",
        timezone: "America/Denver",
        isActive: true,
        config: { growlink: { controllerId: "controller-existing" } }
      }
    ]);
    mockVerifyGrowlinkCredentials.mockResolvedValue({ ok: true });
    mockListGrowlinkControllers.mockResolvedValue([
      {
        id: "controller-1",
        name: "Flower A",
        serialNumber: "GL-001",
        timeZoneId: "America/Denver",
        modules: [{ id: "module-1", name: "Flower A Temp/RH" }]
      }
    ]);
    mockCreateTelemetrySource.mockResolvedValue({
      id: "source-new",
      growId: "grow-1",
      workspaceType: "personal", targetType: "grow", targetRef: "grow-1",
      type: "growlink",
      name: "Growlink Flower A",
      timezone: "America/Denver",
      isActive: true,
      config: { growlink: { controllerId: "controller-1" } }
    });
    mockPullGrowlinkCurrentReadings.mockResolvedValue({
      sourceId: "source-existing",
      pulled: 4,
      updated: 0
    });
    mockPullGrowlinkHistoricalWindow.mockResolvedValue({
      sourceId: "source-existing",
      pulled: 6,
      ingested: 4,
      updated: 2,
      skipped: 0,
      startIso: "2026-06-22T00:00:00.000Z",
      endIso: "2026-06-22T14:00:00.000Z"
    });
  });

  it("keeps Commercial mapping in Commercial and gates the Personal telemetry path", async () => {
    const screen = render(<DataIntegrationsScreen workspaceType="commercial" />);

    expect(await screen.findByRole("header", { name: "Data Integrations" })).toBeTruthy();
    await waitFor(() =>
      expect(mockGrowIntegrationBuildPanel).toHaveBeenCalledWith({
        mode: "commercial",
        targetRef: "grow-1"
      })
    );
    expect(screen.getByText("Commercial Growlink connection")).toBeTruthy();
    expect(screen.queryByText("Growlink read-only telemetry")).toBeNull();
    expect(mockListTelemetrySources).not.toHaveBeenCalled();
    expect(mockCreateTelemetrySource).not.toHaveBeenCalled();
  });

  it("verifies credentials, lists controllers, creates a read-only Growlink source, and pulls readings", async () => {
    const screen = render(<DataIntegrationsScreen />);

    expect(await screen.findByRole("header", { name: "Data Integrations" })).toBeTruthy();
    expect(screen.queryByPlaceholderText("Grow ID")).toBeNull();
    expect(await screen.findByText("Tomato Patio Grow · Tomato")).toBeTruthy();
    expect(screen.getByLabelText("Open reviewed controller history import")).toBeTruthy();
    await waitFor(() =>
      expect(screen.getByText("Growlink read-only telemetry")).toBeTruthy()
    );
    await waitFor(() =>
      expect(mockListTelemetrySources).toHaveBeenCalledWith("grow-1", {
        workspaceType: "personal"
      })
    );

    fireEvent.changeText(screen.getByPlaceholderText("Source name"), "Growlink Flower A");
    fireEvent.changeText(
      screen.getByPlaceholderText("Growlink email"),
      "grower@example.com"
    );
    fireEvent.changeText(screen.getByPlaceholderText("Growlink password"), "secret");

    fireEvent.press(screen.getByText("Verify + preview controllers"));

    await waitFor(() =>
      expect(mockVerifyGrowlinkCredentials).toHaveBeenCalledWith({
        workspaceType: "personal",
        userName: "grower@example.com",
        password: "secret"
      })
    );
    expect(mockListGrowlinkControllers).toHaveBeenCalledWith({
      workspaceType: "personal",
      userName: "grower@example.com",
      password: "secret"
    });
    await waitFor(() => expect(screen.getByText("Flower A")).toBeTruthy());
    expect(screen.getByText("Room import preview")).toBeTruthy();
    expect(screen.getByText("Suggested room: Flower A")).toBeTruthy();
    expect(screen.getByText(/Permission: read-only \/ Detected rooms: 1/)).toBeTruthy();
    expect(screen.getByText(/air_temperature, relative_humidity/)).toBeTruthy();

    fireEvent.press(screen.getByText("Create read-only source"));

    await waitFor(() =>
      expect(mockCreateTelemetrySource).toHaveBeenCalledWith({
        growId: "grow-1",
        type: "growlink",
        name: "Growlink Flower A",
        timezone: "America/Denver",
        workspaceType: "personal",
        targetType: "grow",
        config: {
          growlink: {
            userName: "grower@example.com",
            password: "secret",
            controllerId: "controller-1"
          }
        }
      })
    );

    const discovered = await mockListGrowlinkControllers.mock.results[0].value;
    expect(growlinkPreview(discovered)).toEqual(
      expect.objectContaining({
    provider: "growlink",
    permissionLevel: "read-only",
    detectedRooms: 1,
    detectedDevices: 1,
    detectedStreams: 2,
    suggestedGrowSpaces: [
      expect.objectContaining({
        name: "Flower A",
        type: "flower",
        source: "growlink_account_structure",
        provider: "growlink",
        permissionLevel: "read-only",
        devices: ["Flower A Temp/RH"],
        normalizedMetrics: ["air_temperature", "relative_humidity"],
        sensorStreams: [
          expect.objectContaining({
            providerMetricKey: "air_temperature",
            normalizedMetric: "air_temperature",
            suggestedRoomName: "Flower A",
            suggestedDeviceName: "Flower A Temp/RH"
          }),
          expect.objectContaining({
            providerMetricKey: "relative_humidity",
            normalizedMetric: "relative_humidity",
            suggestedRoomName: "Flower A",
            suggestedDeviceName: "Flower A Temp/RH"
          })
        ]
      })
    ],
    suggestedAutomationRules: expect.arrayContaining([
      expect.objectContaining({
        roomName: "Flower A",
        source: "growlink_account_structure",
        ruleType: "tool_suggestion",
        suggestedToolType: "vpd_dew_point_guard",
        requiredMetrics: ["air_temperature", "relative_humidity"],
        action: "Use imported room readings in VPD and Dew Point Guard."
      }),
      expect.objectContaining({
        roomName: "Flower A",
        source: "growlink_account_structure",
        ruleType: "alert_suggestion",
        triggerMetric: "relative_humidity",
        action:
          "Create high-humidity and dew-point-risk reminders after lights out."
      })
    ]),
    rooms: [
      expect.objectContaining({
        name: "Flower A",
        type: "flower",
        controllerName: "Flower A",
        devices: ["Flower A Temp/RH"],
        metrics: ["air_temperature", "relative_humidity"],
        sensorStreams: [
          expect.objectContaining({
            providerMetricKey: "air_temperature",
            normalizedMetric: "air_temperature",
            suggestedRoomName: "Flower A",
            suggestedDeviceName: "Flower A Temp/RH"
          }),
          expect.objectContaining({
            providerMetricKey: "relative_humidity",
            normalizedMetric: "relative_humidity",
            suggestedRoomName: "Flower A",
            suggestedDeviceName: "Flower A Temp/RH"
          })
        ],
        permissionLevel: "read-only",
        provider: "growlink"
      })
    ]
  })
    );

    fireEvent.press(screen.getAllByText("Pull now")[0]);

    await waitFor(() =>
      expect(mockPullGrowlinkCurrentReadings).toHaveBeenCalledWith("source-new")
    );

    const startLabel = "Growlink history start";
    fireEvent.press(screen.getByLabelText(startLabel));
    fireEvent(screen.getByLabelText(`${startLabel} year`), "valueChange", 2026);
    fireEvent(screen.getByLabelText(`${startLabel} month`), "valueChange", 6);
    fireEvent.press(screen.getByLabelText(`${startLabel} day 2026-06-22`));
    fireEvent(screen.getByLabelText(`${startLabel} hour`), "valueChange", 0);
    fireEvent(screen.getByLabelText(`${startLabel} minute`), "valueChange", 0);
    fireEvent.press(screen.getByLabelText(`${startLabel} use selected date`));

    const endLabel = "Growlink history end";
    fireEvent.press(screen.getByLabelText(endLabel));
    fireEvent(screen.getByLabelText(`${endLabel} year`), "valueChange", 2026);
    fireEvent(screen.getByLabelText(`${endLabel} month`), "valueChange", 6);
    fireEvent.press(screen.getByLabelText(`${endLabel} day 2026-06-22`));
    fireEvent(screen.getByLabelText(`${endLabel} hour`), "valueChange", 14);
    fireEvent(screen.getByLabelText(`${endLabel} minute`), "valueChange", 0);
    fireEvent.press(screen.getByLabelText(`${endLabel} use selected date`));
    fireEvent.press(screen.getAllByText("Pull history")[0]);

    await waitFor(() =>
      expect(mockPullGrowlinkHistoricalWindow).toHaveBeenCalledWith(
        "source-new",
        "2026-06-22T00:00",
        "2026-06-22T14:00"
      )
    );
  });

  async function openGrowlinkForm() {
    const page = render(<DataIntegrationsScreen />);
    await page.findByText("Tomato Patio Grow · Tomato");
    await waitFor(() => expect(mockListTelemetrySources).toHaveBeenCalled());
    fireEvent.changeText(page.getByPlaceholderText("Growlink email"), "grower@example.com");
    fireEvent.changeText(page.getByPlaceholderText("Growlink password"), "secret");
    return page;
  }

  it("stops before discovery when Growlink rejects verification", async () => {
    const page = await openGrowlinkForm();
    mockVerifyGrowlinkCredentials.mockResolvedValueOnce({ ok: false });
    await act(async () => { fireEvent.press(page.getByText("Verify + preview controllers")); });
    expect(Alert.alert).toHaveBeenCalledWith("Growlink verify failed", expect.any(String));
    expect(mockListGrowlinkControllers).not.toHaveBeenCalled();
    expect(mockCreateTelemetrySource).not.toHaveBeenCalled();
  });

  it("discards a prior selection when Growlink returns duplicate IDs", async () => {
    const page = await openGrowlinkForm();
    fireEvent.press(page.getByText("Verify + preview controllers"));
    await page.findByText("Flower A");
    mockListGrowlinkControllers.mockResolvedValueOnce([
      { id: "c1", name: "One" }, { id: "c1", name: "Two" }
    ]);
    await act(async () => { fireEvent.press(page.getByText("Verify + preview controllers")); });
    expect(Alert.alert).toHaveBeenCalledWith("Growlink verify failed", expect.stringContaining("duplicate"));
    expect(page.queryByText("Room import preview")).toBeNull();
    fireEvent.press(page.getByText("Create read-only source"));
    expect(mockCreateTelemetrySource).not.toHaveBeenCalled();
  });

  it("drops the old controller when a refreshed list no longer contains it", async () => {
    const page = await openGrowlinkForm();
    fireEvent.press(page.getByText("Verify + preview controllers"));
    await page.findByText("Flower A");
    mockListGrowlinkControllers.mockResolvedValueOnce([{ id: "c2", name: "Second" }]);
    fireEvent.press(page.getByText("Verify + preview controllers"));
    await page.findByText("Select a controller from the updated list.");
    expect(page.queryByText("Flower A")).toBeNull();
    fireEvent.press(page.getByText("Create read-only source"));
    expect(mockCreateTelemetrySource).not.toHaveBeenCalled();
    fireEvent.press(page.getByText("Second"));
    await act(async () => { fireEvent.press(page.getByText("Create read-only source")); });
    expect(mockCreateTelemetrySource).toHaveBeenCalledTimes(1);
    expect(mockCreateTelemetrySource.mock.calls[0][0].config).toEqual({
      growlink: { userName: "grower@example.com", password: "secret", controllerId: "c2" }
    });
  });

  it("ignores a late controller list after editing credentials and reverting", async () => {
    let complete!: (rows: unknown[]) => void;
    mockListGrowlinkControllers.mockImplementationOnce(() => new Promise((r) => { complete = r; }));
    const page = await openGrowlinkForm();
    fireEvent.press(page.getByText("Verify + preview controllers"));
    await waitFor(() => expect(mockListGrowlinkControllers).toHaveBeenCalledTimes(1));
    fireEvent.changeText(page.getByPlaceholderText("Growlink password"), "changed");
    fireEvent.changeText(page.getByPlaceholderText("Growlink password"), "secret");
    await act(async () => { complete([{ id: "late", name: "Late controller" }]); });
    expect(page.queryByText("Late controller")).toBeNull();
    fireEvent.press(page.getByText("Create read-only source"));
    expect(mockCreateTelemetrySource).not.toHaveBeenCalled();
  });

  it("invalidates the verified selection on account change", async () => {
    const page = await openGrowlinkForm();
    fireEvent.press(page.getByText("Verify + preview controllers"));
    await page.findByText("Flower A");
    fireEvent.changeText(page.getByPlaceholderText("Growlink email"), "changed@example.com");
    expect(page.queryByText("Room import preview")).toBeNull();
    fireEvent.press(page.getByText("Create read-only source"));
    expect(mockCreateTelemetrySource).not.toHaveBeenCalled();
  });

  it("allows Growlink account verification to succeed when no hardware controllers exist yet", async () => {
    mockListTelemetrySources.mockResolvedValue([]);
    mockListGrowlinkControllers.mockResolvedValue([]);

    const screen = render(<DataIntegrationsScreen />);

    await waitFor(() =>
      expect(screen.getByText("Growlink read-only telemetry")).toBeTruthy()
    );

    fireEvent.changeText(
      screen.getByPlaceholderText("Growlink email"),
      "grower@example.com"
    );
    fireEvent.changeText(screen.getByPlaceholderText("Growlink password"), "secret");
    fireEvent.press(screen.getByText("Verify + preview controllers"));

    await waitFor(() =>
      expect(
        screen.getByText(/Growlink account verified\. No controllers were returned/)
      ).toBeTruthy()
    );

    expect(mockCreateTelemetrySource).not.toHaveBeenCalled();
  });

  it("removes provider/controller prefixes from suggested room names", async () => {
    mockListTelemetrySources.mockResolvedValue([]);
    mockListGrowlinkControllers.mockResolvedValue([
      {
        id: "controller-prefixed",
        name: "Hydro-X Pro",
        serialNumber: "TM-001",
        timeZoneId: "America/New_York",
        modules: [
          { id: "module-prefixed", name: "TrolMaster Hydro-X Pro Flower Room 2 CO2" }
        ]
      }
    ]);

    const screen = render(<DataIntegrationsScreen />);

    await waitFor(() =>
      expect(screen.getByText("Growlink read-only telemetry")).toBeTruthy()
    );

    fireEvent.changeText(
      screen.getByPlaceholderText("Growlink email"),
      "grower@example.com"
    );
    fireEvent.changeText(screen.getByPlaceholderText("Growlink password"), "secret");
    fireEvent.press(screen.getByText("Verify + preview controllers"));

    await waitFor(() =>
      expect(screen.getByText("Suggested room: Flower Room 2")).toBeTruthy()
    );
    expect(
      screen.queryByText("Suggested room: TrolMaster Hydro-X Pro Flower Room 2")
    ).toBeNull();
  });

  it("uses an owned-grow picker and never forwards an unknown URL grow ID", async () => {
    mockSearchParams = { growId: "not-owned" };

    const screen = render(<DataIntegrationsScreen />);

    expect(
      await screen.findByText(
        "That grow is not available in this workspace. Choose one of your grows below."
      )
    ).toBeTruthy();
    expect(screen.queryByPlaceholderText("Grow ID")).toBeNull();
    expect(mockGrowIntegrationBuildPanel).not.toHaveBeenCalled();

    fireEvent.press(screen.getByText("Tomato Patio Grow · Tomato"));

    await waitFor(() =>
      expect(mockGrowIntegrationBuildPanel).toHaveBeenCalledWith({
        mode: "personal",
        targetRef: "grow-1"
      })
    );
  });

  function savedPress(button: ReturnType<typeof render>["root"]) {
    let node: typeof button | null = button;
    while (node && typeof node.props.onPress !== "function") node = node.parent;
    if (!node || node.props.disabled) throw new Error("Missing enabled button");
    return node.props.onPress as () => Promise<unknown>;
  }

  async function startPendingPress(button: Parameters<typeof savedPress>[0]) {
    const action = savedPress(button);
    let completion: unknown;
    await act(async () => { completion = action(); });
    return { completion };
  }

  function sourceFor(id: string) {
    return {
      id: "source-" + id, name: "Source " + id, type: "growlink", isActive: true,
      workspaceType: "personal", growId: id, targetType: "grow", targetRef: id,
      facilityId: null, deletedAt: null, config: { growlink: { controllerId: "mock-" + id } }
    };
  }

  function selectTwoGrows() {
    mockListWorkspaceGrows.mockResolvedValue([
      { id: "grow-1", name: "North" }, { id: "grow-2", name: "South" }
    ]);
    mockListTelemetrySources.mockImplementation(async (id: string) => [sourceFor(id)]);
  }

  it("keeps the new grow source after the previous list returns late", async () => {
    selectTwoGrows();
    let resolve!: (rows: unknown[]) => void;
    mockListTelemetrySources.mockImplementationOnce(() =>
      new Promise<unknown[]>((done) => { resolve = done; }));
    const page = await render(<DataIntegrationsScreen />);
    await waitFor(() => expect(mockListTelemetrySources).toHaveBeenCalledTimes(1));
    await fireEvent.press(page.getByText("South"));
    expect(await page.findByText("Source grow-2")).toBeTruthy();
    await act(async () => { resolve([sourceFor("grow-1")]); });
    expect(page.queryByText("Source grow-1")).toBeNull();
    await fireEvent.press(page.getByText("Pull history"));
    expect(mockPullGrowlinkHistoricalWindow).toHaveBeenCalledTimes(1);
    expect(mockPullGrowlinkHistoricalWindow.mock.calls[0][0]).toBe("source-grow-2");
  });

  it("rejects saved Growlink pull handlers even after returning to the first grow", async () => {
    selectTwoGrows();
    const page = await render(<DataIntegrationsScreen />);
    await page.findByText("Source grow-1");
    const current = savedPress(page.getByText("Pull now"));
    const history = savedPress(page.getByText("Pull history"));
    if (!current || !history) throw new Error("Expected both pull actions.");
    await fireEvent.press(page.getByText("South"));
    await page.findByText("Source grow-2");
    await act(async () => { await current(); await history(); });
    await fireEvent.press(page.getByText("North"));
    await page.findByText("Source grow-1");
    await act(async () => { await history(); });
    expect(mockPullGrowlinkHistoricalWindow).not.toHaveBeenCalled();
    expect(mockPullGrowlinkCurrentReadings).not.toHaveBeenCalled();
    await fireEvent.press(page.getByText("Pull now"));
    expect(mockPullGrowlinkCurrentReadings).toHaveBeenCalledWith("source-grow-1");
  });

  it("withholds Growlink rows from another grow or workspace while keeping the verified row", async () => {
    const valid = sourceFor("grow-1");
    mockListTelemetrySources.mockResolvedValueOnce([
      sourceFor("grow-2"),
      { ...valid, id: "wrong-target", targetRef: "grow-2" },
      { ...valid, id: "wrong-id", growId: "grow-2" },
      { ...valid, id: "wrong-facility", facilityId: "foreign" },
      { ...valid, id: "wrong-mode", workspaceType: "commercial" },
      { ...valid, id: "inactive", isActive: false }, valid
    ]);
    const page = await render(<DataIntegrationsScreen />);
    await page.findByText("Source grow-1");
    expect(page.queryByText("Source grow-2")).toBeNull();
    expect(page.getAllByText("Pull history")).toHaveLength(1);
    await fireEvent.press(page.getByText("Pull now"));
    expect(mockPullGrowlinkCurrentReadings).toHaveBeenCalledWith("source-grow-1");
  });

  it("never offers a pull after a Growlink create returns another grow", async () => {
    mockListTelemetrySources.mockResolvedValue([]);
    mockCreateTelemetrySource.mockResolvedValueOnce(sourceFor("grow-2"));
    const page = await openGrowlinkForm();
    await act(async () => { await fireEvent.press(page.getByText("Verify + preview controllers")); });
    await page.findByText("Flower A");
    await act(async () => { await fireEvent.press(page.getByText("Create read-only source")); });
    expect(Alert.alert).toHaveBeenCalledWith("Create Growlink source failed", expect.any(String));
    expect(page.queryByText("Source grow-2")).toBeNull();
    expect(page.queryByText("Pull history")).toBeNull();
    expect(mockCreateTelemetrySource).toHaveBeenCalledTimes(1);
  });

  it("discards a previous session source reply even when the grow ID is unchanged", async () => {
    let resolve!: (rows: unknown[]) => void;
    mockListTelemetrySources.mockImplementationOnce(() =>
      new Promise<unknown[]>((done) => { resolve = done; }));
    const page = await render(<DataIntegrationsScreen />);
    await waitFor(() => expect(mockListTelemetrySources).toHaveBeenCalledTimes(1));
    mockSourceSession = "second";
    await page.rerender(<DataIntegrationsScreen />);
    await page.findByText("Growlink Existing");
    await act(async () => { resolve([sourceFor("grow-1")]); });
    expect(page.queryByText("Source grow-1")).toBeNull();
    await fireEvent.press(page.getByText("Pull now"));
    expect(mockPullGrowlinkCurrentReadings).toHaveBeenCalledWith("source-existing");
  });

  it("ignores a late Growlink history success when the user changes grows", async () => {
    selectTwoGrows();
    let complete!: (value: unknown) => void;
    mockPullGrowlinkHistoricalWindow.mockImplementationOnce(() =>
      new Promise((done) => { complete = done; }));
    const page = await render(<DataIntegrationsScreen />);
    const pending = await startPendingPress(await page.findByText("Pull history"));
    expect(mockPullGrowlinkHistoricalWindow).toHaveBeenCalledTimes(1);
    await fireEvent.press(page.getByText("South"));
    await page.findByText("Source grow-2");
    await act(async () => {
      complete({ sourceId: "source-grow-1", pulled: 1, ingested: 1, updated: 0 });
      await pending.completion;
    });
    expect(Alert.alert).not.toHaveBeenCalledWith("Growlink history pull complete", expect.anything());
    await fireEvent.press(page.getByText("Pull now"));
    expect(mockPullGrowlinkCurrentReadings).toHaveBeenCalledWith("source-grow-2");
  });

  it("stops Growlink discovery on missing or unverified API data", async () => {
    const api = jest.requireActual<typeof import("@/api/apiRequest")>("@/api/apiRequest");
    const request = jest.spyOn(api, "apiRequest");
    try {
      const real = jest.requireActual<typeof import("@/api/telemetry")>("@/api/telemetry");
      mockVerifyGrowlinkCredentials.mockImplementation(real.verifyGrowlinkCredentials);
      const page = await openGrowlinkForm();
      for (const response of [undefined, { ok: true, data: { verified: false } }]) {
        request.mockImplementation(async (url) => {
          if (url === "/api/telemetry/growlink/verify") return response;
          return undefined;
        });
        await act(async () => { await fireEvent.press(page.getByText("Verify + preview controllers")); });
        expect(mockListGrowlinkControllers).not.toHaveBeenCalled();
      }
      const verifications = request.mock.calls.filter(([url]) => url === "/api/telemetry/growlink/verify");
      expect(verifications).toHaveLength(2);
      for (const [, options] of verifications) {
        expect(options).toEqual(expect.objectContaining({ method: "POST", expectedStatus: 200, retries: 0 }));
      }
      expect(mockCreateTelemetrySource).not.toHaveBeenCalled();
    } finally {
      request.mockRestore();
    }
  });
});
