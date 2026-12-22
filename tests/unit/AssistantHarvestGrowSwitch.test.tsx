import React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import AiScreen from "@/app/home/personal/(tabs)/ai";

const mockRequest = jest.fn();
const mockLogs = jest.fn(async (_options?: any): Promise<any[]> => []);
const mockEmpty = async () => [];
const mockRows = (growId: string) => Array.from({ length: 32 }, (_, i) => ({
  id: growId + "-" + (i + 1),
  name: i === 30 ? "Roma A" : "Plant " + (i + 1),
  growId, isActive: true, lifecycleStatus: "active",
  lifecycleEvents: [{
    kind: "manicure", occurredAt: "2026-12-17T12:00:00Z",
    weight: { value: i === 30 ? (growId === "grow-a" ? 267 : 423) : 900, unit: "g" },
    notes: "PRIVATE_note", operationId: "PRIVATE_key", reason: "PRIVATE_reason"
  }]
}));

jest.mock("@/api/apiRequest", () => ({
  apiRequest: (...args: any[]) => mockRequest(...args)
}));
jest.mock("@/api/plants", () => ({
  listPersonalPlants: async (opts: any) => [
    ...mockRows(opts?.growId || "grow-a"),
    ...mockRows(opts?.growId === "grow-b" ? "grow-a" : "grow-b")
  ]
}));
jest.mock("expo-router", () => ({
  useLocalSearchParams: () => ({ growId: "grow-a" }),
  useRouter: () => ({ push: jest.fn() })
}));
jest.mock("@/auth/AuthContext", () => ({
  useOptionalAuth: () => ({ user: { id: "fixture-viewer" }, token: "fixture-token" })
}));
jest.mock("@/api/grows", () => ({
  listPersonalGrows: async () => [
    { id: "grow-a", name: "East grow" }, { id: "grow-b", name: "West grow" }
  ]
}));
jest.mock("@/api/logs", () => ({ listPersonalLogs: (options?: any) => mockLogs(options) }));
jest.mock("@/api/tasks", () => ({ listPersonalTasks: () => mockEmpty() }));
jest.mock("@/api/toolRuns", () => ({ listToolRuns: () => mockEmpty() }));
jest.mock("@/api/diagnose", () => ({ getDiagnosisHistory: () => mockEmpty() }));
jest.mock("@/api/nutrientRecipes", () => ({ listNutrientRecipes: () => mockEmpty() }));
jest.mock("@/api/telemetry", () => ({ listTelemetrySources: () => mockEmpty(), getTelemetryPoints: () => mockEmpty() }));
jest.mock("@/api/evidence", () => ({
  providerEvidencePayload: () => ({ videos: [], evidenceAssetIds: [], imageEvidenceAssetIds: [] })
}));
jest.mock("@/components/media/MediaEvidencePicker", () => () => null);
jest.mock("@/components/feed/PersonalFeedPlacement", () => () => null);
jest.mock("@/components/nav/BackButton", () => () => null);
jest.mock("@/features/personal/tools/AssistantTaskRecovery", () => ({
  AssistantTaskRecovery: () => null,
  useAssistantTaskSave: () => ({ confirm: jest.fn() })
}));
jest.mock("@/features/personal/tools/AssistantWriteReview", () => () => null);

it("keeps the 31st plant separate across same-name grows on two deliberate sends", async () => {
  mockRequest.mockImplementation(async (path: string) => {
    if (path !== "/api/ai/assistant/personal") throw Error("unexpected endpoint");
    return { success: true, reply: "Synthetic answer", conversationId: "thread-east" };
  });
  const screen = await render(<AiScreen />);
  await screen.findByText("West grow");
  async function sendAndCheck(growId: string, weight: number, step: number) {
    const question = "What was the recorded partial harvest weight for Roma A? Is it active?";
    await fireEvent.changeText(screen.getByPlaceholderText("Type here..."), question);
    await waitFor(() => expect(screen.getByLabelText("Send")).toBeEnabled());
    await fireEvent.press(screen.getByText("Send"));
    await waitFor(() => expect(mockRequest).toHaveBeenCalledTimes(step));
    const [path, request] = mockRequest.mock.calls[step - 1];
    expect(path).toBe("/api/ai/assistant/personal");
    const payload = JSON.parse(JSON.stringify(request.body));
    expect(payload.message).toBe(question);
    expect(payload.growId).toBe(growId);
    expect(payload.context.selectedGrowId).toBe(growId);
    expect(payload.context.plants).toHaveLength(30);
    expect(payload.context.plants.every((row: any) => row.growId === growId)).toBe(true);
    expect(payload.context.plants.filter((p: any) => p.name === "Roma A")).toEqual([
      expect.objectContaining({
        id: growId + "-31", isActive: true, lifecycleStatus: "active", lifecycleEventCount: 1,
        lifecycleEvents: [{ kind: "manicure", occurredAt: "2026-12-17T12:00:00Z", weight: { value: weight, unit: "g" } }]
      })
    ]);
    expect(JSON.stringify(payload)).not.toContain("PRIVATE_");
    expect(payload.conversationId).toBeFalsy();
  }
  await sendAndCheck("grow-a", 267, 1);
  await fireEvent.press(screen.getByText("West grow"));
  const switchGrow = await screen.findByRole("button", { name: "Switch grow" });
  expect(mockRequest).toHaveBeenCalledTimes(1);
  await fireEvent.press(switchGrow);
  await sendAndCheck("grow-b", 423, 2);
});

const journalQuestion = "What is my latest journal entry?";
const journalRow = (id: string, growId: string | null, date: string) => ({
  id, growId, title: id, notes: id + "_NOTE", date, photoMetadata: [{ id: id + "_PHOTO" }]
});

async function openJournalAssistant(outage = false) {
  mockRequest.mockReset();
  mockLogs.mockClear();
  mockLogs.mockResolvedValue([
    journalRow("WEST", "grow-b", "2026-12-22"),
    ...Array.from({ length: 20 }, (_, i) => journalRow("UNLINKED_" + i, null, "2026-12-21")),
    journalRow("EAST", "grow-a", "2026-12-20"),
    ...Array.from({ length: 22 }, (_, i) => journalRow("OLD_" + i, "grow-a", "2026-12-19"))
  ]);
  if (outage) mockRequest.mockRejectedValue(new Error("Synthetic outage"));
  else mockRequest.mockResolvedValue({ success: true, reply: "Synthetic reply", conversationId: "thread-east" });
  const view = await render(<AiScreen />);
  await view.findByText("West grow");
  async function send(step: number) {
    await fireEvent.changeText(view.getByPlaceholderText("Type here..."), journalQuestion);
    await waitFor(() => expect(view.getByLabelText("Send")).toBeEnabled());
    await fireEvent.press(view.getByText("Send"));
    await waitFor(() => expect(mockRequest).toHaveBeenCalledTimes(step));
    return mockRequest.mock.calls[step - 1][1].body;
  }
  return { view, send };
}

it("scopes Journal entries before the context limit and photo extraction", async () => {
  const { send } = await openJournalAssistant();
  const { context } = await send(1);
  expect(context.logs[0]?.id).toBe("EAST");
  expect(context.logs).toHaveLength(20);
  expect(context.logs.every((row: any) => row.growId === "grow-a")).toBe(true);
  expect(context.photosMetadata[0]?.id).toBe("EAST_PHOTO");
  expect(context.photosMetadata).toHaveLength(20);
  expect(JSON.stringify(context)).not.toMatch(/WEST_|UNLINKED_/);
  expect(mockLogs).toHaveBeenCalledWith(expect.objectContaining({ growId: "grow-a" }));
});

it("keeps a newer unrelated Journal entry out of the fallback reply", async () => {
  const { view, send } = await openJournalAssistant(true);
  await send(1);
  await view.findByText(/API fallback:/);
  expect(view.queryByText(/WEST_NOTE|UNLINKED_/)).toBeNull();
  expect(view.getByText(/EAST_NOTE/)).toBeTruthy();
  expect(view.getByPlaceholderText("Type here...").props.value).toBe(journalQuestion);
  expect(mockRequest).toHaveBeenCalledTimes(1);
});

it("replaces Journal rows and photos after accepting a grow switch", async () => {
  const { view, send } = await openJournalAssistant();
  await send(1);
  await fireEvent.press(view.getByText("West grow"));
  await fireEvent.press(await view.findByRole("button", { name: "Switch grow" }));
  const body = await send(2);
  expect(body.growId).toBe("grow-b");
  expect(body.conversationId).toBeFalsy();
  expect(body.context.logs.map((row: any) => row.id)).toEqual(["WEST"]);
  expect(body.context.photosMetadata).toEqual([{ id: "WEST_PHOTO" }]);
  expect(mockLogs).toHaveBeenLastCalledWith(expect.objectContaining({ growId: "grow-b" }));
});
