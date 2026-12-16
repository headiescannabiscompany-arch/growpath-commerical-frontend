import React from "react";
import { StyleSheet } from "react-native";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";

import AnalyticsScreen, { createAnalyticsStyles } from "@/screens/AnalyticsScreen";
import { getThemePalette } from "@/theme/appTheme";

const mockListPersonalGrows = jest.fn();
const mockListPersonalLogs = jest.fn();
const mockListPersonalPlants = jest.fn();
const mockListPersonalTasks = jest.fn();
const mockListToolRuns = jest.fn();
const mockUseEntitlements = jest.fn();
const mockFetchPersonalAnalyticsOverview = jest.fn();
let mockThemeMode = "night";

jest.mock("@/api/grows", () => ({
  listPersonalGrows: (...args) => mockListPersonalGrows(...args)
}));

jest.mock("@/api/logs", () => ({
  listPersonalLogs: (...args) => mockListPersonalLogs(...args)
}));

jest.mock("@/api/plants", () => ({
  listPersonalPlants: (...args) => mockListPersonalPlants(...args)
}));

jest.mock("@/api/tasks", () => ({
  listPersonalTasks: (...args) => mockListPersonalTasks(...args)
}));

jest.mock("@/api/toolRuns", () => ({
  listToolRuns: (...args) => mockListToolRuns(...args)
}));

jest.mock("@/api/personalAnalytics", () => ({
  fetchPersonalAnalyticsOverview: (...args) => mockFetchPersonalAnalyticsOverview(...args)
}));

jest.mock("@/entitlements", () => ({
  useEntitlements: () => mockUseEntitlements()
}));

jest.mock("@/theme/appTheme", () => {
  const actual = jest.requireActual("@/theme/appTheme");
  return {
    ...actual,
    useAppTheme: () => ({
      palette: actual.getThemePalette(
        mockThemeMode,
        mockThemeMode === "night" ? "dark" : "light"
      )
    })
  };
});

describe("AnalyticsScreen", () => {
  beforeEach(() => {
    jest.resetAllMocks();
    mockThemeMode = "night";
    jest
      .spyOn(Date, "now")
      .mockReturnValue(new Date("2026-06-29T12:00:00.000Z").getTime());
    mockUseEntitlements.mockReturnValue({ mode: "personal", plan: "pro" });
    mockFetchPersonalAnalyticsOverview.mockResolvedValue({
      consistency: { rate: 50 },
      environmentHistory: { sourceCount: 1, pointCount: 24 },
      activity: { runComparisons: 1 },
      taskCompletion: { total: 2, completed: 1, rate: 50 }
    });
    mockListPersonalGrows.mockResolvedValue([
      {
        id: "grow-1",
        name: "Flower Room",
        status: "flowering",
        updatedAt: "2026-06-28T12:00:00.000Z"
      },
      {
        id: "grow-2",
        name: "Veg Tent",
        status: "vegetating",
        updatedAt: "2026-06-28T12:00:00.000Z"
      }
    ]);
    mockListPersonalLogs.mockResolvedValue([
      {
        id: "log-1",
        growId: "grow-1",
        title: "Checked canopy",
        date: "2026-06-28T12:00:00.000Z",
        createdAt: "2026-06-28T12:00:00.000Z",
        metrics: { temperatureF: 78, humidity: 58 }
      }
    ]);
    mockListPersonalPlants.mockResolvedValue([
      { id: "plant-1", growId: "grow-1", stage: "flower" },
      { id: "plant-2", growId: "grow-2", stage: "veg" }
    ]);
    mockListPersonalTasks.mockResolvedValue([
      {
        id: "task-1",
        growId: "grow-1",
        title: "Water plant",
        dueDate: "2026-06-27T12:00:00.000Z",
        completed: false
      },
      {
        id: "task-2",
        growId: "grow-2",
        title: "Check runoff",
        dueDate: "2026-07-01T12:00:00.000Z",
        completed: true
      }
    ]);
    mockListToolRuns.mockResolvedValue([
      {
        id: "run-1",
        growId: "grow-1",
        toolType: "dew-point-guard",
        createdAt: "2026-06-29T10:00:00.000Z"
      },
      {
        id: "run-2",
        growId: "grow-1",
        toolName: "run_comparison",
        createdAt: "2026-06-29T11:00:00.000Z"
      }
    ]);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("renders real personal analytics and attention rows", async () => {
    const screen = await render(<AnalyticsScreen />);

    await waitFor(() => expect(screen.getByText("Flower Room")).toBeTruthy());

    expect(screen.getByRole("header", { name: "Grow Analytics" })).toHaveProp(
      "aria-level",
      1
    );
    expect(screen.getByText("personal workspace · pro plan")).toBeTruthy();
    expect(screen.getByRole("header", { name: "Last 7 Days" })).toHaveProp(
      "aria-level",
      2
    );
    expect(screen.getByRole("header", { name: "Grow Activity" })).toHaveProp(
      "aria-level",
      2
    );
    expect(screen.getByRole("button", { name: "Refresh grow analytics" })).toBeTruthy();
    expect(screen.getByLabelText("Grow consistency: 50%")).toBeTruthy();
    expect(screen.getByText("Grow consistency")).toBeTruthy();
    expect(screen.getByText("Environment records")).toBeTruthy();
    expect(screen.getByText("Run comparisons")).toBeTruthy();
    expect(screen.getByText("Measured History")).toBeTruthy();
    expect(screen.getAllByText("50%").length).toBeGreaterThan(0);
    expect(screen.getAllByText("24").length).toBeGreaterThan(0);
    expect(screen.getByText("1 logs")).toBeTruthy();
    expect(screen.getByText("dew point guard")).toBeTruthy();
    expect(screen.getByText("Water plant")).toBeTruthy();
    expect(screen.getByText("No journal entry in the last 10 days.")).toBeTruthy();
  });

  it.each(["day", "night"])(
    "uses the active %s palette for analytics states and record cards",
    async (mode) => {
      mockThemeMode = mode;
      const palette = getThemePalette(mode, mode === "night" ? "dark" : "light");
      const styles = createAnalyticsStyles(palette);
      const overview = mockFetchPersonalAnalyticsOverview.getMockImplementation();
      let release;
      const pending = new Promise((resolve) => {
        release = resolve;
      });
      mockFetchPersonalAnalyticsOverview.mockReturnValueOnce(pending);
      const screen = await render(<AnalyticsScreen />);

      try {
        const indicators = screen.container.queryAll(
          (element) => element.type === "ActivityIndicator"
        );
        expect(indicators).toHaveLength(1);
        expect(indicators[0]).toHaveProp("color", palette.accent);
      } finally {
        await act(async () => {
          release(overview());
          await pending;
        });
      }
      await waitFor(() => expect(screen.getByText("Flower Room")).toBeTruthy());

      expect(
        StyleSheet.flatten(
          screen.container.queryAll((element) => element.type === "RCTScrollView")[0].props.contentContainerStyle
        ).backgroundColor
      ).toBe(palette.page);
      expect(
        StyleSheet.flatten(screen.getByText("Grow Analytics").props.style).color
      ).toBe(palette.text);
      expect(
        StyleSheet.flatten(screen.getByLabelText("Active grows: 2").props.style)
      ).toEqual(
        expect.objectContaining({
          backgroundColor: palette.surface,
          borderColor: palette.border
        })
      );
      expect(StyleSheet.flatten(styles.errorBox)).toEqual(
        expect.objectContaining({
          backgroundColor: palette.surfaceMuted,
          borderColor: palette.danger
        })
      );
      expect(StyleSheet.flatten(styles.warningBox)).toEqual(
        expect.objectContaining({
          backgroundColor: palette.surfaceMuted,
          borderColor: palette.warning
        })
      );
      expect(StyleSheet.flatten(styles.emptyNotice)).toEqual(
        expect.objectContaining({
          backgroundColor: palette.accentSoft,
          borderColor: palette.accent
        })
      );
    }
  );

  it("keeps record-backed analytics usable when the supplemental summary fails", async () => {
    mockFetchPersonalAnalyticsOverview.mockRejectedValueOnce(
      new Error("Summary temporarily unavailable")
    );
    const screen = await render(<AnalyticsScreen />);

    await waitFor(() => expect(screen.getByText("Flower Room")).toBeTruthy());
    expect(
      screen.getByText(/server summary is unavailable.*loaded records/i)
    ).toBeTruthy();
    expect(screen.getByLabelText("Active grows: 2")).toBeTruthy();

    await fireEvent.press(screen.getByRole("button", { name: "Refresh grow analytics" }));
    await waitFor(() =>
      expect(mockFetchPersonalAnalyticsOverview).toHaveBeenCalledTimes(2)
    );
  });
});
