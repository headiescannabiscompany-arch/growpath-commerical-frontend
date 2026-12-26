import { act, renderHook, waitFor } from "@testing-library/react-native";
import { AppState, Platform } from "react-native";
import { checkJournalSave, confirmJournalText, createPersonalLog } from "@/api/logs";
import { apiRequest } from "@/api/apiRequest";
import { getToken } from "@/auth/tokenStore";
import { useJournalTextQueue } from "@/features/personal/logs/useJournalTextQueue";
import {
  journalDeviceDraftScope,
  readJournalDeviceDraft,
  type JournalDraftText
} from "@/features/personal/logs/journalDeviceDraft";
import * as browserJournalStore from "@/features/personal/logs/journalBrowserStore";
import {
  enqueueJournalText,
  journalTextQueueScope,
  readJournalTextQueue,
  syncJournalTextQueue
} from "@/features/personal/logs/journalTextQueue";

const mockStorage = new Map<string, string>();
let mockApiUrl = "https://synthetic-env-a.invalid";
jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: {
    getItem: async (key: string) => mockStorage.get(key) ?? null,
    setItem: async (key: string, value: string) => {
      mockStorage.set(key, value);
    },
    removeItem: async (key: string) => {
      mockStorage.delete(key);
    }
  }
}));
jest.mock("@/api/apiRequest", () => ({
  get API_URL() {
    return mockApiUrl;
  },
  apiRequest: jest.fn()
}));
jest.mock("@/auth/tokenStore", () => ({ getToken: jest.fn() }));

const key = "00000000-0000-4000-8000-000000000001";
const anotherKey = "00000000-0000-4000-8000-000000000002";
const logId = "a".repeat(24);
const draft: JournalDraftText = {
  title: "Patio observation",
  date: "2026-12-05",
  logType: "environment",
  notes: "Private synthetic observation"
};
const scope = journalTextQueueScope("owner-a", "grow-a")!;
const accountB = journalTextQueueScope("owner-b", "grow-a")!;
const growB = journalTextQueueScope("owner-a", "grow-b")!;
const request = apiRequest as jest.Mock;
const readToken = getToken as jest.Mock;

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((ready) => {
    resolve = ready;
  });
  return { promise, resolve };
}

beforeEach(() => {
  mockStorage.clear();
  mockApiUrl = "https://synthetic-env-a.invalid";
  request.mockReset();
  readToken.mockReset();
});

it("persists only explicitly queued text and separates the same grow across accounts", async () => {
  await enqueueJournalText(scope, draft, key);
  await enqueueJournalText(scope, draft, key);
  expect(await readJournalTextQueue(scope)).toEqual([
    { ...draft, saveKey: key, status: "pending", attempted: false }
  ]);
  expect(await readJournalTextQueue(accountB)).toEqual([]);
  expect(await readJournalTextQueue(growB)).toEqual([]);
  expect(journalTextQueueScope(undefined, "grow-a")).toBeNull();
  expect(request).not.toHaveBeenCalled();
});

it("coalesces concurrent drains and reconciles a lost success on reopen without posting again", async () => {
  await enqueueJournalText(scope, draft, key);
  const create = jest.fn().mockRejectedValueOnce(new Error("Lost response"));
  const check = jest.fn().mockResolvedValue({ status: "saved", logId });
  const transport = { canContinue: () => true, verify: jest.fn().mockResolvedValue(true), create, check };
  await Promise.all([
    syncJournalTextQueue(scope, transport),
    syncJournalTextQueue(scope, transport)
  ]);
  expect(create).toHaveBeenCalledTimes(1);
  expect(await readJournalTextQueue(scope)).toMatchObject([
    { saveKey: key, attempted: true, status: "failed", failure: "retry" }
  ]);
  await syncJournalTextQueue(scope, transport);
  expect(check).toHaveBeenCalledWith(key);
  expect(create).toHaveBeenCalledTimes(1);
  expect(await readJournalTextQueue(scope)).toMatchObject([
    { saveKey: key, status: "synced", logId, notes: "" }
  ]);
});

it("retries an unconfirmed delivery with exactly the same idempotency key and text", async () => {
  await enqueueJournalText(scope, draft, key);
  const create = jest
    .fn()
    .mockRejectedValueOnce(new Error("Offline"))
    .mockResolvedValueOnce(logId);
  const check = jest.fn().mockResolvedValue({ status: "unconfirmed" });
  const transport = { canContinue: () => true, verify: jest.fn().mockResolvedValue(true), create, check };
  await syncJournalTextQueue(scope, transport);
  await syncJournalTextQueue(scope, transport);
  expect(create.mock.calls[0][0]).toMatchObject({ ...draft, saveKey: key });
  expect(create.mock.calls[1][0]).toMatchObject({ ...draft, saveKey: key });
  expect(check).toHaveBeenCalledTimes(1);
  expect((await readJournalTextQueue(scope))[0].status).toBe("synced");
});

it("does not send for another account or continue a pending lookup after sign-out", async () => {
  await enqueueJournalText(scope, draft, key);
  await enqueueJournalText(accountB, { ...draft, title: "Other scope" }, anotherKey);
  const transportB = {
    verify: jest.fn(),
    canContinue: () => true,
    create: jest.fn().mockResolvedValue(logId),
    check: jest.fn()
  };
  await syncJournalTextQueue(accountB, transportB);
  expect(transportB.create).toHaveBeenCalledWith(
    expect.objectContaining({ saveKey: anotherKey })
  );
  expect((await readJournalTextQueue(scope))[0].attempted).toBe(false);

  let authenticated = true;
  const lookup = deferred<{ status: "unconfirmed" }>();
  const checking = deferred<void>();
  const create = jest.fn().mockRejectedValueOnce(new Error("Offline"));
  const transportA = {
    verify: jest.fn(),
    canContinue: () => authenticated,
    create,
    check: jest.fn(() => {
      checking.resolve();
      return lookup.promise;
    })
  };
  await syncJournalTextQueue(scope, transportA);
  const retry = syncJournalTextQueue(scope, transportA);
  await checking.promise;
  authenticated = false;
  lookup.resolve({ status: "unconfirmed" });
  await retry;
  expect(create).toHaveBeenCalledTimes(1);
  expect((await readJournalTextQueue(scope))[0].status).toBe("failed");
});

it("keeps a removed receipt visible without recreating its journal entry", async () => {
  await enqueueJournalText(scope, draft, key);
  const create = jest.fn().mockRejectedValueOnce(new Error("Response uncertain"));
  const check = jest.fn().mockResolvedValue({ status: "removed" });
  const transport = { canContinue: () => true, verify: jest.fn().mockResolvedValue(true), create, check };
  await syncJournalTextQueue(scope, transport);
  await syncJournalTextQueue(scope, transport);
  await syncJournalTextQueue(scope, transport);
  expect(create).toHaveBeenCalledTimes(1);
  expect(check).toHaveBeenCalledTimes(1);
  expect((await readJournalTextQueue(scope))[0]).toMatchObject({
    status: "failed",
    failure: "removed"
  });
});

it("uses the original journal routes with the same explicit account bearer and operation key", async () => {
  readToken.mockResolvedValue("synthetic-owner-bearer");
  request
    .mockResolvedValueOnce({ success: true, log: { id: logId, growId: "grow-a" } })
    .mockResolvedValueOnce({ status: "saved", logId });
  const session = {
    bearer: "synthetic-owner-bearer",
    signal: new AbortController().signal
  };
  await createPersonalLog(
    { growId: "grow-a", title: draft.title, clientSaveKey: key },
    session
  );
  await checkJournalSave("grow-a", key, session);
  expect(request).toHaveBeenNthCalledWith(
    1,
    "/api/personal/logs",
    expect.objectContaining({
      headers: { "Idempotency-Key": key, Authorization: "Bearer synthetic-owner-bearer" },
      auth: false,
      signal: session.signal,
      expectedStatus: [200, 201],
      body: { growId: "grow-a", title: draft.title }
    })
  );
  expect(request).toHaveBeenNthCalledWith(
    2,
    "/api/personal/logs/save-status/" + key,
    expect.objectContaining({
      expectedStatus: 200,
      params: { growId: "grow-a" },
      headers: { Authorization: "Bearer synthetic-owner-bearer" }
    })
  );
});

it("refuses stale or aborted credentials before a journal request can dispatch", async () => {
  readToken.mockResolvedValue("different-account-bearer");
  const controller = new AbortController();
  const session = { bearer: "synthetic-owner-bearer", signal: controller.signal };
  await expect(
    createPersonalLog(
      { growId: "grow-a", title: draft.title, clientSaveKey: key },
      session
    )
  ).rejects.toThrow(/session changed/);
  readToken.mockResolvedValue(session.bearer);
  controller.abort();
  await expect(checkJournalSave("grow-a", key, session)).rejects.toThrow(
    /session changed/
  );
  expect(request).not.toHaveBeenCalled();
});

it("scopes native text records to their API environment and skips unscoped local records", async () => {
  await enqueueJournalText(scope, draft, key);
  const originalDraftScope = journalDeviceDraftScope("owner-a", "grow-a")!;
  const original = { ...draft, revision: anotherKey, saveKey: key, attempted: false };
  mockStorage.set(originalDraftScope, JSON.stringify(original));
  mockStorage.set(
    "personal-journal-device-v1:" + JSON.stringify(["owner-a", "grow-a"]),
    JSON.stringify(original)
  );
  mockStorage.set(
    "personal-journal-text-queue-v1:" + JSON.stringify(["owner-a", "grow-a"]),
    JSON.stringify([{ ...draft, saveKey: key, attempted: false, status: "pending" }])
  );

  mockApiUrl = "https://synthetic-env-b.invalid";
  const nextQueue = journalTextQueueScope("owner-a", "grow-a")!;
  const nextDraft = journalDeviceDraftScope("owner-a", "grow-a")!;
  expect(nextQueue).not.toBe(scope);
  expect(nextDraft).not.toBe(originalDraftScope);
  expect(await readJournalTextQueue(nextQueue)).toEqual([]);
  expect(await readJournalDeviceDraft(nextDraft)).toBeNull();

  mockApiUrl = "https://synthetic-env-a.invalid";
  expect(
    await readJournalDeviceDraft(journalDeviceDraftScope("owner-a", "grow-a")!)
  ).toEqual(original);
  expect(
    await readJournalTextQueue(journalTextQueueScope("owner-a", "grow-a")!)
  ).toHaveLength(1);
});

it("waits while the browser is offline and processes the same queue on its online event", async () => {
  await enqueueJournalText(scope, draft, key);
  readToken.mockResolvedValue("synthetic-owner-bearer");
  request.mockResolvedValue({ success: true, log: { id: logId, growId: "grow-a" } });
  const target = new EventTarget();
  const platform = Object.getOwnPropertyDescriptor(Platform, "OS")!;
  const browser = Object.getOwnPropertyDescriptor(globalThis, "window");
  const navigation = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  const appState = AppState.currentState;
  // This hook check controls network availability. The real storage transaction
  // is exercised separately in the two-tab Chromium fixture.
  const read = jest
    .spyOn(browserJournalStore, "readBrowserJournalRecord")
    .mockImplementation(async (scope) => mockStorage.get(scope) ?? null);
  const update = jest
    .spyOn(browserJournalStore, "updateBrowserJournalRecord")
    .mockImplementation(async (scope, change) => {
      const { next, result } = change(mockStorage.get(scope) ?? null);
      if (next === null) mockStorage.delete(scope);
      else mockStorage.set(scope, next);
      return result;
    });
  let online = false;
  Object.defineProperty(Platform, "OS", { ...platform, value: "web" });
  Object.defineProperty(globalThis, "window", { value: target, configurable: true });
  Object.defineProperty(globalThis, "navigator", {
    value: {
      get onLine() {
        return online;
      }
    },
    configurable: true
  });
  AppState.currentState = "active";
  try {
    const hook = renderHook(() =>
      useJournalTextQueue(scope, "grow-a", "synthetic-owner-bearer")
    );
    try {
      await waitFor(() => expect(hook.result.current.rows[0]?.status).toBe("pending"));
      expect(request).not.toHaveBeenCalled();
      await act(async () => {
        online = true;
        target.dispatchEvent(new Event("online"));
      });
      await waitFor(() => expect(hook.result.current.rows[0]?.status).toBe("synced"));
      expect(request).toHaveBeenCalledTimes(1);
      expect(request).toHaveBeenCalledWith(
        "/api/personal/logs",
        expect.objectContaining({
          headers: expect.objectContaining({ "Idempotency-Key": key })
        })
      );
    } finally {
      hook.unmount();
    }
  } finally {
    read.mockRestore();
    update.mockRestore();
    Object.defineProperty(Platform, "OS", platform);
    if (browser) Object.defineProperty(globalThis, "window", browser);
    else Reflect.deleteProperty(globalThis, "window");
    if (navigation) Object.defineProperty(globalThis, "navigator", navigation);
    else Reflect.deleteProperty(globalThis, "navigator");
    AppState.currentState = appState;
  }
});

it("keeps local text and rechecks the same key after an incomplete save reply", async () => {
  await enqueueJournalText(scope, draft, key);
  const create = jest.fn().mockRejectedValueOnce({ status: 202 });
  const check = jest
    .fn()
    .mockRejectedValueOnce({ status: 206 })
    .mockResolvedValueOnce({ status: "saved", logId });
  const transport = { canContinue: () => true, verify: jest.fn().mockResolvedValue(true), check, create };
  for (let i = 0; i < 2; i++) {
    await syncJournalTextQueue(scope, transport);
    expect(await readJournalTextQueue(scope)).toMatchObject([
      { status: "failed", failure: "retry", notes: draft.notes, saveKey: key, attempted: true }
    ]);
  }
  await syncJournalTextQueue(scope, transport);
  expect(check.mock.calls).toEqual([[key], [key]]);
  expect(create).toHaveBeenCalledTimes(1);
  expect(await readJournalTextQueue(scope)).toMatchObject([
    { status: "synced", notes: "", saveKey: key, logId }
  ]);
});

it("rejects conflicting keyed Journal replies before clearing local text", async () => {
  const log = { id: logId, growId: "grow-a" };
  for (const response of [
    { id: logId },
    { success: false, log },
    { success: true, log: { ...log, growId: "grow-b" } },
    { success: true, log: { ...log, _id: "b".repeat(24) } },
    { success: true, log, data: { log: { ...log, id: "b".repeat(24) } } }
  ]) {
    request.mockResolvedValueOnce(response);
    await expect(
      createPersonalLog({ growId: "grow-a", title: draft.title, clientSaveKey: key })
    ).rejects.toThrow(/confirm this journal save/);
  }
});

function textDetail() {
  const log = {
    id: logId,
    _id: logId,
    userId: "owner-a",
    growId: "grow-a",
    plantId: null,
    isActive: true,
    deletedAt: null,
    title: draft.title,
    type: draft.logType,
    date: "2026-12-05T00:00:00.000Z",
    notes: draft.notes,
    note: draft.notes
  };
  return { success: true, log, item: log, data: { log } };
}

it("retains the second tab text when a saved key identifies the first tab entry", async () => {
  const edited = { ...draft, notes: "Second tab text" };
  await enqueueJournalText(scope, edited, key);
  const bearer = "synthetic-owner-bearer";
  readToken.mockResolvedValue(bearer);
  request
    .mockRejectedValueOnce({ status: 503 })
    .mockResolvedValueOnce({ status: "saved", logId })
    .mockResolvedValueOnce(textDetail());
  const listener = jest.spyOn(AppState, "addEventListener").mockReturnValue({ remove: jest.fn() });
  const hook = renderHook(() => useJournalTextQueue(scope, "grow-a", bearer, "owner-a"));
  try {
    await waitFor(() => expect(hook.result.current.rows[0]?.failure).toBe("retry"));
    await act(async () => hook.result.current.refresh());
    await waitFor(() => expect(hook.result.current.rows[0]?.failure).toBe("refused"));
    await act(async () => hook.result.current.refresh());
    expect(await readJournalTextQueue(scope)).toEqual([
      { ...edited, attempted: true, saveKey: key, status: "failed", failure: "refused", logId }
    ]);
    expect(request.mock.calls.map(([path]) => path)).toEqual([
      "/api/personal/logs",
      "/api/personal/logs/save-status/" + key,
      "/api/personal/logs/" + logId
    ]);
    expect(request.mock.calls[0][1].body.notes).toBe(edited.notes);
    expect(request.mock.calls[2][1]).toMatchObject({
      headers: { Authorization: "Bearer " + bearer },
      auth: false,
      expectedStatus: 200,
      cache: "no-store",
      redirect: "error"
    });
  } finally {
    hook.unmount();
    listener.mockRestore();
  }
});

it("releases queued text only after an exact signed detail match", async () => {
  const session = { bearer: "owner-a-token", signal: new AbortController().signal };
  readToken.mockResolvedValue(session.bearer);
  const transport = {
    canContinue: () => true,
    create: jest.fn().mockRejectedValue(new Error("Offline")),
    check: jest.fn().mockResolvedValue({ status: "saved", logId }),
    verify: () => confirmJournalText(logId, "owner-a", "grow-a", draft, session)
  };
  await enqueueJournalText(scope, draft, key);
  await syncJournalTextQueue(scope, transport);
  request.mockResolvedValueOnce(textDetail());
  await syncJournalTextQueue(scope, transport);
  expect(await readJournalTextQueue(scope)).toMatchObject([{ status: "synced", notes: "", logId }]);
  expect(transport.create).toHaveBeenCalledTimes(1);
  expect(request).toHaveBeenCalledTimes(1);
});

it("rejects stale or conflicting detail fields before releasing a queued note", async () => {
  const session = { bearer: "owner-a-token", signal: new AbortController().signal };
  readToken.mockResolvedValue(session.bearer);
  const detail = textDetail();
  for (const patch of [
    { title: "Other" }, { notes: "" }, { note: "Other" }, { type: "other" },
    { date: "2026-12-06T00:00:00.000Z" }, { isActive: false }, { deletedAt: "2026-12-06" },
    { userId: "owner-b" }, { growId: "grow-b" }, { plantId: "plant-b" },
    { id: "b".repeat(24) }, { _id: "b".repeat(24) }
  ]) {
    const other = { ...detail.log, ...patch };
    for (const response of [
      { ...detail, log: other }, { ...detail, item: other }, { ...detail, data: { log: other } }
    ]) {
      request.mockResolvedValueOnce(response);
      await expect(
        confirmJournalText(logId, "owner-a", "grow-a", draft, session)
      ).rejects.toThrow(/could not be verified/);
    }
  }
});

it("keeps a receipt through a partial detail read and a later unconfirmed status without posting", async () => {
  await enqueueJournalText(scope, draft, key);
  const transport = {
    canContinue: () => true,
    create: jest.fn().mockRejectedValueOnce(new Error("Offline")),
    check: jest.fn()
      .mockResolvedValueOnce({ status: "saved", logId })
      .mockResolvedValueOnce({ status: "unconfirmed" })
      .mockResolvedValueOnce({ status: "saved", logId: "b".repeat(24) })
      .mockResolvedValueOnce({ status: "removed" }),
    verify: jest.fn().mockRejectedValueOnce({ status: 206 })
  };
  await syncJournalTextQueue(scope, transport);
  for (let i = 0; i < 3; i++) {
    await syncJournalTextQueue(scope, transport);
    expect(await readJournalTextQueue(scope)).toMatchObject([
      { ...draft, logId, status: "failed", failure: "retry" }
    ]);
  }
  await syncJournalTextQueue(scope, transport);
  expect(await readJournalTextQueue(scope)).toMatchObject([
    { ...draft, status: "failed", failure: "removed" }
  ]);
  expect(transport.create).toHaveBeenCalledTimes(1);
  expect(transport.verify).toHaveBeenCalledTimes(1);
});

it("ignores a late detail response after another tab marks the entry removed", async () => {
  await enqueueJournalText(scope, draft, key);
  const transport = {
    canContinue: () => true,
    create: jest.fn().mockRejectedValueOnce(new Error("Offline")),
    check: jest.fn().mockResolvedValue({ status: "saved", logId }),
    verify: async () => {
      const [current] = await readJournalTextQueue(scope);
      mockStorage.set(scope, JSON.stringify([{ ...current, status: "failed", failure: "removed" }]));
      return true;
    }
  };
  await syncJournalTextQueue(scope, transport);
  await syncJournalTextQueue(scope, transport);
  expect(await readJournalTextQueue(scope)).toMatchObject([
    { ...draft, status: "failed", failure: "removed" }
  ]);
  expect(transport.create).toHaveBeenCalledTimes(1);
});

it("retries incomplete detail reads without creating another entry or losing text", async () => {
  const session = { bearer: "owner-a-token", signal: new AbortController().signal };
  readToken.mockResolvedValue(session.bearer);
  const transport = {
    canContinue: () => true,
    create: jest.fn().mockRejectedValue(new Error("Offline")),
    check: jest.fn().mockResolvedValue({ status: "saved", logId }),
    verify: () => confirmJournalText(logId, "owner-a", "grow-a", draft, session)
  };
  await enqueueJournalText(scope, draft, key);
  await syncJournalTextQueue(scope, transport);
  const detail = textDetail();
  for (const response of [
    null,
    { success: true, log: detail.log },
    { ...detail, success: false },
    { ...detail, data: { log: { ...detail.log, notes: "Conflicting" } } },
    { ...detail, item: { ...detail.log, userId: "not-owner-a" } }
  ]) {
    request.mockResolvedValueOnce(response);
    await syncJournalTextQueue(scope, transport);
    expect(await readJournalTextQueue(scope)).toMatchObject([
      { ...draft, logId, status: "failed", failure: "retry" }
    ]);
  }
  request.mockResolvedValueOnce(detail);
  await syncJournalTextQueue(scope, transport);
  expect(await readJournalTextQueue(scope)).toMatchObject([{ status: "synced", notes: "", logId }]);
  expect(transport.create).toHaveBeenCalledTimes(1);
  expect(request).toHaveBeenCalledTimes(6);
  expect(request.mock.calls.every(([path]) => path === "/api/personal/logs/" + logId)).toBe(true);
});
