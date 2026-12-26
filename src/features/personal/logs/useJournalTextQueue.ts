import { useEffect, useRef, useState } from "react";
import { AppState, Platform } from "react-native";
import { checkJournalSave, confirmJournalText, createPersonalLog } from "@/api/logs";
import {
  journalTextCanRetry,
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
  const cue = useRef(() => {});

  useEffect(() => {
    if (!scope || !bearer) {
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
    let again = false;
    setReady(false);
    setError("");

    async function refresh() {
      if (abort.signal.aborted) return;
      if (active) {
        again = true;
        return;
      }
      active = true;
      clearTimeout(timer);
      let latest: JournalTextQueueRow[] = [];
      try {
        latest = await readJournalTextQueue(scope!);
        if (abort.signal.aborted) return;
        setRows(latest);
        setReady(true);
        if (!inForeground || !canConnect() || !latest.some(journalTextCanRetry)) return;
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
        });
        latest = await readJournalTextQueue(scope!);
        if (!abort.signal.aborted) setRows(latest);
      } catch {
        if (!abort.signal.aborted)
          setError("Couldn’t read or update the text queue on this device.");
      } finally {
        active = false;
        if (!abort.signal.aborted && again) {
          again = false;
          void refresh();
        } else if (
          !abort.signal.aborted &&
          inForeground &&
          canConnect() &&
          latest.some(journalTextCanRetry)
        ) {
          timer = setTimeout(() => void refresh(), 20000);
        }
      }
    }

    const request = () => void refresh();
    cue.current = request;
    const appState = AppState.addEventListener("change", (status) => {
      inForeground = status === "active";
      if (inForeground) request();
      else clearTimeout(timer);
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

  return { rows, ready, error, refresh: () => cue.current() };
}
