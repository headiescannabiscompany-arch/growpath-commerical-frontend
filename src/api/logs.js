// Disposable simulator only. This is a local service double. No HTTP client.
import AsyncStorage from "@react-native-async-storage/async-storage";

const fakeReceipt = "simulator-only:single-saved-text";
let problem = false;
const calls = [];
let expected = null;
let created = false;

function check(condition) {
  if (!condition) {
    problem = true;
    throw new Error("text-call");
  }
}
function same(row, wanted) {
  return !!row && Object.keys(row).length === Object.keys(wanted).length &&
    Object.keys(wanted).every(key => row[key] === wanted[key]);
}
function begin(label, session) {
  calls.push(label);
  check(expected && !problem && session?.signal && !session.signal.aborted);
  check(session.bearer === expected.bearer);
}
export function armTrial(options) {
  check(!expected && !problem && calls.length === 0);
  expected = options;
}
export function assertTextCalls(labels) {
  check(!problem && calls.join(",") === labels);
}
export async function checkTrialReceipt(present, remove = false) {
  const value = await AsyncStorage.getItem(fakeReceipt);
  if (!present) return check(!remove && value === null);
  check(value !== null && expected && value === JSON.stringify(expected.record));
  if (remove) {
    await AsyncStorage.removeItem(fakeReceipt);
    check(await AsyncStorage.getItem(fakeReceipt) === null);
  }
}
export async function createPersonalLog(body, session) {
  begin("create", session);
  check(calls.length === 1 && expected.phase === 2 && same(body, expected.record.body));
  await checkTrialReceipt(false);
  await expected.verifyMarker();
  await AsyncStorage.setItem(fakeReceipt, JSON.stringify(expected.record));
  await checkTrialReceipt(true);
  created = true;
  throw new Error("Synthetic reply interrupted after save");
}
export async function checkJournalSave(growId, saveKey, session) {
  begin("status", session);
  const { body, logId } = expected.record;
  check(growId === body.growId && saveKey === body.clientSaveKey);
  await checkTrialReceipt(true);
  if (expected.phase === 2) {
    check(created && calls.length === 2);
    throw Object.assign(new Error("Synthetic session expired"), {status:401});
  }
  check(expected.phase === 3 && calls.length === 1);
  return { status: "saved", logId };
}
export async function confirmJournalText(id, accountId, growId, row, session) {
  begin("detail", session);
  const { body, logId, owner } = expected.record;
  check(expected.phase === 3 && calls.join(",") === "status,detail");
  check(id === logId && owner === accountId && growId === body.growId);
  await checkTrialReceipt(true);
  check(same(row, {
    title:body.title, date:body.date, notes:body.notes, logType:body.type,
    saveKey:body.clientSaveKey, attempted:true, status:"failed", failure:"auth", logId
  }));
  await expected.verifyLocked(row);
  return true;
}
