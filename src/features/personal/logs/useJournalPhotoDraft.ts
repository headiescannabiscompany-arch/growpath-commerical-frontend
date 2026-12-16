import { useCallback, useEffect, useRef, useState } from "react";
import { journalSaveKey } from "./journalSaveReceipt";
import {
  canStoreJournalPhotoDraft,
  clearJournalPhotoDraft,
  isJournalDraftPhotoBytes,
  makeJournalPhotoPreviews,
  readJournalPhotoDraft,
  writeJournalPhotoDraft
} from "./journalPhotoDraft";
import {
  isNativeJournalDraftPhoto,
  openNativeJournalPhotoStore,
  type NativeJournalPhotoScope,
  type NativePhotoAttachment
} from "./journalNativePhotoDraft";

type Attachment = NativePhotoAttachment & { localBytes?: Blob };
type ReopenedAttachment = Attachment & { sizeBytes: number };
type NativeStore = Awaited<ReturnType<typeof openNativeJournalPhotoStore>>;

export function useJournalPhotoDraft(
  scope: string | null,
  nativeScope: NativeJournalPhotoScope | null
) {
  const [supported, setSupported] = useState(false);
  const [ready, setReady] = useState(false);
  const [storedRevision, setStoredRevision] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const active = useRef(false);
  const working = useRef(false);
  const previews = useRef(new Set<string>());
  const linked = useRef<{ revision: string; uris: string[] } | null>(null);
  const nativeStore = useRef<NativeStore | null>(null);

  const releasePreview = useCallback((uri: string) => {
    if (previews.current.delete(uri)) URL.revokeObjectURL(uri);
  }, []);

  useEffect(() => {
    const currentPreviews = previews.current;
    active.current = true;
    return () => {
      active.current = false;
      currentPreviews.forEach(releasePreview);
    };
  }, [releasePreview]);

  useEffect(() => {
    const browser = Boolean(scope && canStoreJournalPhotoDraft());
    setSupported(Boolean(browser || nativeScope));
    let current = true;
    if (!browser && !nativeScope) return;
    setReady(false);
    setStoredRevision(null);
    async function readInitialDraft() {
      let revision: string | null;
      if (nativeScope) {
        const store = await openNativeJournalPhotoStore(nativeScope);
        const result = await store.read();
        if (!current) return;
        nativeStore.current = store;
        revision = result.draft?.revision ?? null;
        if (result.cleanupPending)
          setNotice("This device will retry removing replaced photos.");
      } else {
        revision = (await readJournalPhotoDraft(scope!))?.revision ?? null;
      }
      if (current) setStoredRevision(revision);
    }
    void readInitialDraft()
      .catch(() => {
        if (current) setNotice("Couldn’t read the photo draft on this device.");
      })
      .finally(() => {
        if (current) setReady(true);
      });
    return () => {
      current = false;
      nativeStore.current = null;
    };
  }, [scope, nativeScope]);

  function canSavePhoto(attachment: Attachment) {
    return nativeScope
      ? isNativeJournalDraftPhoto(attachment)
      : isJournalDraftPhotoBytes(attachment.localBytes);
  }

  async function savePhotos(attachments: Attachment[]) {
    const store = nativeStore.current;
    if ((!scope && !store) || !ready || working.current) return;
    const local = attachments.filter(canSavePhoto);
    if (!local.length) return;
    const nextRevision = journalSaveKey();
    const revision = store ? nextRevision.toLowerCase() : nextRevision;
    working.current = true;
    setBusy(true);
    try {
      let cleanupPending = false;
      let replacement: ReopenedAttachment[] | undefined;
      if (store) {
        const result = await store.write(revision, local);
        cleanupPending = result.cleanupPending;
        replacement = result.draft.attachments;
      } else {
        await writeJournalPhotoDraft(scope!, {
          revision,
          photos: local.map(({ localBytes, width, height }) => ({
            bytes: localBytes!,
            width,
            height
          }))
        });
      }
      if (!active.current || store !== nativeStore.current) return;
      linked.current = { revision, uris: (replacement ?? local).map(({ uri }) => uri) };
      setStoredRevision(revision);
      setNotice(
        cleanupPending
          ? "Photo draft saved. This device will retry removing replaced photos."
          : "Photo draft saved on this device."
      );
      return replacement?.map((attachment, index) => ({
        source: local[index].uri,
        attachment
      }));
    } catch {
      if (active.current && store === nativeStore.current)
        setNotice("Couldn’t save the photo draft on this device.");
    } finally {
      working.current = false;
      if (active.current) setBusy(false);
    }
  }

  async function reopenPhotos() {
    const store = nativeStore.current;
    if ((!scope && !store) || !ready || working.current) return;
    working.current = true;
    setBusy(true);
    try {
      let revision: string | undefined;
      let attachments: ReopenedAttachment[] | undefined;
      if (store) {
        const { draft } = await store.read(true);
        revision = draft?.revision;
        attachments = draft?.attachments;
      } else {
        const draft = await readJournalPhotoDraft(scope!);
        if (!active.current) return;
        revision = draft?.revision;
        if (draft) {
          attachments = makeJournalPhotoPreviews(draft);
          attachments.forEach(({ uri }) => previews.current.add(uri));
        }
      }
      if (!active.current || store !== nativeStore.current) return;
      if (!revision || !attachments) {
        setStoredRevision(null);
        setNotice("There is no photo draft to reopen.");
        return;
      }
      linked.current = { revision, uris: attachments.map(({ uri }) => uri) };
      setStoredRevision(revision);
      setNotice("Photo draft reopened.");
      return attachments;
    } catch {
      if (active.current && store === nativeStore.current)
        setNotice("Couldn’t reopen the photo draft on this device.");
      return;
    } finally {
      working.current = false;
      if (active.current) setBusy(false);
    }
  }

  const noteUploaded = useCallback(
    (source: string, uploaded: string) => {
      if (linked.current) {
        linked.current.uris = linked.current.uris.map((uri) =>
          uri === source ? uploaded : uri
        );
      }
      releasePreview(source);
    },
    [releasePreview]
  );

  const submittedPhotoDraft = useCallback((attachments: Attachment[]) => {
    const current = linked.current;
    return current?.uris.every((uri) =>
      attachments.some((attachment) => attachment.uri === uri)
    )
      ? current.revision
      : undefined;
  }, []);

  const clearConfirmedPhotos = useCallback(
    async (revision: string) => {
      const store = nativeStore.current;
      if (!scope && !store) return;
      try {
        const result = store
          ? await store.clear(revision)
          : {
              removed: await clearJournalPhotoDraft(scope!, revision),
              cleanupPending: false
            };
        if (
          active.current &&
          store === nativeStore.current &&
          linked.current?.revision === revision
        ) {
          linked.current = null;
          if (result.removed)
            setStoredRevision((previous) => (previous === revision ? null : previous));
          setNotice(
            result.cleanupPending
              ? "This device will retry removing the saved photos."
              : ""
          );
        }
      } catch {
        // The entry is already saved. Leave its local photo copy available.
      }
    },
    [scope]
  );

  async function discardPhotos() {
    const store = nativeStore.current;
    if ((!scope && !store) || !storedRevision || working.current) return;
    working.current = true;
    setBusy(true);
    try {
      const result = store
        ? await store.clear(storedRevision)
        : {
            removed: await clearJournalPhotoDraft(scope!, storedRevision),
            cleanupPending: false
          };
      if (!active.current || store !== nativeStore.current) return;
      if (!result.removed) {
        const latest = store
          ? (await store.read()).draft
          : await readJournalPhotoDraft(scope!);
        if (active.current && store === nativeStore.current) {
          setStoredRevision(latest?.revision ?? null);
          setNotice("The saved photo draft changed. Check it before discarding.");
        }
        return;
      }
      const removedUris =
        linked.current?.revision === storedRevision ? linked.current.uris : [];
      if (removedUris.length) linked.current = null;
      removedUris.forEach(releasePreview);
      setStoredRevision(null);
      setNotice(
        result.cleanupPending
          ? "Photo draft discarded. This device will retry removing its saved bytes."
          : "Saved photo draft discarded."
      );
      return removedUris;
    } catch {
      if (active.current && store === nativeStore.current)
        setNotice("Couldn’t discard the photo draft.");
    } finally {
      working.current = false;
      if (active.current) setBusy(false);
    }
  }

  return {
    supported,
    ready,
    hasDraft: Boolean(storedRevision),
    busy,
    notice,
    canSavePhoto,
    savePhotos,
    reopenPhotos,
    releasePreview,
    noteUploaded,
    submittedPhotoDraft,
    clearConfirmedPhotos,
    discardPhotos
  };
}
