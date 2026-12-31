import React from "react";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import { Platform, ScrollView } from "react-native";

import FacilityLogDetailRoute from "@/app/home/facility/logs/[id]";
import FacilityPlantDetailRoute from "@/app/home/facility/plants/[id]";
import { saveFacilityPlantExternalLabel } from "@/api/plants";

const mockApiRequest = jest.fn();
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
let mockPlantId = "record-1";
let mockFacilityId = "facility-1";
let mockSelectedFacilityId = "facility-1";
let mockEntitlementFacilityId = "facility-1";
let mockCanonicalFacilityId: string | undefined;
let mockRole = "VIEWER";
let mockCanWrite = false;
let mockCanExport = false;

jest.mock("expo-router", () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => ({ id: mockPlantId })
}));
jest.mock("@/api/apiRequest", () => ({
  apiRequest: (...args: any[]) => mockApiRequest(...args)
}));
jest.mock("@/state/useFacility", () => ({
  useFacility: () => ({
    selectedId: mockFacilityId,
    selected: { id: mockSelectedFacilityId, canonicalFacilityId: mockCanonicalFacilityId }
  })
}));
jest.mock("@/auth/AuthContext", () => ({
  useAuth: () => ({ user: { id: "fixture-user" }, token: "fixture-session" })
}));
jest.mock("@/entitlements", () => ({
  CAPABILITY_KEYS: { PLANTS_WRITE: "PLANTS_WRITE", EXPORT_COMPLIANCE: "EXPORT_COMPLIANCE" },
  useEntitlements: () => ({
    facilityId: mockEntitlementFacilityId,
    facilityRole: mockRole,
    can: (key: string) =>
      (key === "PLANTS_WRITE" && mockCanWrite) ||
      (key === "EXPORT_COMPLIANCE" && mockCanExport)
  })
}));
jest.mock("@/hooks/useApiErrorHandler", () => ({
  useApiErrorHandler: () => ({
    error: null,
    clearError: jest.fn(),
    handleApiError: jest.fn(),
    toInlineError: (error: Error) => ({ message: error.message })
  })
}));
jest.mock("@/components/ScreenBoundary", () => {
  const React = require("react");
  const { View } = require("react-native");
  return {
    ScreenBoundary: ({ children }: any) => React.createElement(View, null, children)
  };
});
jest.mock("@/utils/photoUploads", () => ({ persistImageUri: jest.fn() }));
jest.mock("@/components/InlineError", () => {
  const React = require("react");
  const { Text } = require("react-native");
  return {
    InlineError: ({ error }: { error: { message: string } }) =>
      React.createElement(Text, null, error.message)
  };
});
jest.mock("@/components/facility/FacilityContextualTools", () => {
  const React = require("react");
  const { Text } = require("react-native");
  return () => React.createElement(Text, null, "Contextual plant tools");
});

describe("facility plant and journal detail routes", () => {
  beforeEach(() => {
    mockApiRequest.mockReset();
    mockPlantId = "record-1";
    mockFacilityId = "facility-1";
    mockSelectedFacilityId = mockFacilityId;
    mockEntitlementFacilityId = mockFacilityId;
    mockCanonicalFacilityId = undefined;
    mockRole = "VIEWER";
    mockCanWrite = false;
    mockCanExport = false;
    mockRouter.push.mockClear();
  });

  describe("Facility dated room move", () => {
    const plant = {
      _id: "record-1", facilityId: "facility-1", roomId: "room-a", name: "Maple",
      tag: "Tag-12", externalPlantLabel: "Official-13", lifecycleStatus: "active"
    };
    const rooms = [
      { _id: "room-a", name: "North" }, { _id: "room-b", name: "South" },
      { _id: "room-c", name: "Other", facilityId: "other-facility" },
      { _id: "room-d", name: "Former", deletedAt: "2025-02-10T15:00:00Z" }
    ];
    const detail = "/api/facility/facility-1/plants/record-1";
    const path = detail + "/room-moves";
    const requestId = "507dffa1-4ed3-487b-a59c-f704d69daa9f";
    const move = {
      requestId, fromRoomId: "room-a", toRoomId: "room-b",
      fromRoomName: "North", toRoomName: "South", movedOn: "2025-02-14", revision: 0
    };
    const initial = {
      facilityId: plant.facilityId, plantId: plant._id, roomId: plant.roomId,
      revision: 0, moves: []
    };
    const saved = { ...move, recordedAt: "2025-02-15T00:00:00.000Z" };
    const history = { ...initial, roomId: "room-b", revision: 1, moves: [saved] };
    const writes = () => mockApiRequest.mock.calls.filter(([, opts]) => opts?.method === "POST");
    const open = "Record room move";
    const confirm = "Confirm room move";
    let restore: () => void;
    let getHistory: () => object;
    let postMove: () => Promise<unknown>;
    let currentPlant: object;
    let currentRooms: object[];

    beforeEach(() => {
      const previous = Object.getOwnPropertyDescriptor(Platform, "OS");
      const crypto = Object.getOwnPropertyDescriptor(globalThis, "crypto");
      Object.defineProperty(Platform, "OS", { configurable: true, value: "web" });
      Object.defineProperty(globalThis, "crypto", {
        configurable: true, value: { randomUUID: jest.fn(() => requestId) }
      });
      restore = () => {
        if (previous) Object.defineProperty(Platform, "OS", previous);
        else Reflect.deleteProperty(Platform, "OS");
        if (crypto) Object.defineProperty(globalThis, "crypto", crypto);
        else Reflect.deleteProperty(globalThis, "crypto");
      };
      mockRole = "MANAGER";
      mockCanWrite = true;
      currentPlant = plant;
      currentRooms = rooms;
      getHistory = () => initial;
      postMove = async () => {
        currentPlant = { ...plant, roomId: history.roomId };
        getHistory = () => history;
        return { facilityId: plant.facilityId, plantId: plant._id, move: saved };
      };
      mockApiRequest.mockImplementation(async (url, options) => {
        if (url === path && options?.method === "POST") return postMove();
        if (url === path) return getHistory();
        if (url === detail) return { plant: currentPlant };
        if (url === "/api/facility/facility-1/rooms") return { rooms: currentRooms };
        throw new Error("Unexpected endpoint");
      });
    });
    afterEach(() => restore());

    async function ready() {
      const screen = render(<FacilityPlantDetailRoute />);
      fireEvent.press(await screen.findByLabelText(open));
      fireEvent.press(await screen.findByLabelText("Move to South"));
      fireEvent.changeText(screen.getByLabelText("Actual move date"), move.movedOn);
      fireEvent.press(screen.getByLabelText("Review room move"));
      return screen;
    }

    it("keeps identical historical room names distinct after a rename or retirement", async () => {
      currentPlant = { ...plant, roomId: "room-b" };
      currentRooms = [{ _id: "room-b", name: "Annex" }];
      getHistory = () => ({ ...history, moves: [{ ...saved, toRoomName: "North" }] });
      const screen = render(<FacilityPlantDetailRoute />);
      fireEvent.press(await screen.findByLabelText(open));
      await screen.findByText("Last move: North (room-a) → North (room-b) on 2025-02-14");
      expect(screen.queryByText("Last move: North → North on 2025-02-14")).toBeNull();
      expect(writes()).toHaveLength(0);
      expect(mockRouter.push).not.toHaveBeenCalled();
    });

    it("distinguishes equivalent room labels in the picker and the saved move", async () => {
      const first = "Caf\u00e9";
      const next = "Cafe\u0301";
      currentPlant = { ...plant, roomId: "room-b" };
      currentRooms = [{ _id: "room-a", name: first }, { _id: "room-b", name: next }];
      getHistory = () => ({ ...history, moves: [{ ...saved, fromRoomName: first, toRoomName: next }] });
      const screen = render(<FacilityPlantDetailRoute />);
      fireEvent.press(await screen.findByLabelText(open));
      await screen.findByText("Last move: " + first + " (room-a) → " + next + " (room-b) on 2025-02-14");
      expect(screen.getByLabelText("Move to " + first + " (room-a)")).toBeTruthy();
      expect(writes()).toHaveLength(0);
    });

    it("reviews one scoped move, reloads the plant and reopens its dated history without a CSV", async () => {
      mockEntitlementFacilityId = "other-primary";
      const screen = render(<FacilityPlantDetailRoute />);
      await screen.findByLabelText(open);
      expect(mockApiRequest).toHaveBeenCalledTimes(1);
      const label = screen.getByLabelText("External plant label");
      fireEvent.changeText(label, "unsaved");
      expect(screen.queryByLabelText(open)).toBeNull();
      fireEvent.changeText(label, plant.externalPlantLabel);
      fireEvent.press(screen.getByLabelText(open));
      await screen.findByLabelText("Move to South");
      expect(screen.queryByLabelText("Move to North")).toBeNull();
      expect(screen.queryByLabelText("Move to Other")).toBeNull();
      expect(screen.queryByLabelText("Move to Former")).toBeNull();
      const date = screen.getByLabelText("Actual move date");
      expect(date.props.value).toBe("");
      fireEvent.press(screen.getByLabelText("Move to South"));
      for (const bad of ["2025-02-29", "02/14/2025", "9999-12-31"]) {
        fireEvent.changeText(date, bad);
        expect(screen.getByLabelText("Review room move")).toBeDisabled();
      }
      fireEvent.changeText(date, move.movedOn);
      fireEvent.press(screen.getByLabelText("Review room move"));
      expect(screen.getByText(/Plant: Maple.*Tag-12.*Official-13/)).toBeTruthy();
      expect(screen.getByText("From: North")).toBeTruthy();
      expect(screen.getByText("To: South")).toBeTruthy();
      expect(screen.getByText("Actual move date: 2025-02-14")).toBeTruthy();
      expect(writes()).toHaveLength(0);
      fireEvent.press(screen.getByLabelText(confirm));
      await screen.findByText("Room move recorded.");
      expect(writes()).toEqual([[path, { method: "POST", body: move, retries: 0 }]]);
      expect(mockApiRequest).toHaveBeenLastCalledWith(detail, { cache: "no-store" });
      expect(screen.getByText("room-b")).toBeTruthy();
      fireEvent.press(screen.getByLabelText(open));
      await screen.findByText("Last move: North → South on 2025-02-14");
      fireEvent.press(screen.getByLabelText("Move to North"));
      fireEvent.changeText(screen.getByLabelText("Actual move date"), "2025-02-13");
      expect(screen.getByLabelText("Review room move")).toBeDisabled();
      fireEvent.changeText(screen.getByLabelText("Actual move date"), move.movedOn);
      expect(screen.getByLabelText("Review room move")).toBeEnabled();
      expect(mockRouter.push).not.toHaveBeenCalled();
      expect(writes()).toHaveLength(1);
    });

    it("recovers a lost reply by GET after one confirmation and blocks duplicate sends", async () => {
      let finish!: () => void;
      postMove = () => new Promise((_, reject) => {
        finish = () => {
          currentPlant = { ...plant, roomId: history.roomId };
          getHistory = () => history;
          reject(new Error("lost reply"));
        };
      });
      const screen = await ready();
      const control = screen.getByLabelText(confirm);
      act(() => { fireEvent.press(control); fireEvent.press(control); });
      expect(writes()).toHaveLength(1);
      await act(async () => { finish(); });
      await screen.findByText("Room move recorded.");
      expect(mockApiRequest.mock.calls.filter(([url]) => url === path)).toEqual([
        [path, { cache: "no-store" }], [path, { method: "POST", body: move, retries: 0 }],
        [path, { cache: "no-store" }]
      ]);
      expect(mockRouter.push).not.toHaveBeenCalled();
    });

    it("keeps an unverified move read-only until an exact receipt is found", async () => {
      const screen = await ready();
      postMove = async () => {
        getHistory = () => ({ ...history, moves: [{ ...saved, movedOn: "2025-02-12" }] });
        return { facilityId: plant.facilityId, plantId: plant._id, move: saved };
      };
      fireEvent.press(screen.getByLabelText(confirm));
      await screen.findByText(/Couldn’t confirm the move/);
      expect(screen.queryByLabelText(confirm)).toBeNull();
      expect(screen.queryByText("Room move recorded.")).toBeNull();
      getHistory = () => history;
      currentPlant = { ...plant, roomId: history.roomId };
      fireEvent.press(screen.getByLabelText("Check saved moves"));
      await screen.findByText("Room move recorded.");
      expect(writes()).toHaveLength(1);
    });

    it("withholds a stale history and a missing origin before editing", async () => {
      const screen = render(<FacilityPlantDetailRoute />);
      getHistory = () => ({ ...initial, facilityId: "other-facility" });
      fireEvent.press(await screen.findByLabelText(open));
      await screen.findByText(/Couldn’t verify the plant/);
      expect(screen.queryByLabelText("Move to South")).toBeNull();
      getHistory = () => initial;
      currentRooms = [rooms[1]];
      fireEvent.press(screen.getByLabelText(open));
      await screen.findByText(/current room is unavailable/);
      expect(screen.queryByLabelText("Move to South")).toBeNull();
      expect(writes()).toHaveLength(0);
    });

    it("leaves a removed origin only with its exact server name and distinguishes duplicate destinations", async () => {
      getHistory = () => ({ ...initial, originName: "Former north" });
      currentRooms = [
        rooms[1], { id: "room-e", name: "South" }, { id: "room-f", name: "Closed", isActive: false }
      ];
      const screen = render(<FacilityPlantDetailRoute />);
      fireEvent.press(await screen.findByLabelText(open));
      await screen.findByText("From: Former north");
      expect(screen.queryByLabelText("Move to Closed")).toBeNull();
      expect(screen.getByLabelText("Move to South (room-e)")).toBeTruthy();
      fireEvent.press(screen.getByLabelText("Move to South (room-b)"));
      fireEvent.changeText(screen.getByLabelText("Actual move date"), move.movedOn);
      fireEvent.press(screen.getByLabelText("Review room move"));
      expect(screen.getByText("To: South (room-b)")).toBeTruthy();
      const recovered = { ...saved, fromRoomName: "Former north" };
      postMove = async () => {
        getHistory = () => ({ ...history, moves: [recovered] });
        currentPlant = { ...plant, roomId: history.roomId };
        throw new Error("lost reply");
      };
      fireEvent.press(screen.getByLabelText(confirm));
      await screen.findByText("Room move recorded.");
      expect(writes()[0][1].body).toEqual({ ...move, fromRoomName: "Former north" });
    });

    it("permits leaving an inactive origin and blocks CSV during a pending check", async () => {
      mockCanExport = true;
      mockEntitlementFacilityId = mockCanonicalFacilityId = "primary-alias";
      currentRooms = [{ ...rooms[0], isActive: false }, rooms[1]];
      const screen = await ready();
      let finish!: () => void;
      postMove = () => new Promise((resolve) => {
        finish = () => resolve(null);
      });
      fireEvent.press(screen.getByLabelText(confirm));
      const csv = screen.getByRole("button", { name: "Review plant move CSV" });
      expect(csv).toBeDisabled();
      fireEvent.press(csv);
      expect(mockRouter.push).not.toHaveBeenCalled();
      await act(async () => { finish(); });
      await screen.findByText(/Couldn’t confirm the move/);
      expect(writes()).toHaveLength(1);
    });

    it("keeps the move and blocks label edits, CSV and refresh after an uncertain reply", async () => {
      mockCanExport = true;
      const screen = await ready();
      postMove = async () => { throw new Error("lost reply"); };
      fireEvent.press(screen.getByLabelText(confirm));
      await screen.findByText(/Couldn’t confirm the move/);
      const label = screen.getByLabelText("External plant label");
      expect(label.props.editable).toBe(false);
      fireEvent.changeText(label, "discarded");
      expect(screen.getByLabelText("External plant label").props.value).toBe(plant.externalPlantLabel);
      expect(screen.getByLabelText("Save external plant label")).toBeDisabled();
      const csv = screen.getByRole("button", { name: "Review plant move CSV" });
      expect(csv).toBeDisabled();
      fireEvent.press(csv);
      const calls = mockApiRequest.mock.calls.length;
      const refresh = screen.UNSAFE_getByType(ScrollView).props.refreshControl;
      await act(async () => { refresh.props.onRefresh(); });
      expect(mockApiRequest).toHaveBeenCalledTimes(calls);
      expect(mockRouter.push).not.toHaveBeenCalled();
      expect(screen.queryByLabelText("Reload plant")).toBeNull();
      expect(screen.queryByLabelText(confirm)).toBeNull();
      currentPlant = { ...plant, roomId: history.roomId };
      getHistory = () => history;
      fireEvent.press(screen.getByLabelText("Check saved moves"));
      await screen.findByText("Room move recorded.");
      expect(screen.getByLabelText("External plant label").props.editable).toBe(true);
      expect(screen.getByRole("button", { name: "Review plant move CSV" })).toBeEnabled();
      expect(writes()).toHaveLength(1);
    });

    it("reloads an authoritative room conflict and requires a new selection and review", async () => {
      const screen = await ready();
      postMove = async () => {
        throw Object.assign(new Error("rejected"), {
          name: "ApiError", status: 409, code: "ROOM_MOVE_CONFLICT",
          data: { error: { code: "ROOM_MOVE_CONFLICT" } }
        });
      };
      fireEvent.press(screen.getByLabelText(confirm));
      await screen.findByText(/The plant or room changed/);
      expect(screen.queryByLabelText("Check saved moves")).toBeNull();
      expect(screen.queryByLabelText(confirm)).toBeNull();
      currentPlant = { ...plant, roomId: history.roomId };
      getHistory = () => ({ ...history, moves: [{ ...saved, requestId: "another-operators-move" }] });
      fireEvent.press(screen.getByLabelText("Reload plant"));
      await screen.findByLabelText(open);
      expect(mockApiRequest).toHaveBeenLastCalledWith(detail, { cache: "no-store" });
      expect(screen.queryByText("Room move recorded.")).toBeNull();
      fireEvent.press(screen.getByLabelText(open));
      const destination = await screen.findByRole("button", { name: "Move to North" });
      expect(destination.props["aria-pressed"]).toBe(false);
      expect(screen.getByLabelText("Actual move date").props.value).toBe("");
      expect(screen.getByLabelText("Review room move")).toBeDisabled();
      expect(screen.queryByLabelText(confirm)).toBeNull();
      fireEvent.press(destination);
      expect(screen.getByLabelText("Move to North").props["aria-pressed"]).toBe(true);
      fireEvent.changeText(screen.getByLabelText("Actual move date"), "2025-02-15");
      fireEvent.press(screen.getByLabelText("Review room move"));
      expect(screen.getByText("From: South")).toBeTruthy();
      expect(screen.getByText("To: North")).toBeTruthy();
      expect(screen.getByLabelText(confirm)).toBeEnabled();
      expect(writes()).toHaveLength(1);
    });

    it.each([
      { status: 400, code: "INVALID_ROOM_MOVE" },
      { status: 404, code: "NOT_FOUND" },
      { status: 409, code: "ROOM_MOVE_HISTORY_LIMIT" }
    ])("offers reload without resend for a refused $code request", async ({ status, code }) => {
      const screen = await ready();
      postMove = async () => {
        throw Object.assign(new Error("rejected"), {
          name: "ApiError", status, code, data: { error: { code } }
        });
      };
      fireEvent.press(screen.getByLabelText(confirm));
      await screen.findByLabelText("Reload plant");
      expect(screen.queryByLabelText(confirm)).toBeNull();
      expect(screen.queryByLabelText("Check saved moves")).toBeNull();
      expect(writes()).toHaveLength(1);
    });

    it.each([
      { status: 503, code: "ROOM_MOVE_CONFLICT", nested: "ROOM_MOVE_CONFLICT" },
      { status: 409, code: "ROOM_MOVE_CONFLICT", nested: "UNKNOWN" },
      { status: 409, code: "UNKNOWN", nested: "UNKNOWN" }
    ])("keeps uncertain $status $code $nested read-only", async ({ status, code, nested }) => {
      const screen = await ready();
      postMove = async () => {
        throw Object.assign(new Error("uncertain"), {
          name: "ApiError", status, code, data: { error: { code: nested } }
        });
      };
      fireEvent.press(screen.getByLabelText(confirm));
      await screen.findByText(/Couldn’t confirm the move/);
      expect(screen.getByLabelText("Check saved moves")).toBeEnabled();
      expect(screen.queryByLabelText("Reload plant")).toBeNull();
      expect(screen.queryByLabelText(confirm)).toBeNull();
      expect(writes()).toHaveLength(1);
    });

    it("offers plant reload for a changed origin before reading room choices", async () => {
      getHistory = () => history;
      const screen = render(<FacilityPlantDetailRoute />);
      fireEvent.press(await screen.findByLabelText(open));
      await screen.findByLabelText("Reload plant");
      expect(mockApiRequest.mock.calls.map(([url]) => url)).toEqual([detail, path]);
      expect(screen.queryByLabelText("Actual move date")).toBeNull();
      expect(writes()).toHaveLength(0);
    });

    it("drops an in-flight confirmation after a Facility and plant change", async () => {
      let finish!: () => void;
      postMove = () => new Promise((resolve) => {
        finish = () => resolve({ facilityId: plant.facilityId, plantId: plant._id, move: saved });
      });
      const screen = await ready();
      fireEvent.press(screen.getByLabelText(confirm));
      mockFacilityId = "facility-2";
      mockSelectedFacilityId = mockFacilityId;
      mockPlantId = "record-2";
      mockApiRequest.mockResolvedValue({ plant: {
        ...plant, _id: mockPlantId, facilityId: mockFacilityId, name: "New plant", tag: "New tag"
      } });
      screen.rerender(<FacilityPlantDetailRoute />);
      await screen.findByText("New tag");
      const count = mockApiRequest.mock.calls.length;
      await act(async () => { finish(); });
      expect(mockApiRequest).toHaveBeenCalledTimes(count);
      expect(screen.queryByText("Room move recorded.")).toBeNull();
      expect(screen.queryByLabelText(confirm)).toBeNull();
    });

    it.each([
      { reason: "unassigned", changes: { roomId: null } },
      { reason: "inactive", changes: { isActive: false } },
      { reason: "closed", changes: { lifecycleStatus: "harvested" } },
      { reason: "deleted", changes: { deletedAt: "2025-02-13T00:00:00.000Z" } },
      { reason: "unscoped", changes: { facilityId: undefined } },
      { reason: "staff", changes: {} },
      { reason: "no permission", changes: {} }
    ])("hides the action for $reason plants or access", async ({ reason, changes }) => {
      currentPlant = { ...plant, ...changes };
      if (reason === "staff") mockRole = "STAFF";
      if (reason === "no permission") mockCanWrite = false;
      const screen = render(<FacilityPlantDetailRoute />);
      await screen.findByText("Tag-12");
      expect(screen.queryByLabelText(open)).toBeNull();
      expect(mockApiRequest).toHaveBeenCalledTimes(1);
    });
  });

  describe("primary Facility plant move review", () => {
    const button = "Review plant move CSV";
    const plant = {
      _id: "record-1",
      facilityId: "facility-1",
      name: "Private plant",
      roomId: "private-room",
      tag: "Private tag",
      externalPlantLabel: "Private external label"
    };
    let restorePlatform: () => void;

    beforeEach(() => {
      const previous = Object.getOwnPropertyDescriptor(Platform, "OS");
      Object.defineProperty(Platform, "OS", { configurable: true, value: "web" });
      restorePlatform = () => {
        if (previous) Object.defineProperty(Platform, "OS", previous);
        else Reflect.deleteProperty(Platform, "OS");
      };
      mockRole = "OWNER";
      mockCanWrite = true;
      mockCanExport = true;
      mockApiRequest.mockResolvedValue({ plant });
    });

    afterEach(() => restorePlatform());

    it.each(["OWNER", "MANAGER"])("links %s to the manual location review without plant data or writes", async (role) => {
      mockRole = role;
      const screen = render(<FacilityPlantDetailRoute />);
      expect(screen.queryByRole("button", { name: button })).toBeNull();
      fireEvent.press(await screen.findByRole("button", { name: button }));
      expect(screen.getByText(/Direct Metrc submission is unavailable/)).toBeTruthy();
      expect(mockRouter.push).toHaveBeenCalledWith({
        pathname: "/home/facility/reports",
        params: { manualCsv: "move" }
      });
      expect(mockApiRequest).toHaveBeenCalledTimes(1);
      expect(mockApiRequest.mock.calls[0][1]?.method).toBeUndefined();
      expect(screen.getByLabelText("External plant label").props.value).toBe(plant.externalPlantLabel);
    });

    it.each([
      ["Review growth phase CSV", "tagged"],
      ["Review manicure CSV", "manicure"],
      ["Review whole-plant harvest CSV", "harvest"]
    ])("routes %s with only its format and respects an edited label", async (label, action) => {
      const screen = render(<FacilityPlantDetailRoute />);
      await screen.findByRole("button", { name: label });
      const field = screen.getByLabelText("External plant label");
      fireEvent.changeText(field, "unsaved");
      expect(screen.getByRole("button", { name: label })).toBeDisabled();
      fireEvent.changeText(field, plant.externalPlantLabel);
      fireEvent.press(screen.getByRole("button", { name: label }));
      expect(mockRouter.push.mock.calls).toEqual([
        [{ pathname: "/home/facility/reports", params: { manualCsv: action } }]
      ]);
      expect(mockApiRequest).toHaveBeenCalledTimes(1);
      expect(mockApiRequest.mock.calls[0][1]?.method).toBeUndefined();
    });

    it("recognizes the existing canonical primary Facility alias", async () => {
      mockEntitlementFacilityId = "canonical-1";
      mockCanonicalFacilityId = "canonical-1";
      const screen = render(<FacilityPlantDetailRoute />);
      expect(await screen.findByRole("button", { name: button })).toBeEnabled();
    });

    it.each(["staff", "viewer", "no write", "no export", "secondary", "unselected", "native", "unscoped plant"])(
      "withholds the new review entry for %s",
      async (reason) => {
        if (reason === "staff") mockRole = "STAFF";
        if (reason === "viewer") mockRole = "VIEWER";
        if (reason === "no write") mockCanWrite = false;
        if (reason === "no export") mockCanExport = false;
        if (reason === "secondary") mockEntitlementFacilityId = "other-facility";
        if (reason === "unselected") mockSelectedFacilityId = "other-facility";
        if (reason === "native") Object.defineProperty(Platform, "OS", { configurable: true, value: "ios" });
        if (reason === "unscoped plant") mockApiRequest.mockResolvedValue({ plant: { ...plant, facilityId: undefined } });
        const screen = render(<FacilityPlantDetailRoute />);
        await screen.findByText("Private tag");
        expect(screen.queryByRole("button", { name: button })).toBeNull();
        expect(screen.queryByRole("button", { name: /^Review .* CSV$/ })).toBeNull();
        if (["no export", "secondary", "native"].includes(reason)) {
          expect(screen.getByLabelText("External plant label")).toBeTruthy();
        }
        expect(mockRouter.push).not.toHaveBeenCalled();
      }
    );

    it("protects the ordinary label draft and withholds the handoff after a failed refresh", async () => {
      const screen = render(<FacilityPlantDetailRoute />);
      await screen.findByRole("button", { name: button });
      fireEvent.changeText(screen.getByLabelText("External plant label"), "unsaved change");
      expect(screen.getByRole("button", { name: button })).toBeDisabled();
      expect(screen.getByLabelText("Save external plant label")).toBeEnabled();
      fireEvent.changeText(screen.getByLabelText("External plant label"), plant.externalPlantLabel);
      expect(screen.getByRole("button", { name: button })).toBeEnabled();
      mockApiRequest.mockRejectedValue(new Error("Plant read failed"));
      const refresh = screen.UNSAFE_getByType(ScrollView).props.refreshControl;
      await act(async () => refresh.props.onRefresh());
      await screen.findByLabelText("Retry plant details");
      expect(screen.queryByRole("button", { name: button })).toBeNull();
    });
  });

  it("announces plant loading and presents the loaded plant record", async () => {
    let finishLoad: ((value: unknown) => void) | undefined;
    mockApiRequest.mockImplementation(
      () => new Promise((resolve) => (finishLoad = resolve))
    );
    const screen = render(<FacilityPlantDetailRoute />);

    expect(screen.getByLabelText("Loading facility plant details").props).toMatchObject({
      accessibilityRole: "progressbar"
    });
    await act(async () => {
      finishLoad?.({ plant: { id: "record-1", name: "Plant 12", stage: "Flower" } });
    });
    await waitFor(() =>
      expect(screen.getAllByText("Plant 12").length).toBeGreaterThan(0)
    );
    expect(screen.getByText("Contextual plant tools")).toBeTruthy();
  });

  it("announces journal loading and presents the loaded journal entry", async () => {
    let finishLoad: ((value: unknown) => void) | undefined;
    mockApiRequest.mockImplementation(
      () => new Promise((resolve) => (finishLoad = resolve))
    );
    const screen = render(<FacilityLogDetailRoute />);

    expect(screen.getByLabelText("Loading facility journal entry").props).toMatchObject({
      accessibilityRole: "progressbar"
    });
    await act(async () => {
      finishLoad?.({
        id: "record-1",
        title: "Canopy check",
        notes: "No action needed"
      });
    });
    await waitFor(() =>
      expect(screen.getAllByText("Canopy check").length).toBeGreaterThan(0)
    );
    expect(screen.getByText("No action needed")).toBeTruthy();
  });

  describe("external Facility plant label", () => {
    const plant = {
      _id: "record-1",
      facilityId: "facility-1",
      name: "Fixture plant",
      tag: "GROW-12"
    };
    const listPath = "/api/facility/facility-1/plants";
    const label = "0000012-Ab C";
    const input = "External plant label";
    const save = "Save external plant label";
    const writes = () =>
      mockApiRequest.mock.calls.filter(([, options]) => options?.method === "PATCH");

    beforeEach(() => {
      mockRole = "OWNER";
      mockCanWrite = true;
    });

    it.each([
      { role: "OWNER", capability: true, selected: "facility-1", allowed: true },
      { role: "MANAGER", capability: true, selected: "facility-1", allowed: true },
      { role: "STAFF", capability: true, selected: "facility-1", allowed: false },
      { role: "VIEWER", capability: true, selected: "facility-1", allowed: false },
      { role: "OWNER", capability: false, selected: "facility-1", allowed: false },
      { role: "OWNER", capability: true, selected: "different", allowed: false }
    ])(
      "scopes editing to $role with capability=$capability and selected=$selected",
      async ({ role, capability, selected, allowed }) => {
        mockRole = role;
        mockCanWrite = capability;
        mockSelectedFacilityId = selected;
        mockApiRequest.mockResolvedValue({ plant });
        const screen = render(<FacilityPlantDetailRoute />);
        await screen.findByText("GROW-12");
        expect(Boolean(screen.queryByLabelText(input))).toBe(allowed);
        expect(screen.getByText("Contextual plant tools")).toBeTruthy();
      }
    );

    it("uses the authorized exact list record in preference to another Facility's same-id detail and list row", async () => {
      const other = { ...plant, facilityId: "other", externalPlantLabel: "OTHER-ONLY" };
      mockApiRequest.mockImplementation(async (endpoint) =>
        endpoint === listPath
          ? { plants: [other, { ...plant, externalPlantLabel: label }] }
          : { plant: other }
      );
      const screen = render(<FacilityPlantDetailRoute />);
      expect((await screen.findByLabelText(input)).props.value).toBe(label);
      expect(screen.queryByDisplayValue("OTHER-ONLY")).toBeNull();
    });

    it("keeps an older unscoped plant reply readable and without an editor", async () => {
      mockApiRequest.mockResolvedValue({
        plant: { id: "record-1", name: "Older plant", tag: "OLDER-TAG" }
      });
      const screen = render(<FacilityPlantDetailRoute />);
      await screen.findByText("OLDER-TAG");
      expect(screen.queryByLabelText(input)).toBeNull();
    });

    it("saves the exact label once, rereads, clears with null, and keeps the GrowPath tag on reopen", async () => {
      mockRole = "MANAGER";
      let stored: typeof plant & { externalPlantLabel?: string } = plant;
      let finishSave: (() => void) | undefined;
      mockApiRequest.mockImplementation(async (endpoint, options) => {
        if (options?.method === "PATCH") {
          if (options.body.externalPlantLabel === null) {
            stored = plant;
          } else {
            await new Promise<void>((resolve) => {
              finishSave = resolve;
            });
            stored = { ...plant, externalPlantLabel: options.body.externalPlantLabel };
          }
          return { plant: stored, updated: stored };
        }
        if (endpoint === listPath) return { plants: [stored] };
        throw new Error("No Facility plant detail read");
      });
      const screen = render(<FacilityPlantDetailRoute />);
      fireEvent.changeText(await screen.findByLabelText(input), label);
      fireEvent.press(screen.getByLabelText(save));
      fireEvent.press(screen.getByLabelText(save));
      expect(writes()).toEqual([
        [
          `${listPath}/record-1`,
          {
            method: "PATCH",
            body: { externalPlantLabel: label }
          }
        ]
      ]);
      await act(async () => {
        finishSave?.();
      });
      await screen.findByText("External label saved.");
      expect(
        mockApiRequest.mock.calls.filter(([path]) => path === listPath)
      ).toHaveLength(2);
      expect(screen.getByDisplayValue(label)).toBeTruthy();
      expect(screen.getByText("GROW-12")).toBeTruthy();
      expect(screen.getByLabelText(save)).toBeDisabled();

      fireEvent.changeText(screen.getByLabelText(input), "");
      fireEvent.press(screen.getByLabelText(save));
      await screen.findByText("External label cleared.");
      expect(writes()[1][1].body).toEqual({ externalPlantLabel: null });
      expect(
        mockApiRequest.mock.calls.filter(([path]) => path === listPath)
      ).toHaveLength(3);
      screen.unmount();
      const reopened = render(<FacilityPlantDetailRoute />);
      expect((await reopened.findByLabelText(input)).props.value).toBe("");
      expect(reopened.getByText("GROW-12")).toBeTruthy();
    });

    it("preserves an unconfirmed draft and requires a refresh before retrying an older API", async () => {
      mockApiRequest.mockResolvedValue({ plant, updated: plant });
      const screen = render(<FacilityPlantDetailRoute />);
      fireEvent.changeText(await screen.findByLabelText(input), "123\n456");
      fireEvent.press(screen.getByLabelText(save));
      expect(screen.getByRole("alert").props.children).toMatch(/one line/);
      expect(writes()).toHaveLength(0);
      fireEvent.changeText(screen.getByLabelText(input), label);
      fireEvent.press(screen.getByLabelText(save));
      await screen.findByText(/Could not confirm the external plant label/);
      expect(screen.getByLabelText(input).props.value).toBe(label);
      expect(screen.getByLabelText(save)).toBeDisabled();
      fireEvent.press(screen.getByLabelText("Retry plant details"));
      await waitFor(() => expect(screen.getByLabelText(save)).toBeEnabled());
      expect(writes()).toHaveLength(1);
    });

    it("ignores a late update after changing Facility and plant", async () => {
      let finishOld: ((value: object) => void) | undefined;
      const other = {
        ...plant,
        _id: "record-2",
        facilityId: "facility-2",
        externalPlantLabel: "OTHER-2"
      };
      mockApiRequest.mockImplementation(async (endpoint, options) => {
        if (options?.method === "PATCH") {
          return new Promise((resolve) => {
            finishOld = resolve;
          });
        }
        return { plant: endpoint.startsWith("/api/facility/facility-2") ? other : plant };
      });
      const screen = render(<FacilityPlantDetailRoute />);
      fireEvent.changeText(await screen.findByLabelText(input), label);
      fireEvent.press(screen.getByLabelText(save));
      mockFacilityId = "facility-2";
      mockSelectedFacilityId = mockFacilityId;
      mockPlantId = "record-2";
      screen.rerender(<FacilityPlantDetailRoute />);
      await screen.findByDisplayValue("OTHER-2");
      await act(async () => {
        finishOld?.({ plant: { ...plant, externalPlantLabel: label } });
      });
      expect(screen.getByLabelText(input).props.value).toBe("OTHER-2");
      expect(screen.queryByText("External label saved.")).toBeNull();
      expect(
        mockApiRequest.mock.calls.filter(([path]) => path === `${listPath}/record-1`)
      ).toHaveLength(2);
    });

    it("does not send an omitted label and denies confirmation for another Facility", async () => {
      await expect(
        saveFacilityPlantExternalLabel("facility-1", "record-1")
      ).resolves.toBeUndefined();
      expect(mockApiRequest).not.toHaveBeenCalled();
      mockApiRequest.mockResolvedValue({
        plant: { ...plant, facilityId: "other", externalPlantLabel: label }
      });
      await expect(
        saveFacilityPlantExternalLabel("facility-1", "record-1", label)
      ).rejects.toThrow(/Could not confirm/);
    });
  });
});
