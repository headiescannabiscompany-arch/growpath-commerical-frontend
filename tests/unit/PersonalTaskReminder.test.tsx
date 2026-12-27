import React from "react";
import { Platform } from "react-native";
import { Picker } from "@react-native-picker/picker";
import { act, fireEvent, render, waitFor, within } from "@testing-library/react-native";

import TaskCenter from "@/app/home/personal/(tabs)/tasks";
import GrowTasks from "@/app/home/personal/(tabs)/grows/[growId]/tasks";
import {
  futureReminder,
  reminderResult,
  unconfirmedReminder
} from "@/components/schedule/PersonalTaskReminder";

const mockList = jest.fn();
const mockCreate = jest.fn();
const mockUpdate = jest.fn();
const mockDelete = jest.fn();
let mockCanWrite = true;
let mockSession = "first";

jest.mock("@/auth/AuthContext", () => ({
  useOptionalAuth: () => ({
    token: "synthetic-" + mockSession,
    user: { id: mockSession },
    isAuthed: true,
    isHydrating: false,
    meStatus: "ready"
  })
}));

jest.mock("@/api/tasks", () => ({
  deletePersonalTask: (...args: unknown[]) => mockDelete(...args),
  listPersonalTasks: (...args: unknown[]) => mockList(...args),
  createPersonalTask: (...args: unknown[]) => mockCreate(...args),
  updatePersonalTask: (...args: unknown[]) => mockUpdate(...args)
}));
jest.mock("@/entitlements", () => ({
  CAPABILITY_KEYS: { TASK_REMINDERS: "task_reminders" },
  useEntitlements: () => ({ mode: "personal", plan: "free", can: () => mockCanWrite })
}));
jest.mock("expo-router", () => ({
  Link: ({ children }: any) => children,
  useLocalSearchParams: () => ({ growId: "g1" })
}));
jest.mock("@react-navigation/native", () => ({
  useFocusEffect: (callback: () => void) => require("react").useEffect(callback, [callback])
}));
jest.mock("@/components/nav/BackButton", () => () => null);
jest.mock("@/components/personal/GrowWorkspaceNav", () => () => null);
jest.mock("@/components/personal/ContextualWorkflowLinks", () => () => null);
jest.mock("@/components/feed/PersonalFeedPlacement", () => () => null);

const original = Object.getOwnPropertyDescriptor(Platform, "OS")!;
const year = new Date().getFullYear() + 1;
const local = `${year}-06-18T15:27`;
const iso = new Date(year, 5, 18, 15, 27).toISOString();
const row = {
  id: "t1",
  growId: "g1",
  title: "Inspect leaves",
  description: "",
  dueDate: `${year}-07-01`,
  completed: false,
  status: "open",
  createdAt: "2025-02-01T00:00:00.000Z",
  remindAt: null
};

function pick(screen: ReturnType<typeof render>, label: string, value: number) {
  const picker = screen.UNSAFE_getAllByType(Picker)
    .find((element) => element.props.accessibilityLabel === label);
  if (!picker) throw new Error("Missing picker " + label);
  fireEvent(picker, "valueChange", value);
}

function choose(screen: ReturnType<typeof render>, label: string) {
  fireEvent.press(screen.getByLabelText(label));
  pick(screen, label + " year", year);
  pick(screen, label + " month", 6);
  fireEvent.press(screen.getByLabelText(`${label} day ${year}-06-18`));
  pick(screen, label + " hour", 15);
  pick(screen, label + " minute", 27);
  fireEvent.press(screen.getByLabelText(`${label} use selected date`));
}

beforeEach(() => {
  jest.resetAllMocks();
  Object.defineProperty(Platform, "OS", { configurable: true, value: "web" });
  mockCanWrite = true;
  mockSession = "first";
  mockList.mockResolvedValue([row]);
  mockCreate.mockResolvedValue(row);
  mockUpdate.mockResolvedValue(row);
});
afterEach(() => {
  Object.defineProperty(Platform, "OS", original);
});

it("rejects past times, normalized dates and values outside the local minute format", () => {
  expect(futureReminder(local)).toBe(iso);
  expect(futureReminder(local, Date.parse(iso))).toBeUndefined();
  for (const invalid of ["", "2001-01-01T12:00", `${year}-02-30T12:30`, `${year}-06-18T24:00`, iso])
    expect(futureReminder(invalid)).toBeUndefined();
});

it("requires an unambiguous exact task and grow readback including explicit null", () => {
  for (const rows of [
    undefined,
    [],
    [row, row],
    [{ ...row, growId: "other" }],
    [{ ...row, id: "other" }],
    [{ ...row, remindAt: undefined }]
  ])
    expect(reminderResult(rows, row.id, row.growId, null)).toBe(unconfirmedReminder);
});

describe.each(["Task Center", "grow Tasks"])("%s optional inbox time", (form) => {
  const center = form === "Task Center";
  const submit = center ? "Create task center task" : "Add task";
  async function mount() {
    const screen = render(center ? <TaskCenter /> : <GrowTasks />);
    await waitFor(() => expect(screen.getByText(row.title)).toBeTruthy());
    return screen;
  }
  function fill(screen: ReturnType<typeof render>) {
    if (center) fireEvent.changeText(screen.getByLabelText("Task center grow ID"), "g1");
    fireEvent.changeText(screen.getByLabelText(center ? "Task center title" : "Task title"), row.title);
    fireEvent.changeText(
      screen.getByLabelText(center ? "Task center reminder" : "Task reminder note"),
      "  Check leaves  "
    );
  }

  it("keeps reminder notes unscheduled and clears a draft time with Clear", async () => {
    const screen = await mount();
    choose(screen, "In-app reminder time");
    fireEvent.press(screen.getByLabelText(center ? "Task center clear schedule" : "Grow task clear schedule"));
    fill(screen);
    fireEvent.press(screen.getByLabelText(submit));
    await waitFor(() => expect(screen.getByText("Task created.")).toBeTruthy());
    const sent = mockCreate.mock.calls[0][0];
    expect(sent).not.toHaveProperty("remindAt");
    expect(sent.reminderPlan).toEqual({ label: "Check leaves", channels: ["in_app"] });
  });

  it("keeps the local quick due date separate from a timed reminder", async () => {
    jest.useFakeTimers();
    try {
      jest.setSystemTime(new Date(year, 5, 17, 23, 30));
      const screen = await mount();
      fill(screen);
      fireEvent.press(screen.getByLabelText(
        (center ? "Task center" : "Grow task") + " quick date Tomorrow"
      ));
      choose(screen, "In-app reminder time");
      mockList.mockResolvedValue([{ ...row, dueDate: year + "-06-18", remindAt: iso }]);
      fireEvent.press(screen.getByLabelText(submit));
      await waitFor(() => expect(mockCreate).toHaveBeenCalledTimes(1));
      const sent = mockCreate.mock.calls[0][0];
      expect(sent.dueDate).toBe(year + "-06-18");
      expect(sent.remindAt).toBe(iso);
      expect(sent.reminderPlan).toEqual({ label: "Check leaves", channels: ["in_app"] });
    } finally {
      jest.useRealTimers();
    }
  });

  it("creates one timed task and displays the saved local time on fresh readback", async () => {
    const screen = await mount();
    fill(screen);
    const due = center ? "Task center due date" : "Task due date";
    fireEvent.press(screen.getByLabelText(due));
    pick(screen, due + " year", year);
    pick(screen, due + " month", 7);
    fireEvent.press(screen.getByLabelText(due + " day " + row.dueDate));
    fireEvent.press(screen.getByLabelText(due + " use selected date"));
    choose(screen, "In-app reminder time");
    mockList.mockResolvedValue([{ ...row, remindAt: iso }]);
    fireEvent.press(screen.getByLabelText(submit));
    await waitFor(() => expect(screen.getByText(`In-app reminder · ${new Date(iso).toLocaleString()} local time`)).toBeTruthy());
    expect(mockCreate).toHaveBeenCalledTimes(1);
    const sent = mockCreate.mock.calls[0][0];
    expect(sent.remindAt).toBe(iso);
    expect(sent.reminderPlan).toEqual({ label: "Check leaves", channels: ["in_app"] });
    expect(sent.dueDate).toBe(row.dueDate);
    expect(sent).not.toHaveProperty("dueAt");
    expect(screen.getByText("Choose local date and time")).toBeTruthy();
  });

  it.each(["OPEN", "IN_PROGRESS"])("edits and cancels only the time on a %s task", async (status) => {
    mockList.mockResolvedValue([{ ...row, status, remindAt: new Date(year, 5, 15, 9).toISOString() }]);
    const screen = await mount();
    fireEvent.press(screen.getByLabelText("Edit reminder for Inspect leaves"));
    choose(screen, "Change in-app reminder time");
    mockList.mockResolvedValue([{ ...row, status, remindAt: iso }]);
    fireEvent.press(screen.getByLabelText("Save reminder for Inspect leaves"));
    await waitFor(() => expect(screen.getByText(/In-app reminder saved for/)).toBeTruthy());
    expect(mockUpdate).toHaveBeenNthCalledWith(1, "t1", { remindAt: iso });
    fireEvent.press(screen.getByLabelText("Edit reminder for Inspect leaves"));
    mockList.mockResolvedValue([{ ...row, status }]);
    fireEvent.press(screen.getByLabelText("Cancel reminder for Inspect leaves"));
    await waitFor(() => expect(screen.getByText("In-app reminder canceled.")).toBeTruthy());
    expect(mockUpdate).toHaveBeenNthCalledWith(2, "t1", { remindAt: null });
    expect(mockUpdate).toHaveBeenCalledTimes(2);
    expect(screen.getByLabelText("Add reminder for Inspect leaves")).toBeTruthy();
  });

  it("discards the draft and a late edit result on account change", async () => {
    let finish!: (result: unknown) => void;
    mockUpdate.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    const screen = await mount();
    fill(screen);
    choose(screen, "In-app reminder time");
    fireEvent.press(screen.getByLabelText("Add reminder for Inspect leaves"));
    choose(screen, "Change in-app reminder time");
    fireEvent.press(screen.getByLabelText("Save reminder for Inspect leaves"));
    expect(mockUpdate).toHaveBeenCalledTimes(1);
    mockSession = "second";
    mockList.mockResolvedValue([{ ...row, id: "t2", title: "Check trays" }]);
    screen.rerender(center ? <TaskCenter /> : <GrowTasks />);
    await waitFor(() => expect(screen.getByText("Check trays")).toBeTruthy());
    await act(async () => { finish({ ...row, remindAt: iso }); });
    expect(mockList).toHaveBeenCalledTimes(2);
    expect(screen.queryByText(row.title)).toBeNull();
    expect(screen.queryByText(/In-app reminder saved for/)).toBeNull();
    expect(screen.getByText("Choose local date and time")).toBeTruthy();
  });

  it("flags a time omitted on readback even if the update response echoes it", async () => {
    const screen = await mount();
    fireEvent.press(screen.getByLabelText("Add reminder for Inspect leaves"));
    choose(screen, "Change in-app reminder time");
    mockUpdate.mockResolvedValue({ ...row, remindAt: iso });
    fireEvent.press(screen.getByLabelText("Save reminder for Inspect leaves"));
    await waitFor(() => expect(screen.getByText(unconfirmedReminder)).toBeTruthy());
    expect(mockUpdate).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/In-app reminder saved for/)).toBeNull();
  });

  it("does not offer editing for completed tasks or accounts without write access", async () => {
    mockList.mockResolvedValue([{ ...row, id: "done", title: "Prune", completed: true }, row]);
    const screen = await mount();
    expect(screen.queryByLabelText("Add reminder for Prune")).toBeNull();
    screen.unmount();
    mockCanWrite = false;
    const readOnly = await mount();
    expect(readOnly.queryByLabelText("In-app reminder time")).toBeNull();
    expect(readOnly.queryByLabelText("Add reminder for Inspect leaves")).toBeNull();
    expect(mockUpdate).not.toHaveBeenCalled();
  });
});

it("archives only the chosen grow task and reloads the remaining task", async () => {
  const other = { ...row, id: "t2", title: "Unrelated reminder" };
  mockList.mockResolvedValueOnce([other, { ...row, remindAt: iso }]).mockResolvedValue([other]);
  mockDelete.mockResolvedValue(true);
  const ui = render(<GrowTasks />);
  const title = await ui.findByText(row.title);
  expect(ui.getAllByLabelText("Delete task")).toHaveLength(2);
  let card = title.parent;
  while (card && !within(card).queryAllByLabelText("Delete task").length) {
    card = card.parent;
  }
  if (!card) throw new Error("The chosen task has no delete control");
  expect(within(card).queryByText(other.title)).toBeNull();
  fireEvent.press(within(card).getByLabelText("Delete task"));
  await waitFor(() => expect(ui.queryByText(row.title)).toBeNull());
  expect(ui.getByText(other.title)).toBeTruthy();
  expect(mockDelete).toHaveBeenCalledTimes(1);
  expect(mockDelete).toHaveBeenCalledWith(row.id);
  expect(mockList).toHaveBeenLastCalledWith({ growId: row.growId, throwOnError: true });
  expect(mockCreate).not.toHaveBeenCalled();
  expect(mockUpdate).not.toHaveBeenCalled();
});
