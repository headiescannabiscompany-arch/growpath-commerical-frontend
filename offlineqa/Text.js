import { useRef, useState } from "react";
import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { API_URL } from "../src/api/apiRequest";
import { armTrial, assertTextCalls, checkTrialReceipt } from "../src/api/logs";
import {
  journalDeviceDraftScope, writeJournalDeviceDraft, readJournalDeviceDraft,
  clearJournalDeviceDraft, discardJournalDeviceDraft
} from "../src/features/personal/logs/journalDeviceDraft";
import {
  journalTextQueueScope, enqueueJournalText, readJournalTextQueue
} from "../src/features/personal/logs/journalTextQueue";
import { useJournalTextQueue } from "../src/features/personal/logs/useJournalTextQueue";

export { assertTextCalls };
export const expectedCalls = step =>
  step === 2 ? "create,status" : step === 3 ? "status,detail" : "";
export function assertTextIdle() { assertTextCalls(""); }

const account = "616161616161616161616161";
const grow = "626262626262626262626262";
const logId = "636363636363636363636363";
const bearer = "synthetic-text-local";
const draftKey = journalDeviceDraftScope(account, grow);
const queueKey = journalTextQueueScope(account, grow);
const first = {
  title: "Synthetic before restart", notes: "Offline note A", date: "2026-12-28",
  logType: "watering", plantId: null, attempted: false,
  revision: "11111111-1111-4111-8111-111111111111", saveKey: "22222222-2222-4222-8222-222222222222"
};
const second = {
  title: "Synthetic for discard", notes: "Offline note B", date: "2026-12-29",
  logType: "other", plantId: null, attempted: false,
  revision: "33333333-3333-4333-8333-333333333333", saveKey: "44444444-4444-4444-8444-444444444444"
};
const pause = () => new Promise(resolve => setTimeout(resolve, 40));
let started = false;
class TextFailure extends Error {}
function check(ok, label) {
  if (!ok) throw new TextFailure(label);
}
function same(row, expected) {
  return !!row && Object.keys(row).length === Object.keys(expected).length &&
    Object.keys(expected).every(key => row[key] === expected[key]);
}
function receipt(rows) {
  return Array.isArray(rows) && rows.length === 1 && same(rows[0], {
    title: first.title, notes: "", date: first.date, logType: first.logType, saveKey: first.saveKey,
    attempted: true, status: "synced", logId
  });
}
const empty = rows => rows.length === 0;
async function isolated() {
  check(Platform.OS === "ios" && API_URL === "https://journal-fixture.invalid" &&
    draftKey && queueKey && draftKey !== queueKey, "text-scope");
  for (const [a, g] of [["text-alt-owner", grow], [account, "text-alt-grow"]]) {
    const d = journalDeviceDraftScope(a, g);
    const q = journalTextQueueScope(a, g);
    check(d !== draftKey && q !== queueKey, "text-alias");
    check(await readJournalDeviceDraft(d) === null && empty(await readJournalTextQueue(q)), "text-foreign");
  }
}
async function expectDraft(wanted) {
  const raw = await AsyncStorage.getItem(draftKey);
  const draft = await readJournalDeviceDraft(draftKey);
  if (wanted === null) check(raw === null && draft === null, "text-clear");
  else check(raw !== null && same(draft, wanted) && same(JSON.parse(raw), wanted), "text-draft");
  return draft;
}
async function persist(draft) {
  await expectDraft(null);
  const result = await writeJournalDeviceDraft(draftKey, draft, null);
  check(result.saved && same(result.current, draft), "text-write");
  await expectDraft(draft);
  await isolated();
}
async function unqueued() {
  check(await AsyncStorage.getItem(queueKey) === null &&
    empty(await readJournalTextQueue(queueKey)), "text-queue");
}
async function storedReceipt() {
  const raw = await AsyncStorage.getItem(queueKey);
  check(raw !== null && receipt(JSON.parse(raw)) &&
    receipt(await readJournalTextQueue(queueKey)), "text-receipt");
}

export function useTextStep() {
  // Idle at mount, including the shell's initial native preparation launch.
  const [auth, setAuth] = useState(null);
  const queue = useJournalTextQueue(queueKey, grow, auth, account);
  const active = useRef(queue);
  active.current = queue;
  async function waitFor(test, label) {
    for (let i = 0; i < 100; i++) {
      await pause();
      check(!active.current.error, "text-hook");
      if (test(active.current)) return;
    }
    throw new TextFailure(label);
  }
  async function open(test, current = bearer) {
    setAuth(current);
    await waitFor(q => q.ready && test(q.rows), "text-open");
  }
  async function refresh(test) {
    const previous = active.current.rows;
    active.current.refresh();
    await waitFor(q => q.ready && q.rows !== previous && test(q.rows), "text-refresh");
  }
  async function stop() {
    setAuth(null);
    await waitFor(q => !q.ready && empty(q.rows), "text-stop");
  }
  return async function runTextStep(step) {
    try {
      check(!started && (step === 1 || step === 2 || step === 3 || step === 4), "text-launch");
      started = true;
      assertTextIdle();
      await isolated();
      const fresh = step >= 3 ? "synthetic-revalidated" : bearer;
      const { title, notes, date, logType, saveKey } = first;
      const text = { title, notes, date, logType };
      function paused(rows, failure) {
        return rows.length === 1 && same(rows[0], {
          ...text, saveKey, attempted: true, status: "failed", failure
        });
      }
      const expired = rows => paused(rows, "auth");
      const lost = rows => paused(rows, "retry");
      const record = { owner: account, logId, body: {
        clientSaveKey:saveKey, growId:grow, title, notes, date, type:logType
      }};
      armTrial({phase:step, bearer:fresh, record,
        async verifyMarker() {
          const rows = await readJournalTextQueue(queueKey);
          check(rows.length === 1 && same(rows[0], {...text, saveKey, attempted:true, status:"pending"}), "text-marker");
        },
        async verifyLocked(row) {
          const rows = await readJournalTextQueue(queueKey);
          check(rows.length === 1 && same(rows[0], row), "text-lock");
        }
      });
      await checkTrialReceipt(step >= 3);
      if (step === 1) {
        await unqueued();
        await open(empty);
        await persist(first);
        await refresh(empty);
        await expectDraft(first);
        await unqueued();
        assertTextIdle();
      } else if (step === 2) {
        const draft = await expectDraft(first);
        await unqueued();
        await open(empty);
        await refresh(empty);
        await expectDraft(first);
        await unqueued();
        assertTextIdle();
        // Explicit send. The local adapter stores the synthetic record but loses its reply.
        await enqueueJournalText(queueKey, text, saveKey);
        check(await clearJournalDeviceDraft(draftKey, draft), "text-link");
        await expectDraft(null);
        await refresh(lost);
        assertTextCalls("create");
        await checkTrialReceipt(true);
        // Status returns 401. The failed note must remain intact through termination.
        await refresh(expired);
        await refresh(expired);
        check(expired(await readJournalTextQueue(queueKey)), "text-pause");
        assertTextCalls("create,status");
      } else if (step === 3) {
        await expectDraft(null);
        check(expired(await readJournalTextQueue(queueKey)), "text-restored");
        await open(expired, fresh);
        await refresh(expired);
        assertTextIdle();
        // These calls must overlap. The first starts an asynchronous storage read.
        active.current.refresh();
        active.current.retryAfterSignIn();
        active.current.refresh();
        active.current.retryAfterSignIn();
        await waitFor(q => q.ready && receipt(q.rows), "text-overlap");
        await refresh(receipt);
        await storedReceipt();
        assertTextCalls("status,detail");
        await persist(second);
        await refresh(receipt);
        check(!(await discardJournalDeviceDraft(draftKey, first)), "text-stale");
        const wanted = await expectDraft(second);
        check(await discardJournalDeviceDraft(draftKey, wanted), "text-discard");
        await expectDraft(null);
        await refresh(receipt);
        await storedReceipt();
        assertTextCalls("status,detail");
      } else {
        await expectDraft(null);
        await storedReceipt();
        await open(receipt, fresh);
        await refresh(receipt);
        await expectDraft(null);
        assertTextIdle();
      }
      await stop();
      if (step === 4) {
        await storedReceipt();
        await AsyncStorage.removeItem(queueKey);
        await unqueued();
        await expectDraft(null);
        await checkTrialReceipt(true, true);
      }
      await isolated();
      assertTextCalls(expectedCalls(step));
    } catch (error) {
      throw new Error(error instanceof TextFailure ? error.message : "text-local");
    }
  };
}
