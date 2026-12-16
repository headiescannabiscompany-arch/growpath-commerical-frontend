import React from "react";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import Picker from "@/app/home/facility/sop-runs/compare";
import Result from "@/app/home/facility/sop-runs/compare-result";

const mockApi = jest.fn();
const mockPush = jest.fn();
const mockRouter = { push: mockPush };
let mockParams: Record<string, unknown> = {};
let mockFacility = "facility-1";
let mockUser = "qa";
let mockToken = "session";
let mockRole = "OWNER";
jest.mock("expo-router", () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams
}));
jest.mock("@/auth/AuthContext", () => ({
  useAuth: () => ({ user: { id: mockUser }, token: mockToken })
}));
jest.mock("@/state/useFacility", () => ({
  useFacility: () => ({ selectedId: mockFacility })
}));
jest.mock("@/entitlements", () => ({
  useEntitlements: () => ({ facilityRole: mockRole })
}));
jest.mock("@/api/apiRequest", () => ({
  apiRequest: (...args: any[]) => mockApi(...args)
}));
jest.mock("@/components/ScreenBoundary", () => ({
  ScreenBoundary: ({ children }: any) => children
}));
jest.mock("@/hooks/useApiErrorHandler", () => ({
  useApiErrorHandler: () => ({ toInlineError: (e: Error) => ({ message: e.message }) })
}));

const choices = {
  runs: [
    { id: "run-1", title: "Morning" },
    { id: "run-2", title: "Evening" }
  ]
};
const saved = (id: string, title = id) => ({
  run: { id, title, steps: [{ title: "Inspect", status: "done" }] }
});
function deferred() {
  let resolve!: (value: any) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<any>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}
const empty = "Complete at least two SOP runs before comparing recorded outcomes.";
const pickerRefresh = "Refresh SOP comparison choices";
const resultRefresh = "Refresh SOP comparison result";
const compare = "Compare selected SOP runs";
async function choose(screen: Awaited<ReturnType<typeof render>>) {
  await fireEvent.press(
    screen.getByRole("button", { name: "Select Morning as reference run" })
  );
  await fireEvent.press(
    screen.getByRole("button", { name: "Select Evening as comparison run" })
  );
}
beforeEach(() => {
  mockApi.mockReset();
  mockPush.mockReset();
  mockFacility = "facility-1";
  mockUser = "qa";
  mockToken = "session";
  mockRole = "OWNER";
  mockParams = { leftId: "run-1", rightId: "run-2" };
});

describe("SOP comparison chooser truthful read recovery", () => {
  it("withholds empty guidance while pending/failed and retries once", async () => {
    const initial = deferred();
    const retry = deferred();
    mockApi
      .mockReturnValueOnce(initial.promise)
      .mockReturnValueOnce(retry.promise);
    const screen = await render(<Picker />);
    expect(screen.queryByText(empty)).toBeNull();
    await act(async () => initial.reject(new Error("Offline")));
    await screen.findByText("Offline");
    expect(screen.queryByText(empty)).toBeNull();
    const refreshing = fireEvent.press(screen.getByRole("button", { name: pickerRefresh }));
    await screen.findByRole("button", { name: pickerRefresh, busy: true });
    await fireEvent.press(screen.getByRole("button", { name: pickerRefresh }));
    expect(mockApi).toHaveBeenCalledTimes(2);
    await act(async () => {
      retry.resolve({ runs: [] });
      await refreshing;
    });
    expect(screen.getByText(empty)).toBeTruthy();
  });
  it.each([
    null,
    {},
    { runs: null },
    { runs: [null] },
    { runs: [{ title: "No id" }] },
    { runs: [{ id: "../bad" }] }
  ])(
    "rejects malformed collection %j instead of inventing empty/identities",
    async (response) => {
      mockApi.mockResolvedValue(response);
      const screen = await render(<Picker />);
      await screen.findByText(
        "Saved runs are unavailable. Retry the read before comparing."
      );
      expect(screen.queryByText(empty)).toBeNull();
      expect(screen.getByRole("button", { name: compare })).toBeDisabled();
    }
  );
  it("keeps selections but disables stale comparison through refresh failure and recovers", async () => {
    const refreshFailure = deferred();
    mockApi
      .mockResolvedValueOnce(choices)
      .mockReturnValueOnce(refreshFailure.promise)
      .mockResolvedValueOnce(choices);
    const screen = await render(<Picker />);
    await screen.findByText("Morning");
    await choose(screen);
    expect(screen.getByRole("button", { name: compare })).toBeEnabled();
    const refreshing = fireEvent.press(screen.getByRole("button", { name: pickerRefresh }));
    await screen.findByRole("button", { name: pickerRefresh, busy: true });
    expect(screen.getByRole("button", { name: compare })).toBeDisabled();
    await act(async () => {
      refreshFailure.reject(new Error("Offline"));
      await refreshing;
    });
    await screen.findByText("Offline");
    expect(screen.getByText(/Previously loaded runs/)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: compare }));
    expect(mockPush).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole("button", { name: pickerRefresh }));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: compare })).toBeEnabled()
    );
    await fireEvent.press(screen.getByRole("button", { name: compare }));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: "/home/facility/sop-runs/compare-result",
      params: { leftId: "run-1", rightId: "run-2" }
    });
  });
  it("deduplicates saved identities and prevents using a removed selection", async () => {
    mockApi
      .mockResolvedValueOnce({ runs: [...choices.runs, choices.runs[0]] })
      .mockResolvedValueOnce({ runs: [choices.runs[0]] });
    const screen = await render(<Picker />);
    await screen.findByText("Morning");
    expect(
      screen.getAllByRole("button", { name: "Select Morning as reference run" })
    ).toHaveLength(1);
    await choose(screen);
    await fireEvent.press(screen.getByRole("button", { name: pickerRefresh }));
    await waitFor(() => expect(screen.queryByText("Evening")).toBeNull());
    expect(screen.getByRole("button", { name: compare })).toBeDisabled();
  });
  it("does not read or spin without a Facility", async () => {
    mockFacility = "";
    const screen = await render(<Picker />);
    expect(screen.getByText("Select a facility first.")).toBeTruthy();
    expect(screen.queryByText("Loading saved runs…")).toBeNull();
    expect(mockApi).not.toHaveBeenCalled();
  });
  it.each(["user", "token", "facility", "role"])(
    "discards selections and late reads across %s boundary",
    async (boundary) => {
      const old = deferred();
      const next = deferred();
      mockApi
        .mockResolvedValueOnce(choices)
        .mockReturnValueOnce(old.promise)
        .mockReturnValueOnce(next.promise);
      const screen = await render(<Picker />);
      await screen.findByText("Morning");
      await choose(screen);
      const refreshing = fireEvent.press(screen.getByRole("button", { name: pickerRefresh }));
      await screen.findByRole("button", { name: pickerRefresh, busy: true });
      if (boundary === "user") mockUser = "other";
      if (boundary === "token") mockToken = "new-session";
      if (boundary === "facility") mockFacility = "facility-2";
      if (boundary === "role") mockRole = "VIEWER";
      await screen.rerender(<Picker />);
      await act(async () => {
        old.resolve(choices);
        await refreshing;
      });
      expect(screen.queryByText("Morning")).toBeNull();
      await act(async () => next.resolve(choices));
      expect(screen.getByRole("button", { name: compare })).toBeDisabled();
      expect(screen.getAllByText("Choose below")).toHaveLength(2);
    }
  );
});

describe("SOP comparison result atomic verified reads", () => {
  it.each([
    {},
    { leftId: "run-1", rightId: "run-1" },
    { leftId: ["run-1"], rightId: "run-2" },
    { leftId: "../bad", rightId: "run-2" }
  ])("rejects invalid pair %j without requests", async (params) => {
    mockParams = params;
    const screen = await render(<Result />);
    await screen.findByText("Select two saved runs before comparing them.");
    expect(mockApi).not.toHaveBeenCalled();
    expect(screen.queryByText("Outcome summary")).toBeNull();
  });
  it.each([
    null,
    { run: null },
    { run: { id: "other", steps: [] } },
    { run: { id: "run-1" } },
    { run: { id: "run-1", steps: [null] } }
  ])("rejects unreadable/mismatched evidence %j", async (response) => {
    mockApi.mockResolvedValueOnce(response).mockResolvedValueOnce(saved("run-2"));
    const screen = await render(<Result />);
    await screen.findByText(
      "Saved run evidence is unavailable. Retry both runs before comparing."
    );
    expect(screen.queryByText("Outcome summary")).toBeNull();
    expect(screen.getByRole("button", { name: resultRefresh })).toBeEnabled();
  });
  it("withholds half reads and single-flights the two-read Retry", async () => {
    const left = deferred();
    const right = deferred();
    mockApi
      .mockResolvedValueOnce(saved("run-1"))
      .mockRejectedValueOnce(new Error("Offline"))
      .mockReturnValueOnce(left.promise)
      .mockReturnValueOnce(right.promise);
    const screen = await render(<Result />);
    await screen.findByText("Offline");
    expect(screen.queryByText("Outcome summary")).toBeNull();
    const refreshing = fireEvent.press(screen.getByRole("button", { name: resultRefresh }));
    await screen.findByRole("button", { name: resultRefresh, busy: true });
    await fireEvent.press(screen.getByRole("button", { name: resultRefresh }));
    expect(mockApi).toHaveBeenCalledTimes(4);
    await act(async () => left.resolve(saved("run-1")));
    expect(screen.queryByText("Outcome summary")).toBeNull();
    await act(async () => {
      right.resolve(saved("run-2"));
      await refreshing;
    });
    expect(screen.getByText("Outcome summary")).toBeTruthy();
    expect(mockApi.mock.calls.every((call) => call.length === 1)).toBe(true);
  });
  it("withholds a previous pair while refreshing and after failure, then recovers both", async () => {
    const refreshFailure = deferred();
    mockApi
      .mockResolvedValueOnce(saved("run-1"))
      .mockResolvedValueOnce(saved("run-2"))
      .mockReturnValueOnce(refreshFailure.promise)
      .mockResolvedValueOnce(saved("run-2"))
      .mockResolvedValueOnce(saved("run-1"))
      .mockResolvedValueOnce(saved("run-2"));
    const screen = await render(<Result />);
    await screen.findByText("Outcome summary");
    const refreshing = fireEvent.press(screen.getByRole("button", { name: resultRefresh }));
    await screen.findByRole("button", { name: resultRefresh, busy: true });
    expect(screen.queryByText("Outcome summary")).toBeNull();
    await act(async () => {
      refreshFailure.reject(new Error("Offline"));
      await refreshing;
    });
    await screen.findByText("Offline");
    expect(screen.getByText(/Previously loaded comparison is withheld/)).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: resultRefresh }));
    await screen.findByText("Outcome summary");
  });
  it.each(["user", "token", "facility", "role", "route"])(
    "ignores late pair after %s change",
    async (boundary) => {
      const old = deferred();
      const next = deferred();
      mockApi
        .mockReturnValueOnce(old.promise)
        .mockReturnValueOnce(old.promise)
        .mockReturnValueOnce(next.promise)
        .mockResolvedValueOnce(saved("run-2"));
      const screen = await render(<Result />);
      if (boundary === "user") mockUser = "other";
      if (boundary === "token") mockToken = "new-session";
      if (boundary === "facility") mockFacility = "facility-2";
      if (boundary === "role") mockRole = "VIEWER";
      if (boundary === "route") mockParams.leftId = "run-3";
      await screen.rerender(<Result />);
      await act(async () => old.resolve(saved("run-1", "Old pair")));
      expect(screen.queryByText("Old pair")).toBeNull();
      await act(async () =>
        next.resolve(saved(String(mockParams.leftId), "Current pair"))
      );
      expect(screen.getByText("Current pair")).toBeTruthy();
      expect(screen.getByText("Outcome summary")).toBeTruthy();
    }
  );
});
