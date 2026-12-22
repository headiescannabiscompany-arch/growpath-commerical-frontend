import React from "react";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import { findEventHandler } from "@testing-library/react-native/dist/events/propagation";
import { isInstanceMounted } from "@testing-library/react-native/dist/helpers/component-tree";
import type { FormAssistantResponse } from "@/api/formAssistant";

import FacilityRoomsTab from "@/app/home/facility/(tabs)/rooms";

const mockReplace = jest.fn();
const mockPush = jest.fn();
const mockCreateRoom = jest.fn();
const mockDeleteRoom = jest.fn();
const mockFetchRooms = jest.fn();
const mockReorderRooms = jest.fn();
const mockUpdateRoom = jest.fn();
const mockCreateBatchCycle = jest.fn();
const mockCreateEquipment = jest.fn();
const mockDeleteBatchCycle = jest.fn();
const mockListBatchCycles = jest.fn();
const mockListEquipment = jest.fn();
const mockRecordEquipmentMaintenance = jest.fn();
const mockRecordEquipmentCalibration = jest.fn();
const mockArchiveEquipment = jest.fn();
const mockAskFormAssistant = jest.fn();
const mockRouter = { replace: mockReplace, push: mockPush };
let mockRoomParams: Record<string, string> = {};
let mockFacilityRole = "OWNER";
let mockFacilityId = "facility-1";
let mockAuthToken = "session-1";
let mockScreenBoundaryProps: any = null;

jest.mock("expo-router", () => ({
  useLocalSearchParams: () => mockRoomParams,
  useRouter: () => mockRouter
}));

jest.mock("@/entitlements", () => ({
  CAPABILITY_KEYS: { ROOMS_EQUIPMENT_STAFF: "rooms_equipment_staff" },
  useEntitlements: () => ({
    facilityRole: mockFacilityRole,
    can: () => true
  })
}));

jest.mock("@/state/useFacility", () => ({
  useFacility: () => ({
    selectedId: mockFacilityId
  })
}));

jest.mock("@/auth/AuthContext", () => ({
  useAuth: () => ({ user: { id: "owner-1" }, token: mockAuthToken })
}));

jest.mock("@/api/rooms", () => ({
  createRoom: (...args: any[]) => mockCreateRoom(...args),
  deleteRoom: (...args: any[]) => mockDeleteRoom(...args),
  fetchRooms: (...args: any[]) => mockFetchRooms(...args),
  reorderRooms: (...args: any[]) => mockReorderRooms(...args),
  updateRoom: (...args: any[]) => mockUpdateRoom(...args)
}));

jest.mock("@/api/formAssistant", () => ({
  askFormAssistant: (...args: any[]) => mockAskFormAssistant(...args)
}));

jest.mock("@/api/facilityWorkflows", () => ({
  createBatchCycle: (...args: any[]) => mockCreateBatchCycle(...args),
  createEquipment: (...args: any[]) => mockCreateEquipment(...args),
  archiveEquipment: (...args: any[]) => mockArchiveEquipment(...args),
  deleteBatchCycle: (...args: any[]) => mockDeleteBatchCycle(...args),
  listBatchCycles: (...args: any[]) => mockListBatchCycles(...args),
  listEquipment: (...args: any[]) => mockListEquipment(...args),
  recordEquipmentMaintenance: (...args: any[]) => mockRecordEquipmentMaintenance(...args),
  recordEquipmentCalibration: (...args: any[]) => mockRecordEquipmentCalibration(...args)
}));

jest.mock("@/components/ScreenBoundary", () => {
  const React = require("react");
  const { View } = require("react-native");
  return {
    ScreenBoundary: (props: any) => {
      mockScreenBoundaryProps = props;
      return React.createElement(View, null, props.children);
    }
  };
});

function roomHelp(...suggestions: [string, unknown][]): FormAssistantResponse {
  return {
    success: true,
    suggestions: suggestions.map(([field, value]) => ({ field, value, confidence: "high" as const, source: "stated" as const, rationale: "Synthetic review" })),
    questions: [], assumptions: [], warnings: [], provider: "synthetic"
  };
}

function deferredRoomOperation<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

function enabledPress(node: Parameters<typeof fireEvent.press>[0]) {
  const handler = isInstanceMounted(node)
    ? findEventHandler(node, "press", { bubbles: true }).handler
    : null;
  if (!handler) throw new Error("Expected the enabled room action.");
  return handler;
}

async function startPendingRoomAction(node: Parameters<typeof fireEvent.press>[0]) {
  let completion: unknown;
  await act(() => { completion = enabledPress(node)(); });
  return { completion };
}

describe("FacilityRoomsTab", () => {
  beforeEach(() => {
    jest.resetAllMocks();
    mockRoomParams = {};
    mockFacilityRole = "OWNER";
    mockFacilityId = "facility-1";
    mockAuthToken = "session-1";
    mockScreenBoundaryProps = null;
    mockFetchRooms.mockResolvedValue([
      {
        id: "room-existing",
        name: "Existing Dry Room",
        roomType: "dry",
        createdAt: "2026-07-07T00:00:00Z"
      }
    ]);
    mockListEquipment.mockResolvedValue([
      {
        id: "eq-existing",
        name: "Existing Dry Room Temp/RH",
        roomId: "room-existing",
        type: "sensor",
        status: "active",
        provider: "Pulse",
        metrics: ["air_temperature", "relative_humidity"]
      }
    ]);
    mockListBatchCycles.mockResolvedValue([]);
    mockAskFormAssistant.mockResolvedValue(roomHelp());
    mockCreateRoom.mockImplementation((_facilityId, input) => ({
      id: `room-${String(input.name).toLowerCase().replaceAll(" ", "-")}`,
      ...input
    }));
    mockCreateEquipment.mockResolvedValue({ id: "eq-new" });
    mockRecordEquipmentMaintenance.mockResolvedValue({ id: "eq-existing" });
    mockRecordEquipmentCalibration.mockResolvedValue({ id: "eq-existing" });
    mockArchiveEquipment.mockResolvedValue(undefined);
    mockReorderRooms.mockImplementation((_facilityId, roomIds) =>
      Promise.resolve(
        roomIds.map((id: string) =>
          [
            { id: "room-existing", name: "Existing Dry Room" },
            { id: "room-veg", name: "Veg Room" }
          ].find((room) => room.id === id)
        )
      )
    );
  });

  it("keeps initial reads unknown rather than empty and prevents creation", async () => {
    mockFetchRooms.mockReturnValue(new Promise(() => {}));
    const screen = await render(<FacilityRoomsTab />);
    expect(screen.getByText("— rooms | — equipment | — cycles")).toBeTruthy();
    expect(screen.queryByText(/No rooms were returned/)).toBeNull();
    expect(screen.queryByText("No rooms yet.")).toBeNull();
    await fireEvent.changeText(screen.getByLabelText("New room name"), "Unfinished room");
    await fireEvent.press(screen.getByLabelText("Create Room"));
    expect(mockCreateRoom).not.toHaveBeenCalled();
  });

  it("retries a failed initial read once while preserving the unfinished room", async () => {
    mockFetchRooms.mockRejectedValueOnce(new Error("Read unavailable"));
    const screen = await render(<FacilityRoomsTab />);
    await waitFor(() =>
      expect(
        screen.getByText("Room records unavailable. Retry to load saved records.")
      ).toBeTruthy()
    );
    expect(screen.queryByText("No rooms yet.")).toBeNull();
    await fireEvent.changeText(screen.getByLabelText("New room name"), "Unfinished room");
    let resolve: (rows: any[]) => void = () => {};
    mockFetchRooms.mockImplementationOnce(
      () =>
        new Promise((done) => {
          resolve = done;
        })
    );
    const retry = screen.getByRole("button", { name: "Retry facility room records" });
    await fireEvent.press(retry);
    await fireEvent.press(retry);
    expect(mockFetchRooms).toHaveBeenCalledTimes(2);
    await act(async () => resolve([{ id: "room-existing", name: "Recovered room" }]));
    expect(screen.getAllByText("Recovered room").length).toBeGreaterThan(0);
    expect(screen.getByLabelText("New room name").props.value).toBe("Unfinished room");
    expect(mockCreateRoom).not.toHaveBeenCalled();
  });

  it("keeps failed optional collections unknown without hiding readable rooms", async () => {
    mockListEquipment.mockRejectedValueOnce(new Error("Equipment unavailable"));
    mockListBatchCycles.mockRejectedValueOnce(new Error("Cycles unavailable"));
    const screen = await render(<FacilityRoomsTab />);
    await waitFor(() =>
      expect(screen.getByText("1 rooms | — equipment | — cycles")).toBeTruthy()
    );
    expect(screen.getAllByText("Existing Dry Room").length).toBeGreaterThan(0);
    expect(screen.queryByText("No equipment linked to this room.")).toBeNull();
    expect(screen.queryByText("No batch cycles linked to this room.")).toBeNull();
    expect(screen.getByText("Equipment records unavailable.")).toBeTruthy();
    expect(screen.getByText("Batch cycle records unavailable.")).toBeTruthy();
  });

  it("labels retained records after a failed refresh and recovers without erasing drafts", async () => {
    const screen = await render(<FacilityRoomsTab />);
    await waitFor(() =>
      expect(screen.getByText("1 rooms | 1 equipment | 0 cycles")).toBeTruthy()
    );
    await fireEvent.changeText(screen.getByLabelText("New room name"), "Keep this draft");
    mockFetchRooms.mockRejectedValueOnce(new Error("Refresh unavailable"));
    await fireEvent.press(
      screen.getByRole("button", { name: "Refresh facility room records" })
    );
    await waitFor(() =>
      expect(
        screen.getByText(
          "Previously loaded room records — refresh failed. These are not current verified records."
        )
      ).toBeTruthy()
    );
    expect(screen.getAllByText("Existing Dry Room").length).toBeGreaterThan(0);
    await fireEvent.press(screen.getByRole("button", { name: "Retry facility room records" }));
    await waitFor(() =>
      expect(screen.queryByText(/Previously loaded room records/)).toBeNull()
    );
    expect(screen.getByLabelText("New room name").props.value).toBe("Keep this draft");
  });

  it("retains but labels previous equipment after an optional refresh failure", async () => {
    const screen = await render(<FacilityRoomsTab />);
    await waitFor(() =>
      expect(screen.getByText("1 rooms | 1 equipment | 0 cycles")).toBeTruthy()
    );
    mockListEquipment.mockRejectedValueOnce(new Error("Unavailable"));
    await fireEvent.press(
      screen.getByRole("button", { name: "Refresh facility room records" })
    );
    await waitFor(() =>
      expect(screen.getByText("1 rooms | — equipment | 0 cycles")).toBeTruthy()
    );
    expect(screen.getByText("Existing Dry Room Temp/RH")).toBeTruthy();
    expect(screen.getByText(/any retained entries are previously loaded/)).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText("Equipment name"), "Do not create");
    await fireEvent.press(screen.getByLabelText("Add Equipment"));
    expect(mockCreateEquipment).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole("button", { name: "Retry facility room records" }));
    await waitFor(() =>
      expect(screen.getByText("1 rooms | 1 equipment | 0 cycles")).toBeTruthy()
    );
    expect(screen.getByLabelText("Equipment name").props.value).toBe("Do not create");
  });

  it("keeps a confirmed create separate from its failed follow-up read", async () => {
    const screen = await render(<FacilityRoomsTab />);
    await waitFor(() =>
      expect(screen.getByText("1 rooms | 1 equipment | 0 cycles")).toBeTruthy()
    );
    await fireEvent.changeText(screen.getByLabelText("New room name"), "Created room");
    mockFetchRooms.mockRejectedValueOnce(new Error("Follow-up unavailable"));
    await fireEvent.press(screen.getByLabelText("Create Room"));
    await waitFor(() => expect(screen.getByText("Room created.")).toBeTruthy());
    await waitFor(() =>
      expect(
        screen.getByText(/Previously loaded room records — refresh failed/)
      ).toBeTruthy()
    );
    expect(mockCreateRoom).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByRole("button", { name: "Retry facility room records" }));
    await waitFor(() =>
      expect(screen.queryByText(/Previously loaded room records/)).toBeNull()
    );
    expect(mockCreateRoom).toHaveBeenCalledTimes(1);
  });

  it("discards loaded records and drafts when the selected Facility changes", async () => {
    const screen = await render(<FacilityRoomsTab />);
    await waitFor(() =>
      expect(screen.getAllByText("Existing Dry Room").length).toBeGreaterThan(0)
    );
    await fireEvent.changeText(screen.getByLabelText("New room name"), "Private first draft");
    mockFacilityId = "facility-2";
    mockFetchRooms.mockReturnValue(new Promise(() => {}));
    await screen.rerender(<FacilityRoomsTab />);
    expect(screen.queryByText("Existing Dry Room")).toBeNull();
    expect(screen.getByLabelText("New room name").props.value).toBe("");
    expect(screen.getByText("— rooms | — equipment | — cycles")).toBeTruthy();
  });

  it("ignores old read completion after a session or role change", async () => {
    let resolve: (rows: any[]) => void = () => {};
    mockFetchRooms.mockImplementationOnce(
      () =>
        new Promise((done) => {
          resolve = done;
        })
    );
    const screen = await render(<FacilityRoomsTab />);
    mockAuthToken = "session-2";
    mockFacilityRole = "VIEWER";
    await screen.rerender(<FacilityRoomsTab />);
    await waitFor(() =>
      expect(screen.getAllByText("Existing Dry Room").length).toBeGreaterThan(0)
    );
    await act(async () => resolve([{ id: "old", name: "Old session room" }]));
    expect(screen.queryByText("Old session room")).toBeNull();
    expect(screen.queryByLabelText("Create Room")).toBeNull();
  });

  it("keeps a Back control on the top-level room workspace", async () => {
    const screen = await render(<FacilityRoomsTab />);

    await waitFor(() =>
      expect(screen.getAllByText("Existing Dry Room").length).toBeGreaterThan(0)
    );
    expect(mockScreenBoundaryProps).toMatchObject({
      showBack: true,
      backFallbackHref: "/home/facility/dashboard"
    });
    expect(mockFetchRooms).toHaveBeenCalledTimes(1);
    expect(mockListEquipment).toHaveBeenCalledTimes(1);
    expect(mockListBatchCycles).toHaveBeenCalledTimes(1);
  });

  it("clearly labels room workspaces and saves a reordered list", async () => {
    mockFetchRooms.mockResolvedValueOnce([
      { id: "room-existing", name: "Existing Dry Room", createdAt: "2026-07-07" },
      { id: "room-veg", name: "Veg Room", createdAt: "2026-07-07" }
    ]);
    const screen = await render(<FacilityRoomsTab />);

    await waitFor(() =>
      expect(screen.getByText("Facility Rooms & Workspaces")).toBeTruthy()
    );
    expect(screen.getByText("Arrange room workspaces")).toBeTruthy();
    expect(screen.getAllByText("Open grows >")).toHaveLength(2);
    expect(screen.getByLabelText("Open grows for Veg Room")).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Move Existing Dry Room up" }).props
        .accessibilityState
    ).toEqual({ disabled: true });
    await fireEvent.press(screen.getByLabelText("Move Veg Room up"));

    await waitFor(() =>
      expect(mockReorderRooms).toHaveBeenCalledWith("facility-1", [
        "room-veg",
        "room-existing"
      ])
    );
    expect(screen.getByText("Moved Veg Room. Room order saved.")).toBeTruthy();
  });

  it("owns an accurate heading hierarchy and remains read-only for a Viewer", async () => {
    mockFacilityRole = "VIEWER";
    const screen = await render(<FacilityRoomsTab />);

    await waitFor(() =>
      expect(
        screen.getByRole("header", { name: "Facility Rooms & Workspaces" }).props[
          "aria-level"
        ]
      ).toBe(1)
    );
    expect(
      screen.getByRole("header", { name: "Arrange room workspaces" }).props["aria-level"]
    ).toBe(2);
    expect(screen.getByRole("header", { name: "New Room" }).props["aria-level"]).toBe(2);
    expect(
      screen.getByRole("header", { name: "Room Workspace" }).props["aria-level"]
    ).toBe(2);
    expect(
      screen
        .getAllByRole("header", { name: "Existing Dry Room" })
        .every((heading) => heading.props["aria-level"] === 3)
    ).toBe(true);
    expect(
      screen.getByText("Only facility owners and managers can create rooms.")
    ).toBeTruthy();
    expect(screen.queryByLabelText("Create Room")).toBeNull();
    expect(screen.queryByLabelText("Move Existing Dry Room up")).toBeNull();
  });

  it("previews controller devices as facility rooms and creates missing rooms/devices", async () => {
    mockRoomParams = {
      importProvider: "Pulse",
      importDevices:
        "Flower Room 1 Temp/RH\nFlower Room 1 CO2\nFlower Room 1 Substrate EC\nFlower Room 1 Irrigation Alarm\nFlower Room 1 High Humidity Alarm\nVeg Room Temp/RH\nExisting Dry Room Temp/RH\nExisting Dry Room Reservoir pH Temp"
    };
    const screen = await render(<FacilityRoomsTab />);

    await waitFor(() => expect(screen.getByText("Import controller rooms")).toBeTruthy());
    expect(mockFetchRooms).toHaveBeenCalledWith("facility-1");

    expect(screen.getByText("Flower Room 1")).toBeTruthy();
    expect(screen.getByText("Veg Room")).toBeTruthy();
    expect(screen.getAllByText("Existing Dry Room").length).toBeGreaterThan(1);
    expect(screen.getByText(/air_temperature, relative_humidity, co2/)).toBeTruthy();
    expect(screen.getByText(/substrate_ec, irrigation_event, sensor_alarm/)).toBeTruthy();
    expect(screen.getByText(/high_humidity_alarm/)).toBeTruthy();
    expect(screen.getByText(/reservoir_ph, reservoir_temperature/)).toBeTruthy();
    expect(
      screen.getByText(/provider Pulse \| metrics air_temperature, relative_humidity/)
    ).toBeTruthy();

    await waitFor(() =>
      expect(
        screen.getByLabelText("Create imported facility rooms").props.accessibilityState
          .disabled
      ).toBe(false)
    );
    await fireEvent.press(screen.getByLabelText("Create imported facility rooms"));

    await waitFor(() =>
      expect(mockCreateRoom).toHaveBeenCalledWith("facility-1", {
        name: "Flower Room 1",
        roomType: "flower",
        trackingMode: "batch"
      })
    );
    expect(mockCreateRoom).toHaveBeenCalledWith("facility-1", {
      name: "Veg Room",
      roomType: "veg",
      trackingMode: "batch"
    });
    expect(mockCreateEquipment).toHaveBeenCalledWith("facility-1", {
      name: "Flower Room 1 Temp/RH",
      type: "sensor",
      roomId: "room-flower-room-1",
      status: "active",
      provider: "Pulse",
      metrics: ["air_temperature", "relative_humidity"],
      integrationMapping: expect.objectContaining({
        source: "facility_room_import_preview",
        provider: "Pulse",
        permissionLevel: "read-only",
        rawDeviceName: "Flower Room 1 Temp/RH",
        suggestedRoomName: "Flower Room 1",
        suggestedRoomType: "flower",
        normalizedMetrics: ["air_temperature", "relative_humidity"],
        suggestedAutomationRules: expect.arrayContaining([
          expect.objectContaining({
            roomName: "Flower Room 1",
            roomType: "flower",
            source: "facility_room_import_preview",
            ruleType: "tool_suggestion",
            toolType: "vpd_dew_point_guard",
            requiredMetrics: ["air_temperature", "relative_humidity"],
            action: "Use imported room readings in VPD and Dew Point Guard."
          }),
          expect.objectContaining({
            roomName: "Flower Room 1",
            roomType: "flower",
            source: "facility_room_import_preview",
            ruleType: "alert_suggestion",
            triggerMetric: "relative_humidity",
            action:
              "Create high-humidity and dew-point-risk room checks after lights out."
          })
        ]),
        sensorStreams: [
          expect.objectContaining({
            providerMetricKey: "air_temperature",
            normalizedMetric: "air_temperature",
            suggestedRoomName: "Flower Room 1",
            suggestedDeviceName: "Flower Room 1 Temp/RH"
          }),
          expect.objectContaining({
            providerMetricKey: "relative_humidity",
            normalizedMetric: "relative_humidity",
            suggestedRoomName: "Flower Room 1",
            suggestedDeviceName: "Flower Room 1 Temp/RH"
          })
        ]
      })
    });
    expect(mockCreateEquipment).toHaveBeenCalledWith("facility-1", {
      name: "Flower Room 1 CO2",
      type: "sensor",
      roomId: "room-flower-room-1",
      status: "active",
      provider: "Pulse",
      metrics: ["co2"],
      integrationMapping: expect.objectContaining({
        normalizedMetrics: ["co2"],
        rawDeviceName: "Flower Room 1 CO2"
      })
    });
    expect(mockCreateEquipment).toHaveBeenCalledWith("facility-1", {
      name: "Flower Room 1 Substrate EC",
      type: "sensor",
      roomId: "room-flower-room-1",
      status: "active",
      provider: "Pulse",
      metrics: ["substrate_ec"],
      integrationMapping: expect.objectContaining({
        normalizedMetrics: ["substrate_ec"],
        rawDeviceName: "Flower Room 1 Substrate EC",
        sensorStreams: [
          expect.objectContaining({
            providerMetricKey: "substrate_ec",
            normalizedMetric: "substrate_ec",
            suggestedRoomName: "Flower Room 1",
            suggestedDeviceName: "Flower Room 1 Substrate EC"
          })
        ]
      })
    });
    expect(mockCreateEquipment).toHaveBeenCalledWith("facility-1", {
      name: "Flower Room 1 Irrigation Alarm",
      type: "sensor",
      roomId: "room-flower-room-1",
      status: "active",
      provider: "Pulse",
      metrics: ["irrigation_event", "sensor_alarm"],
      integrationMapping: expect.objectContaining({
        normalizedMetrics: ["irrigation_event", "sensor_alarm"],
        rawDeviceName: "Flower Room 1 Irrigation Alarm"
      })
    });
    expect(mockCreateEquipment).toHaveBeenCalledWith("facility-1", {
      name: "Flower Room 1 High Humidity Alarm",
      type: "sensor",
      roomId: "room-flower-room-1",
      status: "active",
      provider: "Pulse",
      metrics: ["relative_humidity", "high_humidity_alarm", "sensor_alarm"],
      integrationMapping: expect.objectContaining({
        normalizedMetrics: ["relative_humidity", "high_humidity_alarm", "sensor_alarm"],
        rawDeviceName: "Flower Room 1 High Humidity Alarm",
        suggestedAlertRules: [
          {
            metric: "high_humidity_alarm",
            severity: "critical",
            action: "inspect_room",
            suggestedTaskTitle: "Inspect flower for high humidity risk"
          }
        ],
        sensorStreams: expect.arrayContaining([
          expect.objectContaining({
            providerMetricKey: "high_humidity_alarm",
            normalizedMetric: "high_humidity_alarm",
            suggestedRoomName: "Flower Room 1",
            suggestedDeviceName: "Flower Room 1 High Humidity Alarm"
          })
        ])
      })
    });
    expect(mockCreateEquipment).toHaveBeenCalledWith("facility-1", {
      name: "Veg Room Temp/RH",
      type: "sensor",
      roomId: "room-veg-room",
      status: "active",
      provider: "Pulse",
      metrics: ["air_temperature", "relative_humidity"],
      integrationMapping: expect.objectContaining({
        normalizedMetrics: ["air_temperature", "relative_humidity"],
        rawDeviceName: "Veg Room Temp/RH"
      })
    });
    expect(mockCreateRoom).not.toHaveBeenCalledWith(
      "facility-1",
      expect.objectContaining({ name: "Existing Dry Room" })
    );
    expect(mockCreateEquipment).not.toHaveBeenCalledWith(
      "facility-1",
      expect.objectContaining({ name: "Existing Dry Room Temp/RH" })
    );
    expect(mockCreateEquipment).toHaveBeenCalledWith("facility-1", {
      name: "Existing Dry Room Reservoir pH Temp",
      type: "sensor",
      roomId: "room-existing",
      status: "active",
      provider: "Pulse",
      metrics: ["air_temperature", "reservoir_ph", "reservoir_temperature"],
      integrationMapping: expect.objectContaining({
        normalizedMetrics: ["air_temperature", "reservoir_ph", "reservoir_temperature"],
        rawDeviceName: "Existing Dry Room Reservoir pH Temp",
        sensorStreams: expect.arrayContaining([
          expect.objectContaining({
            providerMetricKey: "reservoir_ph",
            normalizedMetric: "reservoir_ph",
            suggestedRoomName: "Existing Dry Room",
            suggestedDeviceName: "Existing Dry Room Reservoir pH Temp"
          })
        ])
      })
    });
    await waitFor(() =>
      expect(screen.getByText("Created 2 rooms and 7 devices from Pulse.")).toBeTruthy()
    );
  });

  it("opens a room workspace from the roomId route parameter", async () => {
    mockRoomParams = { roomId: "room-veg" };
    mockFetchRooms.mockResolvedValueOnce([
      {
        id: "room-existing",
        name: "Existing Dry Room",
        roomType: "dry",
        createdAt: "2026-07-07T00:00:00Z"
      },
      {
        id: "room-veg",
        name: "Veg Room",
        roomType: "veg",
        trackingMode: "individual",
        zoneName: "North bench",
        stage: "veg",
        createdAt: "2026-07-07T00:00:00Z"
      }
    ]);
    const screen = await render(<FacilityRoomsTab />);

    await waitFor(() => expect(screen.getByText("Room Workspace")).toBeTruthy());
    expect(screen.getAllByText("Veg Room").length).toBeGreaterThan(0);
    expect(screen.getByText(/Type: veg/)).toBeTruthy();
    expect(screen.getByText(/Zone: North bench/)).toBeTruthy();
    expect(screen.getByText(/Stage: veg/)).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Select room Veg Room" }).props
        .accessibilityState
    ).toEqual({ selected: true });
    expect(
      screen.getByRole("radio", { name: "Set new room tracking mode to batch" }).props
        .accessibilityState
    ).toEqual({ checked: true });
  });

  it("records reviewed equipment maintenance from the room workspace", async () => {
    mockRoomParams = { roomId: "room-existing" };
    const screen = await render(<FacilityRoomsTab />);

    await waitFor(() =>
      expect(screen.getByText("Existing Dry Room Temp/RH")).toBeTruthy()
    );
    expect(screen.getByText(/Maintenance due date not set/)).toBeTruthy();
    await fireEvent.press(
      screen.getByLabelText("Record maintenance for Existing Dry Room Temp/RH")
    );
    await fireEvent.changeText(
      screen.getByLabelText("maintenance details"),
      "Cleaned and compared against reference."
    );
    await fireEvent.press(
      screen.getByRole("radio", {
        name: "Set maintenance result to needs follow up"
      })
    );
    expect(
      screen.getByLabelText("Open Facility Tasks for corrective follow-up")
    ).toBeTruthy();
    await fireEvent.press(screen.getByLabelText("Save maintenance record"));

    await waitFor(() =>
      expect(mockRecordEquipmentMaintenance).toHaveBeenCalledWith(
        "facility-1",
        "eq-existing",
        {
          details: "Cleaned and compared against reference.",
          result: "needs_follow_up",
          nextDueAt: undefined
        }
      )
    );
  });

  it("creates manual facility rooms with zone and stage context", async () => {
    const screen = await render(<FacilityRoomsTab />);

    await waitFor(() => expect(screen.getByText("New Room")).toBeTruthy());

    await fireEvent.changeText(screen.getByLabelText("New room name"), "Clone Room A");
    await fireEvent.changeText(screen.getByLabelText("New room zone or area"), "North bench");
    await fireEvent.press(screen.getByRole("radio", { name: "Set new room type to Clone" }));
    await fireEvent.press(
      screen.getByRole("checkbox", { name: "Set new room stage to clone" })
    );
    await fireEvent.press(
      screen.getByRole("radio", {
        name: "Set new room tracking mode to individual"
      })
    );
    expect(
      screen.getByRole("radio", { name: "Set new room type to Clone" }).props
        .accessibilityState
    ).toEqual({ checked: true });
    expect(
      screen.getByRole("checkbox", { name: "Set new room stage to clone" }).props
        .accessibilityState
    ).toEqual({ checked: true });
    expect(
      screen.getByRole("radio", {
        name: "Set new room tracking mode to individual"
      }).props.accessibilityState
    ).toEqual({ checked: true });
    await fireEvent.press(screen.getByLabelText("Create Room"));

    await waitFor(() =>
      expect(mockCreateRoom).toHaveBeenCalledWith("facility-1", {
        name: "Clone Room A",
        roomType: "clone",
        trackingMode: "individual",
        zoneName: "North bench",
        stage: "clone"
      })
    );
  });

  describe("reviewed room assistant draft", () => {
    const description = "Describe new room for AI assistance";
    const ask = "Ask AI to help fill out new room";
    const apply = "Apply reviewed AI room suggestions";

    async function loadedRoomForm() {
      const screen = await render(<FacilityRoomsTab />);
      await screen.findByText("1 rooms | 1 equipment | 0 cycles");
      return screen;
    }

    it("fills an untouched greenhouse default and displays the exact reviewed draft before create", async () => {
      mockAskFormAssistant.mockResolvedValueOnce(roomHelp(
        ["roomType", "grow tent"], ["stage", "veg"], ["environmentType", "indoor"],
        ["dimensions.length", 4], ["dimensions.width", 8], ["dimensions.unit", "ft"]
      ));
      const screen = await loadedRoomForm();
      await fireEvent.changeText(screen.getByLabelText("New room name"), "Synthetic tent");
      await fireEvent.changeText(screen.getByLabelText(description), "4 x 8 ft tent for veg");
      await fireEvent.press(screen.getByRole("button", { name: ask }));
      expect(mockAskFormAssistant).toHaveBeenCalledWith({
        formType: "facility_room", facilityId: "facility-1", description: "4 x 8 ft tent for veg",
        existingValues: { name: "Synthetic tent", stage: "", zoneName: "", location: "" }
      });
      expect(screen.getByRole("radio", { name: "Set new room type to Greenhouse" }).props.accessibilityState.checked).toBe(true);
      expect(mockCreateRoom).not.toHaveBeenCalled();
      await fireEvent.press(screen.getByRole("button", { name: apply }));
      expect(screen.getByRole("radio", { name: "Set new room type to Grow Tent" }).props.accessibilityState.checked).toBe(true);
      expect(screen.getByRole("checkbox", { name: "Set new room stage to veg" }).props.accessibilityState.checked).toBe(true);
      expect(screen.getByLabelText(description).props.value).toContain("Environment: indoor");
      expect(screen.getByText("Length: 4")).toBeTruthy();
      expect(screen.getByText("Width: 8")).toBeTruthy();
      expect(screen.getByText("Unit: ft")).toBeTruthy();
      expect(screen.getByText(/Applied to the room draft: type Grow Tent, stage veg/)).toBeTruthy();
      expect(mockCreateRoom).not.toHaveBeenCalled();
      await fireEvent.press(screen.getByRole("button", { name: "Create Room" }));
      expect(mockCreateRoom).toHaveBeenCalledWith("facility-1", expect.objectContaining({
        name: "Synthetic tent", roomType: "grow tent", stage: "veg", dimensions: { length: 4, width: 8, unit: "ft" }
      }));
    });

    it("protects explicit greenhouse, stage and earlier dimensions in subsequent requests and applies", async () => {
      mockAskFormAssistant.mockResolvedValueOnce(roomHelp(
        ["roomType", "grow tent"], ["stage", "flower"], ["dimensions.length", 4], ["dimensions.width", 8], ["dimensions.unit", "ft"]
      )).mockResolvedValueOnce(roomHelp(
        ["roomType", "dry"], ["stage", "dry"], ["dimensions.length", 90], ["dimensions.height", 2], ["dimensions.unit", "m"]
      )).mockResolvedValueOnce(roomHelp(
        ["dimensions.length", 90], ["dimensions.width", 90], ["dimensions.height", 7], ["dimensions.unit", "ft"]
      ));
      const screen = await loadedRoomForm();
      await fireEvent.press(screen.getByRole("radio", { name: "Set new room type to Greenhouse" }));
      await fireEvent.press(screen.getByRole("checkbox", { name: "Set new room stage to veg" }));
      await fireEvent.changeText(screen.getByLabelText(description), "4 x 8 ft greenhouse");
      await fireEvent.press(screen.getByRole("button", { name: ask }));
      expect(mockAskFormAssistant).toHaveBeenLastCalledWith(expect.objectContaining({ existingValues: expect.objectContaining({ roomType: "greenhouse", stage: "veg" }) }));
      await fireEvent.press(screen.getByRole("button", { name: apply }));
      await fireEvent.changeText(screen.getByLabelText(description), "Another measurement");
      await fireEvent.press(screen.getByRole("button", { name: ask }));
      expect(mockAskFormAssistant).toHaveBeenLastCalledWith(expect.objectContaining({ existingValues: expect.objectContaining({
        roomType: "greenhouse", stage: "veg", "dimensions.length": 4, "dimensions.width": 8, "dimensions.unit": "ft"
      }) }));
      await fireEvent.press(screen.getByRole("button", { name: apply }));
      expect(screen.getByRole("radio", { name: "Set new room type to Greenhouse" }).props.accessibilityState.checked).toBe(true);
      expect(screen.getByRole("checkbox", { name: "Set new room stage to veg" }).props.accessibilityState.checked).toBe(true);
      expect(screen.getByText("Length: 4")).toBeTruthy();
      expect(screen.getByText("Width: 8")).toBeTruthy();
      expect(screen.getByText("Unit: ft")).toBeTruthy();
      expect(screen.queryByText(/^Height:/)).toBeNull();
      expect(screen.getByText(/Clear the reviewed dimensions before changing units/)).toBeTruthy();
      await fireEvent.press(screen.getByRole("button", { name: ask }));
      await fireEvent.press(screen.getByRole("button", { name: apply }));
      expect(screen.getByText("Length: 4")).toBeTruthy();
      expect(screen.getByText("Width: 8")).toBeTruthy();
      expect(screen.getByText("Height: 7")).toBeTruthy();
      expect(screen.getByText("Unit: ft")).toBeTruthy();
      expect(mockCreateRoom).not.toHaveBeenCalled();
    });

    it("clears reviewed dimensions deliberately and requests replacements with no old values", async () => {
      mockAskFormAssistant.mockResolvedValueOnce(roomHelp(["dimensions.length", 4], ["dimensions.unit", "ft"]))
        .mockResolvedValueOnce(roomHelp(["dimensions.length", 2], ["dimensions.width", 3], ["dimensions.unit", "m"]));
      const screen = await loadedRoomForm();
      await fireEvent.changeText(screen.getByLabelText(description), "4 ft room");
      await fireEvent.press(screen.getByRole("button", { name: ask }));
      await fireEvent.press(screen.getByRole("button", { name: apply }));
      expect(screen.getByText("Reviewed room dimensions")).toBeTruthy();
      await fireEvent.press(screen.getByRole("button", { name: "Clear reviewed room dimensions" }));
      expect(screen.queryByText("Reviewed room dimensions")).toBeNull();
      expect(screen.getByText(/Reviewed room dimensions cleared/)).toBeTruthy();
      await fireEvent.changeText(screen.getByLabelText(description), "2 x 3 m room");
      await fireEvent.press(screen.getByRole("button", { name: ask }));
      expect(mockAskFormAssistant.mock.calls.at(-1)[0].existingValues).toEqual({ name: "", stage: "", zoneName: "", location: "" });
      await fireEvent.press(screen.getByRole("button", { name: apply }));
      expect(screen.getByText("Length: 2")).toBeTruthy();
      expect(screen.getByText("Width: 3")).toBeTruthy();
      expect(screen.getByText("Unit: m")).toBeTruthy();
    });

    it("ignores unsupported choices and leaves an untouched default eligible for another review", async () => {
      mockAskFormAssistant.mockResolvedValueOnce(roomHelp(["roomType", "unsupported type"], ["stage", "complete"], ["dimensions.length", -1], ["dimensions.unit", {}]));
      const screen = await loadedRoomForm();
      await fireEvent.changeText(screen.getByLabelText(description), "Unknown room type");
      await fireEvent.press(screen.getByRole("button", { name: ask }));
      await fireEvent.press(screen.getByRole("button", { name: apply }));
      expect(screen.getByRole("radio", { name: "Set new room type to Greenhouse" }).props.accessibilityState.checked).toBe(true);
      expect(screen.queryByText("Reviewed room dimensions")).toBeNull();
      expect(screen.getByText(/No new supported suggestions were applied/)).toBeTruthy();
      await fireEvent.press(screen.getByRole("button", { name: ask }));
      expect(mockAskFormAssistant.mock.calls.at(-1)[0].existingValues).not.toHaveProperty("roomType");
      expect(mockCreateRoom).not.toHaveBeenCalled();
    });

    it.each(["response", "error"] as const)("discards a late assistant %s when the draft changes", async (kind) => {
      const pending = deferredRoomOperation<FormAssistantResponse>();
      mockAskFormAssistant.mockReturnValueOnce(pending.promise);
      const screen = await loadedRoomForm();
      await fireEvent.changeText(screen.getByLabelText(description), "Old description");
      const { completion } = await startPendingRoomAction(screen.getByRole("button", { name: ask }));
      expect(mockAskFormAssistant).toHaveBeenCalledTimes(1);
      await fireEvent.changeText(screen.getByLabelText(description), "New description");
      await fireEvent.press(screen.getByRole("radio", { name: "Set new room type to Greenhouse" }));
      await fireEvent.press(screen.getByRole("checkbox", { name: "Set new room stage to clone" }));
      await act(async () => {
        if (kind === "response") pending.resolve(roomHelp(["roomType", "dry"], ["dimensions.length", 10], ["dimensions.unit", "ft"]));
        else pending.reject(new Error("Obsolete synthetic failure"));
        await completion;
      });
      expect(screen.queryByRole("button", { name: apply })).toBeNull();
      expect(screen.queryByText(/Obsolete synthetic failure/)).toBeNull();
      expect(screen.getByLabelText(description).props.value).toBe("New description");
      expect(screen.getByRole("radio", { name: "Set new room type to Greenhouse" }).props.accessibilityState.checked).toBe(true);
      expect(screen.getByRole("checkbox", { name: "Set new room stage to clone" }).props.accessibilityState.checked).toBe(true);
      await fireEvent.press(screen.getByRole("button", { name: ask }));
      expect(mockAskFormAssistant).toHaveBeenLastCalledWith(expect.objectContaining({ description: "New description", existingValues: expect.objectContaining({ roomType: "greenhouse", stage: "clone" }) }));
    });

    it("rejects saved Ask and Apply handlers after a newer manual type or name edit", async () => {
      mockAskFormAssistant.mockResolvedValueOnce(roomHelp(["roomType", "dry"], ["stage", "dry"], ["dimensions.length", 12], ["dimensions.unit", "ft"]));
      const screen = await loadedRoomForm();
      await fireEvent.changeText(screen.getByLabelText(description), "Old review");
      await fireEvent.press(screen.getByRole("button", { name: ask }));
      const oldAsk = enabledPress(screen.getByRole("button", { name: ask }));
      const oldApply = enabledPress(screen.getByRole("button", { name: apply }));
      await fireEvent.changeText(screen.getByLabelText("New room name"), "New room name");
      await fireEvent.press(screen.getByRole("radio", { name: "Set new room type to Clone" }));
      expect(screen.queryByRole("button", { name: apply })).toBeNull();
      await act(async () => { await oldAsk(); await oldApply(); });
      expect(mockAskFormAssistant).toHaveBeenCalledTimes(1);
      expect(screen.getByRole("radio", { name: "Set new room type to Clone" }).props.accessibilityState.checked).toBe(true);
      expect(screen.getByLabelText("New room name").props.value).toBe("New room name");
      expect(screen.queryByText("Reviewed room dimensions")).toBeNull();
      expect(mockCreateRoom).not.toHaveBeenCalled();
    });

    it("invalidates a pending review after successful room creation", async () => {
      const pending = deferredRoomOperation<FormAssistantResponse>();
      mockAskFormAssistant.mockReturnValueOnce(pending.promise);
      const screen = await loadedRoomForm();
      await fireEvent.changeText(screen.getByLabelText("New room name"), "Create now");
      await fireEvent.changeText(screen.getByLabelText(description), "Pending review");
      const { completion } = await startPendingRoomAction(screen.getByRole("button", { name: ask }));
      await fireEvent.press(screen.getByRole("button", { name: "Create Room" }));
      await screen.findByText("Room created.");
      await act(async () => {
        pending.resolve(roomHelp(["roomType", "dry"], ["dimensions.length", 5], ["dimensions.unit", "ft"]));
        await completion;
      });
      expect(screen.getByLabelText("New room name").props.value).toBe("");
      expect(screen.queryByRole("button", { name: apply })).toBeNull();
      expect(screen.queryByText("Reviewed room dimensions")).toBeNull();
      expect(mockCreateRoom).toHaveBeenCalledTimes(1);
    });

    it("keeps a newer draft when an earlier room creation completes", async () => {
      const pending = deferredRoomOperation<{ id: string }>();
      mockCreateRoom.mockReturnValueOnce(pending.promise);
      const screen = await loadedRoomForm();
      await fireEvent.changeText(screen.getByLabelText("New room name"), "First room");
      const { completion } = await startPendingRoomAction(screen.getByRole("button", { name: "Create Room" }));
      await fireEvent.changeText(screen.getByLabelText("New room name"), "Next room");
      await fireEvent.changeText(screen.getByLabelText(description), "Next draft");
      await act(async () => { pending.resolve({ id: "created" }); await completion; });
      expect(screen.getByLabelText("New room name").props.value).toBe("Next room");
      expect(screen.getByLabelText(description).props.value).toBe("Next draft");
      expect(screen.getByText("Room created. Your newer draft was kept.")).toBeTruthy();
      expect(mockCreateRoom).toHaveBeenCalledWith("facility-1", expect.objectContaining({ name: "First room" }));
      expect(mockCreateRoom).toHaveBeenCalledTimes(1);
    });

    it("ignores an old Facility assistant reply after the workspace changes", async () => {
      const pending = deferredRoomOperation<FormAssistantResponse>();
      mockAskFormAssistant.mockReturnValueOnce(pending.promise);
      const screen = await loadedRoomForm();
      await fireEvent.changeText(screen.getByLabelText(description), "First Facility draft");
      const { completion } = await startPendingRoomAction(screen.getByRole("button", { name: ask }));
      mockFacilityId = "facility-2";
      await screen.rerender(<FacilityRoomsTab />);
      await screen.findByText("1 rooms | 1 equipment | 0 cycles");
      await act(async () => {
        pending.resolve(roomHelp(["roomType", "dry"], ["dimensions.length", 5], ["dimensions.unit", "ft"]));
        await completion;
      });
      expect(screen.getByLabelText(description).props.value).toBe("");
      expect(screen.queryByRole("button", { name: apply })).toBeNull();
      expect(screen.queryByText("Reviewed room dimensions")).toBeNull();
      await fireEvent.changeText(screen.getByLabelText(description), "Second Facility draft");
      await fireEvent.press(screen.getByRole("button", { name: ask }));
      expect(mockAskFormAssistant).toHaveBeenLastCalledWith(expect.objectContaining({ facilityId: "facility-2" }));
    });
  });

  it("cleans provider/controller prefixes when suggesting imported facility rooms", async () => {
    mockFetchRooms.mockResolvedValue([]);
    mockListEquipment.mockResolvedValue([]);

    mockRoomParams = {
      importProvider: "TrolMaster",
      importDevices: "TrolMaster Hydro-X Pro Flower Room 2 Temp/RH\nPulse Veg Room CO2"
    };
    const screen = await render(<FacilityRoomsTab />);

    await waitFor(() => expect(screen.getByText("Import controller rooms")).toBeTruthy());

    expect(screen.getByText("Flower Room 2")).toBeTruthy();
    expect(screen.getByText("Veg Room")).toBeTruthy();
    expect(screen.queryByText("TrolMaster Hydro-X Pro Flower Room 2")).toBeNull();

    await waitFor(() =>
      expect(
        screen.getByLabelText("Create imported facility rooms").props.accessibilityState
          .disabled
      ).toBe(false)
    );
    await fireEvent.press(screen.getByLabelText("Create imported facility rooms"));

    await waitFor(() =>
      expect(mockCreateRoom).toHaveBeenCalledWith("facility-1", {
        name: "Flower Room 2",
        roomType: "flower",
        trackingMode: "batch"
      })
    );
    expect(mockCreateRoom).toHaveBeenCalledWith("facility-1", {
      name: "Veg Room",
      roomType: "veg",
      trackingMode: "batch"
    });
  });
});
