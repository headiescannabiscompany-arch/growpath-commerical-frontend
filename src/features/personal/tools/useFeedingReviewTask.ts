import { useEffect, useRef, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";

import { apiRequest } from "@/api/apiRequest";
import { normalizeToolRun } from "@/api/toolRuns";
import { journalSaveKey } from "@/features/personal/logs/journalSaveReceipt";

const protocol = "personal-task-create-v1";
const objectId = /^[0-9a-f]{24}$/i;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const savingScopes = new Set<string>();

export type FeedingReviewTaskDraft = {
  version: 1;
  description: string;
  dueDate: string;
  sourceStage: "feeding_schedule_review" | "feeding_risk_review";
};

type Scope = {
  accountId: string;
  token: string | null;
  growId: string;
  plantId: string | null;
};

type Receipt = { key: string; toolRunId: string };
type TaskStatus = "pending" | "unconfirmed" | "saved" | "removed";
type Recovery = { receipt: Receipt; status: TaskStatus };
type ScopeState = { scope: string; recovery: Recovery | null; notice: string };

function storageScope({ accountId, token, growId, plantId }: Scope) {
  return accountId && token && growId
    ? `personal-feeding-task-v1:${JSON.stringify([accountId, growId, plantId])}`
    : "";
}

function taskStorage() {
  return Platform.OS === "web" && typeof window !== "undefined"
    ? window.sessionStorage
    : AsyncStorage;
}

async function readReceipt(scope: string): Promise<Receipt | null> {
  const stored = await taskStorage().getItem(scope);
  if (stored === null) return null;
  const receipt = JSON.parse(stored);
  if (
    typeof receipt?.key !== "string" ||
    !uuid.test(receipt.key) ||
    typeof receipt?.toolRunId !== "string" ||
    !objectId.test(receipt.toolRunId)
  ) {
    throw new Error("The earlier task reference could not be read.");
  }
  return { key: receipt.key, toolRunId: receipt.toolRunId };
}

function requestOptions(scope: Scope) {
  const token = scope.token?.replace(/^Bearer /i, "");
  if (!token) throw new Error("Sign in before saving a review task.");
  return {
    headers: { Authorization: `Bearer ${token}` },
    redirect: "error" as const,
    retries: 0,
    timeoutMs: 10000,
    notifyTransport: false,
    notifyTokenBalance: false
  };
}

async function checkStatus(
  scope: Scope,
  key: string
): Promise<Exclude<TaskStatus, "pending">> {
  const result = await apiRequest(
    `/api/personal/tasks/save-status/${encodeURIComponent(key)}`,
    {
      ...requestOptions(scope),
      cache: "no-store",
      params: { growId: scope.growId, plantId: scope.plantId || undefined }
    }
  );
  if (result?.receiptVersion === protocol) {
    if (
      result.status === "saved" &&
      typeof result.taskId === "string" &&
      objectId.test(result.taskId)
    ) {
      return "saved";
    }
    if (result.status === "unconfirmed" || result.status === "removed")
      return result.status;
  }
  throw new Error("The task save could not be checked.");
}

async function submitTask(scope: Scope, receipt: Receipt, draft: FeedingReviewTaskDraft) {
  const options = requestOptions(scope);
  const result = await apiRequest("/api/personal/tasks/keyed", {
    ...options,
    method: "POST",
    headers: { ...options.headers, "Idempotency-Key": receipt.key },
    body: {
      growId: scope.growId,
      linkedGrowId: scope.growId,
      plantId: scope.plantId || undefined,
      linkedPlantId: scope.plantId || undefined,
      title: "Review generated feeding schedule",
      description: draft.description,
      priority: "medium",
      dueDate: draft.dueDate || undefined,
      allDay: true,
      calendarType: "feeding_schedule_review",
      sourceStage: draft.sourceStage,
      reminderPlan: { channels: ["in_app"], reminders: [{ offsetMinutes: -12 * 60 }] },
      sourceType: "tool_run",
      sourceObjectId: receipt.toolRunId,
      sourceToolRunId: receipt.toolRunId,
      linkedToolRunId: receipt.toolRunId
    }
  });
  const task = result?.task;
  const taskId = task?.id ?? task?._id;
  if (
    result?.receiptVersion !== protocol ||
    result?.success !== true ||
    typeof taskId !== "string" ||
    !objectId.test(taskId) ||
    task.growId !== scope.growId ||
    (task.plantId ?? null) !== scope.plantId ||
    task.sourceToolRunId !== receipt.toolRunId
  ) {
    throw new Error("The task save could not be confirmed.");
  }
}

async function loadOriginalDraft(
  scope: Scope,
  receipt: Receipt
): Promise<FeedingReviewTaskDraft> {
  const result = await apiRequest(
    `/api/tools/runs/${encodeURIComponent(receipt.toolRunId)}`,
    {
      ...requestOptions(scope),
      cache: "no-store",
      params: { workspaceType: "personal" }
    }
  );
  const row = result?.toolRun ?? result?.data?.toolRun ?? result;
  const run = normalizeToolRun(row);
  const snapshot = row?.immutableSnapshot;
  const draft = snapshot?.inputs?.reviewedFeedingTask;
  if (
    run.id !== receipt.toolRunId ||
    row?.workspaceType !== "personal" ||
    run.growId !== scope.growId ||
    (run.plantId ?? null) !== scope.plantId ||
    row?.archivedAt ||
    !["feeding-schedule", "feeding_schedule"].includes(String(run.toolType)) ||
    row?.immutableSnapshotStored !== true ||
    snapshot?.workspaceType !== "personal" ||
    snapshot.workspaceId !== scope.accountId ||
    snapshot.growId !== scope.growId ||
    (snapshot.plantId ?? null) !== scope.plantId ||
    draft?.version !== 1 ||
    typeof draft.description !== "string" ||
    typeof draft.dueDate !== "string" ||
    (draft.sourceStage !== "feeding_schedule_review" &&
      draft.sourceStage !== "feeding_risk_review")
  ) {
    throw new Error("The original reviewed plan could not be reopened.");
  }
  return draft;
}

export function useFeedingReviewTask(scope: Scope, captureCurrent: () => () => boolean) {
  const key = storageScope(scope);
  const activeScope = useRef("");
  const [state, setState] = useState<ScopeState | null>(null);
  const [busyScope, setBusyScope] = useState("");

  useEffect(() => {
    activeScope.current = key;
    let stopped = false;
    if (key) {
      void readReceipt(key).then(
        (receipt) => {
          if (stopped || activeScope.current !== key) return;
          setState({
            scope: key,
            recovery: receipt && { receipt, status: "pending" },
            notice: ""
          });
        },
        () => {
          if (stopped || activeScope.current !== key) return;
          setState({
            scope: key,
            recovery: null,
            notice: "Could not read the earlier task reference. Try reopening this plan."
          });
        }
      );
    }
    return () => {
      stopped = true;
      activeScope.current = "";
    };
  }, [key]);

  function report(recovery: Recovery | null, notice = "") {
    if (activeScope.current === key) setState({ scope: key, recovery, notice });
  }

  async function perform<T>(
    run: (current: () => boolean) => Promise<T>,
    focused = captureCurrent()
  ): Promise<T | undefined> {
    const current = () => activeScope.current === key && focused();
    if (!key || savingScopes.has(key) || !current()) return;
    savingScopes.add(key);
    setBusyScope(key);
    try {
      return await run(current);
    } finally {
      savingScopes.delete(key);
      setBusyScope((running) => (running === key ? "" : running));
    }
  }

  async function finish(receipt: Receipt, draft: FeedingReviewTaskDraft) {
    report({ receipt, status: "pending" });
    try {
      await submitTask(scope, receipt, draft);
      report({ receipt, status: "saved" });
      return true;
    } catch {
      report(
        { receipt, status: "pending" },
        "We couldn’t confirm the task. Check the earlier save before retrying."
      );
      return false;
    }
  }

  function create(
    draft: FeedingReviewTaskDraft,
    saveRun: () => Promise<string | null>,
    isReviewed: () => boolean
  ) {
    return perform(async (current) => {
      let receipt: Receipt | null;
      try {
        receipt = await readReceipt(key);
      } catch {
        report(
          null,
          "The earlier task reference could not be read. Reopen this plan before saving."
        );
        return false;
      }
      if (receipt) {
        report({ receipt, status: "pending" });
        return false;
      }
      const saveKey = journalSaveKey();
      try {
        if (!current()) return false;
        if ((await checkStatus(scope, saveKey)) !== "unconfirmed") return false;
      } catch {
        report(
          null,
          "Task saving is temporarily unavailable. Your reviewed plan is still here."
        );
        return false;
      }
      if (!current()) return false;
      const toolRunId = await saveRun();
      if (!toolRunId || !current()) return false;
      if (!objectId.test(toolRunId)) {
        report(null, "The reviewed plan could not be verified.");
        return false;
      }
      receipt = { key: saveKey, toolRunId };
      try {
        const storage = taskStorage();
        await storage.setItem(key, JSON.stringify(receipt));
      } catch {
        report(
          null,
          "The task reference could not be kept on this device. No task was submitted."
        );
        return false;
      }
      if (!current()) {
        report({ receipt, status: "pending" });
        return false;
      }
      return finish(receipt, draft);
    }, isReviewed);
  }

  function check(retry = false) {
    return perform(async (current) => {
      let receipt: Receipt | null = null;
      try {
        receipt = await readReceipt(key);
        if (!receipt || !current()) return;
        const status = await checkStatus(scope, receipt.key);
        report({ receipt, status });
        if (retry && status === "unconfirmed" && current()) {
          const draft = await loadOriginalDraft(scope, receipt);
          if (current()) await finish(receipt, draft);
        }
      } catch {
        report(
          receipt && { receipt, status: "pending" },
          "The earlier task could not be checked or reopened. Its save reference is retained."
        );
      }
    });
  }

  function dismiss() {
    return perform(async (current) => {
      const recovery = state?.scope === key ? state.recovery : null;
      if (!recovery || (recovery.status !== "saved" && recovery.status !== "removed"))
        return;
      try {
        const receipt = await readReceipt(key);
        if (!current() || receipt?.key !== recovery.receipt.key) return;
        await taskStorage().removeItem(key);
        report(null);
        return recovery.status;
      } catch {
        report(recovery, "The earlier task reference could not be cleared. Try again.");
      }
    });
  }

  const shown = state?.scope === key ? state : null;
  return {
    ready: Boolean(key && shown),
    busy: busyScope === key && Boolean(key),
    recovery: shown?.recovery ?? null,
    notice: shown?.notice ?? "",
    create,
    check,
    dismiss
  };
}
