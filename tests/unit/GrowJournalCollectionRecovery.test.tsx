import React from "react";
import { act, fireEvent, render } from "@testing-library/react-native";

import GrowJournalScreen from "@/app/home/personal/(tabs)/grows/[growId]/journal";

const mockLogs = jest.fn();
const mockRuns = jest.fn();
const mockTasks = jest.fn();
let mockFocused = true;

jest.mock("@/auth/AuthContext", () => ({
  useAuth: () => ({ user: { id: "account-1" } })
}));

jest.mock("expo-router", () => ({
  useLocalSearchParams: () => ({ growId: "grow-1" }),
  Link: ({ children }: { children: React.ReactElement }) => children
}));

jest.mock("expo-router/react-navigation", () => {
  const React = jest.requireActual<typeof import("react")>("react");
  return {
    useFocusEffect(effect: () => void | (() => void)) {
      const focused = mockFocused;
      React.useEffect(() => (focused ? effect() : undefined), [effect, focused]);
    }
  };
});

jest.mock("@/features/grows/workspaceData", () => ({
  listWorkspaceLogs: (...args: unknown[]) => mockLogs(...args),
  listWorkspaceTasks: (...args: unknown[]) => mockTasks(...args)
}));
jest.mock("@/api/toolRuns", () => ({
  listToolRuns: (...args: unknown[]) => mockRuns(...args)
}));
jest.mock("@/components/feed/PersonalFeedPlacement", () => () => null);
jest.mock("@/components/personal/GrowWorkspaceNav", () => () => null);

const incomplete = "Some journal activity couldn't be loaded.";
const retry = { name: "Retry journal" };

type JournalRow = { id: string; growId: string; title: string };

function pendingLogs() {
  let resolve!: (rows: JournalRow[]) => void;
  const promise = new Promise<JournalRow[]>((finish) => {
    resolve = finish;
  });
  return { promise, resolve };
}

describe("Grow journal collection recovery", () => {
  beforeEach(() => {
    mockFocused = true;
    mockLogs.mockReset().mockRejectedValueOnce(new Error("Journal read failed"));
    mockRuns.mockReset();
    mockRuns.mockResolvedValue([
      { id: "run-1", growId: "grow-1", toolType: "VPD", summary: "Recorded humidity" }
    ]);
    mockTasks.mockReset();
    const task = { id: "task-1", growId: "grow-1", title: "Check basil" };
    mockTasks.mockResolvedValue([task]);
  });

  it.each(["personal", "commercial"] as const)(
    "retries all three reads for the same %s grow and keeps the journal filter",
    async (workspace) => {
      const next = pendingLogs();
      mockLogs.mockReturnValueOnce(next.promise);
      const screen = await render(<GrowJournalScreen workspace={workspace} />);

      expect(await screen.findByText(incomplete)).toBeTruthy();
      expect(screen.getByText("Recorded humidity")).toBeTruthy();
      expect(screen.getByText("Check basil")).toBeTruthy();
      expect(screen.queryByText("No journal activity yet.")).toBeNull();

      await fireEvent.press(screen.getByRole("button", { name: "log" }));
      expect(screen.queryByText("Check basil")).toBeNull();
      expect(screen.queryByText("No activity matches this filter.")).toBeNull();
      expect(screen.getByText(incomplete)).toBeTruthy();

      await fireEvent.press(screen.getByRole("button", retry));
      expect(screen.queryByRole("button", retry)).toBeNull();
      expect(screen.queryByText("No journal activity yet.")).toBeNull();
      expect(screen.queryByText("No activity matches this filter.")).toBeNull();
      const scope = [workspace, "grow-1", { verifyRecords: true }];
      expect(mockLogs.mock.calls).toEqual([scope, scope]);
      expect(mockTasks.mock.calls).toEqual([scope, scope]);
      const runScope = [{ growId: "grow-1", workspaceType: workspace }];
      expect(mockRuns.mock.calls).toEqual([runScope, runScope]);

      await act(async () => {
        next.resolve([{ id: "entry-1", growId: "grow-1", title: "New leaves" }]);
      });
      expect(await screen.findByText("New leaves")).toBeTruthy();
      expect(screen.queryByText(incomplete)).toBeNull();
      expect(screen.queryByRole("button", retry)).toBeNull();
      expect(screen.queryByText("Recorded humidity")).toBeNull();
      expect(screen.queryByText("Check basil")).toBeNull();

      await fireEvent.press(screen.getByRole("button", { name: "all" }));
      expect(screen.getByText("Recorded humidity")).toBeTruthy();
      expect(screen.getByText("Check basil")).toBeTruthy();
      expect(mockLogs).toHaveBeenCalledTimes(2);
    }
  );

  it("ignores a late retry after refocusing the same grow", async () => {
    const late = pendingLogs();
    const current = { id: "fresh", growId: "grow-1", title: "Current entry" };
    mockLogs.mockReturnValueOnce(late.promise).mockResolvedValueOnce([current]);
    const screen = await render(<GrowJournalScreen />);
    await fireEvent.press(await screen.findByRole("button", retry));
    expect(mockLogs).toHaveBeenCalledTimes(2);

    // No grow, filter or attempt changes here. Only focus cleanup retires the retry.
    mockFocused = false;
    await screen.rerender(<GrowJournalScreen />);
    expect(mockLogs).toHaveBeenCalledTimes(2);
    mockFocused = true;
    await screen.rerender(<GrowJournalScreen />);
    expect(await screen.findByText("Current entry")).toBeTruthy();

    await act(async () => {
      late.resolve([{ id: "stale", growId: "grow-1", title: "Previous entry" }]);
    });
    expect(screen.queryByText("Previous entry")).toBeNull();
    expect(screen.getByText("Current entry")).toBeTruthy();
    expect(screen.queryByText(incomplete)).toBeNull();
    expect(screen.queryByRole("button", retry)).toBeNull();
    expect(mockLogs).toHaveBeenCalledTimes(3);
    expect(mockRuns).toHaveBeenCalledTimes(3);
    expect(mockTasks).toHaveBeenCalledTimes(3);
  });
});
