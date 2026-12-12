import React from "react";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import AiScreen from "@/app/home/personal/(tabs)/ai";

const mockAsk = jest.fn();
const mockConfirm = jest.fn();
const mockEmpty = async () => [];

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
jest.mock("@/api/plants", () => ({ listPersonalPlants: () => mockEmpty() }));
jest.mock("@/api/logs", () => ({ listPersonalLogs: () => mockEmpty() }));
jest.mock("@/api/tasks", () => ({ listPersonalTasks: () => mockEmpty() }));
jest.mock("@/api/toolRuns", () => ({ listToolRuns: () => mockEmpty() }));
jest.mock("@/api/diagnose", () => ({ getDiagnosisHistory: () => mockEmpty() }));
jest.mock("@/api/nutrientRecipes", () => ({ listNutrientRecipes: () => mockEmpty() }));
jest.mock("@/api/telemetry", () => ({ listTelemetrySources: () => mockEmpty(), getTelemetryPoints: () => mockEmpty() }));
jest.mock("@/api/personalAssistant", () => ({ askPersonalAssistant: (...args: any[]) => mockAsk(...args) }));
jest.mock("@/api/evidence", () => ({
  providerEvidencePayload: () => ({ videos: [], evidenceAssetIds: [], imageEvidenceAssetIds: [] })
}));
jest.mock("@/components/media/MediaEvidencePicker", () => () => null);
jest.mock("@/components/feed/PersonalFeedPlacement", () => () => null);
jest.mock("@/components/nav/BackButton", () => () => null);
jest.mock("@/features/personal/tools/AssistantTaskRecovery", () => ({
  AssistantTaskRecovery: () => null,
  useAssistantTaskSave: () => ({ confirm: (...args: any[]) => mockConfirm(...args) })
}));
jest.mock("@/features/personal/tools/AssistantWriteReview", () => {
  const { Pressable, Text } = require("react-native");
  return ({ write, onConfirm }: any) => (
    <Pressable accessibilityLabel={`Confirm ${write.payload.title}`} onPress={() => onConfirm(write)}>
      <Text>{write.payload.title}</Text>
    </Pressable>
  );
});

function sopReply(name: string) {
  return {
    success: true,
    reply: `Procedure ready for ${name}`,
    sopRecommendations: [{
      key: `observe-${name}`,
      title: `Observe ${name}`,
      summary: "Review the observation.",
      whyRecommended: "Owner requested a review.",
      checklist: ["Read the notes."],
      missingInformation: [],
      sourceVersion: 1
    }]
  };
}

it("does not reuse a delayed SOP from another grow and binds a fresh review to the selected grow", async () => {
  let returnEast: ((value: ReturnType<typeof sopReply>) => void) | undefined;
  mockAsk
    .mockImplementationOnce(() => new Promise((resolve) => { returnEast = resolve; }))
    .mockResolvedValueOnce(sopReply("west"));
  mockConfirm.mockResolvedValue(true);
  const screen = render(<AiScreen />);
  const west = await screen.findByText("West grow");

  fireEvent.changeText(screen.getByPlaceholderText("Type here..."), "Review this procedure");
  fireEvent.press(screen.getByText("Send"));
  await waitFor(() => expect(mockAsk).toHaveBeenCalledWith(expect.objectContaining({ growId: "grow-a" })));
  fireEvent.press(west);
  await act(async () => { returnEast?.(sopReply("east")); });
  expect(screen.queryByLabelText("Review Observe east as a task")).toBeNull();
  expect(mockConfirm).not.toHaveBeenCalled();

  fireEvent.changeText(screen.getByPlaceholderText("Type here..."), "Review the west procedure");
  fireEvent.press(await screen.findByText("Send"));
  fireEvent.press(await screen.findByLabelText("Review Observe west as a task"));
  fireEvent.press(await screen.findByLabelText("Confirm Review: Observe west"));
  expect(mockConfirm).toHaveBeenCalledWith(expect.objectContaining({ growId: "grow-b" }), expect.any(Number));
});
