import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState
} from "react";
import * as ImagePicker from "expo-image-picker";
import { useLocalSearchParams, useRouter } from "expo-router";
import {
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View
} from "react-native";

import { suggestLogInsights } from "@/api/logInsights";
import { listToolRuns } from "@/api/toolRuns";
import { useOptionalAuth } from "@/auth/AuthContext";
import CalendarDateField from "@/components/forms/CalendarDateField";
import PersonalFeedPlacement from "@/components/feed/PersonalFeedPlacement";
import { ScreenBoundary } from "@/components/ScreenBoundary";
import { CAPABILITY_KEYS, useEntitlements } from "@/entitlements";
import {
  normalizeLogInsightSuggestions,
  type LogInsightSuggestions
} from "@/features/personal/logs/normalizeLogInsights";
import {
  ToolPlantContextPicker,
  useToolPlantContext
} from "@/features/personal/tools/ToolPlantContextPicker";
import { useAppTheme, type ThemePalette } from "@/theme/appTheme";
import { radius } from "@/theme/theme";
import {
  isPersistedImageUri,
  persistImageUris,
  resolveImageUri,
  type UploadedPhotoMetadata
} from "@/utils/photoUploads";
import { API_URL } from "@/api/apiRequest";
import type { JournalRequestSession } from "@/api/journalSession";
import { checkJournalSave } from "@/api/logs";
import {
  journalSaveKey,
  journalReceiptScope,
  readJournalReceipt,
  writeJournalReceipt,
  clearJournalReceipt,
  type JournalSaveReceipt
} from "@/features/personal/logs/journalSaveReceipt";
import {
  clearJournalDeviceDraft,
  discardJournalDeviceDraft,
  journalDeviceDraftScope,
  journalLogTypes,
  markJournalDeviceDraftAttempt,
  readJournalDeviceDraft,
  writeJournalDeviceDraft,
  type JournalDeviceDraft,
  type JournalDraftText
} from "@/features/personal/logs/journalDeviceDraft";
import {
  enqueueJournalText,
  journalTextQueueScope
} from "@/features/personal/logs/journalTextQueue";
import { useJournalTextQueue } from "@/features/personal/logs/useJournalTextQueue";
import { browserJournalPhotoScope } from "@/features/personal/logs/journalPhotoDraft";
import { useJournalPhotoDraft } from "@/features/personal/logs/useJournalPhotoDraft";

import { createWorkspaceLog, getWorkspaceGrow } from "@/features/grows/workspaceData";
import { localCalendarDate } from "@/features/grows/routeUtils";

type SelectedPhoto = {
  uri: string;
  localBytes?: Blob;
  nativePickerFile?: boolean;
  width?: number | null;
  height?: number | null;
  mimeType?: string | null;
  sizeBytes?: number | null;
};

function param(value?: string | string[]) {
  return typeof value === "string" ? value : Array.isArray(value) ? value[0] || "" : "";
}

export type NewLogScreenProps = {
  workspace?: "personal" | "commercial";
};

const growActivities = [
  { title: "Planting", hint: "What did you plant, where, and how many?", type: "other" },
  { title: "Move", hint: "Which plants moved, and from where to where?", type: "other" },
  { title: "Batch stage change", hint: "Which batch changed stage? Include the count and the old and new stages.", type: "other" },
  { title: "Plant stage change", hint: "What was the previous stage and what is the new stage?", type: "other" },
  { title: "Trim", hint: "Which plants did you trim? Include the amount and unit if measured.", type: "training" },
  { title: "Harvest", hint: "What did you harvest? Include the amount, unit and batch name if known.", type: "harvest" },
  { title: "Waste", hint: "What was discarded, how much, and why?", type: "other" }
] as const;

type JournalParams = {
  growId?: string | string[];
  plantId?: string | string[];
  toolRunId?: string | string[];
  focus?: string | string[];
  from?: string | string[];
};

export default function NewLogScreen({ workspace = "personal" }: NewLogScreenProps = {}) {
  const params = useLocalSearchParams<JournalParams>();
  const growId = param(params.growId);
  const session = useOptionalAuth();
  const accountId = session?.user?.id;
  return (
    <JournalForm
      key={JSON.stringify([API_URL, workspace, accountId, growId])}
      workspace={workspace}
      accountId={accountId}
      journalBearer={session?.token ?? null}
      verifiedJournalSession={
        session?.isAuthed === true &&
        session.meStatus === "ready" &&
        Boolean(session.token)
      }
      growId={growId}
      params={params}
    />
  );
}

function JournalForm({
  workspace,
  accountId,
  journalBearer,
  verifiedJournalSession,
  growId,
  params
}: {
  workspace: "personal" | "commercial";
  accountId?: string;
  journalBearer: string | null;
  verifiedJournalSession: boolean;
  growId: string;
  params: JournalParams;
}) {
  const router = useRouter();
  const basePath = `/home/${workspace}`;
  const growNameScope =
    accountId && growId ? JSON.stringify([accountId, workspace, growId]) : null;
  const fromPersonalHome = workspace === "personal" && params.from === "personal-home";
  const growJournalHref = growId
    ? `${basePath}/grows/${encodeURIComponent(growId)}/journal`
    : `${basePath}/grows`;
  const showPhotosFirst =
    workspace === "personal" && Boolean(growId) && param(params.focus) === "photos";
  const initialPlantId = param(params.plantId);
  const queryToolRunId = param(params.toolRunId);
  const entitlements = useEntitlements();
  const { palette } = useAppTheme();
  const styles = useMemo(() => createNewLogStyles(palette), [palette]);
  const canCreateLog =
    entitlements.can(CAPABILITY_KEYS.LOGS_PERSONAL_WRITE) ||
    (entitlements as any).mode === "personal" ||
    (entitlements as any).mode === "commercial" ||
    !(entitlements as any).mode;
  // The form is keyed by account and grow. Personal plant links can change
  // without remounting, so reconcile them below before replacing a selection.
  const personal = workspace === "personal";
  const [firstPlant] = useState(initialPlantId);
  const {
    plants, plantId, selectedPlant, setPlantId, toolRunContext,
    error: plantError, loading: loadingPlants, retry: retryPlants
  } = useToolPlantContext(growId, personal ? firstPlant : initialPlantId, true, workspace);

  const [growNameRead, setGrowNameRead] = useState<{
    scope: string;
    name: string;
  } | null>(null);
  const growName = growNameRead?.scope === growNameScope ? growNameRead.name : "";
  const [showActivities, setShowActivities] = useState(() => workspace === "personal" && param(params.from) === "plant-card");
  const [title, setTitle] = useState("");
  const activity = growActivities.find(item => item.title === title);
  const fromPlantCard = workspace === "personal" && param(params.from) === "plant-card";
  const [plantRequired, setPlantRequired] = useState(fromPlantCard);
  const [keptSelection, setKeptSelection] = useState(false);
  const needsPlant = personal && (plantRequired || Boolean(plantId)) &&
    (!selectedPlant || selectedPlant.growId !== growId);
  const [date, setDate] = useState(() => localCalendarDate());
  const [notes, setNotes] = useState("");
  const [logType, setLogType] = useState<JournalDraftText["logType"]>("other");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [toolRuns, setToolRuns] = useState<any[]>([]);
  const [selectedToolRunId, setSelectedToolRunId] = useState(queryToolRunId);
  const [suggestions, setSuggestions] = useState<LogInsightSuggestions | null>(null);
  const [acceptedTags, setAcceptedTags] = useState<string[]>([]);
  const [rejectedTags, setRejectedTags] = useState<string[]>([]);
  const [photos, setPhotos] = useState<SelectedPhoto[]>([]);
  const [photoUrl, setPhotoUrl] = useState("");
  const draftGeneration = useRef(0);
  const saveInFlight = useRef(false);
  const receiptScope =
    workspace === "personal" ? journalReceiptScope(accountId, growId) : null;
  const deviceDraftScope =
    workspace === "personal" ? journalDeviceDraftScope(accountId, growId) : null;
  const nativePhotoDraftScope = useMemo(() => {
    if (
      workspace !== "personal" ||
      !verifiedJournalSession ||
      !accountId ||
      !growId ||
      !API_URL ||
      !["ios", "android"].includes(Platform.OS)
    )
      return null;
    return { environment: API_URL, accountId, growId };
  }, [accountId, growId, verifiedJournalSession, workspace]);
  const webPhotoScope =
    Platform.OS === "web" && workspace === "personal" && verifiedJournalSession
      ? browserJournalPhotoScope(API_URL, accountId, growId)
      : null;
  const photoDraft = useJournalPhotoDraft(webPhotoScope, nativePhotoDraftScope);
  const {
    busy: photoDraftBusy,
    noteUploaded,
    submittedPhotoDraft,
    clearConfirmedPhotos,
    releasePreview
  } = photoDraft;
  // A retained token can outlive account verification during refresh or a failed check.
  const queueScope =
    workspace === "personal" && verifiedJournalSession && journalBearer
      ? journalTextQueueScope(accountId, growId)
      : null;
  const textQueue = useJournalTextQueue(queueScope, growId, journalBearer, accountId);
  const [queueing, setQueueing] = useState(false);
  const [queueNotice, setQueueNotice] = useState("");
  const [deviceDraft, setDeviceDraft] = useState<JournalDeviceDraft | null>(null);
  const [draftReadFailed, setDraftReadFailed] = useState(false);
  const [deviceDraftReady, setDeviceDraftReady] = useState(!deviceDraftScope);
  const [deviceDraftBusy, setDeviceDraftBusy] = useState(false);
  const [deviceDraftNotice, setDeviceDraftNotice] = useState("");
  const [discardTarget, setDiscardTarget] = useState<JournalDeviceDraft | null>(null);
  const [discarding, setDiscarding] = useState(false);
  const linkedDeviceDraft = useRef<JournalDeviceDraft | null>(null);
  const writingDeviceDraft = useRef(false);
  const requestKey = useRef<string | null>(null);
  const submittedReceipt = useRef<JournalSaveReceipt | null>(null);
  const journalSession = useRef<JournalRequestSession | null>(null);
  useLayoutEffect(() => {
    if (
      workspace !== "personal" ||
      !verifiedJournalSession ||
      !journalBearer ||
      !accountId
    )
      return;
    const controller = new AbortController();
    journalSession.current = {
      bearer: journalBearer,
      signal: controller.signal,
      foreground: true
    };
    return () => {
      controller.abort();
      journalSession.current = null;
    };
  }, [workspace, accountId, growId, verifiedJournalSession, journalBearer]);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const [receiptReady, setReceiptReady] = useState(!receiptScope);
  const [unconfirmed, setUnconfirmed] = useState(false);
  const [savedLogId, setSavedLogId] = useState("");
  const [checkingSave, setCheckingSave] = useState(false);
  const [receiptNotice, setReceiptNotice] = useState("");

  const lastLink = useRef({ initialPlantId, fromPlantCard });
  const hasEntry = Boolean(
    title || notes || logType !== "other" || date !== localCalendarDate() ||
    photos.length || photoUrl || photoDraftBusy || selectedToolRunId ||
    analyzing || suggestions || saving || checkingSave || unconfirmed || deviceDraftBusy || queueing
  );
  useLayoutEffect(() => {
    if (!personal || (lastLink.current.initialPlantId === initialPlantId &&
        lastLink.current.fromPlantCard === fromPlantCard)) return;
    lastLink.current = { initialPlantId, fromPlantCard };
    if (hasEntry || saveInFlight.current || writingDeviceDraft.current || linkedDeviceDraft.current) {
      setKeptSelection(plantId !== initialPlantId);
      return;
    }
    setKeptSelection(false);
    setPlantRequired(fromPlantCard);
    setPlantId(initialPlantId);
    setShowActivities(fromPlantCard);
  }, [personal, initialPlantId, fromPlantCard, hasEntry, plantId, setPlantId]);

  useEffect(() => {
    if (!receiptScope) return;
    let current = true;
    void readJournalReceipt(receiptScope).then((receipt) => {
      if (!current) return;
      submittedReceipt.current = receipt;
      requestKey.current = receipt?.key ?? null;
      setUnconfirmed(Boolean(receipt));
      setReceiptReady(true);
    });
    return () => {
      current = false;
    };
  }, [receiptScope]);

  useEffect(() => {
    if (!deviceDraftScope) return;
    let current = true;
    void readJournalDeviceDraft(deviceDraftScope)
      .then((draft) => {
        if (current) setDeviceDraft(draft);
      })
      .catch(() => {
        if (current) setDraftReadFailed(true);
        if (current) setDeviceDraftNotice("Couldn’t read the text draft on this device.");
      })
      .finally(() => {
        if (current) setDeviceDraftReady(true);
      });
    return () => {
      current = false;
    };
  }, [deviceDraftScope]);

  function plantActionNotice() {
    if (!verifiedJournalSession || !accountId)
      return "Wait for your account to be verified before opening plant actions.";
    if (!receiptReady || !deviceDraftReady || loadingPlants)
      return "Checking your plant and Journal draft...";
    if (draftReadFailed)
      return "Reopen the Journal to check your saved draft before changing the plant lifecycle.";
    if (hasEntry) return "Save or close this journal draft before changing the plant lifecycle.";
    if (deviceDraft) return "Reopen your saved text draft below or manage the plant from Grows.";
    if (!plantId || !selectedPlant || needsPlant || plantError)
      return "Select a verified plant to open its lifecycle controls.";
    return null;
  }
  const actionNotice = plantActionNotice();
  // A press may finish after the form has changed. Bind it to the last
  // committed selection, eligibility and session, including a return to the same plant.
  const plantAction = useMemo(
    () => actionNotice ? null : { plantId },
    [actionNotice, plantId, initialPlantId, journalBearer]
  );
  const currentPlantAction = useRef<typeof plantAction>(null);
  useLayoutEffect(() => {
    currentPlantAction.current = plantAction;
    return () => { currentPlantAction.current = null; };
  }, [plantAction]);

  const canDiscard = Boolean(
    deviceDraftScope && deviceDraft && verifiedJournalSession && deviceDraftReady &&
    receiptReady && !unconfirmed && !checkingSave && !saving && !queueing && !deviceDraftBusy
  );

  useEffect(() => {
    setDiscardTarget(null);
  }, [deviceDraft, verifiedJournalSession, journalBearer, unconfirmed]);

  async function confirmDiscard() {
    if (
      !canDiscard || !deviceDraftScope || !discardTarget || deviceDraft !== discardTarget ||
      !mounted.current || !journalSession.current || requestKey.current ||
      saveInFlight.current || writingDeviceDraft.current
    ) return;

    writingDeviceDraft.current = true;
    setDeviceDraftBusy(true);
    setDiscarding(true);
    try {
      const removed = await discardJournalDeviceDraft(deviceDraftScope, discardTarget);
      const remaining = removed ? null : await readJournalDeviceDraft(deviceDraftScope);
      if (!mounted.current) return;
      // Preserve the current form, including edits made after the device copy.
      // A later save must not reuse the discarded draft's request key.
      if (linkedDeviceDraft.current === discardTarget) linkedDeviceDraft.current = null;
      setDeviceDraft(remaining);
      setDeviceDraftNotice(
        removed
          ? "Text draft discarded from this device."
          : remaining
            ? "The saved draft changed. Review it again before discarding."
            : "This draft is no longer on this device."
      );
    } catch {
      if (mounted.current)
        setDeviceDraftNotice("Couldn’t discard the text draft. Please try again.");
    } finally {
      writingDeviceDraft.current = false;
      if (mounted.current) {
        setDeviceDraftBusy(false);
        setDiscarding(false);
        setDiscardTarget(null);
      }
    }
  }

  async function saveDeviceDraft() {
    if (
      !deviceDraftScope ||
      !deviceDraftReady ||
      !receiptReady ||
      saveInFlight.current ||
      writingDeviceDraft.current ||
      checkingSave ||
      !(title.trim() || notes.trim())
    )
      return;
    const previous = linkedDeviceDraft.current;
    const saveKey = requestKey.current ?? previous?.saveKey ?? journalSaveKey();
    const draft: JournalDeviceDraft = {
      revision: journalSaveKey(),
      saveKey,
      attempted: Boolean(requestKey.current || previous?.attempted),
      plantId: plantId || null,
      title,
      date,
      notes,
      logType
    };
    writingDeviceDraft.current = true;
    setDeviceDraftBusy(true);
    try {
      await writeJournalDeviceDraft(deviceDraftScope, draft);
      if (!mounted.current) return;
      linkedDeviceDraft.current = draft;
      setDraftReadFailed(false);
      setDeviceDraft(draft);
      setDeviceDraftNotice("Text draft saved on this device.");
    } catch {
      if (mounted.current)
        setDeviceDraftNotice("Couldn’t save the text draft on this device.");
    } finally {
      writingDeviceDraft.current = false;
      if (mounted.current) setDeviceDraftBusy(false);
    }
  }

  function reopenDeviceDraft() {
    if (
      !deviceDraft ||
      !deviceDraftReady ||
      !receiptReady ||
      saveInFlight.current ||
      writingDeviceDraft.current ||
      checkingSave
    )
      return;
    if (unconfirmed && requestKey.current && requestKey.current !== deviceDraft.saveKey) {
      setDeviceDraftNotice("Resolve the earlier save before reopening this draft.");
      return;
    }
    const draftPlant = deviceDraft.plantId ?? "";
    if (draftPlant !== plantId && (selectedToolRunId || photos.length || photoUrl || photoDraftBusy)) {
      setDeviceDraftNotice("This draft has a different plant selection. Open it in a new entry without photos or a tool run.");
      return;
    }
    setPlantId(draftPlant);
    setPlantRequired(Boolean(draftPlant) || (deviceDraft.plantId === undefined && fromPlantCard));
    setKeptSelection(false);
    linkedDeviceDraft.current = deviceDraft;
    if (deviceDraft.attempted && !unconfirmed) {
      requestKey.current = deviceDraft.saveKey;
      setSavedLogId("");
      setReceiptNotice("");
      setUnconfirmed(true);
    }
    setTitle(deviceDraft.title);
    setDate(deviceDraft.date);
    setNotes(deviceDraft.notes);
    setLogType(deviceDraft.logType);
    invalidateSuggestions();
    setDeviceDraftNotice(
      deviceDraft.plantId === undefined
        ? "This older text draft has no saved plant. Check the selection before saving."
        : "Text draft reopened."
    );
  }

  const removeSavedDeviceDraft = useCallback(
    async (draft: JournalDeviceDraft) => {
      if (!deviceDraftScope) return;
      try {
        const removed = await clearJournalDeviceDraft(deviceDraftScope, draft);
        if (mounted.current && removed) {
          setDeviceDraft((current) =>
            current?.revision === draft.revision ? null : current
          );
        }
      } catch {
        // The saved operation key still allows recovery if the device copy remains.
      }
    },
    [deviceDraftScope]
  );

  const textOnly =
    !plantRequired &&
    !plantId &&
    !selectedToolRunId &&
    !photos.length &&
    !photoUrl.trim() &&
    !suggestions &&
    !acceptedTags.length &&
    !rejectedTags.length;
  const canQueueText = Boolean(
    queueScope &&
    textQueue.ready &&
    receiptReady &&
    textOnly &&
    !unconfirmed &&
    !checkingSave &&
    !saving &&
    !queueing &&
    !deviceDraftBusy &&
    title.trim() &&
    date.trim()
  );

  async function queueText() {
    if (
      !canQueueText ||
      !queueScope ||
      saveInFlight.current ||
      writingDeviceDraft.current
    )
      return;
    const draft = linkedDeviceDraft.current;
    const key = draft?.saveKey ?? journalSaveKey();
    saveInFlight.current = true;
    setQueueing(true);
    setQueueNotice("");
    try {
      await enqueueJournalText(
        queueScope,
        { title: title.trim(), date: date.trim(), notes: notes.trim(), logType },
        key
      );
      if (draft) await removeSavedDeviceDraft(draft);
      if (!mounted.current) return;
      linkedDeviceDraft.current = null;
      draftGeneration.current += 1;
      setTitle("");
      setDate(localCalendarDate());
      setNotes("");
      setLogType("other");
      setAnalyzing(false);
      setDeviceDraftNotice("");
      setQueueNotice("Text entry queued.");
      textQueue.refresh();
    } catch {
      if (mounted.current)
        setQueueNotice("Couldn’t queue the text entry on this device.");
    } finally {
      saveInFlight.current = false;
      if (mounted.current) setQueueing(false);
    }
  }

  async function checkLastSave() {
    const key = requestKey.current;
    const session = journalSession.current;
    if (!key || !session || saveInFlight.current || checkingSave) return;
    setCheckingSave(true);
    try {
      const result = await checkJournalSave(growId, key, session);
      if (!mounted.current || session.signal.aborted || key !== requestKey.current) return;
      setSavedLogId(result.status === "saved" ? result.logId : "");
      setReceiptNotice(
        result.status === "saved"
          ? "Your earlier entry is saved."
          : result.status === "removed"
            ? "Your earlier entry was removed. You can start a separate entry."
            : "No saved entry is confirmed yet. Complete this draft and save it again."
      );
    } catch {
      if (mounted.current && !session.signal.aborted)
        setReceiptNotice("The previous save could not be checked. Try again.");
    } finally {
      if (mounted.current) setCheckingSave(false);
    }
  }

  function openSavedEntry() {
    const key = requestKey.current;
    if (!key || !savedLogId || saveInFlight.current || checkingSave) return;
    try {
      router.push(`${basePath}/logs/${encodeURIComponent(savedLogId)}` as any);
      // Returning to this mounted draft preserves edits. A fresh composer starts a new entry.
      void clearJournalReceipt(receiptScope, key);
      const draft = linkedDeviceDraft.current ?? deviceDraft;
      const receipt = submittedReceipt.current;
      if (
        draft?.saveKey === key &&
        receipt?.key === key &&
        receipt.submittedDeviceDraftRevision === draft.revision
      ) {
        void removeSavedDeviceDraft(draft);
      }
    } catch {
      setReceiptNotice("Your entry is saved. Try opening it again.");
    }
  }

  async function startSeparateEntry() {
    const key = requestKey.current;
    if (!key || saveInFlight.current || checkingSave) return;
    requestKey.current = null;
    submittedReceipt.current = null;
    linkedDeviceDraft.current = null;
    setSavedLogId("");
    setUnconfirmed(false);
    setReceiptNotice("");
    setError("");
    await clearJournalReceipt(receiptScope, key);
  }

  useEffect(() => {
    if (!growNameScope) return;
    let current = true;
    void getWorkspaceGrow(workspace, growId, {
      verifyRecords: true,
      notifyTransport: false
    })
      .catch(() => null)
      .then((grow: { id: string; _id?: string; name?: string } | null) => {
        if (!current) return;
        const matches = grow?.id === growId || grow?._id === growId;
        const name = matches && typeof grow?.name === "string" ? grow.name.trim() : "";
        setGrowNameRead({ scope: growNameScope, name });
      });
    return () => {
      current = false;
    };
  }, [growId, growNameScope, workspace]);

  useEffect(() => {
    if (!growId) return;
    listToolRuns({ growId, workspaceType: workspace })
      .then((rows) => setToolRuns(rows.slice(0, 8)))
      .catch(() => setToolRuns([]));
  }, [growId, workspace]);

  const selectedToolRun = useMemo(
    () =>
      toolRuns.find(
        (run) => String(run?._id || run?.id || "") === String(selectedToolRunId || "")
      ),
    [selectedToolRunId, toolRuns]
  );

  useEffect(() => {
    const runPlantId = String(selectedToolRun?.plantId || "").trim();
    if (runPlantId && !plantId) {
      setPlantId(runPlantId);
    }
  }, [plantId, selectedToolRun?.plantId, setPlantId]);

  const canSave = Boolean(
    !needsPlant && receiptReady && !checkingSave && growId && title.trim() && date.trim()
  );

  const pickPhotos = useCallback(async () => {
    if (saveInFlight.current) return;
    const generation = draftGeneration.current;
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (generation !== draftGeneration.current) return;
      if (!permission.granted) {
        setError("Photo-library permission is required to attach images.");
        return;
      }
      const picked = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsMultipleSelection: true,
        allowsEditing: false,
        quality: 0.8
      });
      if (generation !== draftGeneration.current || picked.canceled) return;
      setPhotos((current) => [
        ...current,
        ...picked.assets
          .filter((asset) => asset.uri)
          .map((asset) => ({
            uri: asset.uri,
            localBytes: asset.file,
            nativePickerFile: Platform.OS === "ios" || Platform.OS === "android",
            width: asset.width ?? null,
            height: asset.height ?? null,
            mimeType: asset.mimeType ?? null,
            sizeBytes: asset.fileSize ?? null
          }))
      ]);
    } catch (failure: any) {
      if (generation === draftGeneration.current) {
        setError(failure?.message || "Unable to attach photos.");
      }
    }
  }, []);

  const addPhotoUrl = useCallback(() => {
    if (saveInFlight.current) return;
    const uri = photoUrl.trim();
    if (!uri) return;
    if (!isPersistedImageUri(uri)) {
      setError("Paste a saved image URL or /uploads/... path.");
      return;
    }
    setPhotos((current) => [
      ...current,
      {
        uri,
        width: null,
        height: null,
        mimeType: null,
        sizeBytes: null
      }
    ]);
    setPhotoUrl("");
    setError("");
  }, [photoUrl]);

  const analyzeDraft = useCallback(async () => {
    if (saveInFlight.current || !growId || analyzing || !notes.trim()) return;
    const generation = draftGeneration.current;
    setAnalyzing(true);
    setError("");
    try {
      const normalized = normalizeLogInsightSuggestions(
        await suggestLogInsights({
          growId,
          title: title.trim(),
          notes: notes.trim(),
          logType,
          workspaceType: workspace
        })
      );
      if (generation !== draftGeneration.current) return;
      setSuggestions(normalized);
      setAcceptedTags([]);
      setRejectedTags([]);
      if (!normalized.tags.length && !normalized.summary) {
        setError("The analysis provider returned no usable log suggestions.");
      }
    } catch (failure: any) {
      if (generation === draftGeneration.current) {
        setError(failure?.message || "Unable to analyze this draft log.");
      }
    } finally {
      if (generation === draftGeneration.current) setAnalyzing(false);
    }
  }, [analyzing, growId, logType, notes, title, workspace]);

  const save = useCallback(async () => {
    if (saveInFlight.current || writingDeviceDraft.current || photoDraftBusy) return;
    if (!canSave) {
      setError("A grow, title, and date are required.");
      return;
    }
    const session = journalSession.current;
    if (workspace === "personal" && !session) {
      setError("Verify your sign-in before saving this entry.");
      return;
    }
    const deviceDraftForSave = linkedDeviceDraft.current;
    const photoDraftForSave = submittedPhotoDraft(photos);
    saveInFlight.current = true;
    setSaving(true);
    setError("");
    try {
      const savedPhotoDetails = new Map<string, UploadedPhotoMetadata>();
      const uploadedPhotos = await persistImageUris(
        photos.map((photo) => photo.uri),
        {
          prepareForJournal: true,
          ...(session ? { journalSession: session } : {}),
          onUploaded: (sourceUri, url, metadata) => {
            if (session?.signal.aborted) return;
            const source = photos.find((photo) => photo.uri === sourceUri);
            const saved = { ...source, ...metadata, uri: url };
            savedPhotoDetails.set(url, metadata);
            // Keep completed uploads if a later photo or saving the entry fails.
            setPhotos((current) =>
              current.map((photo) => (photo.uri === sourceUri ? saved : photo))
            );
            noteUploaded(sourceUri, url);
          }
        }
      );
      if (!mounted.current || session?.signal.aborted) return;
      let key: string | undefined;
      if (workspace === "personal") {
        const previousKey = requestKey.current;
        key = previousKey ?? deviceDraftForSave?.saveKey ?? journalSaveKey();
        const revision =
          !previousKey &&
          deviceDraftForSave &&
          !deviceDraftForSave.attempted &&
          deviceDraftForSave.saveKey === key &&
          deviceDraftForSave.title.trim() === title.trim() &&
          deviceDraftForSave.date.trim() === date.trim() &&
          deviceDraftForSave.notes.trim() === notes.trim() &&
          deviceDraftForSave.logType === logType
            ? deviceDraftForSave.revision
            : undefined;
        requestKey.current = key;
        submittedReceipt.current = await writeJournalReceipt(receiptScope, key, revision);
        if (deviceDraftScope && deviceDraftForSave?.saveKey === key) {
          try {
            await markJournalDeviceDraftAttempt(deviceDraftScope, deviceDraftForSave);
          } catch {
            // The stored operation key is already stable across reopens.
          }
        }
      }
      if (!mounted.current || session?.signal.aborted) return;
      const entry: Parameters<typeof createWorkspaceLog>[1] = {
        ...(key ? { clientSaveKey: key } : {}),
        growId,
        plantId: toolRunContext.plantId,
        title: title.trim(),
        date: date.trim(),
        notes: notes.trim(),
        type: logType,
        toolRunId: selectedToolRunId || undefined,
        photos: uploadedPhotos,
        photoMetadata: uploadedPhotos.map((url, index) => ({
          growId,
          plantId: toolRunContext.plantId || null,
          url,
          mimeType: photos[index]?.mimeType || null,
          width: photos[index]?.width || null,
          height: photos[index]?.height || null,
          sizeBytes: photos[index]?.sizeBytes || null,
          ...savedPhotoDetails.get(url),
          stage: logType,
          consentForAI: Boolean(suggestions),
          consentForTraining: false
        })),
        tags: acceptedTags,
        rejectedTags,
        aiInsight: suggestions
          ? {
              summary: suggestions.summary,
              missingData: suggestions.missingData,
              suggestedTask: suggestions.suggestedTask,
              source: suggestions.source,
              acceptedTags,
              rejectedTags
            }
          : undefined
      };
      const created = await createWorkspaceLog(workspace, entry, session ?? undefined);
      if (!created) throw new Error("Failed to create log.");
      if (key) await clearJournalReceipt(receiptScope, key);
      if (key && deviceDraftForSave?.saveKey === key) {
        await removeSavedDeviceDraft(deviceDraftForSave);
      }
      if (photoDraftForSave) await clearConfirmedPhotos(photoDraftForSave);
      if (!mounted.current) return;
      linkedDeviceDraft.current = null;
      setDeviceDraftNotice("");
      if (key) {
        requestKey.current = null;
        submittedReceipt.current = null;
        setUnconfirmed(false);
        setSavedLogId("");
        setReceiptNotice("");
      }
      // A retained screen must not reuse a saved draft, even if navigation fails.
      // Invalidate outstanding photo/AI work before clearing its completed state.
      draftGeneration.current += 1;
      setTitle("");
      setDate(localCalendarDate());
      setNotes("");
      setLogType("other");
      photos.forEach(({ uri }) => releasePreview(uri));
      setPhotos([]);
      setPhotoUrl("");
      setSuggestions(null);
      setAcceptedTags([]);
      setRejectedTags([]);
      setSelectedToolRunId("");
      setAnalyzing(false);
      setError("");
      try {
        router.replace(`${basePath}/grows/${growId}/journal`);
      } catch {
        setError("Journal entry saved. Open the grow journal to view it.");
      }
    } catch (failure: any) {
      if (!mounted.current || session?.signal.aborted) return;
      if (requestKey.current) {
        setUnconfirmed(true);
        if (
          failure?.code === "PERSONAL_LOG_SAVE_CONFLICT" &&
          /^[0-9a-f]{24}$/i.test(String(failure?.data?.logId ?? ""))
        )
          setSavedLogId(failure.data.logId);
      }
      setError(failure?.message || "Failed to create log.");
    } finally {
      saveInFlight.current = false;
      if (mounted.current) setSaving(false);
    }
  }, [
    acceptedTags,
    basePath,
    canSave,
    receiptScope,
    deviceDraftScope,
    removeSavedDeviceDraft,
    photoDraftBusy,
    submittedPhotoDraft,
    noteUploaded,
    clearConfirmedPhotos,
    releasePreview,
    date,
    growId,
    logType,
    notes,
    photos,
    rejectedTags,
    router,
    selectedToolRunId,
    suggestions,
    toolRunContext.plantId,
    title,
    workspace
  ]);

  function reviewTag(tag: string, decision: "accept" | "reject") {
    if (saveInFlight.current) return;
    if (decision === "accept") {
      setAcceptedTags((current) =>
        current.includes(tag) ? current.filter((item) => item !== tag) : [...current, tag]
      );
      setRejectedTags((current) => current.filter((item) => item !== tag));
    } else {
      setRejectedTags((current) =>
        current.includes(tag) ? current.filter((item) => item !== tag) : [...current, tag]
      );
      setAcceptedTags((current) => current.filter((item) => item !== tag));
    }
  }

  function invalidateSuggestions() {
    setSuggestions(null);
    setAcceptedTags([]);
    setRejectedTags([]);
  }

  const photoSection = (
    <>
      <View style={styles.photoHeader}>
        <Text accessibilityRole="header" aria-level={2} style={styles.label}>
          Photos
        </Text>
        <Pressable
          style={styles.secondaryButton}
          disabled={saving}
          onPress={pickPhotos}
          accessibilityRole="button"
          accessibilityLabel="Attach log photos"
        >
          <Text style={styles.secondaryButtonText}>
            {photos.length ? "Add More Photos" : "Attach Photos"}
          </Text>
        </Pressable>
      </View>
      {photos.length ? (
        <View style={styles.photoGrid}>
          {photos.map((photo, index) => (
            <View key={`${photo.uri}-${index}`} style={styles.photoTile}>
              <Image
                source={{ uri: resolveImageUri(photo.uri) }}
                style={styles.photoThumb}
                accessibilityLabel={`Attached journal photo ${index + 1}`}
              />
              <Pressable
                style={styles.removePhoto}
                disabled={saving}
                onPress={() => {
                  if (saveInFlight.current) return;
                  setPhotos((current) =>
                    current.filter((_, itemIndex) => itemIndex !== index)
                  );
                  releasePreview(photo.uri);
                }}
                accessibilityRole="button"
                accessibilityLabel={`Remove attached photo ${index + 1}`}
              >
                <Text style={styles.removePhotoText}>Remove</Text>
              </Pressable>
            </View>
          ))}
        </View>
      ) : null}
      <View style={styles.urlRow}>
        <TextInput
          style={styles.urlInput}
          value={photoUrl}
          editable={!saving}
          onChangeText={(value) => {
            if (!saveInFlight.current) setPhotoUrl(value);
          }}
          placeholder="/uploads/grow-photo.jpg or https://..."
          placeholderTextColor={palette.textMuted}
          accessibilityLabel="Photo URL"
        />
        <Pressable
          style={[styles.secondaryButton, !photoUrl.trim() && styles.disabled]}
          disabled={saving || !photoUrl.trim()}
          onPress={addPhotoUrl}
          accessibilityRole="button"
          accessibilityLabel="Add photo URL"
        >
          <Text style={styles.secondaryButtonText}>Add URL</Text>
        </Pressable>
      </View>
      {photoDraft.supported ? (
        <View style={{ gap: 8 }}>
          <Pressable
            style={styles.secondaryButton}
            disabled={
              !photoDraft.ready ||
              photoDraftBusy ||
              saving ||
              !photos.some(photoDraft.canSavePhoto)
            }
            onPress={async () => {
              if (saveInFlight.current) return;
              const replacements = await photoDraft.savePhotos(photos);
              if (replacements && mounted.current) {
                setPhotos((current) =>
                  current.map(
                    (photo) =>
                      replacements.find(({ source }) => source === photo.uri)
                        ?.attachment ?? photo
                  )
                );
              }
            }}
            accessibilityRole="button"
          >
            <Text style={styles.secondaryButtonText}>
              {photoDraft.hasDraft
                ? "Replace saved device photos"
                : "Save selected photos on this device"}
            </Text>
          </Pressable>
          {photoDraft.hasDraft ? (
            <Pressable
              style={styles.secondaryButton}
              disabled={photoDraftBusy || saving || photos.length > 0}
              onPress={async () => {
                if (saveInFlight.current) return;
                const restored = await photoDraft.reopenPhotos();
                if (restored && mounted.current)
                  setPhotos((current) => [...current, ...restored]);
              }}
              accessibilityRole="button"
            >
              <Text style={styles.secondaryButtonText}>Reopen saved photos</Text>
            </Pressable>
          ) : null}
          {photoDraft.hasDraft ? (
            <Pressable
              style={styles.secondaryButton}
              disabled={photoDraftBusy || saving}
              onPress={async () => {
                if (saveInFlight.current) return;
                const discardedUris = await photoDraft.discardPhotos();
                if (discardedUris?.length && mounted.current) {
                  setPhotos((current) =>
                    current.filter(({ uri }) => !discardedUris.includes(uri))
                  );
                }
              }}
              accessibilityRole="button"
            >
              <Text style={styles.secondaryButtonText}>Discard saved photos</Text>
            </Pressable>
          ) : null}
          {photoDraft.notice ? (
            <Text accessibilityLiveRegion="polite" style={styles.helper}>
              {photoDraft.notice}
            </Text>
          ) : null}
        </View>
      ) : null}
    </>
  );

  return (
    <ScreenBoundary
      title="New Journal Entry"
      showBack
      preferBackFallback
      backFallbackHref={fromPersonalHome ? "/home/personal" : growJournalHref}
    >
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        <Text accessibilityRole="header" style={styles.title}>
          New Journal Entry
        </Text>
        <Text style={styles.subtitle} numberOfLines={2}>
          {growName ? `Grow: ${growName}` : growId ? "Selected grow" : "No grow selected"}
        </Text>
        {showPhotosFirst ? photoSection : null}
        <PersonalFeedPlacement
          placement="top"
          routeKey={
            workspace === "commercial" ? "commercial_new_log" : "personal_new_log"
          }
          longContent
        />
        {!canCreateLog ? (
          <Text style={styles.notice}>
            Basic journal entries are available to personal growers. If saving fails, use
            Report Bug from Profile so support can inspect your account access.
          </Text>
        ) : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {unconfirmed ? (
          <View style={{ gap: 8 }}>
            <Text accessibilityLiveRegion="polite" style={styles.subtitle}>
              {receiptNotice ||
                "Check the earlier save or retry this entry. Start a separate entry only if you want another journal record."}
            </Text>
            {savedLogId ? (
              <Pressable
                style={{ minHeight: 44, justifyContent: "center" }}
                accessibilityRole="button"
                disabled={saving || checkingSave}
                onPress={openSavedEntry}
              >
                <Text style={styles.label}>Open saved entry</Text>
              </Pressable>
            ) : (
              <Pressable
                style={{ minHeight: 44, justifyContent: "center" }}
                accessibilityRole="button"
                disabled={saving || checkingSave}
                onPress={() => void checkLastSave()}
              >
                <Text style={styles.label}>
                  {checkingSave ? "Checking…" : "Check earlier save"}
                </Text>
              </Pressable>
            )}
            <Pressable
              style={{ minHeight: 44, justifyContent: "center" }}
              accessibilityRole="button"
              disabled={saving || checkingSave}
              onPress={() => void startSeparateEntry()}
            >
              <Text style={styles.label}>Start a separate entry</Text>
            </Pressable>
          </View>
        ) : null}

        <ToolPlantContextPicker
          plants={plants}
          plantId={plantId}
          selectedPlant={selectedPlant}
          loading={personal && loadingPlants}
          error={personal && plantError ? "Couldn’t load plants. Retry to verify the selection." : ""}
          onRetry={retryPlants}
          showWhenEmpty={needsPlant}
          onSelect={(value) => {
            if (saveInFlight.current) return;
            setKeptSelection(false);
            setPlantId(value);
          }}
          description="Journal entries and attached photos save the selected plant, crop, cultivar, size, pheno, and timing context when available."
        />

        {personal && keptSelection ? (
          <Text accessibilityRole="alert" style={styles.notice}>
            Your entry kept its original selection. Choose another plant above to change it.
          </Text>
        ) : null}
        {personal && selectedPlant && !needsPlant ? (
          <Text accessibilityLiveRegion="polite" style={styles.helper}>
            Journal plant · {selectedPlant.name || plantId}
          </Text>
        ) : null}
        {needsPlant ? (
          <Text accessibilityRole="alert" style={styles.notice}>
            Select a plant from this grow before saving. If it is missing, reopen Plants to check it.
          </Text>
        ) : null}
        {workspace === "personal" && growId && !queryToolRunId ? (
          <View>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: showActivities }}
              style={{ minHeight: 44, justifyContent: "center" }}
              onPress={() => setShowActivities(open => !open)}
            >
              <Text style={styles.label}>
                {showActivities ? "Hide grow activities" : "Record a grow activity"}
              </Text>
            </Pressable>
            {showActivities ? (
              <>
                <Text style={styles.subtitle}>
                  {title
                    ? "Clear the title to choose a different activity. Your notes will stay."
                    : "Choose a starting title and type. Only Create Log saves the entry to your Journal. Plant details stay unchanged."}
                </Text>
                <View style={styles.row}>
                  {growActivities.map(item => (
                    <Pressable
                      key={item.title}
                      accessibilityRole="button"
                      accessibilityLabel={`Record ${item.title}`}
                      accessibilityState={{ selected: activity === item }}
                      disabled={Boolean(title) || saving || checkingSave || deviceDraftBusy || queueing}
                      style={[styles.chip, { minHeight: 44, justifyContent: "center" }, activity === item && styles.chipOn]}
                      onPress={() => {
                        if (saveInFlight.current || title) return;
                        setTitle(item.title);
                        setLogType(item.type);
                        invalidateSuggestions();
                        setShowActivities(false);
                      }}
                    >
                      <Text style={[styles.chipText, activity === item && styles.chipTextOn]}>
                        {item.title}
                      </Text>
                    </Pressable>
                  ))}
                </View>
                <Text style={styles.subtitle}>
                  To change a plant's lifecycle, manage its saved plant record. Manicure keeps it active; whole-plant harvest and destruction end its active lifecycle.
                </Text>
                {actionNotice ? (
                  <Text style={styles.subtitle}>{actionNotice}</Text>
                ) : (
                  <Pressable
                    accessibilityRole="button"
                    style={{ minHeight: 44, justifyContent: "center" }}
                    onPress={() => {
                      if (
                        !plantAction ||
                        currentPlantAction.current !== plantAction ||
                        !journalSession.current ||
                        saveInFlight.current ||
                        writingDeviceDraft.current ||
                        linkedDeviceDraft.current
                      )
                        return;
                      router.push(
                        `${basePath}/grows/${encodeURIComponent(growId)}/plants?plantId=${encodeURIComponent(plantId)}` as any
                      );
                    }}
                  >
                    <Text style={styles.label}>Manage selected plant lifecycle</Text>
                  </Pressable>
                )}
              </>
            ) : null}
            {activity ? (
              <Text accessibilityLiveRegion="polite" style={styles.subtitle}>{activity.hint}</Text>
            ) : null}
          </View>
        ) : null}
        <Text style={styles.label}>Title</Text>
        <TextInput
          style={styles.input}
          value={title}
          editable={!saving}
          onChangeText={(value) => {
            if (saveInFlight.current) return;
            setTitle(value);
            invalidateSuggestions();
          }}
          placeholder="Day 12 - Defoliation"
          placeholderTextColor={palette.textMuted}
          accessibilityLabel="Log title"
        />
        <CalendarDateField
          label="Date"
          value={date}
          disabled={saving}
          onChange={(value) => {
            if (!saveInFlight.current) setDate(value);
          }}
          placeholder="Choose log date"
          accessibilityLabel="Log date"
          optional={false}
        />
        <Text style={styles.label}>Type</Text>
        <View style={styles.row}>
          {journalLogTypes.map((type) => (
            <Pressable
              key={type}
              disabled={saving}
              onPress={() => {
                if (saveInFlight.current) return;
                setLogType(type);
                invalidateSuggestions();
              }}
              accessibilityRole="button"
              accessibilityLabel={`Log type ${type}`}
              style={[styles.chip, logType === type && styles.chipOn]}
            >
              <Text style={[styles.chipText, logType === type && styles.chipTextOn]}>
                {type}
              </Text>
            </Pressable>
          ))}
        </View>
        <Text style={styles.label}>Notes</Text>
        <TextInput
          style={styles.notes}
          value={notes}
          editable={!saving}
          onChangeText={(value) => {
            if (saveInFlight.current) return;
            setNotes(value);
            invalidateSuggestions();
          }}
          multiline
          placeholder="What changed today?"
          placeholderTextColor={palette.textMuted}
          accessibilityLabel="Log notes"
        />

        {!showPhotosFirst ? photoSection : null}

        <Pressable
          style={[
            styles.secondaryButton,
            (!notes.trim() || analyzing) && styles.disabled
          ]}
          disabled={
            saving ||
            !notes.trim() ||
            analyzing ||
            !entitlements.can(CAPABILITY_KEYS.DIAGNOSE_AI)
          }
          onPress={analyzeDraft}
          accessibilityRole="button"
          accessibilityLabel="Suggest tags and summary"
        >
          <Text style={styles.secondaryButtonText}>
            {analyzing ? "Analyzing..." : "Suggest Tags and Summary"}
          </Text>
        </Pressable>
        <PersonalFeedPlacement
          placement="middle"
          routeKey="personal_new_log"
          longContent
        />
        {!entitlements.can(CAPABILITY_KEYS.DIAGNOSE_AI) ? (
          <Text style={styles.helper}>AI suggestions are unavailable for this plan.</Text>
        ) : null}

        {suggestions ? (
          <View style={styles.insightCard}>
            <Text style={styles.insightTitle}>Suggestions | {suggestions.source}</Text>
            {suggestions.source === "unverified" ? (
              <Text style={styles.warning}>
                Provider provenance is missing. Review carefully.
              </Text>
            ) : null}
            {suggestions.summary ? (
              <Text style={styles.helper}>{suggestions.summary}</Text>
            ) : null}
            <View style={styles.row}>
              {suggestions.tags.map((tag) => (
                <View key={tag} style={styles.tagReview}>
                  <Text style={styles.tagName}>{tag}</Text>
                  <Pressable
                    style={[
                      styles.reviewButton,
                      acceptedTags.includes(tag) && styles.accepted
                    ]}
                    onPress={() => reviewTag(tag, "accept")}
                    disabled={saving}
                    accessibilityRole="button"
                    accessibilityLabel={`Accept tag ${tag}`}
                  >
                    <Text style={styles.reviewText}>Accept</Text>
                  </Pressable>
                  <Pressable
                    style={[
                      styles.reviewButton,
                      rejectedTags.includes(tag) && styles.rejected
                    ]}
                    onPress={() => reviewTag(tag, "reject")}
                    disabled={saving}
                    accessibilityRole="button"
                    accessibilityLabel={`Reject tag ${tag}`}
                  >
                    <Text style={styles.reviewText}>Reject</Text>
                  </Pressable>
                </View>
              ))}
            </View>
            {suggestions.missingData.map((item) => (
              <Text key={item} style={styles.helper}>
                Missing context: {item}
              </Text>
            ))}
          </View>
        ) : null}

        {toolRuns.length ? (
          <>
            <Text style={styles.label}>Attach recent tool result</Text>
            <View style={styles.row}>
              <Pressable
                disabled={saving}
                onPress={() => {
                  if (!saveInFlight.current) setSelectedToolRunId("");
                }}
                accessibilityRole="button"
                accessibilityLabel="Attach no tool result"
                style={[styles.chip, !selectedToolRunId && styles.chipOn]}
              >
                <Text style={[styles.chipText, !selectedToolRunId && styles.chipTextOn]}>
                  none
                </Text>
              </Pressable>
              {toolRuns.map((run, index) => {
                const id = String(run?._id || run?.id || `run-${index}`);
                return (
                  <Pressable
                    key={id}
                    disabled={saving}
                    onPress={() => {
                      if (!saveInFlight.current) setSelectedToolRunId(id);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`Attach tool result ${run?.toolType || run?.toolName || "tool"}`}
                    style={[styles.chip, selectedToolRunId === id && styles.chipOn]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        selectedToolRunId === id && styles.chipTextOn
                      ]}
                    >
                      {run?.toolType || run?.toolName || "tool"}
                    </Text>
                    {run?.plantId ? (
                      <Text
                        style={[
                          styles.chipSubtext,
                          selectedToolRunId === id && styles.chipTextOn
                        ]}
                      >
                        plant linked
                      </Text>
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
          </>
        ) : null}

        {deviceDraftScope ? (
          <View style={{ gap: 8 }}>
            <Text style={styles.helper}>
              This draft keeps the title, date, type, notes and plant selection.
            </Text>
            <Pressable
              style={styles.secondaryButton}
              disabled={
                !deviceDraftReady ||
                !receiptReady ||
                deviceDraftBusy ||
                saving ||
                checkingSave ||
                !(title.trim() || notes.trim())
              }
              onPress={() => void saveDeviceDraft()}
              accessibilityRole="button"
            >
              <Text style={styles.secondaryButtonText}>
                {deviceDraftBusy && !discarding
                  ? "Saving text draft…"
                  : deviceDraft && !linkedDeviceDraft.current
                    ? "Replace the text draft on this device"
                    : "Save text draft on this device"}
              </Text>
            </Pressable>
            {deviceDraft ? (
              <Pressable
                style={styles.secondaryButton}
                disabled={!receiptReady || deviceDraftBusy || saving || checkingSave}
                onPress={reopenDeviceDraft}
                accessibilityRole="button"
              >
                <Text style={styles.secondaryButtonText}>Reopen text draft</Text>
              </Pressable>
            ) : null}
            {deviceDraft && verifiedJournalSession && !unconfirmed ? (
              discardTarget === deviceDraft ? (
                <View style={styles.discardPanel}>
                  <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={styles.label}>
                    Discard this text draft?
                  </Text>
                  <Text style={styles.subtitle}>
                    {discardTarget.title.trim() || "Untitled draft"} · {discardTarget.date}
                  </Text>
                  <Text style={styles.helper}>
                    This removes only the saved text on this device. Your current form,
                    photos and journal entries stay as they are.
                  </Text>
                  <View style={styles.row}>
                    <Pressable
                      accessibilityRole="button"
                      style={[styles.secondaryButton, styles.draftAction]}
                      disabled={discarding}
                      onPress={() => setDiscardTarget(null)}
                    >
                      <Text style={styles.secondaryButtonText}>Cancel</Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      style={[styles.secondaryButton, styles.draftAction, styles.discardBorder]}
                      disabled={!canDiscard}
                      onPress={() => void confirmDiscard()}
                    >
                      <Text style={styles.discardText}>
                        {discarding ? "Discarding…" : "Confirm discard"}
                      </Text>
                    </Pressable>
                  </View>
                </View>
              ) : (
                <Pressable
                  accessibilityRole="button"
                  style={[styles.secondaryButton, styles.draftAction, styles.discardBorder]}
                  disabled={!canDiscard}
                  onPress={() => {
                    setDeviceDraftNotice("");
                    setDiscardTarget(deviceDraft);
                  }}
                >
                  <Text style={styles.discardText}>Discard text draft</Text>
                </Pressable>
              )
            ) : null}
            {deviceDraftNotice ? (
              <Text accessibilityLiveRegion="polite" style={styles.helper}>
                {deviceDraftNotice}
              </Text>
            ) : null}
          </View>
        ) : null}
        {queueScope ? (
          <View style={{ gap: 8 }}>
            <Pressable
              style={styles.secondaryButton}
              disabled={!canQueueText}
              onPress={() => void queueText()}
              accessibilityRole="button"
            >
              <Text style={styles.secondaryButtonText}>
                {queueing ? "Queueing text…" : "Queue text entry"}
              </Text>
            </Pressable>
            {!textOnly ? (
              <Text style={styles.helper}>
                Use Create Log to include photos, a plant, a tool result, or AI review.
              </Text>
            ) : null}
            {textQueue.error || queueNotice ? (
              <Text accessibilityLiveRegion="polite" style={styles.helper}>
                {textQueue.error || queueNotice}
              </Text>
            ) : null}
            {textQueue.rows.map((row) => (
              <View key={row.saveKey}>
                <Text
                  accessibilityLiveRegion="polite"
                  style={styles.helper}
                >
                  {row.title} ·{" "}
                  {row.status === "synced"
                    ? "Synced"
                    : row.status === "pending"
                      ? "Pending"
                      : row.failure === "retry"
                        ? "Failed. Waiting to retry."
                        : row.failure === "removed"
                          ? "Failed. The original entry was removed."
                          : row.logId
                            ? "Couldn’t match this text to the saved entry. Your queued text is still on this device."
                            : "Failed. The server refused this entry."}
                </Text>
                {row.status === "failed" && row.failure !== "removed" ? (
                  <Text selectable style={styles.helper}>
                    {row.date} · {row.logType}{"\n"}{row.notes}
                  </Text>
                ) : null}
              </View>
            ))}
            {textQueue.rows.some(
              (row) => row.status === "failed" && row.failure === "retry"
            ) ? (
              <Pressable
                style={styles.secondaryButton}
                onPress={textQueue.refresh}
                accessibilityRole="button"
              >
                <Text style={styles.secondaryButtonText}>Retry queued entries</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
        <Pressable
          style={[
            styles.primaryButton,
            (!canSave || saving || deviceDraftBusy || photoDraftBusy || queueing) &&
              styles.disabled
          ]}
          disabled={!canSave || saving || deviceDraftBusy || photoDraftBusy || queueing}
          onPress={save}
          accessibilityRole="button"
          accessibilityLabel="Create log"
        >
          <Text style={styles.primaryButtonText}>
            {saving ? "Saving..." : "Create Log"}
          </Text>
        </Pressable>
        <PersonalFeedPlacement
          placement="bottom"
          routeKey="personal_new_log"
          longContent
        />
      </ScrollView>
    </ScreenBoundary>
  );
}

export function createNewLogStyles(palette: ThemePalette) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: palette.page },
    content: { padding: 20, paddingBottom: 40, gap: 9 },
    title: { fontSize: 22, fontWeight: "800", color: palette.text },
    subtitle: { color: palette.textMuted },
    notice: {
      color: palette.success,
      backgroundColor: palette.accentSoft,
      borderWidth: 1,
      borderColor: palette.success,
      borderRadius: radius.card,
      padding: 10,
      fontWeight: "700"
    },
    label: { color: palette.text, fontWeight: "800", marginTop: 4 },
    input: {
      backgroundColor: palette.surface,
      borderWidth: 1,
      borderColor: palette.border,
      borderRadius: radius.card,
      color: palette.text,
      padding: 10
    },
    notes: {
      minHeight: 110,
      backgroundColor: palette.surface,
      borderWidth: 1,
      borderColor: palette.border,
      borderRadius: radius.card,
      color: palette.text,
      padding: 10,
      textAlignVertical: "top"
    },
    row: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
    photoHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 10,
      flexWrap: "wrap"
    },
    photoGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    urlRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
      alignItems: "center"
    },
    urlInput: {
      minWidth: 220,
      flexGrow: 1,
      backgroundColor: palette.surface,
      borderWidth: 1,
      borderColor: palette.border,
      borderRadius: radius.card,
      color: palette.text,
      padding: 10
    },
    photoTile: {
      width: 104,
      borderWidth: 1,
      borderColor: palette.border,
      borderRadius: radius.card,
      overflow: "hidden",
      backgroundColor: palette.card
    },
    photoThumb: {
      width: "100%",
      height: 82,
      backgroundColor: palette.surfaceStrong
    },
    removePhoto: { paddingVertical: 6, alignItems: "center" },
    removePhotoText: { color: palette.danger, fontSize: 11, fontWeight: "800" },
    chip: {
      backgroundColor: palette.surface,
      borderWidth: 1,
      borderColor: palette.border,
      borderRadius: 999,
      paddingHorizontal: 9,
      paddingVertical: 6
    },
    chipOn: { backgroundColor: palette.accent, borderColor: palette.accent },
    chipText: { color: palette.text, fontWeight: "700", fontSize: 12 },
    chipTextOn: { color: palette.accentText },
    chipSubtext: { color: palette.textMuted, fontSize: 10, fontWeight: "700" },
    primaryButton: {
      marginTop: 8,
      backgroundColor: palette.accent,
      borderRadius: radius.card,
      padding: 11,
      alignItems: "center"
    },
    primaryButtonText: { color: palette.accentText, fontWeight: "800" },
    secondaryButton: {
      alignSelf: "flex-start",
      backgroundColor: palette.surface,
      borderWidth: 1,
      borderColor: palette.accent,
      borderRadius: radius.card,
      paddingHorizontal: 11,
      paddingVertical: 8
    },
    secondaryButtonText: { color: palette.accent, fontWeight: "800" },
    draftAction: { minHeight: 44, justifyContent: "center" },
    discardPanel: {
      gap: 9,
      padding: 12,
      borderWidth: 1,
      borderColor: palette.border,
      borderRadius: radius.card,
      backgroundColor: palette.surfaceMuted
    },
    discardBorder: { borderColor: palette.danger },
    discardText: { color: palette.danger, fontWeight: "700" },
    disabled: { opacity: 0.5 },
    error: {
      color: palette.danger,
      backgroundColor: palette.surfaceMuted,
      borderColor: palette.danger,
      borderRadius: radius.card,
      borderWidth: 1,
      padding: 9,
      fontWeight: "700"
    },
    warning: {
      color: palette.warning,
      backgroundColor: palette.surfaceMuted,
      borderColor: palette.warning,
      borderRadius: radius.card,
      borderWidth: 1,
      padding: 8
    },
    helper: { color: palette.textMuted, lineHeight: 19 },
    insightCard: {
      borderWidth: 1,
      borderColor: palette.border,
      borderRadius: radius.card,
      backgroundColor: palette.card,
      padding: 11,
      gap: 7
    },
    insightTitle: { color: palette.text, fontWeight: "800" },
    tagReview: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      borderWidth: 1,
      borderColor: palette.border,
      borderRadius: radius.card,
      padding: 5,
      backgroundColor: palette.surface
    },
    tagName: { color: palette.text, fontWeight: "700" },
    reviewButton: {
      borderRadius: radius.card,
      borderColor: palette.border,
      borderWidth: 1,
      paddingHorizontal: 6,
      paddingVertical: 4,
      backgroundColor: palette.surfaceStrong
    },
    accepted: {
      backgroundColor: palette.accentSoft,
      borderColor: palette.success
    },
    rejected: {
      backgroundColor: palette.surfaceMuted,
      borderColor: palette.danger
    },
    reviewText: { color: palette.text, fontSize: 11, fontWeight: "800" }
  });
}
