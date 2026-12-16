import React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";

import GrowToolsScreen from "@/app/home/personal/(tabs)/grows/[growId]/tools";

const mockListToolRuns = jest.fn();
const mockGetToolRun = jest.fn();
const mockSaveToolRunToLog = jest.fn();
const mockCreateTaskFromToolRun = jest.fn();
const mockListPersonalGrows = jest.fn();

jest.mock("@/api/toolRuns", () => ({
  listToolRuns: (...args: any[]) => mockListToolRuns(...args),
  getToolRun: (...args: any[]) => mockGetToolRun(...args),
  saveToolRunToLog: (...args: any[]) => mockSaveToolRunToLog(...args),
  createTaskFromToolRun: (...args: any[]) => mockCreateTaskFromToolRun(...args)
}));

jest.mock("@/api/grows", () => ({
  listPersonalGrows: (...args: any[]) => mockListPersonalGrows(...args)
}));

jest.mock("@/auth/AuthContext", () => ({
  useAuth: () => ({ user: { id: "user-1" }, token: "session-1", isHydrating: false })
}));

jest.mock("expo-router", () => {
  const React = require("react");
  const { View } = require("react-native");
  return {
    useLocalSearchParams: () => ({ growId: "grow-1" }),
    useRouter: () => ({ push: jest.fn() }),
    Link: ({ children, href }: any) =>
      React.createElement(
        View,
        { accessibilityLabel: `grow-link-${String(href)}` },
        children
      )
  };
});

jest.mock("@react-navigation/native", () => {
  const React = require("react");
  return {
    useFocusEffect: (callback: any) => {
      React.useEffect(() => callback(), [callback]);
    }
  };
});

jest.mock("@/components/personal/GrowWorkspaceNav", () => {
  const { View } = require("react-native");
  return () => <View testID="grow-workspace-nav" />;
});

describe("GrowToolsScreen", () => {
  beforeEach(() => {
    jest.resetAllMocks();
    mockListToolRuns.mockResolvedValue([
      {
        id: "run-1",
        _id: "run-1",
        growId: "grow-1",
        toolName: "dew_point_guard",
        createdAt: "2026-06-30T12:00:00.000Z",
        selectedPlantContext: {
          name: "Blueberry #1",
          cropCommonName: "Blueberry",
          scientificName: "Vaccinium corymbosum"
        }
      }
    ]);
    mockGetToolRun.mockResolvedValue({
      id: "run-1",
      _id: "run-1",
      growId: "grow-1",
      toolName: "dew_point_guard",
      status: "completed",
      summary: "High condensation risk detected.",
      inputs: { rh: 84 },
      outputs: { risk: "high", dewPointSpreadC: 1.4 },
      warnings: ["Condensation risk is high."],
      recommendations: ["Inspect canopy and increase airflow."],
      formulas: ["Dew point spread compares canopy temp to dew point."],
      confidence: "server-calculated"
    });
    mockSaveToolRunToLog.mockResolvedValue({ ok: true });
    mockCreateTaskFromToolRun.mockResolvedValue({ ok: true });
    mockListPersonalGrows.mockResolvedValue([
      {
        id: "grow-1",
        growTags: ["Cannabis"],
        growInterests: { crops: ["Cannabis"] }
      }
    ]);
  });

  it("retries unavailable recent runs in the same grow without reloading grow metadata", async () => {
    mockListToolRuns.mockRejectedValueOnce(new Error("read unavailable"));
    const screen = await render(<GrowToolsScreen />);
    expect(screen.queryByText("No saved runs yet.")).toBeNull();
    await screen.findByText("Recent tool runs are unavailable.");
    expect(screen.queryByText("No saved runs yet.")).toBeNull();
    expect(screen.getByText("Harvest readiness calculator")).toBeTruthy();

    await fireEvent.press(screen.getByRole("button", { name: "Retry recent tool runs" }));

    await screen.findByText("dew_point_guard | 2026-06-30");
    expect(screen.queryByText("Recent tool runs are unavailable.")).toBeNull();
    const scope = { growId: "grow-1", workspaceType: "personal" };
    expect(mockListToolRuns.mock.calls).toEqual([[scope], [scope]]);
    expect(mockListPersonalGrows).toHaveBeenCalledTimes(1);
    expect(mockGetToolRun).not.toHaveBeenCalled();
    expect(mockSaveToolRunToLog).not.toHaveBeenCalled();
    expect(mockCreateTaskFromToolRun).not.toHaveBeenCalled();
  });

  it("reloads and renders saved tool run results from the grow workspace", async () => {
    const screen = await render(<GrowToolsScreen />);

    await waitFor(() =>
      expect(mockListToolRuns).toHaveBeenCalledWith({
        growId: "grow-1",
        workspaceType: "personal"
      })
    );
    expect(screen.getByText("Harvest readiness calculator")).toBeTruthy();
    expect(
      screen.getByLabelText(
        "grow-link-/home/personal/tools/harvest-readiness?growId=grow-1"
      )
    ).toBeTruthy();
    expect(
      screen.getByLabelText("grow-link-/home/personal/tools/integrations?growId=grow-1")
    ).toBeTruthy();
    expect(
      screen.getByLabelText("grow-link-/home/personal/tools/pdf-export?growId=grow-1")
    ).toBeTruthy();
    expect(screen.queryByText("pH / EC")).toBeNull();
    expect(screen.getByText("dew_point_guard | 2026-06-30")).toBeTruthy();
    expect(screen.getByText("Blueberry #1 | Blueberry")).toBeTruthy();

    await fireEvent.press(screen.getByText("View result"));

    await waitFor(() =>
      expect(mockGetToolRun).toHaveBeenCalledWith("run-1", {
        workspaceType: "personal"
      })
    );
    expect(screen.getByText("dew_point_guard result")).toBeTruthy();
    expect(screen.getByText("High condensation risk detected.")).toBeTruthy();
    expect(screen.getAllByText("risk").length).toBeGreaterThan(0);
    expect(screen.getAllByText("high").length).toBeGreaterThan(0);
    expect(screen.getByText("Condensation risk is high.")).toBeTruthy();
    expect(screen.getByText("- Inspect canopy and increase airflow.")).toBeTruthy();
    expect(
      screen.getByText("- Dew point spread compares canopy temp to dew point.")
    ).toBeTruthy();

    await fireEvent.press(screen.getByText("Save to Grow Log"));
    await waitFor(() =>
      expect(mockSaveToolRunToLog).toHaveBeenCalledWith(
        "run-1",
        { growId: "grow-1", linkedGrowId: "grow-1" },
        { workspaceType: "personal" }
      )
    );
    await waitFor(() => expect(screen.getByText("Saved to grow log.")).toBeTruthy());

    await fireEvent.press(screen.getByText("Create Task"));
    await waitFor(() =>
      expect(mockCreateTaskFromToolRun).toHaveBeenCalledWith(
        "run-1",
        { growId: "grow-1", linkedGrowId: "grow-1" },
        { workspaceType: "personal" }
      )
    );
  });

  it("keeps cannabis harvest workflows out of non-cannabis grows", async () => {
    mockListPersonalGrows.mockResolvedValue([
      {
        id: "grow-1",
        growTags: ["Blueberry", "Outdoor"],
        growInterests: { crops: ["Fruit Trees & Bushes"] }
      }
    ]);

    const screen = await render(<GrowToolsScreen />);

    await waitFor(() => expect(mockListPersonalGrows).toHaveBeenCalled());
    expect(screen.queryByText("Harvest readiness calculator")).toBeNull();
    expect(screen.queryByText("Dry / cure")).toBeNull();
    expect(screen.getByText("Compare runs")).toBeTruthy();
  });

  it("restores harvest workflows for a legacy grow with saved cannabis evidence", async () => {
    mockListPersonalGrows.mockResolvedValue([
      {
        id: "grow-1",
        name: "Legacy grow"
      }
    ]);
    mockListToolRuns.mockResolvedValue([
      {
        id: "run-harvest",
        growId: "grow-1",
        toolName: "harvest_readiness",
        createdAt: "2026-07-20T00:00:00.000Z"
      }
    ]);

    const screen = await render(<GrowToolsScreen />);

    await waitFor(() =>
      expect(screen.getByText("Harvest readiness calculator")).toBeTruthy()
    );
    expect(screen.getByText("Dry / cure")).toBeTruthy();
  });
});

// SDK 58 routes consume the Expo Router navigation facade.
jest.mock("expo-router/react-navigation", () =>
  jest.requireMock("@react-navigation/native")
);
