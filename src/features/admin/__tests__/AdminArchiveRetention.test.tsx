import React from "react";
import { AppState, Platform } from "react-native";
import { act, fireEvent, render } from "@testing-library/react-native";
import { findEventHandler } from "@testing-library/react-native/dist/events/propagation";
import AdminArchiveRetention from "../AdminArchiveRetention";
import {
  changeArchiveRetention,
  prepareRetentionConfirmation,
  retentionConfirmation
} from "@/api/adminArchiveRetention";
import { clearAdminStepUp } from "@/api/adminPasskeys";
jest.mock("@/api/adminArchiveRetention", () => ({
  ...jest.requireActual("@/api/adminArchiveRetention"),
  changeArchiveRetention: jest.fn(),
  prepareRetentionConfirmation: jest.fn()
}));
jest.mock("@/theme/appTheme", () => ({
  useAppTheme: () => ({ palette: { text: "#111", link: "#070", warning: "#a00" } })
}));
jest.mock("@/components/forms/CalendarDateField", () => {
  const { TextInput } = require("react-native");
  return (props: any) => (
    <TextInput
      accessibilityLabel={props.accessibilityLabel}
      value={props.value}
      onChangeText={props.onChange}
    />
  );
});
const prepare = prepareRetentionConfirmation as jest.Mock;
const save = changeArchiveRetention as jest.Mock;
const archiveId = "64b000000000000000000006";
const requestId = "64b000000000000000000007";
type Screen = Awaited<ReturnType<typeof render>>;
async function fill(screen: Screen, action = "apply", authority = "legal_hold") {
  await fireEvent.press(screen.getByText("Open archive retention / holds"));
  await fireEvent.changeText(screen.getByLabelText("Retention archive ID"), archiveId);
  await fireEvent.changeText(screen.getByLabelText("Retention evidence request ID"), requestId);
  await fireEvent(screen.getByLabelText("Hold action"), "valueChange", action);
  await fireEvent(screen.getByLabelText("Preservation authority"), "valueChange", authority);
  await fireEvent.changeText(
    screen.getByLabelText("Retention change reason"),
    "Synthetic reviewed change"
  );
  await fireEvent.changeText(
    screen.getByLabelText("Non-secret authority reference"),
    "MOCK-ONLY"
  );
}
async function prepared(screen: Screen, action = "apply", authority = "legal_hold") {
  await fill(screen, action, authority);
  await fireEvent.press(screen.getByText("Prepare hold confirmation"));
  await screen.findByLabelText("Exact hold confirmation");
}
async function confirm(screen: Screen) {
  await fireEvent.press(screen.getByLabelText("Reviewed preservation obligations"));
  await fireEvent.changeText(
    screen.getByLabelText("Exact hold confirmation"),
    retentionConfirmation(prepare.mock.calls[0][0])
  );
  await fireEvent.press(screen.getByText("Confirm hold change"));
}
beforeEach(() => {
  jest.clearAllMocks();
  prepare.mockImplementation(async (input) => retentionConfirmation(input));
  save.mockImplementation(async (input) => ({
    archiveId,
    evidenceRequestId: requestId,
    preservationHold: input.action !== "release",
    authority: input.action === "release" ? "none" : input.authority,
    expiresAt: null,
    renewalCount: 0,
    externalTransmissionPerformed: false
  }));
});
afterEach(() => jest.useRealTimers());

it("is hidden without independent approval permission, closed by default and inert", async () => {
  const screen = await render(<AdminArchiveRetention authorized={false} />);
  expect(screen.queryByText("Open archive retention / holds")).toBeNull();
  await screen.rerender(<AdminArchiveRetention authorized />);
  expect(screen.queryByLabelText("Retention archive ID")).toBeNull();
  await fireEvent.press(screen.getByRole("button", {
    name: "Open archive retention / holds",
    expanded: false
  }));
  expect(screen.getByRole("button", {
    name: "Close archive retention controls",
    expanded: true
  })).toBeTruthy();
  await fireEvent.press(screen.getByText("Prepare hold confirmation"));
  expect(prepare).not.toHaveBeenCalled();
  expect(save).not.toHaveBeenCalled();
});
it.each(["apply", "renew", "release"])(
  "requires deliberate preparation and exact confirmation for %s",
  async (action) => {
    const screen = await render(<AdminArchiveRetention authorized />);
    await prepared(screen, action, action === "renew" ? "2703f" : "legal_hold");
    expect(save).not.toHaveBeenCalled();
    expect(
      screen.getByText(/Eligibility and current hold state have NOT been verified/)
    ).toBeTruthy();
    if (action === "release")
      expect(screen.getByText(/can allow scheduled deletion/)).toBeTruthy();
    await fireEvent.press(screen.getByText("Confirm hold change"));
    expect(save).not.toHaveBeenCalled();
    await confirm(screen);
    await screen.findByText(/Saved for archive/);
    expect(save).toHaveBeenCalledTimes(1);
    expect(screen.queryByLabelText("Exact hold confirmation")).toBeNull();
  }
);
it.each(["draft", "close", "security", "role", "background"])(
  "invalidates a prepared change on %s",
  async (change) => {
    const screen = await render(<AdminArchiveRetention authorized />);
    await prepared(screen);
    if (change === "draft")
      await fireEvent.changeText(
        screen.getByLabelText("Retention change reason"),
        "Different reason"
      );
    if (change === "close") {
      await fireEvent.press(screen.getByText("Close archive retention controls"));
      expect(screen.queryByLabelText("Retention archive ID")).toBeNull();
      await fireEvent.press(screen.getByText("Open archive retention / holds"));
      expect(screen.getByLabelText("Retention archive ID").props.value).toBe(archiveId);
      expect(screen.getByLabelText("Retention evidence request ID").props.value).toBe(requestId);
      expect(screen.getByLabelText("Retention change reason").props.value).toBe(
        "Synthetic reviewed change"
      );
      expect(screen.queryByLabelText("Exact hold confirmation")).toBeNull();
    }
    if (change === "security") await act(() => clearAdminStepUp());
    if (change === "role") await screen.rerender(<AdminArchiveRetention authorized={false} />);
    if (change === "background") {
      const [, onAppState] = (AppState.addEventListener as jest.Mock).mock.calls.find(
        ([event]) => event === "change"
      )!;
      await act(() => onAppState("background"));
      expect(screen.queryByLabelText("Retention archive ID")).toBeNull();
      await act(() => onAppState("active"));
      expect(screen.getByLabelText("Retention archive ID").props.value).toBe(archiveId);
      expect(screen.getByLabelText("Retention evidence request ID").props.value).toBe(requestId);
      expect(screen.getByLabelText("Retention change reason").props.value).toBe("");
    }
    expect(screen.queryByLabelText("Exact hold confirmation")).toBeNull();
    expect(save).not.toHaveBeenCalled();
  }
);

it("keeps the first ID when mobile Safari switches away to copy the second", async () => {
  const originalDocument = Object.getOwnPropertyDescriptor(globalThis, "document");
  const platform = jest.replaceProperty(Platform, "OS", "web");
  const browserDocument = {
    hidden: false,
    addEventListener: jest.fn(),
    removeEventListener: jest.fn()
  };
  Object.defineProperty(globalThis, "document", {
    value: browserDocument,
    configurable: true
  });
  try {
    const screen = await render(<AdminArchiveRetention authorized />);
    await fireEvent.press(screen.getByText("Open archive retention / holds"));
    await fireEvent.changeText(screen.getByLabelText("Retention archive ID"), archiveId);
    const [[event, onVisibility]] = browserDocument.addEventListener.mock.calls;
    expect(event).toBe("visibilitychange");
    browserDocument.hidden = true;
    await act(() => onVisibility());
    expect(screen.queryByLabelText("Retention archive ID")).toBeNull();
    browserDocument.hidden = false;
    await act(() => onVisibility());
    expect(screen.getByLabelText("Retention archive ID").props.value).toBe(archiveId);
    await fireEvent.changeText(screen.getByLabelText("Retention evidence request ID"), requestId);
    expect(screen.getByLabelText("Retention evidence request ID").props.value).toBe(requestId);
    expect(prepare).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
    await act(() => clearAdminStepUp());
    expect(screen.queryByLabelText("Retention archive ID")).toBeNull();
    await fireEvent.press(screen.getByText("Open archive retention / holds"));
    expect(screen.getByLabelText("Retention archive ID").props.value).toBe("");
    expect(screen.getByLabelText("Retention evidence request ID").props.value).toBe("");
    await screen.unmount();
  } finally {
    platform.restore();
    if (originalDocument) Object.defineProperty(globalThis, "document", originalDocument);
    else Reflect.deleteProperty(globalThis, "document");
  }
});
it("requires agency and completed report date for covered-report preservation", async () => {
  const screen = await render(<AdminArchiveRetention authorized />);
  await fill(screen, "apply", "2258a");
  await fireEvent.press(screen.getByText("Prepare hold confirmation"));
  expect(prepare).not.toHaveBeenCalled();
  await fireEvent.changeText(
    screen.getByLabelText("Agency or incident reference"),
    "MOCK-AGENCY"
  );
  await fireEvent.changeText(
    screen.getByLabelText("Completed report submission time"),
    "2026-09-20T12:00"
  );
  await fireEvent.press(screen.getByText("Prepare hold confirmation"));
  await screen.findByLabelText("Exact hold confirmation");
  expect(prepare.mock.calls[0][0].reportSubmittedAt).toBe(
    new Date("2026-09-20T12:00").toISOString()
  );
});
it("discards delayed preparation after target changes", async () => {
  let resolve!: (value: unknown) => void;
  prepare.mockReturnValue(
    new Promise((done) => {
      resolve = done;
    })
  );
  const screen = await render(<AdminArchiveRetention authorized />);
  await fill(screen);
  await fireEvent.press(screen.getByText("Prepare hold confirmation"));
  await fireEvent.press(screen.getByText("Close archive retention controls"));
  await act(async () => resolve("old phrase"));
  await fireEvent.press(screen.getByText("Open archive retention / holds"));
  expect(screen.queryByLabelText("Exact hold confirmation")).toBeNull();
});
it("never retries an uncertain mutation and hides server payloads", async () => {
  save.mockRejectedValue(new Error("PRIVATE ERROR PAYLOAD"));
  const screen = await render(<AdminArchiveRetention authorized />);
  await prepared(screen);
  await confirm(screen);
  await screen.findByText(/It may have been saved/);
  await fireEvent.press(screen.getByText("Prepare hold confirmation"));
  expect(prepare).toHaveBeenCalledTimes(1);
  expect(save).toHaveBeenCalledTimes(1);
  expect(screen.queryByText(/PRIVATE ERROR PAYLOAD/)).toBeNull();
  await fireEvent.press(screen.getByText("Clear form for a new reviewed change"));
  expect(screen.getByLabelText("Retention archive ID").props.value).toBe("");
});
it("locks duplicate submissions and ignores a late result after close", async () => {
  let resolve!: (value: unknown) => void;
  save.mockReturnValue(
    new Promise((done) => {
      resolve = done;
    })
  );
  const screen = await render(<AdminArchiveRetention authorized />);
  await prepared(screen);
  await fireEvent.press(screen.getByLabelText("Reviewed preservation obligations"));
  await fireEvent.changeText(
    screen.getByLabelText("Exact hold confirmation"),
    retentionConfirmation(prepare.mock.calls[0][0])
  );
  const button = screen.getByText("Confirm hold change");
  const { handler: press } = findEventHandler(button, "press", { bubbles: true });
  if (!press) throw new Error("Expected the archive action to be enabled");
  await act(() => {
    void press();
    void press();
  });
  expect(save).toHaveBeenCalledTimes(1);
  await fireEvent.press(screen.getByText("Close archive retention controls"));
  await act(async () =>
    resolve({ archiveId, preservationHold: true, expiresAt: null, renewalCount: 0 })
  );
  await fireEvent.press(screen.getByText("Open archive retention / holds"));
  expect(screen.queryByText(/Saved for archive/)).toBeNull();
  expect(screen.getByText(/Check the saved request and retention audit/)).toBeTruthy();
});
it("expires a prepared confirmation without submitting a mutation", async () => {
  jest.useFakeTimers();
  const screen = await render(<AdminArchiveRetention authorized />);
  await prepared(screen);
  await act(() => jest.advanceTimersByTime(300_001));
  expect(screen.queryByLabelText("Exact hold confirmation")).toBeNull();
  expect(save).not.toHaveBeenCalled();
});
