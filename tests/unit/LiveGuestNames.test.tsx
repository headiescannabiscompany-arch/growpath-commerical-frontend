import React from "react";
import { act, fireEvent, render } from "@testing-library/react-native";
import { LiveBackstagePanel, type BackstageView } from "@/features/lives/LiveBackstagePanel";

const room: BackstageView = {
  sessionId: "demo", revision: 7, role: "guest", queueOpen: true, closed: false,
  mediaConfirmed: false, stageLimit: 6, waitingLimit: 12, guests: []
};
const waiting = {
  position: "waiting", connection: "off", microphone: false, camera: false
} as const;

describe("Private guest display names", () => {
  it("requires a readable name and preserves the separate consent choices", async () => {
    const send = jest.fn().mockResolvedValue(undefined);
    const panel = (view: BackstageView, identityKey = "viewer") => (
      <LiveBackstagePanel view={view} identityKey={identityKey} connectionReady onCommand={send} />
    );
    const ui = render(panel(room));
    const input = ui.getByLabelText("Guest display name");
    fireEvent(ui.getByLabelText("Allow private host preview"), "valueChange", true);
    fireEvent(ui.getByLabelText("Allow admission and on-air recording"), "valueChange", true);
    for (const name of [" \u200b ", "\u200d\ufe0f", "Sam\u202e", "A\u0001B"]) {
      fireEvent.changeText(input, name);
      expect(ui.getByText(/Choose a visible name/)).toBeTruthy();
      fireEvent.press(ui.getByLabelText("Request to join"));
    }
    expect(send).not.toHaveBeenCalled();
    fireEvent.changeText(input, "  李 🌿  ");
    expect(ui.queryByText(/Choose a visible name/)).toBeNull();
    await act(async () => { fireEvent.press(ui.getByLabelText("Request to join")); });
    expect(send.mock.calls).toEqual([[{
      action: "join", displayName: "李 🌿", previewConsent: true, programConsent: true,
      consentVersion: "backstage-preview-and-program-v1", expectedRevision: 7
    }]]);
    ui.rerender(panel({ ...room, guests: [{ ...waiting, displayName: "Confirmed name" }] }));
    expect(ui.getByText("Joining as Confirmed name")).toBeTruthy();
    ui.rerender(panel(room, "another viewer"));
    expect(ui.queryByText("Joining as Confirmed name")).toBeNull();
    expect(ui.getByLabelText("Guest display name")).toHaveProp("value", "");
    expect(ui.getByLabelText("Request to join")).toBeDisabled();
  });

  it.each(["host", "producer"] as const)("distinguishes visible names for the %s without exposing identifiers", async role => {
    const send = jest.fn().mockResolvedValue(undefined);
    const guests = ["Sam", "sam", "\u200b", "Rae", "Guest 1 · Sam", "Guest 3"].map((displayName, index) => ({
      ...waiting, displayName, userId: "internal-" + index, producerPreviewConsent: true
    }));
    const panel = (list: typeof guests) => (
      <LiveBackstagePanel view={{ ...room, role, guests: list }} identityKey="operator"
        connectionReady onCommand={send} />
    );
    const ui = render(panel(guests));
    expect(ui.getByRole("header", { name: "Guest 1 · Sam" })).toBeTruthy();
    expect(ui.getByLabelText("Preview Guest 3")).toBeTruthy();
    expect(ui.getByLabelText("Preview Guest 5 · Guest 1 · Sam")).toBeTruthy();
    expect(ui.getByLabelText("Preview Guest 6 · Guest 3")).toBeTruthy();
    expect(ui.getByLabelText("Mute Rae")).toBeTruthy();
    expect(ui.queryByText(/internal-/)).toBeNull();
    expect(ui.queryByLabelText(/internal-/)).toBeNull();
    await act(async () => { fireEvent.press(ui.getByLabelText("Preview Guest 2 · sam")); });
    expect(send.mock.calls).toEqual([[{ action: "preview", targetId: "internal-1", expectedRevision: 7 }]]);
    ui.rerender(panel([guests[1]]));
    expect(ui.getByLabelText("Preview sam")).toBeTruthy();
    expect(ui.queryByLabelText("Preview Guest 2 · sam")).toBeNull();
  });
});
