import React from "react";
import { act, fireEvent, render, renderAsync, waitFor } from "@testing-library/react-native";

import LogDetailScreen from "@/app/home/personal/(tabs)/logs/[logId]";

const mockApiRequest = jest.fn();
const mockPush = jest.fn();
const mockWorkflowLinks = jest.fn();
let mockLogId = "log-1";
let mockAuth = { user: { id: "owner-1" }, token: "token-1", isAuthed: true, meStatus: "ready", isHydrating: false };

jest.mock("@/auth/AuthContext", () => ({ useOptionalAuth: () => mockAuth }));
jest.mock("@/auth/tokenStore", () => ({
  ...jest.requireActual("@/auth/tokenStore"), getToken: async () => mockAuth.token
}));
jest.mock("@/api/apiRequest", () => ({
  ...jest.requireActual("@/api/apiRequest"), apiRequest: (...args: any[]) => mockApiRequest(...args)
}));
jest.mock("expo-router", () => ({
  useLocalSearchParams: () => ({ logId: mockLogId }),
  useRouter: () => ({ push: mockPush, replace: jest.fn() })
}));
jest.mock("@react-navigation/native", () => {
  const React = require("react");
  return { useFocusEffect: (callback: () => (() => void)) => React.useEffect(callback, [callback]) };
});
jest.mock("@/components/ScreenBoundary", () => ({
  ScreenBoundary: ({ children }: { children: React.ReactNode }) => <>{children}</>
}));
jest.mock("@/components/feed/PersonalFeedPlacement", () => () => null);
jest.mock("@/components/personal/ContextualWorkflowLinks", () => (props: unknown) => {
  mockWorkflowLinks(props);
  return null;
});

const log = {
  id: "log-1", userId: "owner-1", growId: "grow-1", plantId: "plant-1",
  title: "Synthetic journal", date: "2026-12-01T12:00:00Z", type: "care", notes: "Checked leaves."
};
const grow = { _id: "grow-1", user: "owner-1", name: "Greenhouse tomatoes" };
const plant = { id: "plant-1", userId: "owner-1", growId: "grow-1", name: "Tomato A" };

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((complete) => { resolve = complete; });
  return { promise, resolve };
}

function setupReads(options: { log?: unknown; grows?: unknown; plants?: unknown; archived?: unknown } = {}) {
  mockApiRequest.mockImplementation(async (path, request) => {
    if (path === "/api/personal/logs/log-1") return { log: options.log ?? log };
    if (path === "/api/personal/grows") {
      return request.params?.archived === "true" ? (options.archived ?? { grows: [] }) : (options.grows ?? { grows: [grow] });
    }
    if (path === "/api/personal/plants") return options.plants ?? { plants: [plant] };
    throw new Error("Unexpected synthetic request");
  });
}

describe("Personal Journal friendly history labels", () => {
  beforeEach(() => {
    jest.resetAllMocks();
    mockLogId = "log-1";
    mockAuth = { user: { id: "owner-1" }, token: "token-1", isAuthed: true, meStatus: "ready", isHydrating: false };
    setupReads();
  });

  it("shows the exact owned grow and selected plant names while preserving link IDs", async () => {
    setupReads({ plants: { plants: [
      { ...plant, id: "plant-other", name: "Tomato B" }, plant
    ] } });
    const view = await renderAsync(<LogDetailScreen />);
    await view.findByText("Grow: Greenhouse tomatoes");
    expect(view.getByText("Plant: Tomato A")).toBeTruthy();
    expect(view.queryByText(/Tomato B|grow-1|plant-1/)).toBeNull();
    expect(mockWorkflowLinks).toHaveBeenCalledWith(expect.objectContaining({ growId: "grow-1", plantId: "plant-1", logId: "log-1" }));
    expect(mockApiRequest).toHaveBeenCalledWith("/api/personal/plants", expect.objectContaining({
      params: expect.objectContaining({ growId: "grow-1" }), headers: { Authorization: "Bearer token-1" }, auth: false, cache: "no-store"
    }));
    expect(mockApiRequest.mock.calls.every(([, request]) => request.headers.Authorization === "Bearer token-1")).toBe(true);
    await fireEvent.press(view.getByRole("button", { name: "Share in Forum / Q&A" }));
    expect(mockPush).toHaveBeenCalledWith(expect.stringContaining("growId=grow-1&plantId=plant-1"));
  });

  it("resolves an archived grow and keeps a whole-grow journal unlinked to any plant", async () => {
    setupReads({ log: { ...log, plantId: undefined }, grows: { grows: [] }, archived: { grows: [{ ...grow, name: undefined, title: "Archived tomatoes" }] } });
    const view = await render(<LogDetailScreen />);
    await view.findByText("Grow: Archived tomatoes");
    expect(view.getByText("Plant: Whole grow")).toBeTruthy();
    expect(mockApiRequest.mock.calls.some(([path]) => path === "/api/personal/plants")).toBe(false);
  });

  it.each([
    ["the wrong grow", { ...plant, growId: "other-grow", name: "Wrong grow name" }],
    ["the wrong owner", { ...plant, userId: "other-owner", name: "Wrong owner name" }],
    ["conflicting IDs", { ...plant, _id: "other-plant", name: "Ambiguous ID name" }]
  ] as const)("keeps a safe plant fallback for %s", async (_case, mismatch) => {
    setupReads({ plants: { plants: [mismatch] } });
    const view = await render(<LogDetailScreen />);
    await view.findByText("Grow: Greenhouse tomatoes");
    expect(view.getByText("Plant: Linked plant (name unavailable)")).toBeTruthy();
    expect(view.queryByText(/Wrong grow name|Wrong owner name|Ambiguous ID name|plant-1/)).toBeNull();
  });

  it("withholds both names when the exact grow is not owned by the session", async () => {
    const pending = deferred<unknown>();
    mockApiRequest.mockImplementation((path) => path === "/api/personal/logs/log-1" ? { log } : pending.promise);
    const view = await render(<LogDetailScreen />);
    await view.findByText("History Links");
    await act(async () => pending.resolve({ grows: [{ ...grow, user: "other-owner" }] }));
    expect(view.getByText("Grow: Linked grow (name unavailable)")).toBeTruthy();
    expect(view.getByText("Plant: Linked plant (name unavailable)")).toBeTruthy();
    expect(view.queryByText(/Greenhouse tomatoes|Tomato A|grow-1|plant-1/)).toBeNull();
    expect(mockApiRequest.mock.calls.some(([path]) => path === "/api/personal/plants")).toBe(false);
  });

  it("keeps the journal readable when the optional name service is unavailable", async () => {
    mockApiRequest.mockImplementation(async (path) => {
      if (path === "/api/personal/logs/log-1") return { log };
      throw new Error("Synthetic unavailable read");
    });
    const view = await render(<LogDetailScreen />);
    await view.findByText("History Links");
    expect(view.getByText("Synthetic journal")).toBeTruthy();
    expect(view.getByText("Grow: Linked grow (name unavailable)")).toBeTruthy();
    expect(view.getByText("Plant: Linked plant (name unavailable)")).toBeTruthy();
  });

  it.each(["route", "account", "session"] as const)("rejects a late plant name after the %s changes", async (change) => {
    const oldRead = deferred<unknown>();
    const nextLog = { ...log, id: "log-2", growId: "grow-2", plantId: "plant-2", title: "New journal" };
    mockApiRequest.mockImplementation(async (path, request) => {
      const changed = mockLogId === "log-2" || request.headers.Authorization === "Bearer token-2";
      if (path.startsWith("/api/personal/logs/")) {
        return { log: changed ? { ...nextLog, id: mockLogId, userId: mockAuth.user.id } : log };
      }
      if (path === "/api/personal/grows") return { grows: changed ? [{ id: "grow-2", userId: mockAuth.user.id, name: "New grow" }] : [grow] };
      if (path === "/api/personal/plants" && request.params.growId === "grow-1") return oldRead.promise;
      if (path === "/api/personal/plants") return { plants: [{ id: "plant-2", growId: "grow-2", userId: mockAuth.user.id, name: "New plant" }] };
      throw new Error("Unexpected synthetic request");
    });
    const view = await render(<LogDetailScreen />);
    await waitFor(() => expect(mockApiRequest).toHaveBeenCalledWith("/api/personal/plants", expect.objectContaining({ params: expect.objectContaining({ growId: "grow-1" }) })));
    if (change === "route") mockLogId = "log-2";
    if (change !== "route") mockAuth = { ...mockAuth, token: "token-2", user: { id: change === "account" ? "owner-2" : "owner-1" } };
    await view.rerender(<LogDetailScreen />);
    await view.findByText("Plant: New plant");
    expect(view.getByText("Grow: New grow")).toBeTruthy();
    await act(async () => oldRead.resolve({ plants: [plant] }));
    expect(view.getByText("Plant: New plant")).toBeTruthy();
    expect(view.queryByText(/Tomato A|Greenhouse tomatoes/)).toBeNull();
  });

  it("rejects an unowned Journal response before resolving its links", async () => {
    setupReads({ log: { ...log, userId: "other-owner" } });
    const view = await render(<LogDetailScreen />);
    await view.findByText("Journal entry not found.");
    expect(view.queryByText("Synthetic journal")).toBeNull();
    expect(mockApiRequest).toHaveBeenCalledTimes(1);
  });
});
