import React from "react";
import { act, fireEvent, render } from "@testing-library/react-native";
import { LiveBackstageGuest } from "@/features/lives/LiveBackstageGuest.web";
import { createBackstageGuestTransport } from "@/features/lives/liveBackstageProgramTransport";
import { createBackstageDeviceController } from "@/features/lives/liveBackstageDeviceController";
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
});
