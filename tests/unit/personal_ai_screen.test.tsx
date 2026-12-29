import React from "react";
import { Platform } from "react-native";
import {
  act,
  cleanup,
  fireEvent,
  render,
  waitFor,
  within
} from "@testing-library/react-native";

import AiScreen, {
  assistantQuickQuestions,
  facilityAiPresetFor,
  textIncludesCannabisContext
} from "@/app/home/personal/(tabs)/ai";

const mockListPersonalGrows = jest.fn();
const mockListPersonalLogs = jest.fn();
const mockListPersonalTasks = jest.fn();
const mockListPersonalPlants = jest.fn();
const mockListToolRuns = jest.fn();
const mockGetDiagnosisHistory = jest.fn();
const mockCreatePersonalTask = jest.fn();
const mockAskPersonalAssistant = jest.fn();
const mockListNutrientRecipes = jest.fn();
const mockListTelemetrySources = jest.fn();
const mockGetTelemetryPoints = jest.fn();
const mockApiRequest = jest.fn();
const mockGetFacilityTasks = jest.fn();
const mockCreateFacilityTask = jest.fn();
const mockFetchCommercialGrows = jest.fn();
const mockGetFacilityComplianceExport = jest.fn();
const mockRouterPush = jest.fn();
const mockMediaEvidencePickerProps = jest.fn();
let mockSearchParams: Record<string, string> = {};

jest.mock("expo-router", () => ({
  useLocalSearchParams: () => mockSearchParams,
  useRouter: () => ({ push: mockRouterPush })
}));

jest.mock("@/components/media/MediaEvidencePicker", () => {
  const React = require("react");
  const { Text } = require("react-native");
  return function MockMediaEvidencePicker(props: any) {
    mockMediaEvidencePickerProps(props);
    return <Text>Attach grow evidence</Text>;
  };
});

jest.mock("@/api/grows", () => ({
  listPersonalGrows: (...args: any[]) => mockListPersonalGrows(...args)
}));

jest.mock("@/api/logs", () => ({
  createPersonalLog: jest.fn(),
  listPersonalLogs: (...args: any[]) => mockListPersonalLogs(...args)
}));

jest.mock("@/api/plants", () => ({
  listPersonalPlants: (...args: any[]) => mockListPersonalPlants(...args)
}));

jest.mock("@/api/tasks", () => ({
  createPersonalTask: (...args: any[]) => mockCreatePersonalTask(...args),
  listPersonalTasks: (...args: any[]) => mockListPersonalTasks(...args)
}));

jest.mock("@/api/diagnose", () => ({
  getDiagnosisHistory: (...args: any[]) => mockGetDiagnosisHistory(...args)
}));

jest.mock("@/api/toolRuns", () => ({
  listToolRuns: (...args: any[]) => mockListToolRuns(...args)
}));

jest.mock("@/api/personalAssistant", () => ({
  askPersonalAssistant: (...args: any[]) => mockAskPersonalAssistant(...args)
}));

jest.mock("@/api/nutrientRecipes", () => ({
  listNutrientRecipes: (...args: any[]) => mockListNutrientRecipes(...args)
}));

jest.mock("@/api/telemetry", () => ({
  listTelemetrySources: (...args: any[]) => mockListTelemetrySources(...args),
  getTelemetryPoints: (...args: any[]) => mockGetTelemetryPoints(...args)
}));

jest.mock("@/api/apiRequest", () => ({
  apiRequest: (...args: any[]) => mockApiRequest(...args)
}));

jest.mock("@/api/facilityTasks", () => ({
  getFacilityTasks: (...args: any[]) => mockGetFacilityTasks(...args),
  createFacilityTask: (...args: any[]) => mockCreateFacilityTask(...args)
}));

jest.mock("@/api/commercialWorkflows", () => ({
  fetchCommercialGrows: (...args: any[]) => mockFetchCommercialGrows(...args)
}));

jest.mock("@/api/complianceExport", () => ({
  getFacilityComplianceExport: (...args: any[]) =>
    mockGetFacilityComplianceExport(...args)
}));

describe("personal AI screen", () => {
  afterEach(cleanup);
  beforeEach(() => {
    jest.resetAllMocks();
    mockSearchParams = {};
    mockListPersonalGrows.mockResolvedValue([
      {
        id: "grow-1",
        name: "Flower Room",
        status: "flowering",
        updatedAt: "2026-06-28T12:00:00.000Z"
      }
    ]);
    mockListPersonalLogs.mockResolvedValue([
      {
        id: "log-1",
        growId: "grow-1",
        title: "Canopy check",
        date: "2026-06-28T12:00:00.000Z",
        notes: "Raised light and checked airflow."
      }
    ]);
    mockListPersonalTasks.mockResolvedValue([
      {
        id: "task-1",
        growId: "grow-1",
        title: "Inspect lowers",
        dueDate: "2026-06-29T12:00:00.000Z",
        description: "Look for humidity pockets.",
        completed: false
      }
    ]);
    mockListPersonalPlants.mockResolvedValue([]);
    mockListToolRuns.mockResolvedValue([]);
    mockGetDiagnosisHistory.mockResolvedValue([]);
    mockListNutrientRecipes.mockResolvedValue([]);
    mockListTelemetrySources.mockResolvedValue([]);
    mockGetTelemetryPoints.mockResolvedValue({ points: [] });
    mockAskPersonalAssistant.mockRejectedValue(new Error("assistant unavailable"));
    mockCreatePersonalTask.mockResolvedValue({ id: "ai-task-1" });
    mockApiRequest.mockResolvedValue([]);
    mockGetFacilityTasks.mockResolvedValue([]);
    mockCreateFacilityTask.mockResolvedValue({ id: "facility-task-1" });
    mockFetchCommercialGrows.mockResolvedValue([
      {
        id: "commercial-grow-1",
        growName: "Commercial Trial",
        cropType: "hemp"
      }
    ]);
    mockGetFacilityComplianceExport.mockResolvedValue({
      success: true,
      exportType: "facility_compliance_packet",
      facilityId: "facility-1",
      generatedAt: "2026-07-22T19:00:00.000Z",
      filters: {},
      counts: {
        auditLogs: 36,
        deviations: 0,
        verifications: 0,
        sopTemplates: 0,
        sopRuns: 0
      },
      evidenceSummary: {
        sopRuns: {
          totalRuns: 0,
          completedRuns: 0,
          inProgressRuns: 0,
          totalSteps: 0,
          doneSteps: 0,
          skippedSteps: 0,
          pendingSteps: 0,
          runsMissingSteps: 0
        }
      },
      collections: {}
    });
  });



  it("keeps pasted report rows and sends them once on explicit Personal web Send", async () => {
    const platform = jest.replaceProperty(Platform, "OS", "web");
    try {
      mockSearchParams = { growId: "grow-1" };
      const text = [
        "Compare samples QV-194 and QV-078.",
        "panel\tsite\tdate\tlab\tmaterial\tdepth\tpH\tmethod\tbasis\tanalyte\tvalue\tunit\tQualifier",
        "QV-194\tBench Z\t2026-09-19\tMock Meter Lab\ttest signal\t\t\tvoltmeter\tdirect read\tvoltage\t0.035\tV\t=",
        "QV-183\tBench L\t2026-09-19\tMock Meter Lab\ttest signal\t\t\tvoltmeter\tdirect read\tvoltage\t0.925\tV\tND",
        "QV-078\tBench Z\t2026-08-17\tMock Meter Lab\ttest signal\t\t\tvoltmeter\tdirect read\tvoltage\t0.022\tV\t="
      ].join("\n");
      const endpoint = "/api/ai/assistant/personal";
      mockAskPersonalAssistant.mockImplementation(
        jest.requireActual("@/api/personalAssistant").askPersonalAssistant
      );
      mockApiRequest.mockImplementation(async (path: string) =>
        path === endpoint ? { success: true, reply: "Table received." } : []
      );
      const requests = () => mockApiRequest.mock.calls.filter(([path]) => path === endpoint);
      const screen = render(<AiScreen />);
      await screen.findByText("Context Loaded");
      const input = screen.getByPlaceholderText("Type here...");
      expect(input.props.multiline).toBe(true);
      expect(input.props.onSubmitEditing).toBeUndefined();
      fireEvent.changeText(input, text);
      expect(input.props.value).toBe(text);
      expect(requests()).toHaveLength(0);
      fireEvent.press(screen.getByText("Send"));
      await screen.findByText("Table received.");
      expect(requests()).toHaveLength(1);
      expect(requests()[0][1].body).toEqual(expect.objectContaining({ message: text, growId: "grow-1" }));
    } finally {
      platform.restore();
    }
  });

  it("remounts the Personal evidence picker when changing the selected grow", async () => {
    mockSearchParams = { growId: "grow-1" };
    mockListPersonalGrows.mockResolvedValue([
      { id: "grow-1", name: "First" }, { id: "grow-2", name: "Second" }
    ]);
    const screen = render(<AiScreen />);
    await screen.findByText("Context Loaded");
    const first = screen.getByText("Attach grow evidence");
    fireEvent.changeText(screen.getByPlaceholderText("Type here..."), "Draft");
    expect(first === screen.getByText("Attach grow evidence")).toBe(true);
    fireEvent.press(screen.getByLabelText("Select AI grow Second"));
    await waitFor(() =>
      expect(mockMediaEvidencePickerProps.mock.calls.at(-1)?.[0].sourceContext.growId).toBe("grow-2")
    );
    await screen.findByText("Context Loaded");
    expect(first === screen.getByText("Attach grow evidence")).toBe(false);
    expect(screen.getByLabelText("Select AI grow First").props.accessibilityState.checked).toBe(false);
    expect(screen.getByLabelText("Select AI grow Second").props.accessibilityState.checked).toBe(true);
    expect(mockMediaEvidencePickerProps.mock.calls.at(-1)?.[0].value).toEqual([]);
    expect(mockAskPersonalAssistant).not.toHaveBeenCalled();
  });

  it("preserves single line submit outside Personal web", async () => {
    const platform = jest.replaceProperty(Platform, "OS", "web");
    try {
      const screen = render(<AiScreen workspaceType="commercial" />);
      await waitFor(() => expect(mockFetchCommercialGrows).toHaveBeenCalled());
      const input = screen.getByPlaceholderText("Type here...");
      expect(input.props.multiline).toBe(false);
      expect(input.props.onSubmitEditing).toEqual(expect.any(Function));
    } finally {
      platform.restore();
    }
  });

  it("waits for the selected grow before sending its plant and sensor records", async () => {
    mockSearchParams = { growId: "grow-1" };
    const rows = [
      { id: "grow-1", name: "First", status: "active" },
      { id: "grow-2", name: "Second", status: "active" }
    ];
    mockListPersonalGrows.mockResolvedValue(rows);
    mockListPersonalPlants.mockImplementation(async ({ growId }) =>
      Array.from({ length: 32 }, (_, i) => ({
        id: growId + "-" + i, name: "Roma " + (i + 1), growId,
        lifecycleEvents: [
          { kind: "harvest", occurredAt: "2026-12-15T12:00:00Z", weight: { value: 300, unit: "g" }, notes: "omit" }
        ]
      }))
    );
    mockListTelemetrySources.mockImplementation(async (id) => [{ id }]);
    let finish!: (window: any) => void;
    const held = new Promise(resolve => { finish = resolve; });
    mockGetTelemetryPoints.mockImplementation(async ({ sourceId }) =>
      sourceId === "grow-1" ? { points: [{ value: 11 }] } : held
    );
    const transport = jest.requireActual("@/api/personalAssistant");
    mockAskPersonalAssistant.mockImplementation(transport.askPersonalAssistant);
    const endpoint = "/api/ai/assistant/personal";
    const assistantRequests = () => mockApiRequest.mock.calls.filter(([path]) => path === endpoint);
    mockApiRequest.mockImplementation(async (path: string) =>
      path === endpoint ? { success: true, reply: "Checked." } : []
    );
    const screen = render(<AiScreen />);
    const second = await screen.findByLabelText("Select AI grow Second");
    const question = "What harvest weight was recorded for Roma 32?";
    fireEvent.changeText(screen.getByPlaceholderText("Type here..."), question);
    fireEvent.press(second);
    await waitFor(() => expect(mockGetTelemetryPoints).toHaveBeenCalledTimes(2));
    fireEvent.press(screen.getByText("Send"));
    await act(async () => { await Promise.resolve(); });
    expect(mockAskPersonalAssistant).not.toHaveBeenCalled();
    expect(screen.getByPlaceholderText("Type here...").props.value).toBe(question);
    expect(assistantRequests()).toHaveLength(0);
    await act(async () => { finish({ points: [{ value: 22 }] }); await held; });
    await screen.findByText("Context Loaded");
    fireEvent.press(screen.getByText("Send"));
    await screen.findByText("Checked.");
    expect(mockAskPersonalAssistant).toHaveBeenCalledTimes(1);
    expect(assistantRequests()).toHaveLength(1);
    const [url, options] = assistantRequests()[0];
    expect(url).toBe("/api/ai/assistant/personal");
    expect(options.method).toBe("POST");
    expect(options.body.growId).toBe("grow-2");
    expect(options.body.context.environmentHistory).toEqual([{ value: 22 }]);
    expect(options.body.context.plants).toHaveLength(30);
    expect(options.body.context.plants[0]).toMatchObject({
      name: "Roma 32", growId: "grow-2", lifecycleEventCount: 1
    });
    expect(options.body.context.plants[0].lifecycleEvents).toEqual([
      { kind: "harvest", occurredAt: "2026-12-15T12:00:00Z", weight: { value: 300, unit: "g" } }
    ]);
  });


  it("keeps the previous chat on cancel and excludes its conversation after switching", async () => {
    mockSearchParams = { growId: "grow-1" };
    mockListPersonalGrows.mockResolvedValue([
      { id: "grow-1", name: "First" }, { id: "grow-2", name: "Second" }
    ]);
    mockAskPersonalAssistant.mockResolvedValue({ success: true, reply: "First result", conversationId: "original" });
    const screen = render(<AiScreen />);
    await screen.findByText("Context Loaded");
    fireEvent.changeText(screen.getByPlaceholderText("Type here..."), "Inspect this grow");
    fireEvent.press(screen.getByText("Send"));
    await screen.findByText("First result");
    fireEvent.changeText(screen.getByPlaceholderText("Type here..."), "Next typed question");
    fireEvent.press(screen.getByLabelText("Select AI grow Second"));
    fireEvent.press(screen.getByText("Keep this chat"));
    expect(screen.getByText("First result")).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Select AI grow Second"));
    fireEvent.press(screen.getByText("Switch grow"));
    await screen.findByText("Context Loaded");
    expect(screen.queryByText("First result")).toBeNull();
    expect(screen.getByPlaceholderText("Type here...").props.value).toBe("Next typed question");
    fireEvent.press(screen.getByText("Send"));
    await waitFor(() => expect(mockAskPersonalAssistant).toHaveBeenCalledTimes(2));
    expect(mockAskPersonalAssistant.mock.calls[1][0].conversationId).toBeUndefined();
    expect(mockAskPersonalAssistant.mock.calls[1][0].growId).toBe("grow-2");
  });

  it("answers VPD commands and context-aware task prompts", async () => {
    const screen = render(<AiScreen />);

    expect(screen.getByRole("button", { name: "Back" })).toBeTruthy();
    await waitFor(() => expect(screen.getByText("Context Loaded")).toBeTruthy());
    expect(screen.getByText("Grows: 1")).toBeTruthy();
    expect(screen.getByPlaceholderText("Type here...").props).toMatchObject({
      autoComplete: "off",
      textContentType: "none",
      importantForAutofill: "no"
    });

    fireEvent.changeText(screen.getByPlaceholderText("Type here..."), "vpd 78f 60");
    fireEvent.press(screen.getByText("Send"));

    await waitFor(() => expect(screen.getByText(/VPD approx/)).toBeTruthy());

    fireEvent.changeText(screen.getByPlaceholderText("Type here..."), "what is next");
    fireEvent.press(screen.getByText("Send"));

    await waitFor(() =>
      expect(screen.getByText(/Next open task: Inspect lowers/)).toBeTruthy()
    );
  });

  function usePlantReader() {
    mockSearchParams = { growId: "grow-1" };
    mockListPersonalPlants.mockImplementation(
      jest.requireActual("@/api/plants.ts").listPersonalPlants
    );
    mockAskPersonalAssistant.mockImplementation(
      jest.requireActual("@/api/personalAssistant").askPersonalAssistant
    );
  }

  it("distinguishes failed plant reads from zero while retaining other selected records", async () => {
    usePlantReader();
    mockApiRequest.mockImplementation(async (path: string) => {
      if (path === "/api/personal/plants") throw new Error("private transport detail");
      return { success: true, reply: "Task checked." };
    });
    const screen = render(<AiScreen />);
    await screen.findByText("Plants: Unavailable");
    expect(screen.queryByText("Plants: 0")).toBeNull();
    expect(screen.queryByText(/No plant crop context/)).toBeNull();
    expect(screen.queryByText(/private transport detail/)).toBeNull();
    expect(screen.getByText(/Partial context: plants unavailable/)).toBeTruthy();
    expect(screen.getByText(/Refresh before asking about a plant or harvest/)).toBeTruthy();
    expect(screen.getByText("Tasks: 1")).toBeTruthy();
    expect(screen.getByText("Logs: 1")).toBeTruthy();
    expect(mockApiRequest).toHaveBeenCalledWith("/api/personal/plants", expect.objectContaining({
      method: "GET", cache: "no-store", expectedStatus: 200,
      params: expect.objectContaining({ growId: "grow-1" })
    }));
    expect(mockAskPersonalAssistant).not.toHaveBeenCalled();
    fireEvent.changeText(screen.getByPlaceholderText("Type here..."), "What task is next?");
    fireEvent.press(screen.getByText("Send"));
    await screen.findByText("Task checked.");
    const requests = mockApiRequest.mock.calls.filter(([url]) => url === "/api/ai/assistant/personal");
    expect(requests).toHaveLength(1);
    const context = JSON.parse(JSON.stringify(requests[0][1].body.context));
    expect(context).not.toHaveProperty("plants");
    expect(context.selectedGrowId).toBe("grow-1");
    expect(context.tasks[0].title).toBe("Inspect lowers");
    expect(context.logs[0].title).toBe("Canopy check");
  });

  it("shows zero only for a verified empty Personal plant list", async () => {
    usePlantReader();
    mockApiRequest.mockResolvedValue({ success: true, plants: [] });
    const screen = render(<AiScreen />);
    await screen.findByText("Plants: 0");
    expect(screen.getByText(/No plant crop context loaded/)).toBeTruthy();
    expect(screen.queryByText(/Partial context/)).toBeNull();
    expect(mockAskPersonalAssistant).not.toHaveBeenCalled();
  });

  it("rejects failed envelopes and plants outside the selected grow without changing legacy reads", async () => {
    const { listPersonalPlants } = jest.requireActual("@/api/plants.ts");
    for (const response of [
      { success: false, plants: [] },
      { plants: null, items: [] },
      { plants: [{ id: "p1", growId: "grow-2" }] },
      { plants: [{ id: "p1" }] }
    ]) {
      mockApiRequest.mockResolvedValueOnce(response);
      await expect(listPersonalPlants({
        growId: "grow-1", requireCompleteList: true
      })).rejects.toThrow(/could not be verified/);
    }
    mockApiRequest.mockRejectedValueOnce(new Error("offline"));
    await expect(listPersonalPlants({ growId: "grow-1" })).resolves.toEqual([]);
    expect(mockApiRequest).toHaveBeenLastCalledWith("/api/personal/plants", {
      method: "GET", params: { growId: "grow-1" }
    });
  });

  it("sends the recorded weight when the selected grow has only a harvested plant", async () => {
    usePlantReader();
    const occurredAt = "2026-12-15T12:00:00Z";
    const weight = { value: 29, unit: "lb" };
    const plant = {
      id: "p1", _id: "p1", growId: "grow-1", name: "Pear Amber",
      lifecycleStatus: "harvested", isActive: false, terminalAt: occurredAt,
      lifecycleEventCount: 1,
      lifecycleEvents: [{ kind: "harvest", occurredAt, weight, notes: "private" }]
    };
    mockApiRequest.mockImplementation(async (path: string) =>
      path === "/api/personal/plants"
        ? { success: true, plants: [plant] }
        : { success: true, reply: "Harvest checked." }
    );
    const screen = render(<AiScreen />);
    await screen.findByText("Plants: 1");
    expect(screen.queryByText(/Partial context/)).toBeNull();
    fireEvent.changeText(screen.getByPlaceholderText("Type here..."),
      "Is the recorded whole-plant harvest weight of Pear Amber fresh or dry?");
    fireEvent.press(screen.getByText("Send"));
    await screen.findByText("Harvest checked.");
    const requests = mockApiRequest.mock.calls.filter(([url]) => url === "/api/ai/assistant/personal");
    expect(requests).toHaveLength(1);
    const sent = requests[0][1].body.context.plants;
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      id: "p1", growId: "grow-1", lifecycleStatus: "harvested", isActive: false
    });
    expect(sent[0].lifecycleEvents).toEqual([{ kind: "harvest", occurredAt, weight }]);
  });

  function useRetryPlantReader() {
    usePlantReader();
    const plants = jest.fn();
    mockApiRequest.mockImplementation(async (path: string, options: unknown) => {
      if (path === "/api/personal/plants") return plants(path, options);
      if (path === "/api/ai/assistant/personal") return { success: true, reply: "Harvest checked." };
      return [];
    });
    return plants;
  }

  function plantRetryHandler(screen: ReturnType<typeof render>, label = "Retry plants") {
    let node = screen.getByLabelText(label);
    while (typeof node.props.onPress !== "function" && node.parent) node = node.parent;
    return node.props.onPress as () => Promise<void>;
  }

  it("retries only failed plants once and keeps the draft and other grow records", async () => {
    const plantRequests = useRetryPlantReader();
    mockListPersonalLogs.mockRejectedValue(new Error("offline"));
    let resolve!: (response: unknown) => void;
    const retry = new Promise((done) => { resolve = done; });
    plantRequests.mockRejectedValueOnce(new Error("offline")).mockReturnValueOnce(retry);
    const screen = render(<AiScreen />);
    await screen.findByLabelText("Retry plants");
    const draft = "What harvest weight was recorded for Pear Amber?";
    fireEvent.changeText(screen.getByPlaceholderText("Type here..."), draft);
    const updated = screen.getByText(/^Updated:/).props.children;
    const reads = [mockListPersonalGrows, mockListPersonalLogs, mockListPersonalTasks,
      mockListToolRuns, mockGetDiagnosisHistory, mockListNutrientRecipes, mockListTelemetrySources];
    const counts = () => reads.map((read) => read.mock.calls.length);
    const before = counts();
    const press = plantRetryHandler(screen);
    let saving!: Promise<void>;
    act(() => { saving = press(); void press(); });
    expect(screen.getByLabelText("Retry plants").props.accessibilityState).toMatchObject({
      busy: true, disabled: true
    });
    expect(screen.getByLabelText("Send").props.accessibilityState.disabled).toBe(true);
    expect(plantRequests).toHaveBeenCalledTimes(2);
    expect(plantRequests).toHaveBeenLastCalledWith("/api/personal/plants", expect.objectContaining({
      method: "GET", cache: "no-store", expectedStatus: 200,
      params: expect.objectContaining({ growId: "grow-1" })
    }));
    const weight = { value: 29, unit: "lb" };
    await act(async () => {
      resolve({ plants: [{
        id: "p1", growId: "grow-1", name: "Pear Amber", lifecycleStatus: "harvested",
        isActive: false, lifecycleEvents: [{ kind: "harvest", occurredAt: "2026-12-15T12:00:00Z", weight }]
      }] });
      await saving;
    });
    expect(screen.getByText("Plants: 1")).toBeTruthy();
    expect(screen.getByText(/Partial context: logs unavailable/)).toBeTruthy();
    expect(screen.getByText(/^Updated:/).props.children).toEqual(updated);
    expect(screen.queryByLabelText("Retry plants")).toBeNull();
    expect(screen.getByPlaceholderText("Type here...").props.value).toBe(draft);
    expect(counts()).toEqual(before);
    await act(async () => { await press(); });
    expect(mockAskPersonalAssistant).not.toHaveBeenCalled();
    expect(plantRequests).toHaveBeenCalledTimes(2);
    fireEvent.press(screen.getByLabelText("Send"));
    await screen.findByText("Harvest checked.");
    expect(mockAskPersonalAssistant).toHaveBeenCalledTimes(1);
    const requests = mockApiRequest.mock.calls.filter(([url]) => url === "/api/ai/assistant/personal");
    expect(requests).toHaveLength(1);
    const sent = requests[0][1].body;
    expect(sent.message).toBe(draft);
    expect(sent.context.plants[0].lifecycleEvents[0].weight).toEqual(weight);
    expect(sent.context.tasks[0].title).toBe("Inspect lowers");
  });

  it("keeps the plant warning on failed retry until an explicit verified empty read", async () => {
    const plantRequests = useRetryPlantReader();
    plantRequests.mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce({ plants: [{ id: "p2", growId: "grow-2" }] })
      .mockResolvedValueOnce({ success: true, plants: [] });
    const screen = render(<AiScreen />);
    fireEvent.press(await screen.findByLabelText("Retry plants"));
    await screen.findByText("Plants are still unavailable. Try again.");
    expect(screen.getByText(/Partial context: plants unavailable/)).toBeTruthy();
    expect(screen.getByText("Plants: Unavailable")).toBeTruthy();
    expect(plantRequests).toHaveBeenCalledTimes(2);
    fireEvent.press(screen.getByLabelText("Retry plants"));
    await screen.findByText("Plants: 0");
    expect(screen.queryByLabelText("Retry plants")).toBeNull();
    expect(screen.queryByText(/Partial context|still unavailable/)).toBeNull();
    expect(plantRequests).toHaveBeenCalledTimes(3);
    expect(mockAskPersonalAssistant).not.toHaveBeenCalled();
  });

  it("ignores a late plant retry after switching grows and returning to the first", async () => {
    const plantRequests = useRetryPlantReader();
    mockListPersonalGrows.mockResolvedValue([
      { id: "grow-1", name: "First" }, { id: "grow-2", name: "Second" }
    ]);
    let resolve!: (response: unknown) => void;
    plantRequests.mockRejectedValueOnce(new Error("offline"))
      .mockReturnValueOnce(new Promise((done) => { resolve = done; }))
      .mockResolvedValueOnce({ plants: [] }).mockRejectedValueOnce(new Error("offline"));
    const screen = render(<AiScreen />);
    await screen.findByLabelText("Retry plants");
    fireEvent.changeText(screen.getByPlaceholderText("Type here..."), "Keep my question");
    const press = plantRetryHandler(screen);
    let pending!: Promise<void>;
    act(() => { pending = press(); });
    fireEvent.press(screen.getByLabelText("Select AI grow Second"));
    await screen.findByText("Plants: 0");
    fireEvent.press(screen.getByLabelText("Select AI grow First"));
    await screen.findByLabelText("Retry plants");
    await act(async () => {
      resolve({ plants: [{ id: "old", name: "Late plant", growId: "grow-1" }] });
      await pending;
      await press();
    });
    expect(screen.queryByText(/Late plant/)).toBeNull();
    expect(screen.getByText("Plants: Unavailable")).toBeTruthy();
    expect(screen.getByPlaceholderText("Type here...").props.value).toBe("Keep my question");
    expect(plantRequests).toHaveBeenCalledTimes(4);
    expect(mockAskPersonalAssistant).not.toHaveBeenCalled();
  });

  it("ignores a plant retry from a previous visit without sending or refetching on focus", async () => {
    const plantRequests = useRetryPlantReader();
    const focus = jest.spyOn(jest.requireMock<{ useIsFocused: () => boolean }>("@react-navigation/native"), "useIsFocused");
    focus.mockReturnValue(true);
    try {
      let resolve!: (response: unknown) => void;
      plantRequests.mockRejectedValueOnce(new Error("offline"))
        .mockReturnValueOnce(new Promise((done) => { resolve = done; }));
      const screen = render(<AiScreen />);
      await screen.findByLabelText("Retry plants");
      const press = plantRetryHandler(screen);
      let pending!: Promise<void>;
      act(() => { pending = press(); });
      focus.mockReturnValue(false);
      screen.rerender(<AiScreen />);
      await act(async () => { await press(); });
      focus.mockReturnValue(true);
      screen.rerender(<AiScreen />);
      await act(async () => {
        resolve({ plants: [{ id: "old", name: "Late plant", growId: "grow-1" }] });
        await pending;
      });
      expect(screen.getByText("Plants: Unavailable")).toBeTruthy();
      expect(screen.getByLabelText("Retry plants").props.accessibilityState.disabled).toBe(false);
      expect(plantRequests).toHaveBeenCalledTimes(2);
      expect(mockAskPersonalAssistant).not.toHaveBeenCalled();
    } finally {
      focus.mockRestore();
    }
  });

  it("refreshes a previously active plant before sending its later harvest once", async () => {
    const plants = useRetryPlantReader();
    const focus = jest.spyOn(jest.requireMock<{ useIsFocused: () => boolean }>("@react-navigation/native"), "useIsFocused");
    focus.mockReturnValue(true);
    try {
      const plant = { id: "p1", name: "Pear Amber", growId: "grow-1" };
      let release!: (response: unknown) => void;
      plants.mockResolvedValueOnce({ plants: [{ ...plant, isActive: true }] })
        .mockReturnValueOnce(new Promise((ready) => { release = ready; }));
      const screen = render(<AiScreen />);
      await screen.findByText("Plants: 1");
      const draft = "Was the whole-plant harvest weight for Pear Amber fresh or dry?";
      fireEvent.changeText(screen.getByPlaceholderText("Type here..."), draft);
      focus.mockReturnValue(false);
      screen.rerender(<AiScreen />);
      focus.mockReturnValue(true);
      screen.rerender(<AiScreen />);
      expect(plants).toHaveBeenCalledTimes(1);
      const refresh = plantRetryHandler(screen, "Refresh plants");
      const send = plantRetryHandler(screen, "Send");
      let pending!: Promise<void>;
      act(() => { pending = refresh(); void refresh(); void send(); });
      expect(plants).toHaveBeenCalledTimes(2);
      expect(plants).toHaveBeenLastCalledWith("/api/personal/plants", expect.objectContaining({
        method: "GET", cache: "no-store", params: expect.objectContaining({ growId: "grow-1" })
      }));
      expect(screen.getByLabelText("Send").props.accessibilityState.disabled).toBe(true);
      const weight = { value: 29, unit: "lb" };
      await act(async () => {
        release({ plants: [{ ...plant, isActive: false, lifecycleStatus: "harvested",
          lifecycleEvents: [{ kind: "harvest", occurredAt: "2026-12-15T12:00:00Z", weight }]
        }] });
        await pending;
      });
      expect(screen.getByText(/^Plants refreshed at/)).toBeTruthy();
      expect(screen.getByPlaceholderText("Type here...").props.value).toBe(draft);
      expect(mockAskPersonalAssistant).not.toHaveBeenCalled();
      fireEvent.press(screen.getByLabelText("Send"));
      await screen.findByText("Harvest checked.");
      const posts = mockApiRequest.mock.calls.filter(([path]) => path === "/api/ai/assistant/personal");
      expect(posts).toHaveLength(1);
      expect(posts[0][1].body.message).toBe(draft);
      expect(posts[0][1].body.context.plants[0].lifecycleEvents[0].weight).toEqual(weight);
      expect(posts[0][1].body.context.tasks[0].title).toBe("Inspect lowers");
      expect(plants).toHaveBeenCalledTimes(2);
    } finally {
      focus.mockRestore();
    }
  });

  it("drops the previous list when a manual refresh returns another grow", async () => {
    const plants = useRetryPlantReader();
    plants.mockResolvedValueOnce({ plants: [{ id: "p1", growId: "grow-1", name: "Pear Amber" }] })
      .mockResolvedValueOnce({ plants: [{ id: "p2", growId: "grow-2", name: "Other plant" }] });
    const screen = render(<AiScreen />);
    await screen.findByText("Plants: 1");
    fireEvent.press(screen.getByLabelText("Refresh plants"));
    await screen.findByText("Plants: Unavailable");
    expect(screen.getByLabelText("Retry plants")).toBeTruthy();
    expect(screen.queryByText(/^Plants refreshed at/)).toBeNull();
    expect(mockAskPersonalAssistant).not.toHaveBeenCalled();
    fireEvent.changeText(screen.getByPlaceholderText("Type here..."), "What task is next?");
    fireEvent.press(screen.getByLabelText("Send"));
    await screen.findByText("Harvest checked.");
    const post = mockApiRequest.mock.calls.find(([path]) => path === "/api/ai/assistant/personal");
    const context = JSON.parse(JSON.stringify(post![1].body.context));
    expect(context).not.toHaveProperty("plants");
    expect(context.tasks[0].title).toBe("Inspect lowers");
  });

  it("waits for a scoped result before refreshing an automatically selected grow", async () => {
    const plants = useRetryPlantReader();
    mockSearchParams = {};
    let release!: (response: unknown) => void;
    plants.mockResolvedValueOnce({ plants: [{ id: "p2", growId: "grow-2", name: "Other plant" }] })
      .mockReturnValueOnce(new Promise((ready) => { release = ready; }));
    const screen = render(<AiScreen />);
    await waitFor(() => expect(plants).toHaveBeenCalledTimes(2));
    fireEvent.changeText(screen.getByPlaceholderText("Type here..."), "Which plant?");
    expect(screen.queryByLabelText("Refresh plants")).toBeNull();
    expect(screen.getByLabelText("Send").props.accessibilityState.disabled).toBe(true);
    await act(async () => { release({ plants: [] }); });
    await screen.findByText("Plants: 0");
    expect(screen.getByLabelText("Refresh plants")).toBeTruthy();
    expect(mockAskPersonalAssistant).not.toHaveBeenCalled();
  });

  it("rejects a simultaneous refresh during Send and keeps the reply when refreshing later", async () => {
    const plants = useRetryPlantReader();
    plants.mockResolvedValueOnce({ plants: [] })
      .mockResolvedValueOnce({ plants: [{ id: "p1", growId: "grow-1", name: "Pear Amber" }] });
    const screen = render(<AiScreen />);
    await screen.findByText("Plants: 0");
    fireEvent.changeText(screen.getByPlaceholderText("Type here..."), "What task is next?");
    const send = plantRetryHandler(screen, "Send");
    const refresh = plantRetryHandler(screen, "Refresh plants");
    await act(async () => { const reply = send(); void refresh(); await reply; });
    expect(plants).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Harvest checked.")).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Refresh plants"));
    await screen.findByText("Plants: 1");
    expect(screen.getByText("Harvest checked.")).toBeTruthy();
    expect(mockAskPersonalAssistant).toHaveBeenCalledTimes(1);
  });

  it("keeps useful AI context when one source is unavailable", async () => {
    mockListPersonalLogs.mockRejectedValue(new Error("logs unavailable"));

    const screen = render(<AiScreen />);

    await waitFor(() => expect(screen.getByText("Context Loaded")).toBeTruthy());
    expect(screen.getByText("Grows: 1")).toBeTruthy();
    expect(screen.getByText("Logs: 0")).toBeTruthy();
    expect(
      screen.getByText(/Partial context: logs unavailable\. AI can still use/)
    ).toBeTruthy();
  });

  it("exposes workspace, grow context, quick-question, and send state", async () => {
    let finishAssistant: ((value: any) => void) | undefined;
    mockAskPersonalAssistant.mockImplementation(
      () =>
        new Promise((resolve) => {
          finishAssistant = resolve;
        })
    );
    const screen = render(<AiScreen />);

    await waitFor(() => expect(screen.getByText("Context Loaded")).toBeTruthy());

    expect(screen.getByLabelText("Open Single user AI").props).toMatchObject({
      accessibilityRole: "link",
      accessibilityState: { selected: true }
    });
    expect(screen.getByLabelText("Open Commercial AI").props).toMatchObject({
      accessibilityRole: "link",
      accessibilityState: { selected: false }
    });
    expect(screen.getByLabelText("AI grow context").props.accessibilityRole).toBe(
      "radiogroup"
    );
    expect(screen.getByLabelText("Select AI grow Flower Room").props).toMatchObject({
      accessibilityRole: "radio",
      accessibilityState: { checked: true }
    });

    expect(screen.getByLabelText("Send").props.accessibilityState).toEqual({
      disabled: true,
      busy: false
    });
    const quickQuestion = screen.getAllByLabelText(/^Use quick question:/)[0];
    expect(quickQuestion.props.accessibilityState).toEqual({ disabled: false });

    fireEvent.changeText(screen.getByPlaceholderText("Type here..."), "Review my grow");
    expect(screen.getByLabelText("Send").props.accessibilityState).toEqual({
      disabled: false,
      busy: false
    });
    fireEvent.press(screen.getByLabelText("Send"));

    await waitFor(() =>
      expect(screen.getByLabelText("Send").props.accessibilityState).toEqual({
        disabled: true,
        busy: true
      })
    );
    expect(
      screen.getAllByLabelText(/^Use quick question:/)[0].props.accessibilityState
    ).toEqual({ disabled: true });

    await act(async () =>
      finishAssistant?.({
        success: true,
        reply: "Review complete.",
        actions: [],
        referencedData: [],
        proposedWrites: []
      })
    );
    await waitFor(() => expect(screen.getByText("Review complete.")).toBeTruthy());
    expect(
      screen
        .UNSAFE_getAllByProps({ accessibilityLiveRegion: "polite" })
        .some((region) => Boolean(within(region).queryByText("Review complete.")))
    ).toBe(true);
  });

  it("preserves journal-reference calendar days while events retain New York local dates", async () => {
    const originalFormat = Date.prototype.toLocaleDateString;
    const dateFormatter = jest
      .spyOn(Date.prototype, "toLocaleDateString")
      .mockImplementation(function (
        this: Date,
        _locales?: Intl.LocalesArgument,
        options?: Intl.DateTimeFormatOptions
      ) {
        return originalFormat.call(this, "en-US", {
          timeZone: "America/New_York",
          ...options
        });
      });
    mockAskPersonalAssistant.mockResolvedValue({
      success: true,
      reply: "Review the recorded dates.",
      actions: [],
      referencedData: [
        { type: "log", title: "Date-only journal", timestamp: "2026-10-05" },
        { type: "log", title: "Midnight journal", timestamp: "2026-10-05T00:00:00.000Z" },
        { type: "log", title: "Whole-second journal", timestamp: "2026-10-05T00:00:00Z" },
        { type: "task", title: "Midnight event", timestamp: "2026-10-05T00:00:00.000Z" },
        { type: "tool_run", title: "Timed event", timestamp: "2026-10-05T02:00:00.000Z" },
        {
          type: "log",
          title: "Timed journal event",
          timestamp: "2026-10-05T02:00:00.000Z"
        }
      ],
      proposedWrites: []
    });
    try {
      const screen = render(<AiScreen />);
      await screen.findByText("Context Loaded");
      fireEvent.changeText(screen.getByPlaceholderText("Type here..."), "Review dates");
      fireEvent.press(screen.getByText("Send"));

      expect(await screen.findByText("log: Date-only journal (10/5/2026)")).toBeTruthy();
      expect(screen.getByText("log: Midnight journal (10/5/2026)")).toBeTruthy();
      expect(screen.getByText("log: Whole-second journal (10/5/2026)")).toBeTruthy();
      expect(screen.getByText("task: Midnight event (10/4/2026)")).toBeTruthy();
      expect(screen.getByText("tool_run: Timed event (10/4/2026)")).toBeTruthy();
      expect(screen.getByText("log: Timed journal event (10/4/2026)")).toBeTruthy();
      expect(dateFormatter).toHaveBeenCalledWith(undefined, { timeZone: "UTC" });
      expect(dateFormatter).toHaveBeenCalledWith();
    } finally {
      dateFormatter.mockRestore();
    }
  });

  it.each(["not-a-date", "2026-02-30", "2026-02-30T00:00:00.000Z"])(
    "handles an invalid journal-reference date safely: %s",
    async (timestamp) => {
      mockAskPersonalAssistant.mockResolvedValue({
        success: true,
        reply: "The record has no usable date.",
        actions: [],
        referencedData: [{ type: "log", title: "Undated journal", timestamp }],
        proposedWrites: []
      });
      const screen = render(<AiScreen />);
      await screen.findByText("Context Loaded");
      fireEvent.changeText(screen.getByPlaceholderText("Type here..."), "Review dates");
      fireEvent.press(screen.getByText("Send"));

      expect(await screen.findByText("log: Undated journal (no date)")).toBeTruthy();
    }
  );

  it("sends the saved evidence id instead of the temporary picker id", async () => {
    mockAskPersonalAssistant.mockResolvedValue({
      success: true,
      reply: "I reviewed the saved photo.",
      actions: [],
      referencedData: [],
      proposedWrites: []
    });
    const screen = render(<AiScreen />);
    await waitFor(() => expect(screen.getByText("Context Loaded")).toBeTruthy());

    act(() => {
      mockMediaEvidencePickerProps.mock.calls.at(-1)?.[0]?.onChange?.([
        {
          id: "evidence-local-1",
          _id: "66aa00000000000000000001",
          assetType: "photo",
          originalUri: "/api/evidence-assets/uploads/66bb00000000000000000001/object",
          durableUrl: "/api/evidence-assets/uploads/66bb00000000000000000001/object",
          source: "library",
          purpose: "diagnosis",
          uploadStatus: "uploaded",
          aiUsable: true,
          qualityWarnings: []
        }
      ]);
    });
    fireEvent.changeText(screen.getByPlaceholderText("Type here..."), "review photo");
    fireEvent.press(screen.getByText("Send"));

    await waitFor(() =>
      expect(mockAskPersonalAssistant).toHaveBeenCalledWith(
        expect.objectContaining({
          evidenceAssetIds: ["66aa00000000000000000001"]
        })
      )
    );
  });

  it("fills a cannabis-aware quick question without spending a credit until Send", async () => {
    mockListPersonalPlants.mockResolvedValue([
      {
        id: "plant-1",
        growId: "grow-1",
        cropCommonName: "Cannabis",
        scientificName: "Cannabis sativa",
        growthProfile: { confirmationStatus: "user_confirmed" }
      }
    ]);
    mockAskPersonalAssistant.mockResolvedValue({
      success: true,
      reply: "The visible node is not conclusive yet.",
      actions: [],
      referencedData: [],
      proposedWrites: []
    });

    const screen = render(<AiScreen />);
    await waitFor(() => expect(screen.getByText("Context Loaded")).toBeTruthy());

    const question =
      "Male, female, intersex, or too early to tell? Explain exactly what is visible and what photo would confirm it.";
    fireEvent.press(screen.getByLabelText(`Use quick question: ${question}`));

    expect(screen.getByPlaceholderText("Type here...").props.value).toBe(question);
    expect(mockAskPersonalAssistant).not.toHaveBeenCalled();

    fireEvent.press(screen.getByText("Send"));
    await waitFor(() =>
      expect(mockAskPersonalAssistant).toHaveBeenCalledWith(
        expect.objectContaining({ message: question, growId: "grow-1" })
      )
    );
  });

  it("offers a crop-neutral plant-sex question without surfacing cannabis wording", () => {
    const questions = assistantQuickQuestions({
      workspaceType: "personal",
      cannabisContext: false
    });

    expect(questions).toContain(
      "Is this plant male, female, intersex, or too early to tell? Explain exactly what the photos support and what photo would confirm it."
    );
    expect(questions.join(" ")).not.toMatch(/cannabis|hemp|cultivar|strain/i);
    expect(questions).toContain(
      "What do these photos show, and what evidence is missing before you are confident?"
    );
  });

  it("recognizes canonical Personal and Commercial cannabis context shapes", () => {
    expect(textIncludesCannabisContext({ cropTypes: ["Cannabis"] })).toBe(true);
    expect(
      textIncludesCannabisContext({
        growInterests: { primary: ["hemp"], secondary: ["vegetables"] }
      })
    ).toBe(true);
    expect(textIncludesCannabisContext({ cropType: "Cannabis sativa" })).toBe(true);
    expect(textIncludesCannabisContext({ cropTypes: ["tomato"] })).toBe(false);
    expect(
      textIncludesCannabisContext({
        scientificName: "Cannabis sativa",
        growthProfile: { confirmationStatus: "user_confirmed" }
      })
    ).toBe(true);
  });

  it("does not expose cannabis questions from negative, unconfirmed, or rejected text", () => {
    expect(
      textIncludesCannabisContext({
        cropTypes: ["tomato"],
        notes: "This is not cannabis; compare the leaf shape only."
      })
    ).toBe(false);
    expect(textIncludesCannabisContext({ cropTypes: ["not cannabis"] })).toBe(false);
    expect(
      textIncludesCannabisContext({
        cropTypes: ["rose"],
        exclusions: ["cannabis"],
        rejectedCandidates: [{ scientificName: "Cannabis sativa" }]
      })
    ).toBe(false);
    expect(
      textIncludesCannabisContext({
        scientificName: "Cannabis sativa",
        growthProfile: { confirmationStatus: "needs_confirmation" }
      })
    ).toBe(false);
  });

  it("does not send a source video before extracted frames are ready", async () => {
    const screen = render(<AiScreen />);
    await waitFor(() => expect(screen.getByText("Context Loaded")).toBeTruthy());
    act(() => {
      mockMediaEvidencePickerProps.mock.calls.at(-1)?.[0]?.onChange?.([
        {
          id: "source-video",
          _id: "66aa00000000000000000009",
          assetType: "video",
          durableUrl: "/uploads/source-video.mov",
          source: "library",
          purpose: "other",
          uploadStatus: "uploaded",
          aiUsable: true,
          qualityWarnings: []
        }
      ]);
    });
    fireEvent.changeText(screen.getByPlaceholderText("Type here..."), "Male or female?");
    fireEvent.press(screen.getByText("Send"));
    await waitFor(() =>
      expect(screen.getByText(/no reviewable still frames are ready yet/i)).toBeTruthy()
    );
    expect(mockAskPersonalAssistant).not.toHaveBeenCalled();
  });

  it("sends the exact source-video and extracted-frame set for a visual question", async () => {
    mockAskPersonalAssistant.mockResolvedValueOnce({
      success: true,
      reply: "The visible nodes are not sufficient to confirm plant sex.",
      actions: [],
      referencedData: [],
      proposedWrites: []
    });
    const sourceVideoId = "66aa00000000000000000009";
    const frameIds = [
      "66aa00000000000000000010",
      "66aa00000000000000000011",
      "66aa00000000000000000012"
    ];
    const screen = render(<AiScreen />);
    await waitFor(() => expect(screen.getByText("Context Loaded")).toBeTruthy());
    act(() => {
      mockMediaEvidencePickerProps.mock.calls.at(-1)?.[0]?.onChange?.([
        {
          id: "source-video",
          _id: sourceVideoId,
          assetType: "video",
          durableUrl: "/uploads/source-video.mov",
          source: "library",
          purpose: "other",
          uploadStatus: "uploaded",
          aiUsable: true,
          qualityWarnings: []
        },
        ...frameIds.map((id, index) => ({
          id: `source-frame-${index + 1}`,
          _id: id,
          assetType: "photo",
          durableUrl: `/uploads/source-frame-${index + 1}.jpg`,
          source: "generated",
          purpose: "other",
          sourceVideoEvidenceAssetId: sourceVideoId,
          uploadStatus: "uploaded",
          aiUsable: true,
          qualityWarnings: []
        }))
      ]);
    });
    fireEvent.changeText(screen.getByPlaceholderText("Type here..."), "Male or female?");
    fireEvent.press(screen.getByText("Send"));

    await waitFor(() =>
      expect(mockAskPersonalAssistant).toHaveBeenCalledWith(
        expect.objectContaining({
          message: "Male or female?",
          evidenceAssetIds: [sourceVideoId, ...frameIds]
        })
      )
    );
  });

  it("requires confirmation before creating AI-suggested tasks", async () => {
    mockAskPersonalAssistant.mockResolvedValue({
      success: true,
      reply: "I drafted a follow-up task for your humidity issue.",
      proposedWrites: [
        {
          type: "create_task",
          payload: {
            title: "Check humidity pockets after lights out",
            description: "Inspect dense canopy and corners before the next dark cycle.",
            priority: "high",
            sourceObjectId: "assistant-thread-1"
          }
        }
      ],
      actions: [],
      referencedData: [],
      conversationId: "conversation-1",
      providerLabel: "GPT-assisted grow review"
    });

    const screen = render(<AiScreen />);

    await waitFor(() => expect(screen.getByText("Context Loaded")).toBeTruthy());

    fireEvent.changeText(
      screen.getByPlaceholderText("Type here..."),
      "turn this into a task"
    );
    fireEvent.press(screen.getByText("Send"));

    await waitFor(() =>
      expect(screen.getByText("Drafted actions require confirmation")).toBeTruthy()
    );
    await waitFor(() =>
      expect(screen.getByText("GPT-assisted grow review")).toBeTruthy()
    );
    expect(mockAskPersonalAssistant).toHaveBeenCalledWith(
      expect.objectContaining({
        growId: "grow-1",
        conversationId: undefined,
        evidenceAssetIds: []
      })
    );
    expect(mockCreatePersonalTask).not.toHaveBeenCalled();

    fireEvent.press(screen.getByLabelText("Confirm create_task"));

    await waitFor(() =>
      expect(mockCreatePersonalTask).toHaveBeenCalledWith({
        growId: "grow-1",
        linkedGrowId: "grow-1",
        title: "Check humidity pockets after lights out",
        description: "Inspect dense canopy and corners before the next dark cycle.",
        priority: "high",
        dueDate: undefined,
        allDay: true,
        calendarType: "ai_assistant_followup",
        sourceStage: "ai_suggested_action",
        sourceType: "ai_assistant",
        sourceObjectId: "assistant-thread-1",
        reminderPlan: undefined
      })
    );
    expect(screen.getByText("AI suggested task created.")).toBeTruthy();
  });

  it("loads Commercial grow context without leaking a Personal grow or task", async () => {
    mockAskPersonalAssistant.mockResolvedValue({
      success: true,
      intent: "sop_recommendation",
      reply: "I found one review-only procedure draft.",
      actions: [],
      referencedData: [],
      proposedWrites: [],
      sopRecommendations: [
        {
          key: "ipm_scouting_escalation",
          sourceVersion: 2,
          title: "IPM Scouting and Escalation",
          category: "ipm",
          summary: "A repeatable visual scouting record.",
          whyRecommended: "It matches the scouting request and selected grow.",
          checklist: [
            "Confirm the inspection scope.",
            "Separate observations from suspected causes."
          ],
          safetyNotes: "Do not diagnose from one sign or apply a treatment.",
          missingInformation: ["Confirm the reviewer and escalation threshold."],
          reviewStatus: "review_required"
        }
      ]
    });

    const screen = render(<AiScreen workspaceType="commercial" />);
    await waitFor(() => expect(screen.getByText("Context Loaded")).toBeTruthy());
    expect(mockMediaEvidencePickerProps).toHaveBeenLastCalledWith(
      expect.objectContaining({
        extractFramesFromVideo: true,
        videoWorkspaceType: "commercial",
        videoWorkspaceId: undefined,
        sourceContext: expect.objectContaining({ facilityId: undefined })
      })
    );

    fireEvent.press(screen.getByLabelText("Draft IPM Scouting and Escalation"));
    const composer = screen.getByPlaceholderText("Type here...");
    expect(composer.props.value).toContain("review-only SOP/checklist draft");
    expect(mockAskPersonalAssistant).not.toHaveBeenCalled();

    fireEvent.press(screen.getByText("Send"));
    await waitFor(() =>
      expect(screen.getByText("Review-only procedure drafts")).toBeTruthy()
    );
    expect(mockAskPersonalAssistant).toHaveBeenCalledWith(
      expect.objectContaining({
        growId: "commercial-grow-1",
        workspaceType: "commercial",
        context: expect.objectContaining({
          sopStarterLibrary: expect.arrayContaining([
            expect.objectContaining({
              key: "ipm_scouting_escalation",
              sourceVersion: 2
            })
          ])
        })
      })
    );
    expect(
      JSON.stringify(mockAskPersonalAssistant.mock.calls[0][0].context.sopStarterLibrary)
    ).not.toMatch(
      /facility (?:ipm plan|scale|approved|reviewer|quarantine|sanitation|emergency)/i
    );
    expect(screen.getByText(/starting points, not approved Facility SOPs/i)).toBeTruthy();

    fireEvent.press(
      screen.getByLabelText("Review IPM Scouting and Escalation as a task")
    );
    expect(mockCreatePersonalTask).not.toHaveBeenCalled();
    expect(
      screen.getByText(
        "Review the drafted task below. Nothing is saved until you confirm it."
      )
    ).toBeTruthy();

    fireEvent.press(screen.getByLabelText("Confirm create_task"));
    await waitFor(() =>
      expect(
        screen.getByText(
          "This Commercial task is still a review-only draft. It was not written to a Personal workspace."
        )
      ).toBeTruthy()
    );
    expect(mockCreatePersonalTask).not.toHaveBeenCalled();
  });

  it("loads the Facility inspection-readiness preset and its evidence context", async () => {
    mockSearchParams = { preset: "compliance" };
    mockAskPersonalAssistant.mockResolvedValue({
      success: true,
      reply: "Recorded audit coverage is present; SOP run evidence is missing.",
      actions: [],
      referencedData: [],
      proposedWrites: [
        {
          type: "create_task",
          payload: {
            title: "Review inspection evidence gaps",
            description: "Confirm the missing SOP run evidence.",
            priority: "medium",
            sourceObjectId: "facility-inspection-review"
          }
        }
      ]
    });

    const screen = render(<AiScreen workspaceType="facility" facilityId="facility-1" />);

    await waitFor(() =>
      expect(screen.getByText("Inspection Readiness Context")).toBeTruthy()
    );
    expect(mockMediaEvidencePickerProps).toHaveBeenLastCalledWith(
      expect.objectContaining({
        videoWorkspaceType: "facility",
        videoWorkspaceId: "facility-1",
        sourceContext: expect.objectContaining({ facilityId: "facility-1" })
      })
    );
    expect(screen.getByText("Audit logs: 36")).toBeTruthy();
    expect(screen.getByText("SOP runs: 0")).toBeTruthy();
    expect(mockListToolRuns).toHaveBeenCalledWith({
      workspaceType: "facility",
      facilityId: "facility-1"
    });
    expect(mockGetDiagnosisHistory).not.toHaveBeenCalled();
    expect(mockListNutrientRecipes).not.toHaveBeenCalled();
    expect(screen.queryByText("Build your first grow")).toBeNull();
    expect(screen.queryByText(/Crop context:/)).toBeNull();
    expect(screen.queryByText("AI procedure recommendations")).toBeNull();

    const composer = screen.getByPlaceholderText("Add notes for Inspection Readiness");
    expect(composer.props.value).toContain(
      "Review this Facility's current inspection readiness"
    );
    fireEvent.press(screen.getByText("Send"));

    await waitFor(() =>
      expect(mockAskPersonalAssistant).toHaveBeenCalledWith(
        expect.objectContaining({
          facilityId: "facility-1",
          workspaceType: "facility",
          context: expect.objectContaining({
            facilityPreset: "compliance",
            facilityCompliance: expect.objectContaining({
              counts: expect.objectContaining({ auditLogs: 36, sopRuns: 0 })
            })
          })
        })
      )
    );

    fireEvent.press(screen.getByLabelText("Confirm create_task"));
    await waitFor(() =>
      expect(mockCreateFacilityTask).toHaveBeenCalledWith("facility-1", {
        title: "Review inspection evidence gaps",
        description: "Confirm the missing SOP run evidence.",
        priority: "normal",
        dueAt: undefined,
        sourceType: "ai_assistant",
        sourceObjectId: "facility-inspection-review",
        reminderPlan: undefined
      })
    );
    expect(mockCreatePersonalTask).not.toHaveBeenCalled();
    expect(screen.getByText("AI suggested task created.")).toBeTruthy();
  });

  it("recognizes only supported Facility AI presets", () => {
    expect(facilityAiPresetFor("inventory")?.title).toBe("Inventory Risk");
    expect(facilityAiPresetFor("unknown")).toBeNull();
  });

  it("loads a provider-safe inventory projection for the Facility inventory preset", async () => {
    mockSearchParams = { preset: "inventory" };
    mockApiRequest.mockImplementation(async (path: string) => {
      if (path.includes("/business-inventory")) {
        return {
          items: [
            {
              id: "item-low",
              sku: "LOW-1",
              name: "Low item",
              unit: "bags",
              quantityOnHand: 2,
              reorderPoint: 4,
              vendor: "Private vendor",
              authorizedUnitCost: 19,
              currency: "usd",
              alerts: {
                lowStock: true,
                outOfStock: false,
                held: false,
                expiredLots: 0,
                expiringSoonLots: 1,
                lotQuantityExceedsItem: false,
                unallocatedQuantity: 0,
                sourceAgeDays: 2
              }
            }
          ]
        };
      }
      return [];
    });
    mockAskPersonalAssistant.mockResolvedValue({
      success: true,
      reply: "One recorded item is at or below its reorder point.",
      intent: "inventory_risk",
      actions: [],
      referencedData: [
        {
          type: "inventory_item",
          id: "item-low",
          title: "Low item"
        }
      ],
      proposedWrites: []
    });

    const screen = render(<AiScreen workspaceType="facility" facilityId="facility-1" />);

    await waitFor(() => expect(screen.getByText("Inventory Risk Context")).toBeTruthy());
    expect(screen.getByText("Inventory items: 1")).toBeTruthy();
    expect(screen.getByText("At or below reorder point: 1")).toBeTruthy();
    expect(screen.getByText("Evidence alerts: 1")).toBeTruthy();
    expect(screen.queryByLabelText(/Select AI grow/)).toBeNull();

    fireEvent.press(screen.getByText("Send"));
    await waitFor(() => expect(mockAskPersonalAssistant).toHaveBeenCalled());
    const request = mockAskPersonalAssistant.mock.calls.at(-1)?.[0];
    expect(request.context).toEqual(
      expect.objectContaining({
        facilityPreset: "inventory",
        inventoryItems: [
          expect.objectContaining({
            id: "item-low",
            sku: "LOW-1",
            quantityOnHand: 2,
            reorderPoint: 4,
            alerts: expect.objectContaining({ lowStock: true })
          })
        ]
      })
    );
    expect(request.context.inventoryItems[0]).not.toHaveProperty("vendor");
    expect(request.context.inventoryItems[0]).not.toHaveProperty("authorizedUnitCost");
    expect(request.context.inventoryItems[0]).not.toHaveProperty("currency");
    expect(screen.getByText("Referenced records")).toBeTruthy();
    expect(screen.getByText("inventory_item: Low item")).toBeTruthy();
  });
});
