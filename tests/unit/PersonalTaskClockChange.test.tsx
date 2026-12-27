import React from "react";
import { fireEvent, render } from "@testing-library/react-native";
import type { PersonalTask } from "@/api/tasks";
import {
  futureReminder,
  ReminderTimeField,
  SavedTaskReminder
} from "@/components/schedule/PersonalTaskReminder";

jest.mock("@/auth/AuthContext", () => ({ useOptionalAuth: () => null }));
jest.mock("@/theme/appTheme", () => ({
  useAppTheme: () => ({ palette: { text: "#111", danger: "#900", accent: "#345" } })
}));
jest.mock("@/components/forms/CalendarDateField", () => {
  const React = require("react");
  const { TextInput } = require("react-native");
  return ({ value, onChange }: { value: string; onChange: (text: string) => void }) =>
    React.createElement(TextInput, { value, onChangeText: onChange, accessibilityLabel: "Minute" });
});

const first = "2026-11-01T05:30:15.321Z";
const second = "2026-11-01T06:30:15.321Z";
const before = Date.parse("2026-01-01T00:00:00.000Z");
const between = Date.parse("2026-11-01T05:45:00.000Z");
const repeat = "2026-11-01T01:30";
const explanation = /occurs twice when clocks go back/;
const task = (remindAt: string | null) =>
  ({ id: "t1", growId: "g1", title: "Inspect leaves", status: "OPEN", remindAt } as PersonalTask);

describe("Personal reminder clock changes", () => {
  beforeEach(() => {
    // Keep new-input tests independent of the machine zone. The retained run
    // also uses America/New_York for Date's local getters in the edit path.
    const options = Intl.DateTimeFormat().resolvedOptions();
    jest.spyOn(Intl.DateTimeFormat.prototype, "resolvedOptions")
      .mockReturnValue({ ...options, timeZone: "America/New_York" });
    jest.spyOn(Date, "now").mockReturnValue(before);
  });
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("withholds a new repeated minute even between occurrences and tells the user why", async () => {
    expect(futureReminder(repeat, before)).toBeUndefined();
    expect(futureReminder(repeat, between)).toBeUndefined();
    const ui = await render(
      <ReminderTimeField value={repeat} onChange={jest.fn()} disabled={false} />
    );
    expect(ui.getByText(explanation)).toBeTruthy();
    await ui.unmount();
  });

  it("rejects the spring gap and permits the valid minutes on either side", () => {
    expect(futureReminder("2026-03-08T02:30")).toBeUndefined();
    expect(futureReminder("2026-03-08T01:59")).toBe("2026-03-08T06:59:00.000Z");
    expect(futureReminder("2026-03-08T03:00")).toBe("2026-03-08T07:00:00.000Z");
  });

  it.each([
    { which: "first", saved: first, now: before },
    { which: "second", saved: second, now: before },
    { which: "second after the first passed", saved: second, now: between }
  ])("retains the exact $which instant on unchanged save", async ({ saved, now }) => {
    jest.spyOn(Date, "now").mockReturnValue(now);
    const save = jest.fn(async (_time: string | null) => {});
    const ui = await render(<SavedTaskReminder task={task(saved)} editable save={save} />);
    await fireEvent.press(ui.getByLabelText("Edit reminder for Inspect leaves"));
    expect(ui.queryByText(explanation)).toBeNull();
    await fireEvent.press(ui.getByLabelText("Save reminder for Inspect leaves"));
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith(saved);
    await ui.unmount();
  });

  it("refuses an edited repeated minute, then permits one clear choice", async () => {
    const save = jest.fn(async (_time: string | null) => {});
    const ui = await render(<SavedTaskReminder task={task("2026-11-02T18:00:00.000Z")} editable save={save} />);
    await fireEvent.press(ui.getByLabelText("Edit reminder for Inspect leaves"));
    await fireEvent.changeText(ui.getByLabelText("Minute"), repeat);
    expect(ui.getByText(explanation)).toBeTruthy();
    await fireEvent.press(ui.getByLabelText("Save reminder for Inspect leaves"));
    expect(save).not.toHaveBeenCalled();
    await fireEvent.changeText(ui.getByLabelText("Minute"), "2026-11-01T02:05");
    expect(ui.queryByText(explanation)).toBeNull();
    await fireEvent.press(ui.getByLabelText("Save reminder for Inspect leaves"));
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith("2026-11-01T07:05:00.000Z");
    await ui.unmount();
  });

  it("cannot use an unchanged saved instant once it has expired", async () => {
    jest.spyOn(Date, "now").mockReturnValue(between);
    const save = jest.fn(async (_time: string | null) => {});
    const ui = await render(<SavedTaskReminder task={task(first)} editable save={save} />);
    await fireEvent.press(ui.getByLabelText("Edit reminder for Inspect leaves"));
    await fireEvent.press(ui.getByLabelText("Save reminder for Inspect leaves"));
    expect(save).not.toHaveBeenCalled();
    await ui.unmount();
  });
});
