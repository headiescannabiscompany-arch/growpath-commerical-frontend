import React from "react";
import { act, fireEvent, render } from "@testing-library/react-native";
import { LiveBackstageConnectedPanel } from "@/features/lives/LiveBackstageConnectedPanel";
import { LiveBackstagePanel, type BackstageCommand } from "@/features/lives/LiveBackstagePanel";
import { createBackstageDeviceController, type ConnectedBackstageView } from "@/features/lives/liveBackstageDeviceController";

jest.mock("@/theme/appTheme", () => ({
  useAppTheme: () => ({ palette: { text: "#123456", border: "#123456", card: "#ffffff" } })
}));

const sessionId = "synthetic-live";
const hostOnly = "Host only — disconnect all guests";
const stop = "Stop private talkback";
const muted = "My broadcast microphone is muted";
const initial: ConnectedBackstageView = {
  sessionId, revision: 1, role: "host", queueOpen: true, closed: false,
  mediaConfirmed: true, connectionPending: false, connectionLeaseMs: 5000,
  stageLimit: 6, waitingLimit: 12,
  guests: [{ displayName: "Sam", userId: "sam", position: "preview", microphone: false,
    camera: true, connection: "private_preview", talkbackListening: true }]
};

function room() {
  let now = 0;
  let view = initial;
  const track = { kind: "audio", enabled: false, readyState: "live",
    stop: jest.fn(() => { track.readyState = "ended"; }) };
  const source = { close: jest.fn(), expectServerStop: jest.fn() };
  const send = jest.fn(async (command: BackstageCommand) => {
    const disconnect = command.action === "host_only";
    view = { ...view, revision: view.revision + 1,
      hostTalkback: command.action === "talkback" && command.enabled ? { targetId: "sam", confirmed: true } : undefined,
      queueOpen: !disconnect && command.action !== "close_queue",
      guests: disconnect || command.action === "remove" ? [] : view.guests };
    return view;
  });
  const transport = {
    clock: () => now,
    read: jest.fn(async () => view), send,
    openSource: jest.fn(async () => source),
    getUserMedia: jest.fn(async () => ({ getTracks: () => [track] }))
  };
  return { transport, source, track, expire: () => { now = 5000; } };
}

async function speakingHost() {
  const f = room();
  const ui = render(<LiveBackstageConnectedPanel sessionId={sessionId} identityKey="host" transport={f.transport} />);
  fireEvent(await ui.findByLabelText(muted), "valueChange", true);
  fireEvent.press(ui.getByLabelText("Talk privately to Sam"));
  await ui.findByLabelText(stop);
  expect(f.track.enabled).toBe(true);
  return { ...f, ui };
}

describe("Private host controls", () => {
  it.each([
    [stop, "talkback"], [muted, "talkback"], [hostOnly, "host_only"],
    ["Remove Sam for this session", "remove"], ["Close guest queue", "close_queue"]
  ])("silences talkback before the delayed expiry timer on %s and waits for a deliberate retry", async (label, action) => {
    const { transport, track, source, expire, ui } = await speakingHost();
    try {
      expire(); // Advance the room clock without running the browser timer.
      await act(async () => {
        const control = ui.getByLabelText(label);
        if (label === muted) fireEvent(control, "valueChange", false);
        else fireEvent.press(control);
        expect(track.enabled).toBe(false);
        expect(track.readyState).toBe("ended");
        expect(source.close).toHaveBeenCalledTimes(1);
      });
      expect(transport.send).toHaveBeenCalledTimes(1);
      expect(ui.getByText(/host action was not sent/i)).toBeTruthy();
      expect(ui.queryByText(/Private host route confirmed/)).toBeNull();
      expect(ui.getByLabelText(hostOnly).props.accessibilityState.disabled).toBe(true);
      fireEvent.press(ui.getByLabelText("Refresh guest connection"));
      await ui.findByText("Guest queue open.");
      expect(transport.send).toHaveBeenCalledTimes(1);
      expect(track.enabled).toBe(false);
      expect(ui.getByLabelText(muted).props.value).toBe(false);
      await act(async () => { fireEvent.press(ui.getByLabelText(label === muted ? stop : label)); });
      expect(transport.send).toHaveBeenCalledTimes(2);
      expect(transport.send.mock.calls[1][0]).toMatchObject({ action, expectedRevision: 2 });
      expect(transport.getUserMedia).toHaveBeenCalledTimes(1);
      expect(ui.queryByText(/host action was not sent/i)).toBeNull();
    } finally { ui.unmount(); }
  });

  it("keeps a lost Host only reply locked after a read of the same revision", async () => {
    const { transport, track, ui } = await speakingHost();
    try {
      transport.send.mockRejectedValueOnce(new Error("lost reply"));
      fireEvent.press(ui.getByLabelText(hostOnly));
      await ui.findByText(/The action was not confirmed/);
      expect(track.enabled).toBe(false);
      await act(async () => { fireEvent.press(ui.getByLabelText("Refresh guest connection")); });
      expect(ui.getByLabelText(hostOnly).props.accessibilityState.disabled).toBe(true);
      fireEvent.press(ui.getByLabelText(hostOnly));
      expect(transport.send).toHaveBeenCalledTimes(2);
      expect(ui.queryByText(/host action was not sent/i)).toBeNull();
    } finally { ui.unmount(); }
  });

  it("does not restore talkback when an older in-flight read resolves", async () => {
    const { transport, source, track, expire } = room();
    const changed = jest.fn();
    const client = createBackstageDeviceController(sessionId, { ...transport, changed });
    try {
      await client.refresh();
      await client.command({ action: "talkback", targetId: "sam", enabled: true, expectedRevision: 1 });
      let complete!: (view: ConnectedBackstageView) => void;
      transport.read.mockImplementationOnce(() => new Promise(resolve => { complete = resolve; }));
      const refresh = client.refresh({ background: true });
      expire();
      await expect(client.command({ action: "host_only", expectedRevision: 2 })).rejects.toThrow();
      complete({ ...initial, revision: 2, hostTalkback: { targetId: "sam", confirmed: true } });
      await refresh;
      expect(changed).toHaveBeenLastCalledWith(expect.objectContaining({ status: "uncertain", microphone: false }));
      expect(track.stop).toHaveBeenCalledTimes(1);
      expect(source.close).toHaveBeenCalledTimes(1);
      expect(transport.send).toHaveBeenCalledTimes(1);
    } finally { client.dispose(); }
  });

  it("withdraws confirmed talkback once while access is current", async () => {
    const { transport, track, source, ui } = await speakingHost();
    try {
      await act(async () => { fireEvent.press(ui.getByLabelText(stop)); });
      expect(track.readyState).toBe("ended");
      expect(source.expectServerStop).toHaveBeenCalledTimes(1);
      expect(source.close).toHaveBeenCalledTimes(1);
      expect(transport.send.mock.calls[1][0]).toEqual({ action: "talkback", enabled: false, expectedRevision: 2 });
      expect(ui.queryByLabelText(stop)).toBeNull();
    } finally { ui.unmount(); }
  });

  it("permits a fresh host decision when access expires while a source is closing", async () => {
    const f = room();
    const transport = { ...f.transport, waitForSourceClosures: jest.fn(async () => { f.expire(); }) };
    const ui = render(<LiveBackstageConnectedPanel sessionId={sessionId} identityKey="host" transport={transport} />);
    try {
      fireEvent.press(await ui.findByLabelText(hostOnly));
      await ui.findByText(/host action was not sent/i);
      expect(transport.send).not.toHaveBeenCalled();
      fireEvent.press(ui.getByLabelText("Refresh guest connection"));
      await ui.findByText("Guest queue open.");
      await act(async () => { fireEvent.press(ui.getByLabelText(hostOnly)); });
      expect(transport.send).toHaveBeenCalledTimes(1);
      expect(transport.send.mock.calls[0][0]).toEqual({ action: "host_only", expectedRevision: 1 });
    } finally { ui.unmount(); }
  });

  it("does not present an old guest route as current when the connection is uncertain", () => {
    const props = { identityKey: "host", onCommand: jest.fn(), view: initial };
    const ui = render(<LiveBackstagePanel {...props} connectionReady />);
    expect(ui.getByText(/only the host can receive this guest’s enabled camera/)).toBeTruthy();
    ui.rerender(<LiveBackstagePanel {...props} connectionReady={false} />);
    expect(ui.queryByText(/only the host can receive/)).toBeNull();
    expect(ui.getByText(/this guest may still be on air/i)).toBeTruthy();
  });

  it("keeps queue, talkback and emergency controls away from the producer", () => {
    const ui = render(<LiveBackstagePanel identityKey="producer" connectionReady onCommand={jest.fn()}
      view={{ ...initial, role: "producer", guests: [{ ...initial.guests[0], producerPreviewConsent: true,
        previewOperator: "producer", talkbackListening: undefined, canAdmit: false }] }} />);
    expect(ui.getByLabelText("Bring Sam on stage").props.accessibilityState.disabled).toBe(true);
    for (const label of [stop, hostOnly, muted, "Close guest queue", "Talk privately to Sam"]) {
      expect(ui.queryByLabelText(label)).toBeNull();
    }
  });
});
