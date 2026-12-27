import React from "react";
import { StyleSheet } from "react-native";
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
const mockCreatePersonalLog = jest.fn();
const mockCheckJournalSave = jest.fn();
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
jest.mock("@/auth/AuthContext", () => ({
  useOptionalAuth: () => ({ user: { id: "account" } })
}));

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
  checkJournalSave: (...args: any[]) => mockCheckJournalSave(...args),
  createPersonalLog: (...args: any[]) => mockCreatePersonalLog(...args),
  listPersonalLogs: (...args: any[]) => mockListPersonalLogs(...args)
}));

jest.mock("@/components/forms/CalendarDateField", () => {
  const { TextInput } = require("react-native");
  return ({ value, onChange, accessibilityLabel }: any) => (
    <TextInput
      accessibilityLabel={accessibilityLabel}
      value={value}
      onChangeText={onChange}
    />
  );
});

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
    mockCreatePersonalLog.mockResolvedValue({ id: "ai-log-1" });
    mockCheckJournalSave.mockResolvedValue({ status: "unconfirmed" });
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

  function attachSyntheticPhotos() {
    const photos = Array.from({ length: 6 }, (_, index) => ({
      id: `picker-${index}`,
      _id: `66aa0000000000000000000${index}`,
      assetType: "photo",
      originalUri: `/synthetic/${index}.jpg`,
      durableUrl: `/synthetic/${index}.jpg`,
      source: "library",
      purpose: "other",
      uploadStatus: "uploaded",
      aiUsable: true,
      qualityWarnings: []
    }));
    act(() => mockMediaEvidencePickerProps.mock.calls.at(-1)?.[0]?.onChange(photos));
    return photos;
  }

  it.each(["personal", "commercial", "facility"] as const)(
    "photo closeout: %s photo success does not turn exclusions into a grow-builder action",
    async (workspaceType) => {
      mockAskPersonalAssistant.mockResolvedValue({
        success: true,
        reply: "Visible observations: synthetic leaves.",
        actions: [],
        referencedData: [],
        proposedWrites: [],
        sopRecommendations: []
      });
      const screen = render(
        <AiScreen workspaceType={workspaceType} facilityId="facility-1" />
      );
      await screen.findByText("Context Loaded");
      const photos = attachSyntheticPhotos();
      fireEvent.changeText(
        screen.getByLabelText("Ask GrowPath AI"),
        "Describe the photos. Ignore unrelated grow records. Do not create tasks."
      );
      fireEvent.press(screen.getByLabelText("Send"));
      await screen.findByText("Visible observations: synthetic leaves.");
      expect(screen.queryByText("Review Build a Grow draft")).toBeNull();
      expect(screen.queryByText("Open tasks")).toBeNull();
      expect(mockAskPersonalAssistant).toHaveBeenCalledTimes(1);
      expect(mockAskPersonalAssistant.mock.calls[0][0].evidenceAssetIds).toEqual(
        photos.map((photo) => photo._id)
      );
      expect(mockCreatePersonalTask).not.toHaveBeenCalled();
      expect(mockCreateFacilityTask).not.toHaveBeenCalled();
      expect(mockMediaEvidencePickerProps.mock.calls.at(-1)?.[0]?.value).toEqual([]);
    }
  );

  it("photo closeout: explicit text-only grow creation keeps the reviewable entry without a write", async () => {
    mockAskPersonalAssistant.mockResolvedValue({
      success: true,
      reply: "Synthetic planning answer.",
      actions: []
    });
    const screen = render(<AiScreen />);
    await screen.findByText("Context Loaded");
    fireEvent.changeText(
      screen.getByLabelText("Ask GrowPath AI"),
      "Help me build an outdoor vegetable garden"
    );
    fireEvent.press(screen.getByLabelText("Send"));
    await screen.findByText("Synthetic planning answer.");
    expect(screen.getByText("Review Build a Grow draft")).toBeTruthy();
    expect(mockCreatePersonalTask).not.toHaveBeenCalled();
    expect(mockRouterPush).not.toHaveBeenCalled();
  });

  it.each(["personal", "commercial", "facility"] as const)(
    "photo failure recovery retains the question and all photos in %s without a fabricated answer or retry",
    async (workspaceType) => {
      const screen = render(
        <AiScreen workspaceType={workspaceType} facilityId="facility-1" />
      );
      await waitFor(() => expect(screen.getByText("Context Loaded")).toBeTruthy());
      const photos = attachSyntheticPhotos();
      const question = "Compare the visible features across these six leaves";
      fireEvent.changeText(screen.getByLabelText("Ask GrowPath AI"), question);
      fireEvent.press(screen.getByLabelText("Send"));
      await waitFor(() =>
        expect(
          screen.getByText("Photo request failed — no AI answer received")
        ).toBeTruthy()
      );
      expect(screen.getByLabelText("Ask GrowPath AI").props.value).toBe(question);
      expect(mockMediaEvidencePickerProps.mock.calls.at(-1)?.[0]?.value).toEqual(photos);
      expect(
        screen.getByText(/request outcome and credit charge could not be confirmed/)
      ).toBeTruthy();
      expect(screen.queryByText(/API fallback:/)).toBeNull();
      expect(screen.queryByText(/Next open task:/)).toBeNull();
      expect(mockAskPersonalAssistant).toHaveBeenCalledTimes(1);
      expect(mockAskPersonalAssistant.mock.calls[0][0].evidenceAssetIds).toEqual(
        photos.map((photo) => photo._id)
      );
      expect(mockCreatePersonalTask).not.toHaveBeenCalled();
      expect(mockCreateFacilityTask).not.toHaveBeenCalled();
    }
  );

  it("photo failure recovery reports zero charge only from an explicit server outcome", async () => {
    mockAskPersonalAssistant.mockRejectedValue(
      Object.assign(new Error("Photo analysis is busy"), { data: { aiCreditsUsed: 0 } })
    );
    const screen = render(<AiScreen />);
    await waitFor(() => expect(screen.getByText("Context Loaded")).toBeTruthy());
    attachSyntheticPhotos();
    fireEvent.changeText(screen.getByLabelText("Ask GrowPath AI"), "Review the leaves");
    fireEvent.press(screen.getByLabelText("Send"));
    await waitFor(() =>
      expect(screen.getByText(/server reports no AI credit used/)).toBeTruthy()
    );
    expect(screen.queryByText(/credit charge could not be confirmed/)).toBeNull();
    expect(mockAskPersonalAssistant).toHaveBeenCalledTimes(1);
  });

  it("photo failure recovery preserves a newer draft entered while the request was pending", async () => {
    let fail!: (error: Error) => void;
    mockAskPersonalAssistant.mockImplementation(
      () =>
        new Promise((_resolve, reject) => {
          fail = reject;
        })
    );
    const screen = render(<AiScreen />);
    await waitFor(() => expect(screen.getByText("Context Loaded")).toBeTruthy());
    const photos = attachSyntheticPhotos();
    fireEvent.changeText(screen.getByLabelText("Ask GrowPath AI"), "Original question");
    fireEvent.press(screen.getByLabelText("Send"));
    await waitFor(() => expect(mockAskPersonalAssistant).toHaveBeenCalledTimes(1));
    fireEvent.changeText(screen.getByLabelText("Ask GrowPath AI"), "New unsent draft");
    await act(async () => fail(new Error("Connection lost")));
    expect(screen.getByLabelText("Ask GrowPath AI").props.value).toBe("New unsent draft");
    expect(screen.getByText("Original question")).toBeTruthy();
    expect(mockMediaEvidencePickerProps.mock.calls.at(-1)?.[0]?.value).toEqual(photos);
  });

  it("photo failure recovery sends retained IDs only on an explicit retry and clears them after success", async () => {
    mockAskPersonalAssistant
      .mockRejectedValueOnce(
        Object.assign(new Error("Busy before dispatch"), { data: { aiCreditsUsed: 0 } })
      )
      .mockResolvedValueOnce({
        success: true,
        reply: "Synthetic reviewed result",
        providerLabel: "Synthetic provider"
      });
    const screen = render(<AiScreen />);
    await waitFor(() => expect(screen.getByText("Context Loaded")).toBeTruthy());
    const photos = attachSyntheticPhotos();
    fireEvent.changeText(screen.getByLabelText("Ask GrowPath AI"), "Review the leaves");
    fireEvent.press(screen.getByLabelText("Send"));
    await waitFor(() =>
      expect(screen.getByText(/server reports no AI credit used/)).toBeTruthy()
    );
    expect(mockAskPersonalAssistant).toHaveBeenCalledTimes(1);
    fireEvent.press(screen.getByLabelText("Send"));
    await waitFor(() =>
      expect(screen.getByText("Synthetic reviewed result")).toBeTruthy()
    );
    expect(mockAskPersonalAssistant).toHaveBeenCalledTimes(2);
    expect(mockAskPersonalAssistant.mock.calls[1][0].evidenceAssetIds).toEqual(
      photos.map((photo) => photo._id)
    );
    expect(mockMediaEvidencePickerProps.mock.calls.at(-1)?.[0]?.value).toEqual([]);
    expect(screen.getByLabelText("Ask GrowPath AI").props.value).toBe("");
  });

  it.each([
    ["task", "What is my next task?", "EAST_TASK", "WEST_TASK"],
    ["Journal", "What is my latest journal entry?", "EAST_LOG", "WEST_LOG"]
  ])("keeps the %s fallback on the selected grow across a manual switch", async (_kind, question, east, west) => {
    mockSearchParams = { growId: "grow-1" };
    mockListPersonalGrows.mockResolvedValue([
      { id: "grow-1", name: "East" },
      { id: "grow-2", name: "West" }
    ]);
    const globalTask = { id: "t0", growId: null, title: "GLOBAL_TASK", dueDate: "2026-12-01" };
    const eastTask = { id: "t1", growId: "grow-1", title: "EAST_TASK", dueDate: "2026-12-02" };
    const westTask = { id: "t2", growId: "grow-2", title: "WEST_TASK", dueDate: "2026-12-03" };
    mockListPersonalTasks.mockResolvedValue([
      globalTask, eastTask, westTask,
      { id: "t3", growId: "grow-2", title: "DONE_TASK", dueDate: "2026-11-30", completed: true }
    ]);
    mockListPersonalLogs.mockResolvedValue([
      { id: "l0", date: "2026-12-05", notes: "GLOBAL_LOG" },
      { id: "l1", growId: "grow-1", date: "2026-12-04", notes: "EAST_LOG" },
      { id: "l2", growId: "grow-2", date: "2026-12-03", notes: "WEST_LOG" },
      { id: "l3", growId: "grow-2", date: "2026-11-30", notes: "OLD_LOG" }
    ]);
    const screen = render(<AiScreen />);
    await screen.findByText("Context Loaded");
    fireEvent.changeText(screen.getByLabelText("Ask GrowPath AI"), question);
    fireEvent.press(screen.getByLabelText("Send"));
    const first = await screen.findByText(/API fallback:/);
    expect(first.props.children).toContain(east);
    expect(first.props.children).not.toMatch(/WEST_|GLOBAL_|DONE_TASK|OLD_LOG/);

    fireEvent.press(screen.getByLabelText("Select AI grow West"));
    fireEvent.press(await screen.findByText("Switch grow"));
    await screen.findByText("Context Loaded");
    expect(screen.getByLabelText("Select AI grow West").props.accessibilityState.checked).toBe(true);
    expect(screen.queryByText(/API fallback:/)).toBeNull();
    expect(screen.getByLabelText("Ask GrowPath AI").props.value).toBe(question);
    expect(mockAskPersonalAssistant).toHaveBeenCalledTimes(1);
    fireEvent.press(screen.getByLabelText("Send"));
    const second = await screen.findByText(/API fallback:/);
    expect(second.props.children).toContain(west);
    expect(second.props.children).not.toMatch(/EAST_|GLOBAL_|DONE_TASK|OLD_LOG/);

    // The existing online picker still keeps account-wide tasks alongside the selected grow.
    expect(mockAskPersonalAssistant).toHaveBeenCalledTimes(2);
    const request = mockAskPersonalAssistant.mock.calls[1][0];
    expect(request.growId).toBe("grow-2");
    expect(request.context.tasks).toEqual(expect.arrayContaining([globalTask, westTask]));
    expect(request.context.tasks).not.toContainEqual(eastTask);
    expect(mockCreatePersonalTask).not.toHaveBeenCalled();
    expect(mockCreatePersonalLog).not.toHaveBeenCalled();
  });

  it.each([
    ["task", "What is my next task?", "Task records are unavailable", "Tasks"],
    ["Journal", "What is my latest journal entry?", "Journal entries are unavailable", "Logs"]
  ])("does not report a failed %s read as an empty grow", async (kind, question, answer, label) => {
    mockSearchParams = { growId: "grow-1" };
    const reader = kind === "task" ? mockListPersonalTasks : mockListPersonalLogs;
    reader.mockRejectedValue(new Error("Private read error"));
    const screen = render(<AiScreen />);
    await screen.findByText("Context Loaded");
    expect(reader).toHaveBeenCalledWith({ requireCompleteList: true });
    expect(screen.getByText(label + ": unavailable")).toBeTruthy();
    expect(screen.queryByText(label + ": 0")).toBeNull();
    fireEvent.changeText(screen.getByLabelText("Ask GrowPath AI"), question);
    fireEvent.press(screen.getByLabelText("Send"));
    const reply = await screen.findByText(/API fallback:/);
    expect(reply.props.children).toContain(answer);
    expect(reply.props.children).not.toMatch(/Private read error|no open|no journal|couldn't find/i);
    expect(screen.getByLabelText("Ask GrowPath AI").props.value).toBe(question);
    expect(mockAskPersonalAssistant).toHaveBeenCalledTimes(1);
  });

  it("withholds global and unrelated tasks when no selected open task was loaded", async () => {
    mockSearchParams = { growId: "grow-1" };
    mockListPersonalTasks.mockResolvedValue([
      { id: "t1", title: "GLOBAL_TASK" },
      { id: "t2", growId: "grow-2", title: "FOREIGN_TASK" },
      { id: "t3", growId: "grow-1", title: "DONE_TASK", completed: true }
    ]);
    const screen = render(<AiScreen />);
    await screen.findByText("Context Loaded");
    fireEvent.changeText(screen.getByLabelText("Ask GrowPath AI"), "What is my next task?");
    fireEvent.press(screen.getByLabelText("Send"));
    const reply = await screen.findByText(/API fallback:/);
    expect(reply.props.children).toContain("couldn't find an open task for this grow in the loaded records");
    expect(reply.props.children).not.toMatch(/GLOBAL_TASK|FOREIGN_TASK|DONE_TASK|no open personal/i);
    expect(mockAskPersonalAssistant).toHaveBeenCalledTimes(1);
  });

  it.each(["next task", "latest journal entry"])(
    "requires a selected grow instead of returning any cached %s",
    async (subject) => {
      mockListPersonalGrows.mockResolvedValue([]);
      const screen = render(<AiScreen />);
      await screen.findByText("Context Loaded");
      fireEvent.changeText(screen.getByLabelText("Ask GrowPath AI"), "What is my " + subject + "?");
      fireEvent.press(screen.getByLabelText("Send"));
      const reply = await screen.findByText(/API fallback:/);
      expect(reply.props.children).toContain("Choose a grow");
      expect(reply.props.children).not.toMatch(/Inspect lowers|Canopy check|Next open task/);
      expect(mockAskPersonalAssistant).toHaveBeenCalledTimes(1);
    }
  );

  it("keeps a Journal request about a task in the selected grow on Assistant failure", async () => {
    mockSearchParams = { growId: "grow-1" };
    mockListPersonalLogs.mockResolvedValue([
      { growId: "grow-2", date: "2026-11-06", notes: "FOREIGN_NOTE" },
      { date: "2026-11-05", notes: "UNLINKED_NOTE" },
      { growId: "grow-1", date: "2026-11-03", notes: "OLDER_NOTE" },
      { growId: "grow-1", date: "2026-11-04T00:00:00.000Z", notes: "EAST_NOTE" }
    ]);
    const screen = render(<AiScreen />);
    await screen.findByText("Context Loaded");
    const question = "What is my latest journal entry about the next task?";
    fireEvent.changeText(screen.getByLabelText("Ask GrowPath AI"), question);
    fireEvent.press(screen.getByLabelText("Send"));
    const reply = await screen.findByText(/API fallback:/);
    expect(reply.props.children).toMatch(/EAST_NOTE/);
    expect(reply.props.children).toMatch(/cannot verify that this entry is linked to that task/i);
    expect(reply.props.children).not.toMatch(/FOREIGN_NOTE|UNLINKED_NOTE|OLDER_NOTE|Inspect lowers|Next open task/);
    expect(screen.getByLabelText("Ask GrowPath AI").props.value).toBe(question);
    expect(mockAskPersonalAssistant).toHaveBeenCalledTimes(1);
    expect(mockCreatePersonalTask).not.toHaveBeenCalled();
    expect(mockCreatePersonalLog).not.toHaveBeenCalled();
  });

  it.each(["empty", "unavailable", "unrelated"])(
    "avoids unrelated tasks and false empty claims when local Journal records are %s",
    async (kind) => {
      mockSearchParams = { growId: "grow-1" };
      if (kind === "unavailable") mockListPersonalLogs.mockRejectedValue(new Error("Unavailable"));
      else mockListPersonalLogs.mockResolvedValue(
        kind === "empty" ? [] : [{ growId: "grow-2", notes: "FOREIGN_NOTE" }]
      );
      const screen = render(<AiScreen />);
      await screen.findByText("Context Loaded");
      if (kind === "empty") expect(screen.getByText("Logs: 0")).toBeTruthy();
      const question = "Please show me my latest journal entry about the next task.";
      fireEvent.changeText(screen.getByLabelText("Ask GrowPath AI"), question);
      fireEvent.press(screen.getByLabelText("Send"));
      const reply = await screen.findByText(/API fallback:/);
      expect(reply.props.children).toMatch(
        kind === "unavailable"
          ? /Journal entries are unavailable/
          : /couldn't find a Journal entry for this grow in the loaded records/
      );
      expect(reply.props.children).not.toMatch(/FOREIGN_NOTE|Next open task|Inspect lowers|No journal entries are recorded/);
      expect(screen.getByLabelText("Ask GrowPath AI").props.value).toBe(question);
      expect(mockAskPersonalAssistant).toHaveBeenCalledTimes(1);
    }
  );

  it.each([
    ["Journal-only", "What is my latest journal entry?", "Canopy check", "Inspect lowers"],
    ["task-only", "What is my next task?", "Inspect lowers", "Canopy check"],
    ["task-first", "What is my next task about the latest journal entry?", "Inspect lowers", "Canopy check"]
  ])("preserves the %s local reply on Assistant failure", async (_name, question, expected, excluded) => {
    mockSearchParams = { growId: "grow-1" };
    const screen = render(<AiScreen />);
    await screen.findByText("Context Loaded");
    fireEvent.changeText(screen.getByLabelText("Ask GrowPath AI"), question);
    fireEvent.press(screen.getByLabelText("Send"));
    const reply = await screen.findByText(/API fallback:/);
    expect(reply.props.children).toContain(expected);
    expect(reply.props.children).not.toContain(excluded);
    expect(mockAskPersonalAssistant).toHaveBeenCalledTimes(1);
  });

  it("photo failure recovery also retains a failed text draft while labeling its local fallback", async () => {
    const screen = render(<AiScreen />);
    await waitFor(() => expect(screen.getByText("Context Loaded")).toBeTruthy());
    fireEvent.changeText(screen.getByLabelText("Ask GrowPath AI"), "what is next");
    fireEvent.press(screen.getByLabelText("Send"));
    await waitFor(() =>
      expect(screen.getByText(/Next open task: Inspect lowers/)).toBeTruthy()
    );
    expect(screen.getByText("Limited context answer - API unavailable")).toBeTruthy();
    expect(screen.getByLabelText("Ask GrowPath AI").props.value).toBe("what is next");
    expect(mockAskPersonalAssistant).toHaveBeenCalledTimes(1);
  });

  it.each(["personal", "commercial", "facility"] as const)(
    "keeps the whole %s assistant and composer in one mobile scroll area",
    async (workspaceType) => {
      const screen = render(
        <AiScreen workspaceType={workspaceType} facilityId="facility-1" />
      );
      await waitFor(() => expect(screen.getByText("Context Loaded")).toBeTruthy());

      const scroll = screen.getByTestId("ai-assistant-scroll");
      const content = within(scroll);
      expect(content.getByText("AI workspace options")).toBeTruthy();
      expect(content.getByText("Context Loaded")).toBeTruthy();
      expect(content.getByTestId("ai-assistant-composer")).toBeTruthy();
      expect(content.getByText("Attach grow evidence")).toBeTruthy();
      expect(content.getByText("Quick questions")).toBeTruthy();
      expect(content.getByLabelText("Ask GrowPath AI")).toBeTruthy();
      expect(content.getByLabelText("Send")).toBeTruthy();
      expect(content.getByText(/Sending a request uses/)).toBeTruthy();
      expect(scroll.props.keyboardShouldPersistTaps).toBe("handled");
      expect(scroll.props.keyboardDismissMode).toBe("on-drag");
      expect(mockAskPersonalAssistant).not.toHaveBeenCalled();
      expect(mockCreatePersonalTask).not.toHaveBeenCalled();
      expect(mockCreateFacilityTask).not.toHaveBeenCalled();
    }
  );

  it("bounds the mobile scroll viewport and wraps long quick questions", async () => {
    const screen = render(<AiScreen />);
    await waitFor(() => expect(screen.getByText("Context Loaded")).toBeTruthy());

    const scroll = screen.getByTestId("ai-assistant-scroll");
    expect(StyleSheet.flatten(scroll.props.style)).toMatchObject({
      flex: 1,
      minHeight: 0
    });
    expect(StyleSheet.flatten(scroll.props.contentContainerStyle)).toMatchObject({
      padding: 16,
      paddingBottom: 24
    });
    for (const question of screen.getAllByLabelText(/^Use quick question:/)) {
      expect(StyleSheet.flatten(question.props.style)).toMatchObject({
        maxWidth: "100%",
        flexShrink: 1
      });
    }
  });

  it("keeps a long reply and the reusable composer inside the mobile scroll area", async () => {
    const reply = "Recorded observations remain available for review. ".repeat(80).trim();
    mockAskPersonalAssistant.mockResolvedValue({
      success: true,
      reply,
      actions: [],
      referencedData: [],
      proposedWrites: []
    });
    const screen = render(<AiScreen />);
    await waitFor(() => expect(screen.getByText("Context Loaded")).toBeTruthy());
    fireEvent.changeText(screen.getByLabelText("Ask GrowPath AI"), "Review my grow");
    fireEvent.press(screen.getByLabelText("Send"));

    await waitFor(() => expect(screen.getByText(reply)).toBeTruthy());
    const content = within(screen.getByTestId("ai-assistant-scroll"));
    expect(content.getByText(reply)).toBeTruthy();
    expect(content.getByLabelText("Ask GrowPath AI")).toBeTruthy();
    expect(content.getByLabelText("Send")).toBeTruthy();
    fireEvent.changeText(content.getByLabelText("Ask GrowPath AI"), "Follow-up draft");
    expect(content.getByLabelText("Send").props.accessibilityState).toEqual({
      disabled: false,
      busy: false
    });
    expect(mockAskPersonalAssistant).toHaveBeenCalledTimes(1);
    expect(mockCreatePersonalTask).not.toHaveBeenCalled();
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

  it("keeps useful AI context when one source is unavailable", async () => {
    mockListPersonalLogs.mockRejectedValue(new Error("logs unavailable"));

    const screen = render(<AiScreen />);

    await waitFor(() => expect(screen.getByText("Context Loaded")).toBeTruthy());
    expect(screen.getByText("Grows: 1")).toBeTruthy();
    expect(screen.getByText("Logs: unavailable")).toBeTruthy();
    expect(screen.queryByText("Logs: 0")).toBeNull();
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
        plantId: undefined,
        linkedPlantId: undefined,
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

  it("reviews full journal details, corrects the date, and retains edits after a failed save", async () => {
    mockListPersonalPlants.mockResolvedValue([
      { id: "plant-1", growId: "grow-1", name: "Selected male" }
    ]);
    mockAskPersonalAssistant.mockResolvedValue({
      success: true,
      reply: "Review this journal draft",
      proposedWrites: [
        {
          type: "draft_log",
          payload: {
            title: "AI grow summary",
            notes: "Uncorrected notes",
            date: "2026-12-30"
          }
        }
      ]
    });
    const screen = render(<AiScreen />);
    await screen.findByText("Context Loaded");
    fireEvent.changeText(
      screen.getByLabelText("Ask GrowPath AI"),
      "Prepare a journal draft"
    );
    fireEvent.press(screen.getByLabelText("Send"));
    await screen.findByLabelText("AI draft details");
    fireEvent.changeText(
      screen.getByLabelText("AI draft details"),
      "Corrected recorded observation"
    );
    fireEvent.changeText(screen.getByLabelText("AI journal entry date"), "2026-11-30");
    fireEvent.press(await screen.findByLabelText("Run tool for Selected male"));
    expect(mockCreatePersonalLog).not.toHaveBeenCalled();
    mockCreatePersonalLog.mockResolvedValueOnce(null);
    fireEvent.press(screen.getByLabelText("Confirm draft_log"));
    await screen.findByText("Unable to create AI drafted log.");
    expect(screen.getByLabelText("AI draft details").props.value).toBe(
      "Corrected recorded observation"
    );
    fireEvent.press(screen.getByLabelText("Confirm draft_log"));
    await screen.findByText("AI drafted log saved.");
    expect(mockCreatePersonalLog).toHaveBeenLastCalledWith(
      expect.objectContaining({
        growId: "grow-1",
        plantId: "plant-1",
        linkedPlantId: "plant-1",
        date: "2026-11-30",
        notes: "Corrected recorded observation"
      })
    );
    expect(mockCreatePersonalLog.mock.calls[0][0].clientSaveKey).toBe(
      mockCreatePersonalLog.mock.calls[1][0].clientSaveKey
    );
    expect(screen.queryByLabelText("Confirm draft_log")).toBeNull();
  });

  it("carries edited Assistant notes and source dates into the existing feeding planner without saving", async () => {
    const {
      getFeedingScheduleDraft
    } = require("@/features/personal/tools/feedingScheduleDraft");
    mockAskPersonalAssistant.mockResolvedValue({
      success: true,
      reply: "Estimated feeding plan",
      intent: "feeding",
      actions: [
        {
          label: "Open tools",
          href: "/home/personal/tools"
        }
      ],
      proposedWrites: [
        { type: "draft_log", payload: { title: "Plan", notes: "Original" } }
      ]
    });
    const screen = render(<AiScreen />);
    await screen.findByText("Context Loaded");
    fireEvent.changeText(
      screen.getByLabelText("Ask GrowPath AI"),
      "Review my feeding schedule"
    );
    fireEvent.press(screen.getByLabelText("Send"));
    await screen.findByLabelText("AI draft details");
    fireEvent.changeText(
      screen.getByLabelText("AI draft details"),
      "Reviewed plan with corrected flowering window"
    );
    fireEvent.changeText(
      screen.getByLabelText("AI draft title"),
      "Reviewed schedule title"
    );
    fireEvent.changeText(screen.getByLabelText("AI journal entry date"), "2026-11-30");
    fireEvent.press(screen.getByLabelText("Review feeding schedule"));
    const href = mockRouterPush.mock.calls.at(-1)[0];
    expect(href.pathname).toBe("/home/personal/tools/feeding-schedule");
    const carried = getFeedingScheduleDraft(
      href.params.assistantDraftId,
      "grow-1",
      "account"
    );
    expect(carried.notes).toBe("Reviewed plan with corrected flowering window");
    expect(carried.title).toBe("Reviewed schedule title");
    expect(carried.journalDate).toBe("2026-11-30");
    expect(carried.recordedDates[0].label).toContain("not proof of feeding");
    expect(JSON.stringify(href)).not.toContain("corrected flowering");
    expect(mockCreatePersonalLog).not.toHaveBeenCalled();
    expect(mockCreatePersonalTask).not.toHaveBeenCalled();
  });

  it("requires a chosen journal date and does not replace missing dates with today", async () => {
    mockAskPersonalAssistant.mockResolvedValue({
      success: true,
      reply: "Review",
      proposedWrites: [
        { type: "draft_log", payload: { title: "Plan", notes: "No recorded date" } }
      ]
    });
    const screen = render(<AiScreen />);
    await screen.findByText("Context Loaded");
    fireEvent.changeText(screen.getByLabelText("Ask GrowPath AI"), "Draft a log");
    fireEvent.press(screen.getByLabelText("Send"));
    fireEvent.press(await screen.findByLabelText("Confirm draft_log"));
    await screen.findByText("Choose the journal entry date before saving.");
    expect(mockCreatePersonalLog).not.toHaveBeenCalled();
  });

  it.each(["lookup", "conflict"])(
    "recovers an earlier Assistant journal save after a lost response and edited retry via %s",
    async (path) => {
      const logId = "aaaaaaaaaaaaaaaaaaaaaaaa";
      mockCreatePersonalLog.mockRejectedValueOnce(new Error("Response lost"));
      if (path === "lookup")
        mockCheckJournalSave.mockResolvedValue({ status: "saved", logId });
      else
        mockCreatePersonalLog.mockRejectedValueOnce(
          Object.assign(new Error("An earlier version was saved"), {
            code: "PERSONAL_LOG_SAVE_CONFLICT",
            data: { logId }
          })
        );
      mockAskPersonalAssistant.mockResolvedValue({
        success: true,
        reply: "Review the journal",
        proposedWrites: [
          {
            type: "draft_log",
            payload: { title: "Plan", notes: "Version one", date: "2026-11-29" }
          }
        ]
      });
      const screen = render(<AiScreen />);
      await screen.findByText("Context Loaded");
      fireEvent.changeText(screen.getByLabelText("Ask GrowPath AI"), "Prepare a log");
      fireEvent.press(screen.getByLabelText("Send"));
      fireEvent.press(await screen.findByLabelText("Confirm draft_log"));
      await screen.findByLabelText("Check earlier save");
      fireEvent.changeText(
        screen.getByLabelText("AI draft details"),
        "Version two retained for review"
      );
      fireEvent.changeText(screen.getByLabelText("AI journal entry date"), "2026-11-30");
      fireEvent.press(screen.getByLabelText("Confirm draft_log"));
      fireEvent.press(await screen.findByLabelText("Open saved entry"));
      expect(mockRouterPush).toHaveBeenLastCalledWith(`/home/personal/logs/${logId}`);
      expect(screen.getByLabelText("AI draft details").props.value).toBe(
        "Version two retained for review"
      );
      expect(screen.getByLabelText("AI journal entry date").props.value).toBe(
        "2026-11-30"
      );
      expect(mockCreatePersonalLog).toHaveBeenCalledTimes(path === "lookup" ? 1 : 2);
      expect(mockCheckJournalSave).toHaveBeenCalledWith(
        "grow-1",
        mockCreatePersonalLog.mock.calls[0][0].clientSaveKey
      );
      if (path === "conflict")
        expect(mockCreatePersonalLog.mock.calls[1][0].clientSaveKey).toBe(
          mockCreatePersonalLog.mock.calls[0][0].clientSaveKey
        );
    }
  );

  it("carries the reviewed fields into the planner after the journal draft was saved", async () => {
    const {
      getFeedingScheduleDraft
    } = require("@/features/personal/tools/feedingScheduleDraft");
    mockListPersonalPlants.mockResolvedValue([
      { id: "plant-1", growId: "grow-1", name: "Selected male" }
    ]);
    mockAskPersonalAssistant.mockResolvedValue({
      success: true,
      intent: "feeding",
      reply: "Original unreviewed answer",
      actions: [{ label: "Open tools", href: "/home/personal/tools" }],
      proposedWrites: [
        {
          type: "draft_log",
          payload: { title: "Original", notes: "Original", date: "2026-12-30" }
        }
      ]
    });
    const screen = render(<AiScreen />);
    await screen.findByText("Context Loaded");
    fireEvent.changeText(screen.getByLabelText("Ask GrowPath AI"), "Review feeding");
    fireEvent.press(screen.getByLabelText("Send"));
    await screen.findByLabelText("AI draft details");
    fireEvent.changeText(screen.getByLabelText("AI draft title"), "Reviewed title");
    fireEvent.changeText(
      screen.getByLabelText("AI draft details"),
      "Reviewed saved plan"
    );
    fireEvent.changeText(screen.getByLabelText("AI journal entry date"), "2026-11-30");
    fireEvent.press(await screen.findByLabelText("Run tool for Selected male"));
    fireEvent.press(screen.getByLabelText("Confirm draft_log"));
    await screen.findByText("AI drafted log saved.");
    expect(screen.queryByLabelText("AI draft details")).toBeNull();
    fireEvent.press(screen.getByLabelText("Review feeding schedule"));
    const href = mockRouterPush.mock.calls.at(-1)[0];
    expect(
      getFeedingScheduleDraft(href.params.assistantDraftId, "grow-1", "account")
    ).toMatchObject({
      title: "Reviewed title",
      notes: "Reviewed saved plan",
      journalDate: "2026-11-30",
      plantId: "plant-1"
    });
    expect(href.params.plantId).toBe("plant-1");
    expect(mockCreatePersonalLog).toHaveBeenCalledTimes(1);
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
