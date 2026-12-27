import React from "react";
import { Alert } from "react-native";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";

import DataIntegrationsScreen, { growlinkPreview } from "@/app/home/personal/(tabs)/tools/integrations";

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
});
