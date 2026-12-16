import React, { useLayoutEffect, useMemo, useRef, useState } from "react";
import { Platform, Pressable, Text, View } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";

import { apiRequest } from "@/api/apiRequest";
import { journalSaveKey } from "@/features/personal/logs/journalSaveReceipt";
import { useAppTheme } from "@/theme/appTheme";

const version = "personal-task-create-v1";
const objectId = /^[a-f0-9]{24}$/i;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const inFlight = new Set<string>();

type ReviewedTask = {
  growId: string;
  linkedGrowId: string;
  plantId?: string;
  linkedPlantId?: string;
  title: string;
  description: string;
  priority: "low" | "medium" | "high";
  sourceType: "ai_assistant";
  sourceObjectId?: string;
  dueDate?: string;
  allDay: boolean;
  calendarType: string;
  sourceStage: string;
  reminderPlan?: Record<string, unknown>;
};

type Receipt = { key: string; plantId: string | null; mayHaveDispatched: boolean };
type Attempt = { receipt: Receipt; reviewId: number; task: ReviewedTask };
type Phase = "prepared" | "pending" | "saved" | "removed" | "unconfirmed";
type Recovery = { receipt: Receipt; phase: Phase };
type ViewState = { slot: string; recovery: Recovery | null; notice: string };

function receiptStorage() {
  return Platform.OS === "web" && typeof window !== "undefined"
    ? window.sessionStorage
    : AsyncStorage;
}

async function readReceipt(slot: string): Promise<Receipt | null> {
  const raw = await receiptStorage().getItem(slot);
  if (raw === null) return null;
  const value = JSON.parse(raw);
  if (
    typeof value?.key !== "string" ||
    !uuid.test(value.key) ||
    (value.plantId !== null &&
      (typeof value.plantId !== "string" || !objectId.test(value.plantId)))
  ) {
    throw new Error("Invalid earlier task reference.");
  }
  return {
    key: value.key,
    plantId: value.plantId,
    mayHaveDispatched: value.mayHaveDispatched !== false
  };
}

function requestOptions(accessToken: string) {
  return {
    headers: { Authorization: `Bearer ${accessToken.replace(/^Bearer /i, "")}` },
    redirect: "error" as const,
    retries: 0,
    timeoutMs: 10000,
    notifyTransport: false,
    notifyTokenBalance: false
  };
}

async function readStatus(
  token: string,
  growId: string,
  { key, plantId }: Receipt
): Promise<"saved" | "removed" | "unconfirmed"> {
  const response = await apiRequest(
    `/api/personal/tasks/assistant-save-status/${encodeURIComponent(key)}`,
    {
      ...requestOptions(token),
      cache: "no-store",
      params: { growId, plantId: plantId ?? undefined }
    }
  );
  if (response?.receiptVersion === version) {
    if (
      response.status === "saved" &&
      typeof response.taskId === "string" &&
      objectId.test(response.taskId)
    ) {
      return "saved";
    }
    if (response.status === "unconfirmed" || response.status === "removed")
      return response.status;
  }
  throw new Error("The earlier task could not be checked.");
}

function preWriteRejection(error: unknown) {
  const response = error as {
    status?: number;
    code?: string;
    data?: { success?: boolean; error?: { code?: string; message?: string } };
  } | null;
  const details = response?.data?.error;
  if (
    !response ||
    response.data?.success !== false ||
    !details ||
    details.code !== response.code
  )
    return null;
  if (
    response.status === 404 &&
    response.code === "NOT_FOUND" &&
    details.message === "Not found"
  ) {
    return "Task saving is temporarily unavailable. This task wasn’t sent.";
  }
  if (
    (response.status === 404 && response.code === "PERSONAL_TASK_SAVE_NOT_FOUND") ||
    (response.status === 400 && response.code === "INVALID_PERSONAL_TASK_SAVE")
  ) {
    return "The task wasn’t saved. Review the selected grow and plant before trying again.";
  }
  return null;
}

export function useAssistantTaskSave(
  accountId: string,
  token: string | null,
  growId: string,
  viewIsCurrent?: () => boolean
) {
  const slot =
    accountId && token && growId
      ? `personal-assistant-task-v1:${JSON.stringify([accountId, growId])}`
      : "";
  const scope = useMemo(
    () => ({ active: false, slot, signedIn: Boolean(token) }),
    [slot, token]
  );
  const attempts = useRef(new Map<string, Attempt>());
  const completed = useRef(new Set<number>());
  const [state, setState] = useState<ViewState | null>(null);
  const [busySlot, setBusySlot] = useState("");

  useLayoutEffect(() => {
    scope.active = true;
    if (slot) {
      void readReceipt(slot).then(
        (receipt) => {
          if (!scope.active) return;
          setState({
            slot,
            recovery: receipt && {
              receipt,
              phase: receipt.mayHaveDispatched ? "pending" : "prepared"
            },
            notice: ""
          });
        },
        () => {
          if (!scope.active) return;
          setState({
            slot,
            recovery: null,
            notice:
              "The earlier task reference couldn’t be read. Reopen this grow before saving."
          });
        }
      );
    }
    return () => {
      scope.active = false;
    };
  }, [scope, slot]);

  const shown = state?.slot === slot ? state : null;
  const canDispatch = () => scope.active && (viewIsCurrent?.() ?? true);

  function report(recovery: Recovery | null, notice = "") {
    if (scope.active) setState({ slot, recovery, notice });
  }

  function matchesAttempt(receipt: Receipt) {
    const original = attempts.current.get(slot);
    return original?.receipt.key === receipt.key ? original : null;
  }

  async function perform<T>(
    run: (accessToken: string) => Promise<T>
  ): Promise<T | undefined> {
    if (!scope.slot || !token || !canDispatch() || inFlight.has(scope.slot)) return;
    inFlight.add(slot);
    setBusySlot(slot);
    try {
      return await run(token);
    } finally {
      inFlight.delete(slot);
      setBusySlot((current) => (current === slot ? "" : current));
    }
  }

  async function clearReceipt(receipt: Receipt) {
    const stored = await readReceipt(slot);
    if (!canDispatch() || stored?.key !== receipt.key) return;
    await receiptStorage().removeItem(slot);
    if (matchesAttempt(receipt)) attempts.current.delete(slot);
    report(null);
  }

  async function submit(accessToken: string, original: Attempt) {
    const { reviewId, task } = original;
    if (!canDispatch()) return false;
    const firstDispatch = !original.receipt.mayHaveDispatched;
    if (firstDispatch) {
      const dispatched = { ...original.receipt, mayHaveDispatched: true };
      try {
        await receiptStorage().setItem(slot, JSON.stringify(dispatched));
      } catch {
        report(
          { receipt: original.receipt, phase: "prepared" },
          "The task wasn’t sent because its save reference couldn’t be updated."
        );
        return false;
      }
      original.receipt = dispatched;
    }
    const { receipt } = original;
    if (!canDispatch()) return false;
    report({ receipt, phase: "pending" });
    try {
      const options = requestOptions(accessToken);
      const response = await apiRequest("/api/personal/tasks/assistant-keyed", {
        ...options,
        method: "POST",
        headers: { ...options.headers, "Idempotency-Key": receipt.key },
        body: task
      });
      const saved = response?.task;
      const id = saved?.id ?? saved?._id;
      if (
        response?.success !== true ||
        response?.receiptVersion !== version ||
        typeof id !== "string" ||
        !objectId.test(id) ||
        saved.growId !== growId ||
        (saved.plantId ?? null) !== receipt.plantId ||
        saved.sourceType !== "ai_assistant"
      ) {
        throw new Error("The task save could not be confirmed.");
      }
      completed.current.add(reviewId);
      report({ receipt, phase: "saved" });
      return true;
    } catch (error) {
      // A known pre-write rejection only settles this first, non-retried POST.
      // An earlier ambiguous request may still have saved.
      const rejected = firstDispatch && preWriteRejection(error);
      if (rejected) {
        const prepared = { ...receipt, mayHaveDispatched: false };
        try {
          await receiptStorage().setItem(slot, JSON.stringify(prepared));
          original.receipt = prepared;
          report({ receipt: prepared, phase: "prepared" }, rejected);
          return false;
        } catch {
          // Keep the conservative dispatched marker if the update cannot be kept.
        }
      }
      report(
        { receipt, phase: "pending" },
        "We couldn’t confirm this task. Check the earlier save before retrying."
      );
      return false;
    }
  }

  function confirm(draft: ReviewedTask, reviewId: number) {
    return perform(async (accessToken) => {
      if (!shown || draft.growId !== growId || completed.current.has(reviewId))
        return false;
      let prior: Receipt | null;
      try {
        prior = await readReceipt(slot);
      } catch {
        report(null, "The earlier task reference couldn’t be read.");
        return false;
      }
      if (!canDispatch()) return false;
      if (prior) {
        report(
          shown.recovery?.receipt.key === prior.key
            ? shown.recovery
            : {
                receipt: prior,
                phase: prior.mayHaveDispatched ? "pending" : "prepared"
              }
        );
        return false;
      }
      const receipt = {
        key: journalSaveKey(),
        plantId: draft.plantId ?? null,
        mayHaveDispatched: false
      };
      try {
        if (
          (await readStatus(accessToken, growId, receipt)) !== "unconfirmed" ||
          !canDispatch()
        )
          return false;
      } catch {
        report(
          null,
          "Task saving is temporarily unavailable. Your review is still here."
        );
        return false;
      }
      // Persist the reference, while keeping the exact reviewed text in memory only.
      const original = {
        receipt,
        reviewId,
        task: JSON.parse(JSON.stringify(draft)) as ReviewedTask
      };
      try {
        await receiptStorage().setItem(slot, JSON.stringify(receipt));
      } catch {
        report(
          null,
          "The task reference couldn’t be saved on this device. No task was submitted."
        );
        return false;
      }
      attempts.current.set(slot, original);
      if (!(await submit(accessToken, original))) return false;
      try {
        await clearReceipt(original.receipt);
      } catch {
        report(
          { receipt: original.receipt, phase: "saved" },
          "The task is saved. Its previous save reference is still here."
        );
      }
      return canDispatch();
    });
  }

  function check(retry = false) {
    return perform(async (accessToken) => {
      let receipt: Receipt | null = null;
      try {
        receipt = await readReceipt(slot);
        if (!receipt || !canDispatch()) return;
        if (!receipt.mayHaveDispatched) {
          report({ receipt, phase: "prepared" });
          return;
        }
        const phase = await readStatus(accessToken, growId, receipt);
        const original = matchesAttempt(receipt);
        if ((phase === "saved" || phase === "removed") && original)
          completed.current.add(original.reviewId);
        report({ receipt, phase });
        if (retry && phase === "unconfirmed" && original)
          await submit(accessToken, original);
      } catch {
        report(
          receipt && { receipt, phase: "pending" },
          "The earlier task couldn’t be checked. Its save reference is retained."
        );
      }
    });
  }

  function dismiss() {
    return perform(async () => {
      const recovery = shown?.recovery;
      if (
        !recovery ||
        (recovery.phase !== "saved" &&
          recovery.phase !== "removed" &&
          recovery.phase !== "prepared")
      )
        return;
      try {
        if (recovery.phase === "prepared") {
          const stored = await readReceipt(slot);
          if (stored?.key !== recovery.receipt.key || stored.mayHaveDispatched) return;
        }
        await clearReceipt(recovery.receipt);
      } catch {
        report(recovery, "The earlier task reference couldn’t be cleared. Try again.");
      }
    });
  }

  const recovery = shown?.recovery ?? null;
  return {
    confirm,
    check,
    dismiss,
    recovery,
    notice: shown?.notice ?? "",
    busy: busySlot === slot && Boolean(slot),
    canRetry: Boolean(recovery && matchesAttempt(recovery.receipt))
  };
}

export function AssistantTaskRecovery({
  taskSave,
  openTasks
}: {
  taskSave: ReturnType<typeof useAssistantTaskSave>;
  openTasks: () => void;
}) {
  const { palette } = useAppTheme();
  const { recovery, notice, busy, canRetry } = taskSave;
  if (!notice && !recovery) return null;
  const phase = recovery?.phase;
  const message =
    notice ||
    (phase === "saved"
      ? "Your earlier Assistant task is saved."
      : phase === "prepared"
        ? "The earlier task was never sent. You can discard its save reference and confirm a review."
        : phase === "removed"
          ? "Your earlier Assistant task was removed."
          : phase === "unconfirmed"
            ? canRetry
              ? "No saved task is confirmed yet. You can retry the original reviewed task."
              : "No saved task is confirmed yet. The original review is no longer open. You can check its status again."
            : "Check the earlier Assistant task before saving another task for this grow.");
  const buttonText = { color: palette.link };
  return (
    <View style={{ gap: 8 }}>
      <Text accessibilityLiveRegion="polite" style={{ color: palette.text }}>
        {message}
      </Text>
      {phase === "saved" ? (
        <Pressable accessibilityRole="button" disabled={busy} onPress={openTasks}>
          <Text style={buttonText}>Open grow tasks</Text>
        </Pressable>
      ) : null}
      {phase === "saved" || phase === "removed" || phase === "prepared" ? (
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          onPress={() => taskSave.dismiss()}
        >
          <Text style={buttonText}>
            {phase === "prepared"
              ? "Discard unsent reference"
              : "Continue reviewing tasks"}
          </Text>
        </Pressable>
      ) : recovery ? (
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          onPress={() => taskSave.check(phase === "unconfirmed" && canRetry)}
        >
          <Text style={buttonText}>
            {phase === "unconfirmed" && canRetry
              ? "Retry original task"
              : "Check earlier task"}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}
