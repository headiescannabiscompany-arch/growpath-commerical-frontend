import React from "react";
import { Platform } from "react-native";
import { act, fireEvent, render } from "@testing-library/react-native";
import GrowPlantsScreen from "@/app/home/personal/(tabs)/grows/[growId]/plants";
import { apiRequest } from "@/api/apiRequest";
import { type PersonalPlant } from "@/api/plants";
import {
  canMove, postTentMove, validTentMove, validTentName, verifiedTents,
  type Organization, type PlacedPlant, type TentMove
} from "@/api/personalTentMoves";

const mockGrow = "a".repeat(24);
let mockUser = "owner";
const mockListWorkspacePlants = jest.fn();
let mockSequence = 0;
jest.mock("@/api/apiRequest", () => ({ ...jest.requireActual("@/api/apiRequest"), apiRequest: jest.fn() }));
jest.mock("@/auth/AuthContext", () => ({
  ...jest.requireActual("@/auth/AuthContext"), useAuth: () => ({ user: { id: mockUser } })
}));
jest.mock("@/features/personal/logs/journalSaveReceipt", () => ({
  journalSaveKey: () => "12345678-1234-4123-8123-" + String(++mockSequence).padStart(12, "0")
}));
jest.mock("@/entitlements", () => ({
  CAPABILITY_KEYS: { PLANTS_PERSONAL_WRITE: "PLANTS_PERSONAL_WRITE" },
  useEntitlements: () => ({ can: () => false, limits: { maxPlants: 1 } })
}));
jest.mock("@/features/grows/workspaceData", () => ({
  listWorkspacePlants: (...args: unknown[]) => mockListWorkspacePlants(...args),
  createWorkspacePlant: jest.fn(),
  growWorkspaceBasePath: (workspace: string) => "/home/" + workspace
}));
jest.mock("expo-router", () => ({
  useLocalSearchParams: () => ({ growId: mockGrow }),
  useRouter: () => ({ back: jest.fn(), canGoBack: () => false, replace: jest.fn() }),
  Link: ({ children }: { children: React.ReactNode }) => children
}));
jest.mock("@react-navigation/native", () => ({
  useFocusEffect: (callback: () => (() => void) | undefined) =>
    require("react").useEffect(callback, [callback])
}));
jest.mock("@/components/feed/PersonalFeedPlacement", () => () => null);
jest.mock("@/components/personal/GrowWorkspaceNav", () => () => null);

const request = jest.mocked(apiRequest);
const values = new Map<string, string>();
const web = Object.getOwnPropertyDescriptor(Platform, "OS")!;
const storage = Object.getOwnPropertyDescriptor(window, "sessionStorage");
const recordedAt = "2026-12-29T00:00:00.000Z";
const oldId = "12345678-1234-4123-8123-000000000099";
const orgPath = "/api/personal/plants/organization";
const movePath = "/api/personal/plants/move";
const plant = (name: string, key: string): PlacedPlant => ({
  id: key.repeat(24), growId: mockGrow, name, isActive: true, lifecycleStatus: "active",
  tentName: "", tentVersion: 0, tentMoves: []
});
let rows: PlacedPlant[], org: Organization, sent: TentMove[];
let response: "ok" | "offline" | "lost" | "partial";
let blocked = false;
beforeEach(() => {
  jest.resetAllMocks(); mockSequence = 0; mockUser = "owner";
  values.clear(); blocked = false;
  Object.defineProperty(Platform, "OS", { configurable: true, value: "web" });
  Object.defineProperty(window, "sessionStorage", { configurable: true, value: {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { if (blocked) throw new Error("Unavailable"); values.set(key, value); },
    removeItem: (key: string) => values.delete(key)
  } });
  rows = [plant("Rose", "c"), plant("Mint", "b")];
  sent = []; response = "ok";
  org = { growId: mockGrow, batches: [], spaces: [{ id: oldId, name: "North", spaceType: "room" }] };
  mockListWorkspacePlants.mockImplementation(async () => rows);
  request.mockImplementation(async (path, options) => {
    const input = options?.body;
    if (path === orgPath) {
      if (input?.kind === "space") org = { ...org, spaces: [...org.spaces,
        { id: input.operationId, name: input.name, spaceType: input.spaceType }] };
      if (input?.kind === "batch") org = { ...org, batches: [...org.batches,
        { id: input.operationId, name: input.name, plantIds: [...input.plantIds].sort() }] };
      if (input && response === "lost") throw new Error("Lost creation reply");
      return { success: true, organization: org };
    }
    if (path === "/api/personal/plants") return { success: true, plants: rows };
    if (path !== movePath) throw new Error("Unknown path");
    sent.push(input);
    if (response === "offline") throw new Error("Offline");
    const plantIds = input.plants.map((p: { plantId: string }) => p.plantId).sort();
    rows = rows.map((row, i) => !plantIds.includes(row.id) || (response === "partial" && i > 0) ? row : ({
      ...row, tentName: input.destination, tentVersion: row.tentVersion + 1, tentMoves: [...row.tentMoves,
        { operationId: input.operationId, from: row.tentName, to: input.destination, recordedAt }]
    }));
    if (response === "lost") throw new Error("Lost reply");
    return { success: true, move: { growId: mockGrow, operationId: input.operationId,
      destination: input.destination, plantIds, recordedAt } };
  });
});
afterEach(() => {
  Object.defineProperty(Platform, "OS", web);
  if (storage) Object.defineProperty(window, "sessionStorage", storage);
  else Reflect.deleteProperty(window, "sessionStorage");
});
type Screen = ReturnType<typeof render>;
async function press(view: Screen, name: string) {
  const button = await view.findByLabelText(name);
  await fireEvent.press(button);
}
async function open() {
  const view = render(<GrowPlantsScreen />);
  await press(view, "Spaces and batches");
  await view.findByText("Spaces");
  return view;
}
async function review(view: Screen, both = false) {
  await press(view, "Move plants");
  await press(view, "Rose · #1 · Unassigned");
  if (both) await press(view, "Mint · #2 · Unassigned");
  await press(view, "North");
  await press(view, "Review move");
  expect(sent).toHaveLength(0);
}
it("adds an empty flowerbed and saves a named batch separately from individual moves", async () => {
  const view = await open();
  await press(view, "Add space");
  await press(view, "Flowerbed");
  await fireEvent.changeText(view.getByLabelText("Space name"), "  north ");
  expect(view.getByLabelText("Save space")).toBeDisabled();
  await fireEvent.changeText(view.getByLabelText("Space name"), "  Patio ");
  await press(view, "Save space");
  expect(await view.findByText("Patio · 0")).toBeTruthy();
  expect(org.spaces[1]).toMatchObject({ name: "Patio", spaceType: "flowerbed" });
  await press(view, "New batch");
  await fireEvent.changeText(view.getByLabelText("Batch name"), " Spring ");
  await press(view, "Rose · #1 · Unassigned");
  await press(view, "Mint · #2 · Unassigned");
  await press(view, "Save batch");
  await view.findByText("Spring · 2");
  await review(view);
  await press(view, "Confirm move");
  await view.findByText("Space · North");
  expect(sent[0].plants).toEqual([{ plantId: rows[0].id, expectedVersion: 0 }]);
  await press(view, "Move batch · Spring");
  await press(view, "North");
  expect(view.getByText(/Skipped.*Rose.*already there/)).toBeTruthy();
  await press(view, "Review move");
  await press(view, "Confirm move");
  await view.findByText("North · 2");
  expect(sent[1].plants).toEqual([{ plantId: rows[1].id, expectedVersion: 0 }]);
  expect(org.batches[0].plantIds).toEqual(rows.map(p => p.id).sort());
  expect(values.size).toBe(0);
});
it("moves a reviewed selection with sorted receipt IDs and keeps each history on reload", async () => {
  const view = await open();
  await review(view, true);
  await press(view, "Back to selection");
  expect(sent).toHaveLength(0);
  await press(view, "Review move");
  await press(view, "Confirm move");
  await view.findByText("North · 2");
  expect(sent).toHaveLength(1);
  expect(sent[0].plants).toHaveLength(2);
  expect(request).toHaveBeenCalledWith(movePath, expect.objectContaining({
    method: "POST", retries: 0, expectedStatus: 200, body: sent[0]
  }));
  view.unmount();
  const next = await open();
  await press(next, "View move history for Rose");
  expect(next.getByText("Unassigned → North")).toBeTruthy();
  expect(next.getAllByText("Space · North")).toHaveLength(2);
});
it("recovers a committed move after a lost reply without a second write", async () => {
  const view = await open();
  await review(view);
  response = "lost";
  await press(view, "Confirm move");
  await view.findByText("Space · North");
  expect(sent).toHaveLength(1);
  expect(values.size).toBe(0);
});
it("keeps the same operation after reload and isolates another account and Commercial", async () => {
  const view = await open();
  await review(view);
  response = "offline";
  await press(view, "Confirm move");
  await view.findByText("Retry same request");
  expect(values.size).toBe(1);
  mockUser = "other"; view.rerender(<GrowPlantsScreen />);
  await view.findByText("Spaces and batches");
  expect(view.queryByText("Check saved request")).toBeNull();
  mockUser = "owner"; view.rerender(<GrowPlantsScreen workspace="commercial" />);
  await view.findByText("Rose");
  expect(view.queryByText("Spaces and batches")).toBeNull();
  expect(view.queryByText("Check saved request")).toBeNull();
  view.unmount();
  const reloaded = render(<GrowPlantsScreen />);
  expect(await reloaded.findByText("Check saved request")).toBeTruthy();
  expect(reloaded.queryByText("Retry same request")).toBeNull();
  response = "ok";
  await press(reloaded, "Check saved request");
  await press(reloaded, "Retry same request");
  await reloaded.findByText("North · 1");
  expect(sent).toHaveLength(2);
  expect(sent[1]).toEqual(sent[0]);
  expect(values.size).toBe(0);
});
it("holds a partial batch and never offers to resend its successful member", async () => {
  const view = await open();
  await review(view, true);
  response = "partial";
  await press(view, "Confirm move");
  await view.findByText(/full result could not be verified/);
  expect(view.queryByText("Retry same request")).toBeNull();
  expect(values.size).toBe(1);
  expect(sent).toHaveLength(1);
});
it("withholds old API and mixed grow controls", async () => {
  const old: PersonalPlant = { id: rows[0].id, growId: mockGrow, name: "Old" };
  mockListWorkspacePlants.mockResolvedValueOnce([old]);
  const view = render(<GrowPlantsScreen />);
  await view.findByText("Old");
  expect(view.queryByText("Spaces and batches")).toBeNull();
  view.unmount();
  rows[0].growId = "other";
  const mixed = render(<GrowPlantsScreen />);
  await mixed.findByText("Rose");
  expect(mixed.queryByText("Spaces and batches")).toBeNull();
  expect(request).not.toHaveBeenCalled();
});
it("shows skipped inactive members and blocks already placed individual selections", async () => {
  rows[1] = { ...rows[1], lifecycleStatus: "harvested", isActive: false };
  rows[0] = { ...rows[0], tentName: "North", tentVersion: 1,
    tentMoves: [{ operationId: oldId, from: "", to: "North", recordedAt }] };
  org.batches.push({ id: "batch", name: "Spring", plantIds: rows.map(row => row.id) });
  const view = await open();
  await press(view, "Move batch · Spring");
  await press(view, "North");
  expect(view.getByText(/Skipped.*inactive or unavailable/)).toBeTruthy();
  expect(view.getByLabelText("Review move")).toBeDisabled();
  await press(view, "Cancel");
  await press(view, "Move plants");
  await press(view, "Rose · #1 · North");
  await press(view, "North");
  expect(view.getByLabelText("Review move")).toBeDisabled();
  expect(sent).toHaveLength(0);
});
it("recovers an ambiguous space creation with one operation and refuses invisible names", async () => {
  const view = await open();
  await press(view, "Add space");
  await fireEvent.changeText(view.getByLabelText("Space name"), "\u200b");
  expect(view.getByLabelText("Save space")).toBeDisabled();
  await fireEvent.changeText(view.getByLabelText("Space name"), "Garden");
  response = "lost";
  await press(view, "Save space");
  await view.findByText("Garden · 0");
  expect(request.mock.calls.filter(([path,opts]) => path === orgPath && opts?.method === "POST")).toHaveLength(1);
  expect(values.size).toBe(0);
});
it("does not send when retry storage is unavailable", async () => {
  const view = await open();
  await review(view);
  blocked = true;
  await press(view, "Confirm move");
  await view.findByText(/Nothing was sent/);
  expect(sent).toHaveLength(0);
});
it("rejects duplicate and oversized selections, invalid names and mismatched receipts", async () => {
  const first = { plantId: rows[0].id, expectedVersion: 0 };
  const input = { operationId: oldId, growId: mockGrow, destination: "North", plants: [first] };
  expect(validTentName("A".repeat(81))).toBe(false);
  expect(validTentMove({ ...input, plants: Array(101).fill(first) }, mockGrow)).toBe(false);
  expect(canMove(rows, { destination: "North", plants: [first, first] })).toBe(false);
  expect(verifiedTents([rows[0], rows[0]], mockGrow)).toBe(false);
  request.mockResolvedValueOnce({ success: true, move: { ...input, plantIds: [rows[1].id], recordedAt } });
  await expect(postTentMove(input, new AbortController().signal)).rejects.toThrow("receipt unavailable");
});
it("drops a delayed organization response after switching accounts", async () => {
  let resolve!: (value: unknown) => void;
  request.mockImplementationOnce(() => new Promise(ok => { resolve = ok; }));
  const view = render(<GrowPlantsScreen />);
  await press(view, "Spaces and batches");
  mockUser = "other";
  view.rerender(<GrowPlantsScreen />);
  await view.findByText("Spaces and batches");
  await act(async () => { resolve({ success: true, organization: org }); });
  expect(view.queryByText("North · 0")).toBeNull();
  expect(sent).toHaveLength(0);
});
