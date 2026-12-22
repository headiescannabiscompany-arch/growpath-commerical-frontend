import React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import AiScreen from "@/app/home/personal/(tabs)/ai";

const mockRequest = jest.fn();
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
jest.mock("@/api/logs", () => ({ listPersonalLogs: () => mockEmpty() }));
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
