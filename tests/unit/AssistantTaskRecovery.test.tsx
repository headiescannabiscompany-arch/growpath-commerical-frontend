import { act, renderHook, waitFor } from "@testing-library/react-native";
import { Platform } from "react-native";

import { useAssistantTaskSave } from "@/features/personal/tools/AssistantTaskRecovery";

const mockApi = jest.fn();
const mockStorage = new Map<string, string>();
const version = "personal-task-create-v1";
const taskId = "000000000000000000000022";
const plantId = "000000000000000000000033";
const dedicated = "/api/personal/tasks/assistant-keyed";
const os = Object.getOwnPropertyDescriptor(Platform, "OS")!;
const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");

jest.mock("@/api/apiRequest", () => ({ apiRequest: (...args: any[]) => mockApi(...args) }));
jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: {
    getItem: () => { throw new Error("Web must use tab-scoped storage."); }
  }
}));

const draft = {
  growId: "greenhouse",
  linkedGrowId: "greenhouse",
  plantId,
  linkedPlantId: plantId,
  title: "Review recorded conditions",
  description: "Owner-reviewed task text",
  priority: "medium" as const,
  sourceType: "ai_assistant" as const,
  sourceObjectId: "sop-starter:example:v1",
  dueDate: "2026-12-20",
  allDay: true,
  calendarType: "ai_assistant_followup",
  sourceStage: "ai_suggested_action"
};

const unconfirmed = { receiptVersion: version, status: "unconfirmed" };
const saved = { receiptVersion: version, status: "saved", taskId };
const missingWriter = {
  status: 404,
  code: "NOT_FOUND",
  data: { success: false, error: { code: "NOT_FOUND", message: "Not found" } }
};
const taskResponse = {
  success: true,
  receiptVersion: version,
  task: { id: taskId, growId: "greenhouse", plantId, sourceType: "ai_assistant" }
};

function renderRecovery() {
  return renderHook(
    ({ accountId, token, growId }: { accountId: string; token: string; growId: string }) =>
      useAssistantTaskSave(accountId, token, growId),
    { initialProps: { accountId: "viewer-1", token: "auth-1", growId: "greenhouse" } }
  );
}

beforeEach(() => {
  mockApi.mockReset();
  mockStorage.clear();
  Object.defineProperty(Platform, "OS", { configurable: true, value: "web" });
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      sessionStorage: {
        getItem: (key: string) => mockStorage.get(key) ?? null,
        setItem: (key: string, value: string) => { mockStorage.set(key, value); },
        removeItem: (key: string) => { mockStorage.delete(key); }
      }
    }
  });
});

afterEach(() => {
  Object.defineProperty(Platform, "OS", os);
  if (originalWindow) Object.defineProperty(globalThis, "window", originalWindow);
  else Reflect.deleteProperty(globalThis, "window");
});

it("saves an explicitly confirmed direct task using a scoped reference and the dedicated route", async () => {
  mockApi.mockResolvedValueOnce(unconfirmed).mockImplementationOnce(async (path, options) => {
    expect(path).toBe(dedicated);
    expect(options).toMatchObject({
      method: "POST",
      retries: 0,
      redirect: "error",
      headers: { Authorization: "Bearer auth-1", "Idempotency-Key": expect.any(String) },
      body: draft
    });
    expect(JSON.parse([...mockStorage.values()][0])).toEqual({
      key: options.headers["Idempotency-Key"], plantId, mayHaveDispatched: true
    });
    return taskResponse;
  });
  const { result } = await renderRecovery();
  await act(async () => { await Promise.resolve(); });
  await act(async () => { expect(await result.current.confirm(draft, 1)).toBe(true); });
  expect(mockApi).toHaveBeenCalledTimes(2);
  expect(mockStorage.size).toBe(0);
  await act(async () => { expect(await result.current.confirm(draft, 1)).toBe(false); });
  expect(mockApi).toHaveBeenCalledTimes(2);
});

it("checks and retries the exact original review rather than edits made after uncertainty", async () => {
  mockApi.mockResolvedValueOnce(unconfirmed)
    .mockRejectedValueOnce(new Error("Lost response"))
    .mockResolvedValueOnce(unconfirmed)
    .mockResolvedValueOnce(unconfirmed)
    .mockResolvedValueOnce(taskResponse);
  const { result } = await renderRecovery();
  await act(async () => { await Promise.resolve(); });
  await act(async () => { await result.current.confirm(draft, 1); });
  expect(result.current.recovery?.phase).toBe("pending");
  await act(async () => {
    await result.current.confirm({ ...draft, description: "Different later edits" }, 1);
  });
  expect(mockApi).toHaveBeenCalledTimes(2);

  await act(async () => { await result.current.check(); });
  expect(result.current.recovery?.phase).toBe("unconfirmed");
  expect(result.current.canRetry).toBe(true);
  await act(async () => { await result.current.check(true); });
  expect(result.current.recovery?.phase).toBe("saved");
  const posts = mockApi.mock.calls.filter(([path]) => path === dedicated);
  expect(posts).toHaveLength(2);
  expect(posts[1][1].headers).toEqual(posts[0][1].headers);
  expect(posts[1][1].body).toEqual(draft);
});

it("checks an earlier task after reload without replaying a draft it can no longer recover", async () => {
  mockApi.mockResolvedValueOnce(unconfirmed)
    .mockRejectedValueOnce(new Error("Lost response"))
    .mockResolvedValueOnce(unconfirmed)
    .mockResolvedValueOnce(saved);
  const first = await renderRecovery();
  await act(async () => { await Promise.resolve(); });
  await act(async () => { await first.result.current.confirm(draft, 1); });
  await first.unmount();
  const reopened = await renderRecovery();
  await waitFor(() => expect(reopened.result.current.recovery?.phase).toBe("pending"));
  await act(async () => { await reopened.result.current.check(true); });
  expect(reopened.result.current.recovery?.phase).toBe("unconfirmed");
  expect(reopened.result.current.canRetry).toBe(false);
  await act(async () => { await reopened.result.current.check(); });
  expect(reopened.result.current.recovery?.phase).toBe("saved");
  expect(mockApi.mock.calls.filter(([path]) => path === dedicated)).toHaveLength(1);
  await act(async () => { await reopened.result.current.dismiss(); });
  expect(mockStorage.size).toBe(0);
});

it("does not show the previous account’s receipt or dispatch after an account switch", async () => {
  let finishStatus: ((value: typeof unconfirmed) => void) | undefined;
  mockApi.mockImplementationOnce(() => new Promise((resolve) => { finishStatus = resolve; }));
  const screen = await renderRecovery();
  await act(async () => { await Promise.resolve(); });
  let first: Promise<boolean | undefined>;
  await act(async () => { first = screen.result.current.confirm(draft, 1); });
  await waitFor(() => expect(finishStatus).toBeDefined());
  await screen.rerender({ accountId: "viewer-2", token: "auth-2", growId: "greenhouse" });
  await act(async () => {
    finishStatus?.(unconfirmed);
    await first!;
  });
  expect(screen.result.current.recovery).toBeNull();
  expect(mockApi).toHaveBeenCalledTimes(1);
  expect(mockStorage.size).toBe(0);
});

it("lets the owner discard a durable reference that never reached the dispatch step", async () => {
  const slot = `personal-assistant-task-v1:${JSON.stringify(["viewer-1", "greenhouse"])}`;
  mockStorage.set(slot, JSON.stringify({
    key: "00000000-0000-4000-8000-000000000001",
    plantId,
    mayHaveDispatched: false
  }));
  const { result } = await renderRecovery();
  await waitFor(() => expect(result.current.recovery?.phase).toBe("prepared"));
  await act(async () => { await result.current.dismiss(); });
  expect(mockStorage.size).toBe(0);
  expect(mockApi).not.toHaveBeenCalled();
});

it.each([
  ["unmatched route", missingWriter],
  ["rejected grow or plant", {
    status: 404,
    code: "PERSONAL_TASK_SAVE_NOT_FOUND",
    data: { success: false, error: { code: "PERSONAL_TASK_SAVE_NOT_FOUND", message: "The selection is unavailable." } }
  }]
])("treats the exact initial %s rejection as unsaved and never falls back", async (_label, failure) => {
  mockApi.mockResolvedValueOnce(unconfirmed).mockRejectedValueOnce(failure);
  const { result } = await renderRecovery();
  await act(async () => { await Promise.resolve(); });
  await act(async () => { await result.current.confirm(draft, 1); });
  expect(mockApi.mock.calls[0][0]).toMatch(/^\/api\/personal\/tasks\/assistant-save-status\//);
  expect(mockApi.mock.calls[1][0]).toBe(dedicated);
  expect(result.current.recovery?.phase).toBe("prepared");
  await act(async () => { await result.current.dismiss(); });
  expect(mockStorage.size).toBe(0);
  expect(mockApi).toHaveBeenCalledTimes(2);
});

it("keeps an earlier uncertain POST pending when a subsequent retry has no matching route", async () => {
  mockApi.mockResolvedValueOnce(unconfirmed)
    .mockRejectedValueOnce(new Error("Lost response"))
    .mockResolvedValueOnce(unconfirmed)
    .mockRejectedValueOnce(missingWriter);
  const { result } = await renderRecovery();
  await act(async () => { await Promise.resolve(); });
  await act(async () => { await result.current.confirm(draft, 1); });
  await act(async () => { await result.current.check(true); });
  expect(result.current.recovery?.phase).toBe("pending");
  expect(JSON.parse([...mockStorage.values()][0]).mayHaveDispatched).toBe(true);
  await act(async () => { await result.current.dismiss(); });
  expect(mockStorage.size).toBe(1);
});
