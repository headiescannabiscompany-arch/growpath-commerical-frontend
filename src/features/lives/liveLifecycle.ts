export type LiveLifecycleRecord = {
  id?: string;
  _id?: string;
  title?: string;
  status?: string;
  isPublished?: boolean;
  startsAt?: string | null;
  scheduledStart?: string | null;
  timezone?: string | null;
};

// Commercial stores an offset-free clock reading and its zone separately.
// Do not parse it in the viewer's zone or send it back as a canonical instant.
export function liveWallTimeZone(session?: LiveLifecycleRecord | null) {
  if (session?.startsAt != null || typeof session?.timezone !== "string") return "";
  return /^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d{1,3})?)?$/.test(
    session.scheduledStart || ""
  )
    ? session.timezone.trim()
    : "";
}

export function liveWallTimeLabel(session: LiveLifecycleRecord) {
  const zone = liveWallTimeZone(session);
  return zone ? `${session.scheduledStart?.replace("T", " ")} (${zone})` : "";
}

export function liveSessionId(session: LiveLifecycleRecord) {
  return String(session?.id || session?._id || "").trim();
}

export function isUnpublishedLiveDraft(session: LiveLifecycleRecord) {
  return session?.isPublished !== true && String(session?.status || "draft") === "draft";
}

export function isUnpublishedLive(session: LiveLifecycleRecord) {
  return session?.isPublished !== true;
}

export function liveHasSchedule(session: LiveLifecycleRecord) {
  return Boolean(String(session?.startsAt || session?.scheduledStart || "").trim());
}

export function livePublishIntent(session: LiveLifecycleRecord) {
  const scheduled = liveHasSchedule(session);
  return {
    goLiveNow: !scheduled,
    label: scheduled ? "Publish scheduled session" : "Publish live now"
  };
}
