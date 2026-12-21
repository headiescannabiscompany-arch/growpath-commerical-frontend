import React from "react";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";

import FacilityIntegrationsRoute, {
  createFacilityIntegrationsStyles
} from "@/app/home/facility/(tabs)/integrations";
import { getThemePalette } from "@/theme/appTheme";

jest.setTimeout(20000);

const mockApiRequest = jest.fn();
const mockPush = jest.fn();
const mockBuildPanel = jest.fn();
let mockFacilityRole = "OWNER";
let mockSelectedFacilityId = "facility-1";
let mockPulseParams: Record<string, string | string[]> = {};
let mockAuth = { user: { id: "owner" }, token: "session" };
jest.mock("@/auth/AuthContext", () => ({ useAuth: () => mockAuth }));

jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockPush }),
  useLocalSearchParams: () => mockPulseParams
}));
jest.mock("@/api/apiRequest", () => ({
  apiRequest: (...args: any[]) => mockApiRequest(...args)
}));
jest.mock("@/api/endpoints", () => ({
  endpoints: { grows: (facilityId: string) => `/api/facilities/${facilityId}/grows` }
}));
jest.mock("@/entitlements", () => ({
  useEntitlements: () => ({
    facilityRole: mockFacilityRole,
    selectedFacilityId: mockSelectedFacilityId
  })
}));
jest.mock("@/state/useFacility", () => ({
  useFacility: () => ({ selectedId: mockSelectedFacilityId })
}));
jest.mock("@/components/integrations/GrowIntegrationBuildPanel", () => {
  const React = require("react");
  const { Text } = require("react-native");
  return function MockGrowIntegrationBuildPanel(props: any) {
    mockBuildPanel(props);
    return React.createElement(
      Text,
      { testID: "facility-grow-integration-panel" },
      "Grow integration panel"
    );
  };
});
jest.mock("@/components/ScreenBoundary", () => {
  const React = require("react");
  const { View } = require("react-native");
  return {
    ScreenBoundary: ({ children }: any) => React.createElement(View, null, children)
  };
});

describe("FacilityIntegrationsRoute", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockFacilityRole = "OWNER";
    mockSelectedFacilityId = "facility-1";
    mockPulseParams = {};
    mockAuth = { user: { id: "owner" }, token: "session" };
    mockApiRequest.mockReset();
    mockApiRequest.mockResolvedValue({
      grows: [
        { id: "grow-1", name: "Flower Cycle 12", roomName: "Flower A" },
        { id: "grow-2", name: "Mother Room" }
      ]
    });
  });

  it("carries the Pulse connection only after an explicit destination grow choice", async () => {
    mockPulseParams = { pulseFacilityId: "facility-1", pulseConnectionId: "connection-2" };
    const screen = await render(<FacilityIntegrationsRoute />);
    await screen.findByText("Flower Cycle 12");
    expect(screen.queryByTestId("facility-grow-integration-panel")).toBeNull();
    await fireEvent.press(screen.getByLabelText("Use Flower Cycle 12 for Facility integrations"));
    expect(mockBuildPanel).toHaveBeenLastCalledWith(
      expect.objectContaining({ preferredPulseConnectionId: "connection-2", facilityId: "facility-1", targetRef: "grow-1" })
    );
  });

  it("discards a Pulse handoff belonging to a different Facility", async () => {
    mockPulseParams = { pulseFacilityId: "facility-2", pulseConnectionId: "connection-2" };
    const screen = await render(<FacilityIntegrationsRoute />);
    await screen.findByText("Flower Cycle 12");
    await fireEvent.press(screen.getByLabelText("Use Flower Cycle 12 for Facility integrations"));
    expect(mockBuildPanel.mock.calls.at(-1)[0].preferredPulseConnectionId).toBeUndefined();
  });

  it.each([
    {},
    null,
    { success: false, grows: [] },
    { grows: {} },
    { grows: [null] },
    { grows: [{ id: { value: "grow" } }] },
    { grows: [{ id: "grow-1" }, { id: "grow-1" }] }
  ])("rejects malformed or unavailable grow choices: %p", async (response) => {
    mockApiRequest.mockResolvedValueOnce(response);
    const screen = await render(<FacilityIntegrationsRoute />);
    await screen.findByText("Retry grow choices");
    expect(screen.queryByText(/No Facility grows are available/)).toBeNull();
    expect(screen.getByLabelText("Import Facility grow history")).toBeDisabled();
    await fireEvent.press(
      screen.getByLabelText("Refresh Facility grow choices for integrations")
    );
    await screen.findByText("Flower Cycle 12");
    expect(mockApiRequest).toHaveBeenCalledTimes(2);
    expect(mockPush).not.toHaveBeenCalled();
  });

  it("shows empty guidance only after a successful empty read", async () => {
    let resolve!: (value: any) => void;
    mockApiRequest.mockReturnValueOnce(
      new Promise((r) => {
        resolve = r;
      })
    );
    const screen = await render(<FacilityIntegrationsRoute />);
    expect(screen.queryByText(/No Facility grows are available/)).toBeNull();
    expect(screen.getByLabelText("Import Facility grow history")).toBeDisabled();
    await act(async () => resolve({ grows: [] }));
    await screen.findByText(/No Facility grows are available/);
    expect(screen.getByLabelText("Open Facility grows")).toBeTruthy();
  });

  it("preserves the selected destination through a failed refresh but locks its actions", async () => {
    const screen = await render(<FacilityIntegrationsRoute />);
    await screen.findByText("Flower Cycle 12");
    await fireEvent.press(
      screen.getByLabelText("Use Flower Cycle 12 for Facility integrations")
    );
    mockApiRequest.mockRejectedValueOnce(new Error("Synthetic failed read"));
    await fireEvent.press(
      screen.getByLabelText("Refresh Facility grow choices for integrations")
    );
    await screen.findByText("Retry grow choices");
    expect(screen.getByText(/Previously loaded grow choices shown/)).toBeTruthy();
    expect(screen.getByText("Destination: Flower Cycle 12")).toBeTruthy();
    expect(
      screen.getByLabelText("Use Mother Room for Facility integrations")
    ).toBeDisabled();
    expect(screen.getByLabelText("Import Facility grow history")).toBeDisabled();
    expect(mockBuildPanel).toHaveBeenLastCalledWith(
      expect.objectContaining({ canConfigure: false, targetRef: "grow-1" })
    );
    let resolveRetry!: (value: any) => void;
    mockApiRequest.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveRetry = resolve;
      })
    );
    await fireEvent.press(
      screen.getByLabelText("Refresh Facility grow choices for integrations")
    );
    await act(async () =>
      resolveRetry({
        grows: [
          { id: "grow-1", name: "Flower Cycle 12", roomName: "Flower A" },
          { id: "grow-2", name: "Mother Room" }
        ]
      })
    );
    expect(screen.queryByText(/Previously loaded grow choices shown/)).toBeNull();
    expect(mockBuildPanel).toHaveBeenLastCalledWith(
      expect.objectContaining({ canConfigure: true, targetRef: "grow-1" })
    );
    expect(mockPush).not.toHaveBeenCalled();
  });

  it("serializes Refresh and waits for in-progress integration work", async () => {
    const screen = await render(<FacilityIntegrationsRoute />);
    await screen.findByText("Flower Cycle 12");
    await fireEvent.press(
      screen.getByLabelText("Use Flower Cycle 12 for Facility integrations")
    );
    const props = mockBuildPanel.mock.calls.at(-1)[0];
    await act(() => props.onBusyChange(true));
    expect(
      screen.getByLabelText("Refresh Facility grow choices for integrations")
    ).toBeDisabled();
    expect(
      screen.getByLabelText("Use Mother Room for Facility integrations")
    ).toBeDisabled();
    await act(() => props.onBusyChange(false));
    let resolve!: (value: any) => void;
    mockApiRequest.mockReturnValueOnce(
      new Promise((r) => {
        resolve = r;
      })
    );
    const refresh = screen.getByLabelText(
      "Refresh Facility grow choices for integrations"
    );
    await fireEvent.press(refresh);
    await fireEvent.press(refresh);
    expect(mockApiRequest).toHaveBeenCalledTimes(2);
    expect(refresh).toBeDisabled();
    await act(async () => resolve({ grows: [] }));
    expect(screen.queryByTestId("facility-grow-integration-panel")).toBeNull();
    expect(screen.queryByText(/Destination:/)).toBeNull();
  });

  it.each(["account", "session", "facility", "role"])(
    "isolates %s changes and ignores late reads",
    async (change) => {
      const screen = await render(<FacilityIntegrationsRoute />);
      await screen.findByText("Flower Cycle 12");
      await fireEvent.press(
        screen.getByLabelText("Use Flower Cycle 12 for Facility integrations")
      );
      let resolve!: (value: any) => void;
      mockApiRequest.mockReturnValueOnce(
        new Promise((r) => {
          resolve = r;
        })
      );
      await fireEvent.press(
        screen.getByLabelText("Refresh Facility grow choices for integrations")
      );
      if (change === "account") mockAuth = { ...mockAuth, user: { id: "other" } };
      if (change === "session") mockAuth = { ...mockAuth, token: "new-session" };
      if (change === "facility") mockSelectedFacilityId = "facility-2";
      if (change === "role") mockFacilityRole = "VIEWER";
      mockApiRequest.mockResolvedValueOnce({
        grows: [{ id: "new-grow", name: "Current grow" }]
      });
      await screen.rerender(<FacilityIntegrationsRoute />);
      await screen.findByText("Current grow");
      await act(async () =>
        resolve({ grows: [{ id: "old-grow", name: "Late old grow" }] })
      );
      expect(screen.queryByText("Late old grow")).toBeNull();
      expect(screen.queryByText("Flower Cycle 12")).toBeNull();
      expect(screen.queryByTestId("facility-grow-integration-panel")).toBeNull();
    }
  );

  it("uses the active Night palette for its page, cards, and controls", () => {
    const palette = getThemePalette("night", "dark");
    const styles = createFacilityIntegrationsStyles(palette);

    expect(styles.container.backgroundColor).toBe(palette.page);
    expect(styles.card.backgroundColor).toBe(palette.card);
    expect(styles.providerChoice.backgroundColor).toBe(palette.surface);
    expect(styles.title.color).toBe(palette.text);
    expect(styles.input.color).toBe(palette.text);
    expect(styles.primaryAction.backgroundColor).toBe(palette.accent);
  });

  it("does not let a Viewer open either integration write flow", async () => {
    mockFacilityRole = "VIEWER";
    const screen = await render(<FacilityIntegrationsRoute />);

    const pulseAction = screen.getByLabelText("Connect Facility Pulse");
    const historyAction = screen.getByLabelText("Import Facility grow history");
    expect(pulseAction).toBeDisabled();
    expect(historyAction).toBeDisabled();
    await fireEvent.press(historyAction);
    expect(mockPush).not.toHaveBeenCalled();
    await waitFor(() => expect(mockApiRequest).toHaveBeenCalled());
  });

  it("states provider readiness without claiming unfinished adapters are live", async () => {
    const screen = await render(<FacilityIntegrationsRoute />);

    expect(screen.getByText("Read-only setup available")).toBeTruthy();
    await fireEvent.press(screen.getByLabelText("Select trolmaster integration"));
    expect(screen.getByText("Key storage only · API access required")).toBeTruthy();
    expect(screen.getByText(/after its read-only adapter is implemented/)).toBeTruthy();
    expect(screen.getByText("Available · review required")).toBeTruthy();
    expect(screen.queryByText("UbiBot")).toBeNull();
    expect(screen.queryByText("ZENTRA Cloud")).toBeNull();
    await waitFor(() => expect(mockApiRequest).toHaveBeenCalled());
  });

  it("never uses a Facility id as the grow target and requires an explicit grow", async () => {
    const screen = await render(<FacilityIntegrationsRoute />);

    expect(screen.queryByTestId("facility-grow-integration-panel")).toBeNull();
    expect(screen.getByText(/No grow selected/)).toBeTruthy();
    expect(mockBuildPanel).not.toHaveBeenCalled();

    await waitFor(() => expect(screen.getByText("Flower Cycle 12")).toBeTruthy());
    await fireEvent.press(
      screen.getByLabelText("Use Flower Cycle 12 for Facility integrations")
    );

    await waitFor(() =>
      expect(mockBuildPanel).toHaveBeenLastCalledWith(
        expect.objectContaining({
          mode: "facility",
          targetRef: "grow-1",
          facilityId: "facility-1",
          canConfigure: true
        })
      )
    );
    expect(mockBuildPanel).not.toHaveBeenCalledWith(
      expect.objectContaining({ targetRef: "facility-1" })
    );
    expect(screen.getByText("Destination: Flower Cycle 12")).toBeTruthy();

    await fireEvent.press(screen.getByLabelText("Import Facility grow history"));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: "/home/facility/tools/history-import",
      params: {
        growId: "grow-1",
        growName: "Flower Cycle 12",
        roomId: "",
        roomName: "Flower A"
      }
    });
  });
});
