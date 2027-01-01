import React from "react";
import { act, fireEvent, render } from "@testing-library/react-native";
import { LiveBackstageGuest } from "@/features/lives/LiveBackstageGuest.web";
import { LiveBackstagePanel, type BackstageView } from "@/features/lives/LiveBackstagePanel";
import { createBackstageGuestTransport } from "@/features/lives/liveBackstageProgramTransport";
import { createBackstageDeviceController, GuestJoinNotSentError } from "@/features/lives/liveBackstageDeviceController";
import { createBackstagePublisher, type PublisherStep } from "@/features/lives/liveBackstagePublisher";

jest.mock("@/theme/appTheme", () => ({
  useAppTheme: () => ({ palette: { text: "#123456", border: "#123456", card: "#ffffff" } })
}));

const liveId = "6123456789abcdeffedcba98";
const identityKey = "synthetic-guest";
const readPath = "/api/lives/backstage/" + liveId;
const registerPath = "/api/lives/backstage-signaling/" + liveId + "/endpoints";
const view = {
  sessionId: liveId, revision: 2, role: "guest", queueOpen: true, closed: false,
  mediaConfirmed: true, stageLimit: 6, waitingLimit: 12, connectionPending: false,
  connectionLeaseMs: 5000, guests: [{ displayName: "Guest", userId: "guest",
    position: "waiting", microphone: false, camera: false, connection: "off" }]
};
function fixture(serve: (path: string) => Promise<string>) {
  const request = jest.fn(serve);
  const connection = createBackstageGuestTransport({
    liveId, identityKey, currentIdentity: () => identityKey,
    readSession: async () => ({ identityKey, token: "simulated" }),
    request: request as any
  });
  const track = { kind: "audio", enabled: false, readyState: "live", stop: jest.fn() };
  const controls = { ...connection.controls, clock: () => 0,
    getUserMedia: jest.fn(async () => ({ getTracks: () => [track] })) };
  const props = { liveId, identityKey, signaling: connection.signaling, controls,
    newRequestId: () => "synthetic-request-001",
    createPeerConnection: () => ({ close: jest.fn() } as unknown as RTCPeerConnection) };
  return { props, request, track, connection };
}

describe("Backstage first interrupted step", () => {
  it("reports registration and reconnects by reading only the existing Live", async () => {
    const f = fixture(async path => {
      if (path === readPath) return JSON.stringify(view);
      throw new Error("private upstream failure");
    });
    const ui = render(<LiveBackstageGuest {...f.props} />);
    try {
      fireEvent.press(await ui.findByText("Turn my microphone on"));
      expect(await ui.findByText(/Media registration was not confirmed/)).toBeTruthy();
      expect(ui.queryByText(/private upstream failure/)).toBeNull();
      expect(f.track.enabled).toBe(false);
      expect(f.track.stop).toHaveBeenCalled();
      const before = f.request.mock.calls.length;
      fireEvent.press(ui.getByText("Reconnect guest media"));
      expect(await ui.findByText("Turn my microphone on")).toBeTruthy();
      const paths = f.request.mock.calls.map(([path]) => path);
      expect(paths[before]).toBe(readPath);
      expect(paths.filter(path => path !== readPath)).toEqual([registerPath]);
      expect(f.props.controls.getUserMedia).toHaveBeenCalledTimes(1);
      // An unanswered registration cannot authorize a second endpoint.
      await expect(f.connection.signaling.register("publisher")).rejects.toThrow();
      expect(f.request.mock.calls.filter(([path]) => path !== readPath)).toHaveLength(1);
    } finally {
      ui.unmount();
      f.connection.dispose();
    }
  });

  it("allows a fresh microphone attempt when session lookup failed before registration", async () => {
    let failLookup = true;
    const request = jest.fn(async (path: string) => {
      if (path === readPath) return JSON.stringify(view);
      throw new Error("simulated refusal after dispatch");
    });
    const connection = createBackstageGuestTransport({
      liveId, identityKey, currentIdentity: () => identityKey, request: request as any,
      readSession: async () => {
        if (failLookup && request.mock.calls.length === 2) {
          failLookup = false;
          throw new Error("session temporarily unavailable");
        }
        return { identityKey, token: "simulated" };
      }
    });
    const getUserMedia = jest.fn(async () => {
      const track = { kind: "audio", enabled: false, readyState: "live", stop: jest.fn() };
      return { getTracks: () => [track] };
    });
    const controls = { ...connection.controls, clock: () => 0, getUserMedia };
    const ui = render(<LiveBackstageGuest liveId={liveId} identityKey={identityKey}
      signaling={connection.signaling} controls={controls} newRequestId={() => "synthetic-request-001"}
      createPeerConnection={() => ({ close: jest.fn() } as unknown as RTCPeerConnection)} />);
    const paths = () => request.mock.calls.map(([path]) => path);
    try {
      fireEvent.press(await ui.findByText("Turn my microphone on"));
      expect(await ui.findByText(/Media registration was not confirmed/)).toBeTruthy();
      expect(paths()).toEqual([readPath, readPath]);
      fireEvent.press(ui.getByText("Reconnect guest media"));
      const mic = await ui.findByText("Turn my microphone on");
      expect(paths()).toEqual([readPath, readPath, readPath]);
      expect(getUserMedia).toHaveBeenCalledTimes(1);
      fireEvent.press(mic);
      expect(await ui.findByText(/Media registration was not confirmed/)).toBeTruthy();
      expect(paths()).toEqual([readPath, readPath, readPath, readPath, registerPath]);
      await expect(connection.signaling.register("publisher")).rejects.toThrow();
      expect(paths().filter(path => path === registerPath)).toHaveLength(1);
    } finally {
      ui.unmount();
      connection.dispose();
    }
  });

  it.each(["lookup", "request"])("keeps a timed-out %s from registering twice", async phase => {
    jest.useFakeTimers();
    let resume!: () => void;
    const pause = new Promise<void>(resolve => { resume = resolve; });
    const endpoint = { liveId, purpose: "publisher", endpointId: "synthetic-endpoint-03", leaseMs: 10000 };
    const request = jest.fn(async () => {
      if (phase === "request") await pause;
      return JSON.stringify(endpoint);
    });
    const readSession = jest.fn(async () => ({ identityKey, token: "simulated" }));
    if (phase === "lookup") readSession.mockImplementationOnce(async () => {
      await pause;
      return { identityKey, token: "simulated" };
    });
    const connection = createBackstageGuestTransport({
      liveId, identityKey, currentIdentity: () => identityKey, readSession, request: request as any
    });
    const register = () => connection.signaling.register("publisher");
    try {
      const pending = expect(register()).rejects.toThrow();
      await expect(register()).rejects.toThrow();
      expect(readSession).toHaveBeenCalledTimes(1);
      expect(request).toHaveBeenCalledTimes(phase === "lookup" ? 0 : 1);
      jest.advanceTimersByTime(5000);
      await pending;
      if (phase === "lookup") await expect(register()).resolves.toEqual(endpoint);
      else await expect(register()).rejects.toThrow();
      resume();
      await Promise.resolve();
      await Promise.resolve();
      await expect(register()).rejects.toThrow();
      expect(request).toHaveBeenCalledTimes(1);
    } finally {
      resume();
      connection.dispose();
      jest.useRealTimers();
    }
  });

  it("reports an unconfirmed Join without repeating the command or starting devices", async () => {
    const f = fixture(async path => {
      if (path === readPath) return JSON.stringify({ ...view, guests: [] });
      throw new Error("private reply");
    });
    const ui = render(<LiveBackstageGuest {...f.props} />);
    try {
      fireEvent.changeText(await ui.findByLabelText("Guest display name"), "Sample guest");
      fireEvent(ui.getByLabelText("Allow private host preview"), "valueChange", true);
      fireEvent(ui.getByLabelText("Allow admission and on-air recording"), "valueChange", true);
      fireEvent.press(ui.getByText("Request to join"));
      expect(await ui.findByText(/Your request to join was not confirmed/)).toBeTruthy();
      fireEvent.press(ui.getByText("Refresh guest connection"));
      await act(async () => { await Promise.resolve(); });
      expect(f.request.mock.calls.map(([path]) => path)).toEqual([readPath, readPath + "/command", readPath]);
      expect(f.props.controls.getUserMedia).not.toHaveBeenCalled();
    } finally {
      ui.unmount();
      f.connection.dispose();
    }
  });

  it.each(["unconfirmed", "unsent"])("handles guest consent after an %s Join", async outcome => {
    const send = jest.fn().mockRejectedValueOnce(
      outcome === "unsent" ? new GuestJoinNotSentError() : new Error("missing reply")
    ).mockResolvedValue(undefined);
    const room: BackstageView = { ...view, role: "guest", guests: [] };
    const panel = (next: BackstageView) => (
      <LiveBackstagePanel identityKey={identityKey} view={next} connectionReady onCommand={send} />
    );
    const ui = render(panel(room));
    const choices = ["Allow private host preview", "Allow admission and on-air recording", "Allow optional producer screening"];
    const choose = (label: string) => fireEvent(ui.getByLabelText(label), "valueChange", true);
    const request = () => fireEvent.press(ui.getByText("Request to join"));
    try {
      fireEvent.changeText(ui.getByLabelText("Guest display name"), "Guest");
      choices.forEach(choose);
      await act(async () => { request(); });
      expect(send).toHaveBeenCalledTimes(1);
      expect(send.mock.calls[0][0].producerPreviewConsent).toBe(true);
      if (outcome === "unsent") {
        for (const label of choices) expect(ui.getByLabelText(label).props.value).toBe(true);
        return;
      }
      // A refresh at the same revision still cannot repeat the request.
      ui.rerender(panel({ ...room }));
      request();
      expect(send).toHaveBeenCalledTimes(1);
      // The host reset and reopened the queue before this guest ever saw "waiting".
      ui.rerender(panel({ ...room, revision: 5, guests: [
        { displayName: "Guest", position: "left", connection: "off", microphone: false, camera: false }
      ] }));
      expect(ui.getByLabelText("Guest display name").props.value).toBe("Guest");
      for (const label of choices) expect(ui.getByLabelText(label).props.value).toBe(false);
      choose(choices[0]);
      request();
      expect(send).toHaveBeenCalledTimes(1);
      choose(choices[1]);
      await act(async () => { request(); });
      expect(send).toHaveBeenCalledTimes(2);
      expect(send.mock.calls[1][0]).toEqual({ action: "join", displayName: "Guest", expectedRevision: 5,
        previewConsent: true, programConsent: true, consentVersion: "backstage-preview-and-program-v1" });
    } finally { ui.unmount(); }
  });

  it.each(["cleanup", "session", "reply", "current"])(
    "distinguishes an unsent Join from a late reply during %s", async delay => {
      let now = 0;
      let sessions = 0;
      const paths: string[] = [];
      const transport = createBackstageGuestTransport({
        liveId, identityKey, currentIdentity: () => identityKey,
        readSession: async () => {
          if (++sessions === 2 && delay === "session") now = 5000;
          return { identityKey, token: "simulated" };
        },
        request: (async (path: string) => {
          paths.push(path);
          if (path === readPath) return JSON.stringify({ ...view, guests: [] });
          if (delay === "reply") now = 5000;
          return JSON.stringify({ ...view, revision: 3 });
        }) as any
      });
      const device = createBackstageDeviceController(liveId, {
        ...transport.controls, clock: () => now, changed: () => undefined,
        openSource: jest.fn(), getUserMedia: jest.fn(),
        waitForSourceClosures: async () => { if (delay === "cleanup") now = 5000; }
      });
      try {
        await device.refresh();
        now = 4999;
        const join = () => device.command({ action: "join", expectedRevision: 2, displayName: "Guest",
          previewConsent: true, programConsent: true, consentVersion: "backstage-preview-and-program-v1" });
        if (delay === "cleanup" || delay === "session") {
          await expect(join()).rejects.toBeInstanceOf(GuestJoinNotSentError);
          expect(paths).toEqual([readPath]);
          await device.refresh();
          expect(paths).toEqual([readPath, readPath]);
          await join();
          expect(paths).toEqual([readPath, readPath, readPath + "/command"]);
        } else {
          if (delay === "reply") await expect(join()).rejects.toThrow(/not confirmed/);
          else await join();
          expect(paths).toEqual([readPath, readPath + "/command"]);
        }
      } finally {
        device.dispose(); transport.dispose();
      }
    }
  );

  it.each(["rejection", "timeout"])(
    "allows explicit registration after a session %s with no request sent", async failure => {
      jest.useFakeTimers();
      const session = { identityKey, token: "simulated" };
      let finish!: (value: typeof session) => void;
      const pending = new Promise<typeof session>(resolve => { finish = resolve; });
      const readSession = jest.fn(async () => session);
      if (failure === "timeout") readSession.mockReturnValueOnce(pending);
      else readSession.mockRejectedValueOnce(new Error("session unavailable"));
      const endpoint = { liveId, purpose: "publisher", endpointId: "synthetic-endpoint-03", leaseMs: 10000 };
      const request = jest.fn(async () => JSON.stringify(endpoint));
      const transport = createBackstageGuestTransport({
        liveId, identityKey, currentIdentity: () => identityKey, readSession, request: request as any
      });
      const register = () => transport.signaling.register("publisher");
      try {
        const first = expect(register()).rejects.toThrow();
        if (failure === "timeout") {
          await expect(register()).rejects.toThrow();
          expect(readSession).toHaveBeenCalledTimes(1);
          jest.advanceTimersByTime(5000);
        }
        await first;
        expect(request).not.toHaveBeenCalled();
        await expect(register()).resolves.toEqual(endpoint);
        finish(session);
        await Promise.resolve();
        await expect(register()).rejects.toThrow();
        expect(request).toHaveBeenCalledTimes(1);
      } finally {
        transport.dispose(); jest.useRealTimers();
      }
    }
  );

  it("retains a status read interruption ahead of a late registration failure", async () => {
    let rejectRegistration!: (error: Error) => void;
    let started!: () => void;
    const pending = new Promise<void>(resolve => { started = resolve; });
    let reads = 0;
    const f = fixture(async path => {
      if (path === readPath && ++reads <= 2) return JSON.stringify(view);
      if (path === registerPath) {
        return new Promise<string>((_, reject) => { rejectRegistration = reject; started(); });
      }
      throw new Error("private status failure");
    });
    const stages: (PublisherStep | undefined)[] = [];
    const publisher = createBackstagePublisher({ ...f.props, transport: f.props.signaling,
      now: () => 0, changed: (status, step) => { if (status === "stopped") stages.push(step); } });
    const device = createBackstageDeviceController(liveId, {
      ...f.props.controls, ...publisher, changed: () => undefined
    });
    try {
      await device.refresh();
      const result = device.command({ action: "microphone", expectedRevision: 2, enabled: true })
        .then(() => "confirmed", () => "interrupted");
      await pending;
      await device.refresh({ background: true });
      expect(await result).toBe("interrupted");
      expect(stages).toEqual(["readDuringRegistration"]);
      rejectRegistration(new Error("late upstream refusal"));
      await act(async () => { await Promise.resolve(); });
      expect(stages).toEqual(["readDuringRegistration"]);
      expect(f.track.enabled).toBe(false);
      expect(f.track.stop).toHaveBeenCalled();
      expect(f.request.mock.calls.map(([path]) => path)).toEqual([readPath, readPath, registerPath, readPath]);
    } finally {
      device.dispose();
      publisher.dispose();
      f.connection.dispose();
    }
  });

  it.each(["peer", "session", "reservation", "inside"])(
    "checks the room deadline before a publisher write after %s", async delay => {
      let now = 0;
      let sessions = 0;
      const endpointId = "synthetic-endpoint-01";
      const endpoint = { liveId, purpose: "publisher", endpointId, leaseMs: 10000 };
      const paths: string[] = [];
      const request = async (path: string) => {
        paths.push(path);
        if (path === readPath) return JSON.stringify(view);
        if (path === registerPath && delay === "reservation") return JSON.stringify(endpoint);
        if (path.endsWith("/poll")) return JSON.stringify({ ...endpoint, command: null });
        if (path.endsWith("/close")) return JSON.stringify({ closed: true });
        throw new Error("simulated refusal");
      };
      const transport = createBackstageGuestTransport({
        liveId, identityKey, currentIdentity: () => identityKey, request: request as any,
        readSession: async () => {
          sessions++;
          if (sessions === 3 && delay === "session") now = 5000;
          if (sessions === 5 && delay === "reservation") now = 5000;
          return { identityKey, token: "simulated" };
        }
      });
      const close = jest.fn();
      const track = { kind: "audio", enabled: false, readyState: "live", stop: jest.fn() };
      const stages: (PublisherStep | undefined)[] = [];
      const publisher = createBackstagePublisher({
        liveId, transport: transport.signaling, now: () => now,
        newRequestId: () => "synthetic-request-001",
        createPeerConnection: () => {
          if (delay === "peer") now = 5190;
          if (delay === "inside") now = 4999;
          return { close } as unknown as RTCPeerConnection;
        },
        changed: (state, step) => { if (state === "stopped") stages.push(step); }
      });
      const device = createBackstageDeviceController(liveId, {
        ...transport.controls, ...publisher, clock: () => now, changed: () => undefined,
        getUserMedia: async () => ({ getTracks: () => [track] })
      });
      try {
        await device.refresh();
        await expect(device.command({ action: "microphone", expectedRevision: 2, enabled: true })).rejects.toThrow();
        await act(async () => { await Promise.resolve(); });
        const expected = [readPath, readPath];
        if (delay === "reservation" || delay === "inside") expected.push(registerPath);
        if (delay === "reservation") expected.push(registerPath + "/" + endpointId + "/poll",
          registerPath + "/" + endpointId + "/close");
        expect(paths).toEqual(expected);
        expect(stages).toEqual([delay === "inside" ? "registration" : "expired"]);
        expect(close).toHaveBeenCalledTimes(1);
        expect(track.stop).toHaveBeenCalled();
        expect(track.enabled).toBe(false);
        // Only a request proven unsent may be attempted on explicit reconnect.
        if (delay === "session" || delay === "peer") {
          await expect(transport.signaling.register("publisher")).rejects.toThrow();
          expect(paths).toEqual([...expected, registerPath]);
        }
      } finally {
        device.dispose(); publisher.dispose(); transport.dispose();
      }
    }
  );

  it.each(["audio", "video"] as const)("rechecks access before activating %s after session lookup", async kind => {
    for (const elapsed of [4500, 4499]) {
      let now = 0, reads = 0;
      const endpointId = "synthetic-endpoint-02";
      const endpoint = { liveId, purpose: "publisher", endpointId, leaseMs: 10000 };
      const source = { liveId, peerId: "b".repeat(64), kind, connected: false };
      const endpointPath = registerPath + "/" + endpointId;
      const sourcePath = endpointPath + "/sources/" + source.peerId;
      const paths: string[] = [];
      const request = async (path: string) => {
        paths.push(path);
        if (path === readPath) {
          reads++;
          return JSON.stringify({ ...view, connectionLeaseMs: 4500 });
        }
        if (path === registerPath) return JSON.stringify(endpoint);
        if (path === endpointPath + "/poll") return JSON.stringify({ ...endpoint, command: null });
        if (path === endpointPath + "/sources") return JSON.stringify(source);
        if (path === sourcePath + "/close") return JSON.stringify({ peerId: source.peerId, closed: true });
        if (path === endpointPath + "/close") return JSON.stringify({ closed: true });
        // Simulate a refused activation. Neither path should turn on a device.
        throw new Error("simulated refusal");
      };
      const transport = createBackstageGuestTransport({
        liveId, identityKey, currentIdentity: () => identityKey, request: request as any,
        readSession: async () => {
          if (reads === 3) now = elapsed;
          return { identityKey, token: "simulated" };
        }
      });
      const close = jest.fn();
      const track = { kind, enabled: false, readyState: "live", stop: jest.fn() };
      const publisher = createBackstagePublisher({
        liveId, transport: transport.signaling, now: () => now,
        newRequestId: () => "synthetic-request-002",
        createPeerConnection: () => ({ close } as unknown as RTCPeerConnection)
      });
      const device = createBackstageDeviceController(liveId, {
        ...transport.controls, ...publisher, clock: () => now, changed: () => undefined,
        getUserMedia: async () => ({ getTracks: () => [track] })
      });
      try {
        await device.refresh();
        await expect(device.command({ action: kind === "audio" ? "microphone" : "camera",
          expectedRevision: 2, enabled: true })).rejects.toThrow();
        await act(async () => { await Promise.resolve(); });
        expect(reads).toBe(3);
        expect(paths.filter(p => p === endpointPath + "/sources")).toHaveLength(1);
        expect(paths.filter(p => p === sourcePath + "/activate")).toHaveLength(elapsed < 4500 ? 1 : 0);
        expect(paths.filter(p => p === sourcePath + "/close")).toHaveLength(1);
        expect(paths.filter(p => p === endpointPath + "/close")).toHaveLength(1);
        expect(paths).not.toContain(readPath + "/command");
        expect(close).toHaveBeenCalledTimes(1);
        expect(track.stop).toHaveBeenCalled();
        expect(track.enabled).toBe(false);
      } finally {
        device.dispose(); publisher.dispose(); transport.dispose();
      }
    }
  });

  it.each(["expired", "ended", "ended during reply", "valid"])(
    "requires a current room and live muted track for the final camera command when %s", async situation => {
      let now = 0, prepared = false;
      const track = { kind: "video", enabled: false, readyState: "live", stop: jest.fn() };
      const paths: string[] = [];
      const close = jest.fn();
      const transport = createBackstageGuestTransport({
        liveId, identityKey, currentIdentity: () => identityKey,
        readSession: async () => {
          if (prepared) {
            now = situation === "expired" ? 4500 : 4499;
            if (situation === "ended") track.readyState = "ended";
          }
          return { identityKey, token: "simulated" };
        },
        request: (async (path: string) => {
          paths.push(path);
          if (path === readPath) return JSON.stringify({ ...view, connectionLeaseMs: 4500 });
          if (path !== readPath + "/command") throw new Error("unexpected request");
          if (situation === "ended during reply") track.readyState = "ended";
          return JSON.stringify({ ...view, revision: 3, guests: [{ ...view.guests[0], camera: true }] });
        }) as any
      });
      const device = createBackstageDeviceController(liveId, {
        ...transport.controls, clock: () => now, changed: () => undefined,
        openSource: async () => { prepared = true; return { close }; },
        getUserMedia: async () => ({ getTracks: () => [track] })
      });
      try {
        await device.refresh();
        const outcome = await device.command({ action: "camera", expectedRevision: 2, enabled: true })
          .then(() => "confirmed", () => "interrupted");
        expect(paths.filter(p => p === readPath + "/command")).toHaveLength(
          situation === "valid" || situation === "ended during reply" ? 1 : 0);
        expect(outcome).toBe(situation === "valid" ? "confirmed" : "interrupted");
        expect(track.enabled).toBe(situation === "valid");
        if (situation !== "valid") {
          expect(close).toHaveBeenCalledTimes(1);
          expect(track.stop).toHaveBeenCalled();
        }
      } finally {
        device.dispose(); transport.dispose();
      }
      expect(track.enabled).toBe(false);
      expect(close).toHaveBeenCalledTimes(1);
    }
  );

  describe.each(["audio", "video"] as const)("interrupted %s start", kind => {
    it.each(["room", "publisher", "enable", "expiry"] as const)(
      "releases capture immediately, before the delayed %s response", async phase => {
        jest.useFakeTimers();
        let resume!: () => void;
        const reply = new Promise<void>(resolve => { resume = resolve; });
        let signal!: () => void;
        const waiting = new Promise<void>(resolve => { signal = resolve; });
        const pause = async () => { signal(); await reply; };
        const track = { kind, enabled: false, readyState: "live",
          stop: jest.fn(() => { track.readyState = "ended"; }) };
        const close = jest.fn();
        let initial = true;
        let now = 0;
        const openSource = jest.fn(async () => {
          if (phase === "publisher") await pause();
          return { close };
        });
        const send = jest.fn(async () => {
          if (phase === "enable" || phase === "expiry") await pause();
          return { ...view, revision: 3, guests: [{ ...view.guests[0],
            microphone: kind === "audio", camera: kind === "video" }] } as any;
        });
        const device = createBackstageDeviceController(liveId, {
          read: async () => {
            if (!initial && phase === "room") await pause();
            initial = false;
            return view as any;
          },
          clock: () => now, changed: () => undefined, send, openSource,
          getUserMedia: async () => ({ getTracks: () => [track] })
        });
        let done: Promise<string> | undefined;
        try {
          await device.refresh();
          done = device.command({ action: kind === "audio" ? "microphone" : "camera",
            enabled: true, expectedRevision: 2 }).then(() => "enabled", () => "cancelled");
          await waiting;
          expect(track.enabled).toBe(false);
          expect(track.readyState).toBe("live");
          if (phase === "expiry") {
            now = 5000;
            jest.advanceTimersByTime(5000);
          } else if (phase === "enable") device.dispose();
          else device.stopDevices();
          // Assert before resolving the deferred request.
          expect(track.readyState).toBe("ended");
          expect(track.enabled).toBe(false);
          expect(close).toHaveBeenCalledTimes(phase === "enable" || phase === "expiry" ? 1 : 0);
          resume();
          expect(await done).toBe("cancelled");
          expect(openSource).toHaveBeenCalledTimes(phase === "room" ? 0 : 1);
          expect(send).toHaveBeenCalledTimes(phase === "enable" || phase === "expiry" ? 1 : 0);
          expect(close).toHaveBeenCalledTimes(phase === "room" ? 0 : 1);
          expect(track.stop).toHaveBeenCalledTimes(1);
          expect(track.enabled).toBe(false);
        } finally {
          resume();
          await done;
          device.dispose();
          jest.useRealTimers();
        }
      }
    );
  });
});
