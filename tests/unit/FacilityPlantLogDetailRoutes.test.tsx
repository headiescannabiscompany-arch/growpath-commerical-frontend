import React from "react";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import { Platform, ScrollView } from "react-native";
import { getCurrentFiber } from "@testing-library/react-native/dist/helpers/fiber";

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
      let resolvePlant!: (value: { plant: typeof plant }) => void;
      mockApiRequest.mockReturnValueOnce(new Promise((resolve) => { resolvePlant = resolve; }));
      const screen = await render(<FacilityPlantDetailRoute />);
      expect(screen.queryByRole("button", { name: button })).toBeNull();
      await act(async () => resolvePlant({ plant }));
      await fireEvent.press(await screen.findByRole("button", { name: button }));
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
      const screen = await render(<FacilityPlantDetailRoute />);
      await screen.findByRole("button", { name: label });
      const field = screen.getByLabelText("External plant label");
      await fireEvent.changeText(field, "unsaved");
      expect(screen.getByRole("button", { name: label })).toBeDisabled();
      await fireEvent.changeText(field, plant.externalPlantLabel);
      await fireEvent.press(screen.getByRole("button", { name: label }));
      expect(mockRouter.push.mock.calls).toEqual([
        [{ pathname: "/home/facility/reports", params: { manualCsv: action } }]
      ]);
      expect(mockApiRequest).toHaveBeenCalledTimes(1);
      expect(mockApiRequest.mock.calls[0][1]?.method).toBeUndefined();
    });

    it("recognizes the existing canonical primary Facility alias", async () => {
      mockEntitlementFacilityId = "canonical-1";
      mockCanonicalFacilityId = "canonical-1";
      const screen = await render(<FacilityPlantDetailRoute />);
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
        const screen = await render(<FacilityPlantDetailRoute />);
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
      const screen = await render(<FacilityPlantDetailRoute />);
      await screen.findByRole("button", { name: button });
      await fireEvent.changeText(screen.getByLabelText("External plant label"), "unsaved change");
      expect(screen.getByRole("button", { name: button })).toBeDisabled();
      expect(screen.getByLabelText("Save external plant label")).toBeEnabled();
      await fireEvent.changeText(screen.getByLabelText("External plant label"), plant.externalPlantLabel);
      expect(screen.getByRole("button", { name: button })).toBeEnabled();
      mockApiRequest.mockRejectedValue(new Error("Plant read failed"));
      // Find the mounted ScrollView that owns this input, including composite props.
      let fiber = screen.getByLabelText("External plant label").unstable_fiber;
      while (fiber && getCurrentFiber(fiber).type !== ScrollView) {
        fiber = getCurrentFiber(fiber).return;
      }
      if (!fiber) throw new Error("Missing plant detail ScrollView");
      const refresh = getCurrentFiber(fiber).memoizedProps.refreshControl;
      expect(refresh.props.onRefresh).toEqual(expect.any(Function));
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
    const screen = await render(<FacilityPlantDetailRoute />);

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
    const screen = await render(<FacilityLogDetailRoute />);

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
        const screen = await render(<FacilityPlantDetailRoute />);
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
      const screen = await render(<FacilityPlantDetailRoute />);
      expect((await screen.findByLabelText(input)).props.value).toBe(label);
      expect(screen.queryByDisplayValue("OTHER-ONLY")).toBeNull();
    });

    it("keeps an older unscoped plant reply readable and without an editor", async () => {
      mockApiRequest.mockResolvedValue({
        plant: { id: "record-1", name: "Older plant", tag: "OLDER-TAG" }
      });
      const screen = await render(<FacilityPlantDetailRoute />);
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
      const screen = await render(<FacilityPlantDetailRoute />);
      await fireEvent.changeText(await screen.findByLabelText(input), label);
      await fireEvent.press(screen.getByLabelText(save));
      await fireEvent.press(screen.getByLabelText(save));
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

      await fireEvent.changeText(screen.getByLabelText(input), "");
      await fireEvent.press(screen.getByLabelText(save));
      await screen.findByText("External label cleared.");
      expect(writes()[1][1].body).toEqual({ externalPlantLabel: null });
      expect(
        mockApiRequest.mock.calls.filter(([path]) => path === listPath)
      ).toHaveLength(3);
      await screen.unmount();
      const reopened = await render(<FacilityPlantDetailRoute />);
      expect((await reopened.findByLabelText(input)).props.value).toBe("");
      expect(reopened.getByText("GROW-12")).toBeTruthy();
    });

    it("preserves an unconfirmed draft and requires a refresh before retrying an older API", async () => {
      mockApiRequest.mockResolvedValue({ plant, updated: plant });
      const screen = await render(<FacilityPlantDetailRoute />);
      await fireEvent.changeText(await screen.findByLabelText(input), "123\n456");
      await fireEvent.press(screen.getByLabelText(save));
      expect(screen.getByRole("alert").props.children).toMatch(/one line/);
      expect(writes()).toHaveLength(0);
      await fireEvent.changeText(screen.getByLabelText(input), label);
      await fireEvent.press(screen.getByLabelText(save));
      await screen.findByText(/Could not confirm the external plant label/);
      expect(screen.getByLabelText(input).props.value).toBe(label);
      expect(screen.getByLabelText(save)).toBeDisabled();
      await fireEvent.press(screen.getByLabelText("Retry plant details"));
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
      const screen = await render(<FacilityPlantDetailRoute />);
      await fireEvent.changeText(await screen.findByLabelText(input), label);
      await fireEvent.press(screen.getByLabelText(save));
      mockFacilityId = "facility-2";
      mockSelectedFacilityId = mockFacilityId;
      mockPlantId = "record-2";
      await screen.rerender(<FacilityPlantDetailRoute />);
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
