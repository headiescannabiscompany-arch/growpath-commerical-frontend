import { getToken } from "../auth/tokenStore";
import { apiRequest, type ApiRequestOptions } from "./apiRequest";

export type JournalRequestSession = {
  bearer: string;
  signal: AbortSignal;
  foreground?: true;
};

export async function requireJournalSession(session: JournalRequestSession) {
  if (
    !session.bearer ||
    session.signal.aborted ||
    (await getToken()) !== session.bearer ||
    session.signal.aborted
  ) {
    throw new Error("Your journal session changed.");
  }
}

export async function requestForJournalSession(
  path: string,
  options: ApiRequestOptions,
  session: JournalRequestSession
) {
  await requireJournalSession(session);
  const result = await apiRequest(path, {
    ...options,
    headers: { ...options.headers, Authorization: "Bearer " + session.bearer },
    auth: false,
    signal: session.signal,
    invalidateOn401: false
  });
  await requireJournalSession(session);
  return result;
}
