import { createHash } from "node:crypto";
import {
  createNativeJournalPhotoStore,
  isNativeJournalDraftPhoto,
  type NativeJournalPhotoScope
} from "@/features/personal/logs/journalNativePhotoDraft";

const owner = { environment: "staging", accountId: "synthetic-a", growId: "grow-a" };
const source = {
  uri: "file:///picker-cache/test.png",
  nativePickerFile: true,
  width: 2,
  height: 3
};
const oldRevision = "00000000-0000-4000-8000-000000000001";
const newRevision = "00000000-0000-4000-8000-000000000002";
const bytes = Buffer.from("local synthetic png bytes");

function fixture() {
  const files = new Map([[source.uri, bytes]]);
  const dirs = new Set<string>();
  const indexes = new Map<string, string>();
  const events: string[] = [];
  let corruptNext = false;
  let failDelete = false;
  const fs = {
    documentDirectory: "file:///app-private/documents/",
    async getInfoAsync(uri: string) {
      const file = files.get(uri);
      if (file)
        return {
          exists: true as const,
          size: file.length,
          isDirectory: false,
          md5: createHash("md5").update(file).digest("hex")
        };
      if (dirs.has(uri)) return { exists: true as const, size: 0, isDirectory: true };
      return { exists: false as const };
    },
    async makeDirectoryAsync(uri: string) {
      dirs.add(uri);
    },
    async copyAsync({ from, to }: { from: string; to: string }) {
      events.push("copy");
      const file = files.get(from);
      if (!file) throw new Error("Synthetic file is unavailable");
      const next = Buffer.from(file);
      if (corruptNext) {
        corruptNext = false;
        next[0] ^= 0xff;
      }
      files.set(to, next);
    },
    async deleteAsync(uri: string) {
      if (failDelete) {
        failDelete = false;
        throw new Error("Synthetic directory temporarily busy");
      }
      events.push("delete");
      dirs.delete(uri);
      for (const path of files.keys()) if (path.startsWith(uri)) files.delete(path);
    }
  };
  const metadata = {
    async getItem(key: string) {
      return indexes.get(key) ?? null;
    },
    async setItem(key: string, value: string) {
      const index = JSON.parse(value);
      events.push(index.current ? `published:${index.current.revision}` : "unpublished");
      indexes.set(key, value);
    }
  };
  return {
    files,
    dirs,
    indexes,
    events,
    open: (scope: NativeJournalPhotoScope = owner) =>
      createNativeJournalPhotoStore(fs, scope, metadata),
    corruptNext: () => {
      corruptNext = true;
    },
    failDelete: () => {
      failDelete = true;
    }
  };
}

it("copies before publication and reopens exact native bytes after the picker cache is gone", async () => {
  const f = fixture();
  const result = await f.open().write(oldRevision, [source]);
  expect(f.events).toEqual(["unpublished", "copy", "published:" + oldRevision]);
  const attachment = result.draft.attachments[0];
  expect(attachment).toMatchObject({
    sizeBytes: bytes.length,
    mimeType: "image/png",
    width: 2,
    height: 3
  });
  expect(attachment.uri).toMatch(
    /^file:\/\/\/app-private\/documents\/journal-photo-drafts\/v1\/(?:[a-f0-9]{64}\/){3}/
  );
  expect(attachment.uri).toContain(oldRevision + "/photo-0.png");
  expect([...f.indexes.values()].join("")).not.toContain("file://");
  expect(f.files.get(source.uri)).toEqual(bytes);
  f.files.delete(source.uri);
  expect((await f.open().read(true)).draft).toEqual(result.draft);
  expect(f.files.get(attachment.uri)).toEqual(bytes);
});

it("isolates environment, account, and grow and leaves unrelated files on exact cleanup", async () => {
  const f = fixture();
  const a = await f.open().write(oldRevision, [source]);
  const otherOwner = f.open({ ...owner, accountId: "synthetic-b" });
  const otherGrow = f.open({ ...owner, growId: "grow-b" });
  const otherEnvironment = f.open({ ...owner, environment: "production" });
  expect((await otherOwner.read()).draft).toBeNull();
  expect((await otherGrow.read()).draft).toBeNull();
  expect((await otherEnvironment.read()).draft).toBeNull();
  const b = await otherOwner.write(oldRevision, [source]);
  expect(a.draft.attachments[0].uri).not.toBe(b.draft.attachments[0].uri);
  expect(await otherGrow.clear(oldRevision)).toEqual({
    removed: false,
    cleanupPending: false
  });
  expect(await f.open().clear(oldRevision)).toEqual({
    removed: true,
    cleanupPending: false
  });
  expect(f.files.has(a.draft.attachments[0].uri)).toBe(false);
  expect(f.files.get(b.draft.attachments[0].uri)).toEqual(bytes);
  expect(f.files.get(source.uri)).toEqual(bytes);
});

it("does not publish a copy with a different digest and preserves the earlier draft", async () => {
  const f = fixture();
  const earlier = await f.open().write(oldRevision, [source]);
  f.corruptNext();
  await expect(f.open().write(newRevision, [source])).rejects.toThrow(
    "could not be verified"
  );
  expect((await f.open().read(true)).draft).toEqual(earlier.draft);
  expect([...f.files.keys()].some((path) => path.includes(newRevision))).toBe(false);
});

it("keeps a retirement indexed on delete failure and does not delete a replacement with a stale revision", async () => {
  const f = fixture();
  const earlier = await f.open().write(oldRevision, [source]);
  f.failDelete();
  const replacement = await f.open().write(newRevision, [earlier.draft.attachments[0]]);
  expect(replacement.cleanupPending).toBe(true);
  expect(replacement.draft.attachments[0].uri).toContain(newRevision);
  expect(f.files.has(earlier.draft.attachments[0].uri)).toBe(true);
  expect((await f.open().clear(oldRevision)).removed).toBe(false);
  expect((await f.open().read(true)).draft).toEqual(replacement.draft);
  expect(f.files.has(earlier.draft.attachments[0].uri)).toBe(false);
  expect(f.files.get(replacement.draft.attachments[0].uri)).toEqual(bytes);
});

it("rejects a stored relative reference that does not match the generated owned path", async () => {
  const f = fixture();
  const original = await f.open().write(oldRevision, [source]);
  const [key, raw] = [...f.indexes][0];
  const index = JSON.parse(raw);
  index.current.photos[0].name = "../outside.png";
  f.indexes.set(key, JSON.stringify(index));
  const before = f.events.length;
  await expect(f.open().read(true)).rejects.toThrow("references could not be verified");
  await expect(f.open().clear(oldRevision)).rejects.toThrow(
    "references could not be verified"
  );
  expect(f.events.length).toBe(before);
  expect(f.files.get(original.draft.attachments[0].uri)).toEqual(bytes);
});

it("does not reopen a stored image whose bytes changed or accept a typed URL as picker custody", async () => {
  const f = fixture();
  const result = await f.open().write(oldRevision, [source]);
  f.files.set(result.draft.attachments[0].uri, Buffer.from("corrupted"));
  await expect(f.open().read(true)).rejects.toThrow("bytes could not be verified");
  expect(isNativeJournalDraftPhoto({ ...source, nativePickerFile: false })).toBe(false);
  expect(
    isNativeJournalDraftPhoto({ ...source, uri: "https://local.invalid/test.png" })
  ).toBe(false);
});

it("cleans interrupted staging without letting a case alias retire the accessible revision", async () => {
  const f = fixture();
  const revision = "abcdef00-0000-4000-8000-000000000001";
  const original = await f.open().write(revision, [source]);
  const [key, raw] = [...f.indexes][0];
  const index = JSON.parse(raw);
  const retained = original.draft.attachments[0].uri;
  f.indexes.set(key, JSON.stringify({ ...index, retiring: [revision.toUpperCase()] }));
  await expect(f.open().read(true)).rejects.toThrow("references could not be verified");
  expect(f.files.get(retained)).toEqual(bytes);

  const partial = retained.replace(revision, newRevision);
  f.files.set(partial, Buffer.from("interrupted synthetic copy"));
  f.dirs.add(partial.slice(0, partial.lastIndexOf("/") + 1));
  f.indexes.set(key, JSON.stringify({ ...index, retiring: [newRevision] }));
  expect((await f.open().read(true)).draft).toEqual(original.draft);
  expect(f.files.has(partial)).toBe(false);
  expect(f.files.get(retained)).toEqual(bytes);
});
