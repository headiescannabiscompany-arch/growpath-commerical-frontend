import React from "react";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import { findEventHandler } from "@testing-library/react-native/dist/events/propagation";
import { isInstanceMounted } from "@testing-library/react-native/dist/helpers/component-tree";

import FacilityPulseConnectionRoute, {
  canConfigureFacilityIntegration,
  createFacilityPulseStyles
} from "@/app/home/facility/(tabs)/tools/pulse";
import { getThemePalette } from "@/theme/appTheme";

const mockCreate = jest.fn();
const mockTest = jest.fn();
const mockDevices = jest.fn();
let mockFacilityRole = "OWNER";
let mockFacilityId = "facility-1";

jest.mock("@/auth/AuthContext", () => ({
  useAuth: () => ({ user: { id: "owner" }, token: "session" })
}));

jest.mock("expo-router", () => {
  const React = require("react");
  return {
    Link: ({ children, href }: any) => React.cloneElement(children, { href })
  };
});
jest.mock("@/state/useFacility", () => ({
  useFacility: () => ({ selectedId: mockFacilityId })
}));
jest.mock("@/entitlements", () => ({
  useEntitlements: () => ({ facilityRole: mockFacilityRole })
}));
jest.mock("@/api/integrations", () => ({
  createIntegrationConnection: (...args: any[]) => mockCreate(...args),
  testIntegrationConnection: (...args: any[]) => mockTest(...args),
  listIntegrationDevices: (...args: any[]) => mockDevices(...args)
}));
jest.mock("@/components/ScreenBoundary", () => {
  const React = require("react");
  const { View } = require("react-native");
  return {
    ScreenBoundary: ({ children }: any) => React.createElement(View, null, children)
  };
});

describe("FacilityPulseConnectionRoute", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockFacilityRole = "OWNER";
    mockFacilityId = "facility-1";
    mockCreate.mockResolvedValue({ id: "connection-1" });
    mockTest.mockResolvedValue({ id: "connection-1", status: "connected" });
    mockDevices.mockResolvedValue([{ id: "device-1", name: "Flower Room Temp/RH" }]);
  });

  it("uses the active Night palette and restricts setup to owners and managers", () => {
    const palette = getThemePalette("night", "dark");
    const styles = createFacilityPulseStyles(palette);

    expect(styles.container.backgroundColor).toBe(palette.page);
    expect(styles.card.backgroundColor).toBe(palette.card);
    expect(styles.input.backgroundColor).toBe(palette.surface);
    expect(styles.input.color).toBe(palette.text);
    expect(canConfigureFacilityIntegration("OWNER")).toBe(true);
    expect(canConfigureFacilityIntegration("MANAGER")).toBe(true);
    expect(canConfigureFacilityIntegration("VIEWER")).toBe(false);
  });

  it("does not expose provider credentials or verification to a Viewer", async () => {
    mockFacilityRole = "VIEWER";
    const screen = await render(<FacilityPulseConnectionRoute />);

    expect(screen.getByText("Pulse connection setup is read-only")).toBeTruthy();
    expect(screen.queryByLabelText("Pulse API key")).toBeNull();
    expect(screen.queryByText("Verify and discover devices")).toBeNull();
    expect(screen.getByLabelText("Return to Facility integrations").props.href).toBe(
      "/home/facility/integrations"
    );
  });

  it("verifies a grow-scoped key and hands the exact connection to destination-based mapping", async () => {
    const screen = await render(<FacilityPulseConnectionRoute />);

    await fireEvent.changeText(screen.getByLabelText("Pulse API key"), "pulse-secret");
    await fireEvent.press(
      screen.getByRole("button", {
        name: "Verify Pulse connection and discover devices"
      })
    );

    await waitFor(() => expect(screen.getByText("Flower Room Temp/RH")).toBeTruthy());
    expect(mockCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        provider: "pulse",
        credentials: { apiKey: "pulse-secret" },
        config: { facilityId: "facility-1" },
        workspaceType: "facility",
        facilityId: "facility-1"
      })
    );

    expect(
      screen.getByRole("header", { name: "Discovered devices" }).props["aria-level"]
    ).toBe(2);
    expect(
      screen.getByRole("link", { name: "Review Pulse room mappings" }).props.href
    ).toEqual({
      pathname: "/home/facility/integrations",
      params: {
        pulseConnectionId: "connection-1",
        pulseFacilityId: "facility-1"
      }
    });
  });

  it("requires a key and ignores duplicate submissions while verification is running", async () => {
    let resolveCreate: ((value: any) => void) | undefined;
    mockCreate.mockImplementation(
      () => new Promise((resolve) => (resolveCreate = resolve))
    );
    const screen = await render(<FacilityPulseConnectionRoute />);
    const submit = screen.getByRole("button", {
      name: "Verify Pulse connection and discover devices"
    });

    await fireEvent.press(submit);
    expect(
      screen.getByText("Enter the API key created in the Pulse grow account.")
    ).toBeTruthy();
    expect(mockCreate).not.toHaveBeenCalled();

    await fireEvent.changeText(screen.getByLabelText("Pulse API key"), "pulse-secret");
    let firstPress: unknown;
    await act(() => {
      const handler = isInstanceMounted(submit)
        ? findEventHandler(submit, "press", { bubbles: true }).handler
        : null;
      if (!handler) throw new Error("Expected the enabled Pulse verification control.");
      firstPress = handler();
    });
    const duplicatePress = fireEvent.press(submit);
    expect(mockCreate).toHaveBeenCalledTimes(1);
    expect(
      screen.getByText("Verifying the Pulse key and discovering devices...")
    ).toBeTruthy();

    await act(async () => {
      resolveCreate?.({ id: "connection-1" });
      await Promise.all([firstPress, duplicatePress]);
    });
    await waitFor(() => expect(screen.getByText("Flower Room Temp/RH")).toBeTruthy());
  });

  it("keeps the key available for correction when verification fails", async () => {
    mockTest.mockRejectedValue(new Error("Pulse rejected this key."));
    const screen = await render(<FacilityPulseConnectionRoute />);

    await fireEvent.changeText(screen.getByLabelText("Pulse API key"), "wrong-key");
    await fireEvent.press(
      screen.getByRole("button", {
        name: "Verify Pulse connection and discover devices"
      })
    );

    await waitFor(() =>
      expect(screen.getByText("Pulse rejected this key.")).toBeTruthy()
    );
    expect(screen.getByLabelText("Pulse API key").props.value).toBe("wrong-key");
  });

  it("does not discover devices unless the saved connection is confirmed connected", async () => {
    mockTest.mockResolvedValue({ id: "connection-1", status: "error" });
    const screen = await render(<FacilityPulseConnectionRoute />);
    await fireEvent.changeText(screen.getByLabelText("Pulse API key"), "test-key");
    await fireEvent.press(screen.getByLabelText("Verify Pulse connection and discover devices"));

    await screen.findByText(/did not confirm a connected state/);
    expect(mockDevices).not.toHaveBeenCalled();
    expect(screen.queryByLabelText("Review Pulse room mappings")).toBeNull();
  });

  it("drops a previous mapping handoff while verifying another key", async () => {
    const screen = await render(<FacilityPulseConnectionRoute />);
    await fireEvent.changeText(screen.getByLabelText("Pulse API key"), "first-key");
    await fireEvent.press(screen.getByLabelText("Verify Pulse connection and discover devices"));
    await screen.findByLabelText("Review Pulse room mappings");

    let rejectNext!: (error: Error) => void;
    mockTest.mockReturnValueOnce(new Promise((_, reject) => { rejectNext = reject; }));
    await fireEvent.changeText(screen.getByLabelText("Pulse API key"), "next-key");
    const submitNext = screen.getByLabelText("Verify Pulse connection and discover devices");
    let nextVerification: unknown;
    await act(() => {
      const handler = isInstanceMounted(submitNext)
        ? findEventHandler(submitNext, "press", { bubbles: true }).handler
        : null;
      if (!handler) throw new Error("Expected the enabled Pulse verification control.");
      nextVerification = handler();
    });
    await waitFor(() => expect(mockTest).toHaveBeenCalledTimes(2));
    expect(screen.queryByLabelText("Review Pulse room mappings")).toBeNull();
    await act(async () => {
      rejectNext(new Error("Synthetic verification failure"));
      await nextVerification;
    });
    await screen.findByText("Synthetic verification failure");
    expect(screen.queryByText("Flower Room Temp/RH")).toBeNull();
  });

  it("ignores a late saved connection when the selected Facility changes", async () => {
    let resolveCreate!: (value: any) => void;
    mockCreate.mockReturnValueOnce(new Promise((resolve) => { resolveCreate = resolve; }));
    const screen = await render(<FacilityPulseConnectionRoute />);
    await fireEvent.changeText(screen.getByLabelText("Pulse API key"), "test-key");
    const submit = screen.getByLabelText("Verify Pulse connection and discover devices");
    // The verification handler returns the deliberately pending request. Capture it without settling the old Facility.
    let pendingVerification: unknown;
    await act(() => {
      const handler = isInstanceMounted(submit)
        ? findEventHandler(submit, "press", { bubbles: true }).handler
        : null;
      if (!handler) throw new Error("Expected the enabled Pulse verification control.");
      pendingVerification = handler();
    });
    expect(mockCreate).toHaveBeenCalledTimes(1);
    mockFacilityId = "facility-2";
    await screen.rerender(<FacilityPulseConnectionRoute />);
    await act(async () => {
      resolveCreate({ id: "connection-1" });
      await pendingVerification;
    });
    await waitFor(() => expect(screen.getByLabelText("Pulse API key").props.value).toBe(""));
    expect(mockTest).not.toHaveBeenCalled();
    expect(mockDevices).not.toHaveBeenCalled();
    expect(screen.queryByLabelText("Review Pulse room mappings")).toBeNull();
  });

  it("retries verification using the saved connection without creating another one", async () => {
    mockTest.mockRejectedValueOnce(new Error("Temporarily unavailable"));
    const screen = await render(<FacilityPulseConnectionRoute />);
    await fireEvent.changeText(screen.getByLabelText("Pulse API key"), "synthetic");
    await fireEvent.press(screen.getByLabelText("Verify Pulse connection and discover devices"));
    await screen.findByText("Temporarily unavailable");
    await fireEvent.press(screen.queryByLabelText("Retry Pulse verification and discovery") ??
      screen.getByLabelText("Verify Pulse connection and discover devices"));
    await screen.findByLabelText("Review Pulse room mappings");
    expect(mockCreate).toHaveBeenCalledTimes(1);
    expect(mockTest.mock.calls).toEqual([["connection-1"], ["connection-1"]]);
    expect(mockDevices.mock.calls).toEqual([["connection-1"]]);
    expect(screen.getByLabelText("Pulse API key").props.value).toBe("");
  });

  it("retries failed discovery against the same verified ID", async () => {
    mockDevices.mockRejectedValueOnce(new Error("Device read interrupted"));
    const screen = await render(<FacilityPulseConnectionRoute />);
    await fireEvent.changeText(screen.getByLabelText("Pulse API key"), "synthetic");
    await fireEvent.press(screen.getByLabelText("Verify Pulse connection and discover devices"));
    await screen.findByText("Device read interrupted");
    expect(screen.queryByLabelText("Review Pulse room mappings")).toBeNull();
    await fireEvent.press(screen.queryByLabelText("Retry Pulse verification and discovery") ??
      screen.getByLabelText("Verify Pulse connection and discover devices"));
    const handoff = await screen.findByLabelText("Review Pulse room mappings");
    expect(mockCreate).toHaveBeenCalledTimes(1);
    expect(mockTest).toHaveBeenCalledTimes(2);
    expect(mockDevices.mock.calls).toEqual([["connection-1"], ["connection-1"]]);
    expect(handoff.props.href.params.pulseConnectionId).toBe("connection-1");
  });

  it("requires a deliberate new setup after an unconfirmed save", async () => {
    mockCreate.mockRejectedValueOnce(new Error("lost reply"));
    const screen = await render(<FacilityPulseConnectionRoute />);
    await fireEvent.changeText(screen.getByLabelText("Pulse API key"), "synthetic");
    await fireEvent.press(screen.getByLabelText("Verify Pulse connection and discover devices"));
    await screen.findByText(/Save not confirmed/);
    expect(screen.getByLabelText("Check saved Pulse connections").props.href).toBe("/home/facility/integrations");
    expect(screen.queryByLabelText("Verify Pulse connection and discover devices")).toBeNull();
    await fireEvent.press(screen.getByLabelText("Start a separate Pulse connection"));
    expect(mockCreate).toHaveBeenCalledTimes(1);
    expect(mockTest).not.toHaveBeenCalled();
    expect(mockDevices).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Verify Pulse connection and discover devices")).toBeEnabled();
  });

  it("never reuses an earlier saved ID after edits", async () => {
    mockTest.mockRejectedValueOnce(new Error("Check key"));
    const screen = await render(<FacilityPulseConnectionRoute />);
    await fireEvent.changeText(screen.getByLabelText("Pulse API key"), "synthetic");
    await fireEvent.press(screen.getByLabelText("Verify Pulse connection and discover devices"));
    await screen.findByLabelText("Retry Pulse verification and discovery");
    await fireEvent.changeText(screen.getByLabelText("Pulse API key"), "replacement");
    expect(screen.queryByLabelText("Retry Pulse verification and discovery")).toBeNull();
    await fireEvent.press(screen.getByLabelText("Start a separate Pulse connection"));
    mockCreate.mockResolvedValueOnce({ id: "second" });
    mockTest.mockResolvedValueOnce({ id: "second", status: "connected" });
    await fireEvent.press(screen.getByLabelText("Verify Pulse connection and discover devices"));
    const handoff = await screen.findByLabelText("Review Pulse room mappings");
    expect(mockTest.mock.calls).toEqual([["connection-1"], ["second"]]);
    expect(mockDevices.mock.calls).toEqual([["second"]]);
    expect(handoff.props.href.params.pulseConnectionId).toBe("second");
  });

  it("rechecks an empty discovery without another key or another create", async () => {
    mockDevices.mockResolvedValueOnce([]);
    const screen = await render(<FacilityPulseConnectionRoute />);
    await fireEvent.changeText(screen.getByLabelText("Pulse API key"), "synthetic");
    await fireEvent.press(screen.getByLabelText("Verify Pulse connection and discover devices"));
    await screen.findByText(/returned no devices/);
    expect(screen.getByLabelText("Pulse API key").props.value).toBe("");
    await fireEvent.press(screen.getByLabelText("Retry Pulse verification and discovery"));
    await screen.findByLabelText("Review Pulse room mappings");
    expect(mockCreate).toHaveBeenCalledTimes(1);
    expect(mockDevices.mock.calls).toEqual([["connection-1"], ["connection-1"]]);
  });

  it("forgets the saved retry when leaving the selected Facility", async () => {
    mockTest.mockRejectedValueOnce(new Error("Try again"));
    const screen = await render(<FacilityPulseConnectionRoute />);
    await fireEvent.changeText(screen.getByLabelText("Pulse API key"), "synthetic");
    await fireEvent.press(screen.getByLabelText("Verify Pulse connection and discover devices"));
    await screen.findByLabelText("Retry Pulse verification and discovery");
    mockFacilityId = "facility-2";
    await screen.rerender(<FacilityPulseConnectionRoute />);
    expect(screen.queryByLabelText("Retry Pulse verification and discovery")).toBeNull();
    expect(screen.getByLabelText("Pulse API key").props.value).toBe("");
    await fireEvent.press(screen.getByLabelText("Verify Pulse connection and discover devices"));
    expect(mockCreate).toHaveBeenCalledTimes(1);
    expect(mockTest).toHaveBeenCalledTimes(1);
    expect(mockDevices).not.toHaveBeenCalled();
  });
});
