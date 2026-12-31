import { useEffect, useRef, useState } from "react";
import { AppState, Platform } from "react-native";
import { checkJournalSave, confirmJournalText, createPersonalLog } from "@/api/logs";
import {
  journalTextCanSync,
  journalTextQueueScope,
  readJournalTextQueue,
  syncJournalTextQueue,
  type JournalTextQueueRow
} from "./journalTextQueue";

export function useJournalTextQueue(
  scope: string | null,
  growId: string,
  bearer: string | null,
  accountId?: string
) {
  const [rows, setRows] = useState<JournalTextQueueRow[]>([]);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const cue = useRef<(resume?: boolean) => void>(() => {});

  useEffect(() => {
    if (!scope || !bearer || (accountId && scope !== journalTextQueueScope(accountId, growId))) {
      setRows([]);
      setReady(false);
      setError("");
      return;
    }

    const abort = new AbortController();
    const session = { bearer, signal: abort.signal };
    const web = Platform.OS === "web" && typeof window !== "undefined";
    const canConnect = () =>
      !web || typeof navigator === "undefined" || navigator.onLine !== false;
    let inForeground =
      AppState.currentState !== "background" && AppState.currentState !== "inactive";
    let timer: ReturnType<typeof setTimeout> | undefined;
    let active = false;
    let again: "refresh" | "retry" | null = null;
    let retryInProgress = false;
    setReady(false);
    setError("");

    async function refresh(resume = false) {
      if (abort.signal.aborted) return;
      if (active) {
        // A foreground read may still be running when the grower taps Retry.
        // Keep that intent for this session only. Repeated taps share one attempt.
        if (resume) {
          if (!retryInProgress && inForeground && canConnect()) again = "retry";
        } else {
          again ??= "refresh";
        }
        return;
      }
      active = true;
      retryInProgress = resume;
      clearTimeout(timer);
      let latest: JournalTextQueueRow[] = [];
      try {
        latest = await readJournalTextQueue(scope!);
        if (abort.signal.aborted) return;
        setRows(latest);
        setReady(true);
        setError("");
        const retryAuth = resume && !!accountId && scope === journalTextQueueScope(accountId, growId);
        if (!inForeground || !canConnect() || !journalTextCanSync(latest, retryAuth)) return;
        await syncJournalTextQueue(scope!, {
          canContinue: () => !abort.signal.aborted && inForeground && canConnect(),
          check: (saveKey) => checkJournalSave(growId, saveKey, session),
          verify: (row, logId) => confirmJournalText(logId, accountId, growId, row, session),
          async create(row) {
            const log = await createPersonalLog(
              {
                clientSaveKey: row.saveKey,
                growId,
                title: row.title,
                notes: row.notes,
                date: row.date,
                type: row.logType
              },
              session
            );
            return log?.id ?? (log as { _id?: string } | null)?._id ?? "";
          }
        }, retryAuth);
        latest = await readJournalTextQueue(scope!);
        if (!abort.signal.aborted) setRows(latest);
      } catch {
        if (!abort.signal.aborted)
          setError("Couldn’t read or update the text queue on this device.");
      } finally {
        active = false;
        retryInProgress = false;
        if (!abort.signal.aborted && again) {
          const retry = again === "retry";
          again = null;
          void refresh(retry);
        } else if (
          !abort.signal.aborted &&
          inForeground &&
          canConnect() &&
          journalTextCanSync(latest)
        ) {
          timer = setTimeout(() => void refresh(), 20000);
        }
      }
    }

    const request = () => void refresh();
    cue.current = (resume) => void refresh(resume);
    const appState = AppState.addEventListener("change", (status) => {
      inForeground = status === "active";
      if (inForeground) request();
      else {
        clearTimeout(timer);
        again = null;
      }
    });
    if (web) window.addEventListener("online", request);
    request();
    return () => {
      abort.abort();
      clearTimeout(timer);
      cue.current = () => {};
      appState.remove();
      if (web) window.removeEventListener("online", request);
    };
  }, [accountId, bearer, growId, scope]);

  return {
    rows, ready, error,
    refresh: () => cue.current(),
    retryAfterSignIn: () => cue.current(true)
  };
}
