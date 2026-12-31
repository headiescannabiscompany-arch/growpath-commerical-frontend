import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as fs from "expo-file-system/legacy";
import { sha256 } from "@noble/hashes/sha256";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils";
import {
  NativePhotoDraftChanged,
  openNativeJournalPhotoStore
} from "../src/features/personal/logs/journalNativePhotoDraft";

// Test-only iOS simulator bundle. Each step runs in a new app process.
// The product store accepts caller-selected UUIDv4 revisions. Reuse three
// deterministic synthetic IDs so the next launch can check the exact winner.
const owner = { environment: "offline-qa", accountId: "synthetic-owner", growId: "synthetic-grow" };
const others = [
  { ...owner, accountId: "other-owner" },
  { ...owner, growId: "other-grow" },
  { ...owner, environment: "other-qa" }
];
const revisions = [1, 2, 3].map(n => "00000000-0000-4000-8000-00000000000" + n);
const samples = [
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGPgiRIFAADxAHy6XOpbAAAAAElFTkSuQmCC",
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGOolVYHAAHYAMBEeXrsAAAAAElFTkSuQmCC",
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGPYKxgPAAK8AS6MA8PJAAAAAElFTkSuQmCC"
];
const encoding = { encoding: "base64" };

class FixtureCheck extends Error {}
function check(value, step) {
  if (!value) throw new FixtureCheck(step);
}

function paths(scope) {
  check(fs.documentDirectory?.startsWith("file:///") && fs.cacheDirectory?.startsWith("file:///"), "paths");
  const parts = [scope.environment, scope.accountId, scope.growId].map(s => bytesToHex(sha256(utf8ToBytes(s))));
  const base = fs.documentDirectory.replace(/\/+$/, "") + "/journal-photo-drafts/v1/" + parts.join("/") + "/";
  return {
    key: "personal-journal-native-photos-v1:" + parts.join(":"),
    directory: i => base + revisions[i] + "/",
    picker: i => fs.cacheDirectory.replace(/\/+$/, "") + "/trialqa-picker-" + revisions[i] + ".png"
  };
}

async function absent(uri, step) {
  check((await fs.getInfoAsync(uri)).exists === false, step);
}
async function exact(uri, i, step) {
  const bytes = await fs.readAsStringAsync(uri, encoding);
  check(bytes.replace(/\s/g, "") === samples[i], step);
}
async function picker(i) {
  const uri = paths(owner).picker(i);
  await absent(uri, "picker busy");
  await fs.writeAsStringAsync(uri, samples[i], encoding);
  await exact(uri, i, "picker contents");
  return { uri, nativePickerFile: true, width: 1, height: 1, mimeType: "image/png" };
}
async function dropPicker(i) {
  const uri = paths(owner).picker(i);
  await exact(uri, i, "picker changed");
  await fs.deleteAsync(uri, { idempotent: false });
  await absent(uri, "picker kept");
}
async function isolated() {
  for (const scope of others) {
    const other = await openNativeJournalPhotoStore(scope);
    const { draft, cleanupPending } = await other.read(true);
    check(draft === null && !cleanupPending, "scope");
    const rejected = await other.clear(revisions[1]);
    check(!rejected.removed && !rejected.cleanupPending, "scope clear");
    check((await AsyncStorage.getItem(paths(scope).key)) === null, "foreign index");
  }
}
async function cleanSlot(afterDiscard, trace = () => {}) {
  trace(11);
  const { key, directory, picker: source } = paths(owner);
  trace(12);
  const raw = await AsyncStorage.getItem(key);
  trace(13);
  if (afterDiscard) {
    check(raw !== null, "missing cleanup proof");
    const index = JSON.parse(raw);
    check(index.current === null && Array.isArray(index.retiring) &&
      index.retiring.length === 0 && Object.keys(index).length === 2, "retired");
  } else {
    check(raw === null, "existing index");
  }
  for (const i of [0, 1, 2]) {
    await absent(directory(i), "draft folder");
    await absent(source(i), "picker file");
  }
  trace(14);
  const opened = await openNativeJournalPhotoStore(owner);
  trace(15);
  const { draft, cleanupPending } = await opened.read(true);
  trace(16);
  check(draft === null && !cleanupPending, "not empty");
  await isolated();
}
async function verified(i) {
  const { key, directory, picker: source } = paths(owner);
  const raw = await AsyncStorage.getItem(key);
  check(raw !== null, "missing index");
  const index = JSON.parse(raw);
  check(index.current?.revision === revisions[i] && index.retiring?.length === 0, "revision");
  check(index.current.photos.length === 1 && index.current.photos[0].name === "photo-0.png", "manifest");
  for (const n of [0, 1, 2]) {
    if (n !== i) await absent(directory(n), "stale folder");
    await absent(source(n), "cache");
  }
  const store = await openNativeJournalPhotoStore(owner);
  const { draft, cleanupPending } = await store.read(true);
  check(!cleanupPending && draft?.revision === revisions[i] && draft.attachments.length === 1, "read");
  const photo = draft.attachments[0];
  check(photo.uri === directory(i) + "photo-0.png" && photo.mimeType === "image/png" &&
    photo.width === 1 && photo.height === 1 && photo.sizeBytes === 69, "saved photo");
  await exact(photo.uri, i, "saved contents");
  await isolated();
  check((await AsyncStorage.getItem(key)) === raw, "scope changed index");
  await exact(photo.uri, i, "scope changed bytes");
  return raw;
}

async function savePhoto(trace) {
  trace(10);
  await cleanSlot(false, trace);
  trace(18);
  const store = await openNativeJournalPhotoStore(owner);
  trace(19);
  const picked = await picker(0);
  trace(20);
  const result = await store.write(revisions[0], [picked], null);
  trace(21);
  check(!result.cleanupPending && result.draft.revision === revisions[0], "first write");
  await dropPicker(0);
  await verified(0);
}
async function raceSaves() {
  await verified(0);
  const first = await openNativeJournalPhotoStore(owner);
  const second = await openNativeJournalPhotoStore(owner);
  const a = (await first.read(true)).draft.revision;
  const b = (await second.read(true)).draft.revision;
  check(a === revisions[0] && b === a, "shared draft");
  const next = await picker(1);
  const stale = await picker(2);
  const [left, right] = await Promise.allSettled([
    first.write(revisions[1], [next], a),
    second.write(revisions[2], [stale], b)
  ]);
  check(left.status === "fulfilled" && left.value.draft.revision === revisions[1] &&
    left.value.cleanupPending === false, "first editor");
  check(right.status === "rejected" && right.reason instanceof NativePhotoDraftChanged &&
    right.reason.currentRevision === revisions[1], "stale editor");
  const key = paths(owner).key;
  const snapshot = await AsyncStorage.getItem(key);
  check(snapshot !== null && JSON.parse(snapshot).retiring.length === 0, "pending cleanup");
  const staleResult = await second.clear(b);
  check(!staleResult.removed && !staleResult.cleanupPending, "stale discard");
  check((await AsyncStorage.getItem(key)) === snapshot, "discard changed index");
  await dropPicker(1);
  await dropPicker(2);
  await verified(1);
}
async function discardPhoto() {
  const raw = await verified(1);
  const stale = await (await openNativeJournalPhotoStore(owner)).clear(revisions[0]);
  check(!stale.removed && !stale.cleanupPending, "reopen stale");
  check((await verified(1)) === raw, "reopen index");
  const result = await (await openNativeJournalPhotoStore(owner)).clear(revisions[1]);
  check(result.removed && !result.cleanupPending, "discard");
  await cleanSlot(true);
}

let used = false;

export async function photoStep(step, trace) {
  let phase = "setup";
  try {
    check(Platform.OS === "ios", "platform");
    check(!used, "restart");
    used = true;
    if (step === 1) {
      phase = "save";
      await savePhoto(trace);
      trace(22);
      phase = "race";
      await raceSaves();
      trace(23);
    } else if (step === 2) {
      phase = "reopen";
      await discardPhoto();
    } else if (step === 3) {
      phase = "verify discard";
      await cleanSlot(true);
    } else if (step === 4) {
      phase = "cleanup";
      await cleanSlot(true);
      // Only the verified, empty synthetic index is ours to remove.
      const { key } = paths(owner);
      check((await AsyncStorage.getItem(key)) === JSON.stringify({ current: null, retiring: [] }), "cleanup state");
      await AsyncStorage.removeItem(key);
      await cleanSlot(false);
    } else {
      throw new FixtureCheck("step");
    }
  } catch (failure) {
    // Never propagate a URI, native exception, draft or stored value.
    throw new Error("photo " + (failure instanceof FixtureCheck ? failure.message : phase));
  }
}
