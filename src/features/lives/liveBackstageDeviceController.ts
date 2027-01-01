import type { BackstageCommand, BackstageView } from "./LiveBackstagePanel";

export type ConnectedBackstageView = BackstageView & {
  connectionPending: boolean;
  connectionLeaseMs: number;
  connectionLeaseReadMs?: number;
};
type Kind = "audio" | "video";
export type DeviceTrack = {
  kind: string; enabled: boolean; readyState: string; stop(): void;
  addEventListener?(type: "ended", listener: () => void): void;
};
type Stream = { getTracks(): DeviceTrack[] };
type Source = { close(): void | Promise<void>; expectServerStop?(): void };
export type BackstageActivationGuard = {
  current(): boolean;
  started(deadline: number): void;
  confirm(): Promise<void>;
};
type MutedGuestAttempt = { epoch: number; revision: number; guestId?: string; track: DeviceTrack; until: number };
export type BackstageDeviceDependencies = {
  read(): Promise<ConnectedBackstageView>;
  send(command: BackstageCommand, beforeSend?: () => void): Promise<ConnectedBackstageView>;
  // Publication adapter must register a disabled source to this authenticated
  // session; it must never accept arbitrary receiver/publisher IDs from the UI.
  openSource(kind: Kind, track: DeviceTrack, beforeActivate?: () => Promise<void>, activation?: BackstageActivationGuard): Promise<Source>;
  stopPendingSources?(reason?: "roomRead" | "expired" | "cancelled"): void;
  waitForSourceClosures?(): Promise<void>;
  subscribeSourceInvalidation?(listener: () => void): () => void;
  getUserMedia(constraints: { audio: boolean; video: boolean }): Promise<Stream>;
  clock?: () => number;
  changed(state: BackstageClientState): void;
};
export type BackstageClientState = {
  view: ConnectedBackstageView | null;
  status: "checking" | "ready" | "uncertain" | "closed";
  microphone: boolean; camera: boolean;
};

export class OpenQueueNotSentError extends Error {
  constructor() {
    super("Open Queue stopped before it was sent");
  }
}

export class HostActionNotSentError extends Error {
  constructor() {
    super("The guest connection expired before sending the host action");
  }
}

export class GuestDeviceStartNotSentError extends Error {
  constructor() {
    super("The guest connection expired before starting a device");
  }
}

export class GuestDeviceStepError extends Error {
  constructor(readonly step: "device" | "access" | "command") {
    super("The guest action was not confirmed. Your local devices are stopped; refresh before trying again.");
  }
}

export class GuestJoinNotSentError extends Error {
  constructor() {
    super("The guest connection expired before sending the join request");
  }
}

// Explicit instance per identity+Live. Does nothing at import/construction.
// The host's OBS devices and ordinary viewer player never enter this controller.
export function createBackstageDeviceController(sessionId: string, dependencies: BackstageDeviceDependencies) {
  const clock = dependencies.clock || (() => performance.now());
  let closed = false;
  let epoch = 0;
  let busy = false;
  let preparingGuestRevision: number | null = null;
  let guestActivationPending = false;
  let reading = false;
  let readSequence = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let view: ConnectedBackstageView | null = null;
  let status: BackstageClientState["status"] = "checking";
  let deadline = 0;
  let leaseExpired = false;
  let mutedRoomRead: MutedGuestAttempt | undefined;
  let mutedActivation: MutedGuestAttempt | undefined;
  // Capture may already be active while the room read, source setup or
  // enable request is pending. There can only be one command in flight.
  let releaseStartingDevice: (() => void) | undefined;
  const tracks = new Map<Kind, DeviceTrack>();
  const sources = new Map<Kind, Source>();
  let talkbackTarget: string | undefined;

  function notify() {
    if (!closed) dependencies.changed({ view, status,
      microphone: tracks.get("audio")?.enabled === true, camera: tracks.get("video")?.enabled === true });
  }
  function stopTrack(kind: Kind) {
    const track = tracks.get(kind);
    tracks.delete(kind);
    if (track) { track.enabled = false; track.stop(); }
  }
  function stopKind(kind: Kind) {
    if (kind === "audio") talkbackTarget = undefined;
    stopTrack(kind);
    const source = sources.get(kind);
    sources.delete(kind);
    if (source) { try { Promise.resolve(source.close()).catch(() => undefined); } catch { /* local track already stopped */ } }
  }
  function stopDevices(reason: "roomRead" | "expired" | "cancelled" = "cancelled") {
    // Synchronous local off, including before an unfinished permission prompt
    // returns. This doesn't claim remote receivers have stopped playing buffers.
    epoch += 1;
    mutedRoomRead = undefined;
    mutedActivation = undefined;
    guestActivationPending = false;
    const release = releaseStartingDevice;
    releaseStartingDevice = undefined;
    release?.();
    stopKind("audio"); stopKind("video");
    dependencies.stopPendingSources?.(reason);
    notify();
  }
  function uncertain(expired = false, roomRead = false) {
    if (closed) return;
    if (timer) clearTimeout(timer);
    deadline = 0;
    leaseExpired = expired;
    status = "uncertain";
    if (view?.role === "producer") view = null; // Do not retain another guest's roster after uncertain operator access.
    stopDevices(expired ? "expired" : roomRead ? "roomRead" : "cancelled");
  }
  function waitingWithDevicesOff(room: ConnectedBackstageView | null) {
    const own = room?.guests?.[0];
    return room?.role === "guest" && room.closed === false && room.mediaConfirmed === true &&
      room.connectionPending === false && Array.isArray(room.guests) && room.guests.length === 1 && own?.position === "waiting" &&
      own.connection === "off" && own.microphone === false && own.camera === false;
  }
  function ownsMutedGuestAttempt(read: MutedGuestAttempt) {
    return !closed && busy && epoch === read.epoch && clock() < read.until &&
      tracks.size === 0 && sources.size === 0 && !read.track.enabled && read.track.readyState === "live" &&
      waitingWithDevicesOff(view) && view?.revision === read.revision && view.guests[0].userId === read.guestId;
  }
  function expireLease() {
    const pending = mutedRoomRead ?? mutedActivation;
    if (!pending || !ownsMutedGuestAttempt(pending)) { uncertain(true); return; }
    // A first muted request can finish within its original deadline. The old
    // lease is gone, and room commands stay disabled until fresh proof arrives.
    deadline = 0;
    leaseExpired = true;
    status = "checking";
    timer = setTimeout(() => uncertain(true), Math.max(0, pending.until - clock()));
    notify();
  }
  function accept(next: ConnectedBackstageView, requestedAt: number,
    source: "command" | "refresh" | "guestPreparation" = "command", requireFreshActivation = false) {
    if (!next || next.sessionId !== sessionId || !Number.isSafeInteger(next.revision) || next.revision < 0 ||
        !["host", "guest", "producer"].includes(next.role) || !Array.isArray(next.guests) ||
        next.guests.length > (next.role === "guest" ? 1 : 100) ||
        (next.role === "producer" && next.guests.some(guest => guest?.producerPreviewConsent !== true)) ||
        (next.producerInvitation !== undefined && (next.role !== "guest" || typeof next.producerInvitation !== "boolean")) ||
        (next.hostTalkback !== undefined && (next.role !== "host" || !next.hostTalkback ||
          typeof next.hostTalkback.targetId !== "string" || typeof next.hostTalkback.confirmed !== "boolean" ||
          !next.guests.some(guest => guest?.userId === next.hostTalkback?.targetId && guest.position === "preview" &&
            !guest.previewOperator && guest.talkbackListening === true))) ||
        (next.producer !== undefined && (next.role !== "host" || !next.producer ||
          typeof next.producer.userId !== "string" || !next.producer.userId || next.producer.userId.length > 160 ||
          typeof next.producer.displayName !== "string" || !next.producer.displayName || next.producer.displayName.length > 80 ||
          !["invited", "active"].includes(next.producer.status))) ||
        typeof next.closed !== "boolean" || typeof next.queueOpen !== "boolean" ||
        typeof next.mediaConfirmed !== "boolean" || typeof next.connectionPending !== "boolean" ||
        next.stageLimit !== 6 || next.waitingLimit !== 12 ||
        next.guests.some((guest) => !guest || typeof guest.displayName !== "string" || guest.displayName.length > 80 ||
          !["waiting", "preview", "stage", "left", "removed"].includes(guest.position) ||
          !["unconfirmed", "off", "private_preview", "on_air"].includes(guest.connection) ||
          (guest.producerPreviewConsent !== undefined && typeof guest.producerPreviewConsent !== "boolean") ||
          (guest.previewOperator !== undefined && guest.previewOperator !== "producer") ||
          (guest.talkbackListening !== undefined && (typeof guest.talkbackListening !== "boolean" || next.role === "producer")) ||
          (guest.hostSpeaking !== undefined && (typeof guest.hostSpeaking !== "boolean" || guest.talkbackListening !== true || next.role === "producer")) ||
          typeof guest.microphone !== "boolean" || typeof guest.camera !== "boolean") ||
        (view && next.revision < view.revision)) throw new Error("Stale guest view");
    // A delayed, positive read of the same guest revision can yield an earlier
    // conservative deadline without invalidating the room's earlier confirmation.
    const sameGuestPreparation = source === "guestPreparation" && view?.role === "guest" && next.role === "guest" &&
      next.revision === view.revision;
    const previousDeadline = sameGuestPreparation ? deadline : 0;
    const lease = next.connectionLeaseMs;
    const readMs = next.connectionLeaseReadMs;
    const guestPosition = next.guests[0]?.position;
    const preJoinRefresh = source === "refresh" && next.role === "guest" &&
      (guestPosition === undefined || guestPosition === "left");
    // The remaining lease was sampled after this observed portion of the
    // request. Never credit time outside the locally measured round trip.
    const readCredit = (sameGuestPreparation || preJoinRefresh) &&
      typeof readMs === "number" && Number.isSafeInteger(readMs) &&
      readMs >= 0 && readMs <= 4000 && readMs <= clock() - requestedAt ? readMs : 0;
    const replyDeadline = typeof lease === "number" && Number.isFinite(lease) && lease > 0 && lease <= 5000
      ? requestedAt + readCredit + lease : undefined;
    if (requireFreshActivation && (replyDeadline === undefined || replyDeadline - clock() < 4000)) {
      throw new Error("Fresh guest authorization unavailable");
    }
    view = next;
    if (timer) clearTimeout(timer);
    deadline = replyDeadline === undefined ? 0 : Math.max(previousDeadline, replyDeadline);
    if (next.closed || next.connectionPending || !next.mediaConfirmed || deadline <= clock()) {
      uncertain(false, source !== "command"); return;
    }
    leaseExpired = false;
    status = "ready";
    if (talkbackTarget && next.role !== "host") stopDevices();
    if (next.role === "guest") {
      const own = next.guests[0];
      if (!own || !["waiting", "preview", "stage"].includes(own.position)) stopDevices();
      else {
        if (!own.microphone) stopKind("audio");
        if (!own.camera) stopKind("video");
      }
    } else if (next.role === "host" && next.hostTalkback?.confirmed === true) {
      stopKind("video");
      // Another host tab must not redirect this tab's live microphone.
      if (tracks.has("audio") && talkbackTarget !== next.hostTalkback.targetId) stopDevices();
    }
    else stopDevices();
    timer = setTimeout(expireLease, Math.max(0, deadline - clock()));
    notify();
  }
  async function refresh({ background = false }: { background?: boolean } = {}) {
    if (closed || (busy && preparingGuestRevision === null) || reading) return;
    // The control read shares a server lane with ACTIVATE. Read once that
    // operation returns instead of queuing a refresh behind our own request.
    if (background && mutedActivation) return;
    // The last authenticated room check is still valid. An interval read can
    // queue behind this first muted activation and cancel its own publisher.
    if (background && guestActivationPending && tracks.size === 0 && sources.size === 0 &&
        status === "ready" && view?.role === "guest" && view.revision === preparingGuestRevision && clock() < deadline) return;
    reading = true;
    const sequence = ++readSequence;
    const requestedAt = clock();
    try {
      const next = await dependencies.read();
      if (closed || sequence !== readSequence) return;
      if (busy && (clock() >= deadline || next.role !== "guest" || next.revision !== preparingGuestRevision)) {
        uncertain(false, true);
        return;
      }
      accept(next, requestedAt, busy ? "guestPreparation" : "refresh");
    } catch { if (!closed && sequence === readSequence) uncertain(false, true); }
    finally { reading = false; }
  }
  async function command(input: BackstageCommand) {
    const openingCurrentQueue = input.action === "open_queue" && view?.role === "host" &&
      !view.closed && !view.queueOpen && input.expectedRevision === view.revision;
    if (closed || busy || !view || status !== "ready" || clock() >= deadline) {
      if (!closed && !busy && openingCurrentQueue) {
        if (status === "ready") uncertain();
        throw new OpenQueueNotSentError();
      }
      // A throttled browser can deliver the click before the expiry timer.
      // Shut down local talkback now, even if the clicked view is stale.
      if (!closed && !busy && view?.role === "host" && !view.closed && (status === "ready" || leaseExpired)) {
        if (status === "ready") uncertain(true);
        if (input.expectedRevision === view.revision) throw new HostActionNotSentError();
      }
      // The user can click a previously enabled button before React renders
      // the expired lease. Other uncertainty does not take this recovery path.
      if (!closed && !busy && (status === "ready" || leaseExpired) && view?.role === "guest" && !view.closed &&
          input.expectedRevision === view.revision) {
        const position = view.guests[0]?.position;
        if (input.action === "join" && view.queueOpen && (!position || position === "left") &&
            input.displayName?.trim() && input.previewConsent === true && input.programConsent === true) {
          if (status === "ready") uncertain(true);
          throw new GuestJoinNotSentError();
        }
        if (input.enabled === true && (input.action === "microphone" || input.action === "camera") &&
            ["waiting", "preview", "stage"].includes(position ?? "")) {
          if (status === "ready") uncertain(true);
          throw new GuestDeviceStartNotSentError();
        }
      }
      throw new Error("Refresh the guest studio first");
    }
    if (input.expectedRevision !== view.revision) throw new Error("Refresh the guest studio first");
    busy = true; readSequence += 1;
    const talkback = input.action === "talkback";
    const kind: Kind | null = input.action === "microphone" || talkback ? "audio" : input.action === "camera" ? "video" : null;
    const deviceStart = kind !== null && input.enabled === true;
    const expectedStop = talkback && input.enabled === false && view.role === "host" &&
      view.hostTalkback?.confirmed === true && view.hostTalkback.targetId === talkbackTarget
      ? sources.get("audio")?.expectServerStop : undefined;
    if (["leave", "disconnect", "close", "host_only", "accept_producer", "leave_producer"].includes(input.action)) stopDevices();
    if (view.role === "host" && view.hostTalkback?.targetId === input.targetId && ["admit", "backstage", "remove"].includes(input.action)) stopDevices();
    if (kind && !deviceStart) {
      epoch += 1;
      if (expectedStop) {
        // Keep signaling available while the room withdraws the route. Removing
        // the remote source first would leave the old acknowledged route broken.
        expectedStop();
        stopTrack(kind);
      } else stopKind(kind);
      notify();
    }
    const attempt = epoch;
    let acquired: DeviceTrack[] = [];
    let source: Source | undefined;
    const releaseStart = () => {
      const pending = source;
      source = undefined;
      for (const track of acquired.splice(0)) { track.enabled = false; track.stop(); }
      if (pending) { try { Promise.resolve(pending.close()).catch(() => undefined); } catch { /* remote uncertainty remains visible */ } }
    };
    let commandStarted = false;
    let guestStep: GuestDeviceStepError["step"] | undefined;
    const valid = () => !closed && epoch === attempt && clock() < deadline;
    // The transport strips private errors. Remember only a refusal we observed
    // locally, before dispatch. A late or missing Join reply stays unconfirmed.
    let joinExpiredBeforeSend = false;
    const checkBeforeSend = () => {
      if (valid()) return;
      joinExpiredBeforeSend = input.action === "join" && view?.role === "guest";
      throw new Error("Guest request ended");
    };
    try {
      // Local off above is synchronous. Serialize the following room change
      // with owned-source retirement so it cannot race the server's cleanup.
      if (dependencies.waitForSourceClosures) {
        await dependencies.waitForSourceClosures();
        if (!closed && view.role === "host" && (leaseExpired || (status === "ready" && clock() >= deadline))) {
          throw new HostActionNotSentError();
        }
        checkBeforeSend();
      }
      if (deviceStart && kind) {
        if (talkback) {
          if (view.role !== "host" || view.hostTalkback || !view.guests.some(guest => guest.userId === input.targetId &&
            guest.position === "preview" && !guest.previewOperator && guest.talkbackListening === true)) throw new Error("Check private listening first");
        } else if (view.role !== "guest" || !view.guests[0] || !["waiting", "preview", "stage"].includes(view.guests[0].position)) throw new Error("Join first");
        if (!talkback) guestStep = "device";
        const stream = await dependencies.getUserMedia({ audio: kind === "audio", video: kind === "video" });
        acquired = stream.getTracks();
        for (const track of acquired) track.enabled = false;
        if (!valid() || acquired.length !== 1 || acquired[0].kind !== kind || acquired[0].readyState !== "live") throw new Error("Device unavailable");
        releaseStartingDevice = releaseStart;
        const confirmGuestRoom = async (beforeActivation = false) => {
          // Discard a background read started before this check. It cannot
          // replace a newer room decision after the publisher starts.
          preparingGuestRevision = null;
          readSequence += 1;
          // A read can return the same five-second acknowledgment with less
          // time left. Give the room reconciler a chance to issue a new one
          // before registration or activation. A final read for the first muted
          // source can finish within the publisher’s existing five-second phase.
          const activationCheckEndsAt = beforeActivation ? clock() + 5000 : 0;
          for (let read = 0; read < 12 && valid(); read++) {
            const requestedAt = clock();
            if (beforeActivation && (requestedAt >= deadline || requestedAt >= activationCheckEndsAt)) break;
            const pending = beforeActivation && waitingWithDevicesOff(view) && tracks.size === 0 && sources.size === 0
              ? { epoch: attempt, revision: input.expectedRevision, guestId: view?.guests[0]?.userId,
                track: acquired[0], until: activationCheckEndsAt } : undefined;
            mutedRoomRead = pending;
            try {
              const fresh = await dependencies.read();
              const oldLeaseCurrent = valid();
              const mayReplaceExpired = !oldLeaseCurrent && pending && mutedRoomRead === pending &&
                ownsMutedGuestAttempt(pending) && waitingWithDevicesOff(fresh) && fresh.guests[0].userId === pending.guestId;
              if ((!oldLeaseCurrent && !mayReplaceExpired) || (beforeActivation && clock() >= activationCheckEndsAt) ||
                  fresh.role !== "guest" || fresh.revision !== input.expectedRevision) throw new Error("Guest access changed");
              accept(fresh, requestedAt, "guestPreparation", Boolean(mayReplaceExpired));
              if (!valid() || status !== "ready") throw new Error("Guest connection expired");
              if (deadline - clock() >= 4000) {
                preparingGuestRevision = fresh.revision;
                guestActivationPending = beforeActivation;
                return;
              }
            } finally {
              if (mutedRoomRead === pending) mutedRoomRead = undefined;
            }
            await new Promise<void>(resolve => setTimeout(resolve, 250));
          }
          throw new Error("Fresh guest authorization unavailable");
        };
        const activation: BackstageActivationGuard = {
          current: valid,
          started(until) {
            if (!valid()) throw new Error("Guest access expired before activation");
            const pending = { epoch: attempt, revision: input.expectedRevision, guestId: view?.guests[0]?.userId,
              track: acquired[0], until };
            if (!ownsMutedGuestAttempt(pending)) return;
            mutedActivation = pending;
            pending.track.addEventListener?.("ended", () => {
              if (mutedActivation === pending) uncertain();
            });
          },
          async confirm() {
            if (valid()) return;
            const pending = mutedActivation;
            if (!pending || !ownsMutedGuestAttempt(pending)) throw new Error("Guest access expired during activation");
            // The publisher has applied the answer and finished ACTIVATE.
            // This fresh read runs before any request to enable the track.
            const requestedAt = clock();
            const fresh = await dependencies.read();
            if (mutedActivation !== pending || !ownsMutedGuestAttempt(pending) ||
                fresh.revision !== pending.revision || !waitingWithDevicesOff(fresh) ||
                fresh.guests[0].userId !== pending.guestId) throw new Error("Guest access changed during activation");
            accept(fresh, requestedAt, "guestPreparation", true);
            if (!valid() || status !== "ready") throw new Error("Fresh guest authorization unavailable");
          }
        };
        if (!talkback) {
          guestStep = "access";
          await confirmGuestRoom();
          guestStep = undefined;
        }
        try {
          source = await dependencies.openSource(kind, acquired[0], talkback ? undefined : () => confirmGuestRoom(true),
            talkback ? undefined : activation);
        } finally {
          // A read started during negotiation must not override the command reply.
          mutedActivation = undefined;
          preparingGuestRevision = null;
          guestActivationPending = false;
          readSequence += 1;
        }
        if (!valid()) throw new Error("Device request ended");
      }
      const requestedAt = clock();
      if (deviceStart && !talkback) guestStep = "command";
      commandStarted = true;
      // Session lookup and the command reply can each outlast guest access
      // or the muted track. Leave off, leave-room and cleanup requests alone.
      const checkStart = () => {
        const track = acquired[0];
        if (!valid() || !track || track.enabled || track.readyState !== "live") {
          throw new Error("Device request ended");
        }
      };
      const guard = deviceStart ? checkStart : input.action === "join" ? checkBeforeSend : undefined;
      const next = guard ? await dependencies.send(input, guard) : await dependencies.send(input);
      if (deviceStart) checkStart();
      if (!valid()) throw new Error("Guest request ended");
      if (expectedStop && next.hostTalkback) throw new Error("Talkback withdrawal was not confirmed");
      accept(next, requestedAt);
      if (deviceStart && kind) {
        const own = view?.guests[0];
        const deviceConfirmed = talkback ? view?.role === "host" && view.hostTalkback?.confirmed === true && view.hostTalkback.targetId === input.targetId
          : own?.[kind === "audio" ? "microphone" : "camera"];
        if (!valid() || status !== "ready" || !deviceConfirmed) throw new Error("Device not confirmed");
        stopKind(kind);
        const track = acquired[0];
        releaseStartingDevice = undefined;
        tracks.set(kind, track);
        sources.set(kind, source!);
        if (talkback) talkbackTarget = input.targetId;
        track.enabled = true;
        track.addEventListener?.("ended", () => { if (tracks.get(kind) === track) uncertain(); });
        acquired = []; source = undefined;
      }
      notify();
    } catch (error) {
      releaseStart();
      if (!closed) uncertain();
      if (!closed && openingCurrentQueue && !commandStarted) throw new OpenQueueNotSentError();
      if (!closed && !commandStarted && error instanceof HostActionNotSentError) throw error;
      if (!closed && joinExpiredBeforeSend) throw new GuestJoinNotSentError();
      if (!closed && guestStep) throw new GuestDeviceStepError(guestStep);
      throw new Error("The guest action was not confirmed. Your local devices are stopped; refresh before trying again.");
    } finally { releaseStartingDevice = undefined; busy = false; }
  }
  function dispose() {
    if (closed) return;
    closed = true; readSequence += 1;
    unsubscribe?.();
    if (timer) clearTimeout(timer);
    stopDevices(); view = null; status = "closed";
  }
  const unsubscribe = dependencies.subscribeSourceInvalidation?.(uncertain);
  return { refresh, command, stopDevices, dispose };
}
