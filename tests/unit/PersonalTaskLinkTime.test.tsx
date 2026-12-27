import React from "react";
import { fireEvent, render } from "@testing-library/react-native";
import TaskCenter from "@/app/home/personal/(tabs)/tasks";
import { Platform } from "react-native";

jest.mock("@react-navigation/native", () => ({
  useFocusEffect: (effect: () => void | (() => void)) => {
    require("react").useEffect(effect, [effect]);
  }
}));

const mockRequest = jest.fn();
let mockTask: string | undefined;
let mockAccount: string;
jest.mock("@/api/apiRequest", () => ({
  apiRequest: (...args: unknown[]) => mockRequest(...args)
}));
jest.mock("@/auth/AuthContext", () => ({
  useOptionalAuth: () => ({ user: { id: mockAccount }, token: mockAccount, isAuthed: true, isHydrating: false, meStatus: 'ready' })
}));
jest.mock("@/entitlements", () => ({
  CAPABILITY_KEYS: { TASK_REMINDERS: "task_reminders" },
  useEntitlements: () => ({ mode: "personal", plan: "pro", can: () => true })
}));
jest.mock("expo-router", () => ({
  Link: ({ children }: any) => children,
  useLocalSearchParams: () => ({ taskId: mockTask })
}));
jest.mock("@/components/nav/BackButton", () => () => null);
jest.mock("@/components/personal/ContextualWorkflowLinks", () => () => null);
jest.mock("@/components/feed/PersonalFeedPlacement", () => () => null);
jest.mock("@/components/schedule/SchedulePicker", () => () => null);

const target = { id: "a", title: "Check soil", description: "Right row", growId: "g" };
const peer = { ...target, id: "b", description: "Other row" };
const failure = "Couldn’t load your tasks. Try again.";
const missing = /This linked task was not found/;
const retry = "Retry loading tasks";
const list = (tasks: typeof target[]) => ({ success: true, tasks, data: { tasks }, items: tasks });

beforeEach(() => {
  mockRequest.mockReset();
  mockTask = "a";
  mockAccount = "first";
});


const original = Object.getOwnPropertyDescriptor(Platform, "OS")!;
beforeEach(() => {
  Object.defineProperty(Platform, "OS", { configurable: true, value: "web" });
});
afterEach(() => { Object.defineProperty(Platform, "OS", original); });

it("restores only the exact task and its reminder controls after a failed list", async () => {
  const saved = new Date(new Date().getFullYear() + 1, 5, 18, 15, 27);
  const timed = { ...target, remindAt: saved.toISOString(), completed: false, status: "open" };
  mockRequest.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(list([peer, timed]));
  const view = render(<TaskCenter />);
  await view.findByText(failure);
  expect(view.queryByText(missing)).toBeNull();
  expect(view.queryByText("Edit reminder")).toBeNull();
  fireEvent.press(view.getByLabelText(retry));
  await view.findByText("Right row");
  expect(view.queryByText("Other row")).toBeNull();
  expect(view.getByText("In-app reminder · " + saved.toLocaleString() + " local time")).toBeTruthy();
  expect(view.getByText("Edit reminder")).toBeTruthy();
  expect(mockRequest.mock.calls.map(([, options]) => options.method)).toEqual(["GET", "GET"]);
});

describe("Website inbox link during task loading", () => {
  const id = "647000000000000000000090";
  const address = "https://synthetic.invalid/home/personal/tasks";
  const keys = ["URL", "location", "history", "requestAnimationFrame", "cancelAnimationFrame"] as const;
  let original: Map<string, PropertyDescriptor | undefined>;
  let href: string;
  let frame: FrameRequestCallback | undefined;
  const state = { id: "router-entry" };
  const replaceState = jest.fn();
  const cancel = jest.fn();

  beforeEach(() => {
    original = new Map(keys.map(key => [key, Object.getOwnPropertyDescriptor(window, key)]));
    href = address;
    frame = undefined;
    replaceState.mockImplementation((_state, _title, next) => { href = next; });
    cancel.mockImplementation(() => { frame = undefined; });
    Object.defineProperties(window, {
      URL: { configurable: true, value: require("url").URL },
      location: { configurable: true, value: { get href() { return href; } } },
      history: { configurable: true, value: { state, replaceState } },
      requestAnimationFrame: {
        configurable: true,
        value: (fn: FrameRequestCallback) => { frame = fn; return 42; }
      },
      cancelAnimationFrame: { configurable: true, value: cancel }
    });
    expect(Platform.OS).toBe("web");
    expect(new URL(address).pathname).toBe("/home/personal/tasks");
    mockTask = id;
    mockRequest.mockReturnValueOnce(new Promise(() => {}));
  });

  afterEach(() => {
    for (const [key, descriptor] of original) {
      if (descriptor) Object.defineProperty(window, key, descriptor);
      else Reflect.deleteProperty(window, key);
    }
    jest.restoreAllMocks();
  });

  it("preserves the query and fragment without waiting for the list", () => {
    href += "?from=inbox#task";
    const view = render(<TaskCenter />);
    expect(frame).toBeDefined();
    expect(view.getByText("Opening the linked task…")).toBeTruthy();
    expect(replaceState).toHaveBeenCalledWith(state, "", address + "?from=inbox&taskId=" + id + "#task");
    expect(href).toBe(address + "?from=inbox&taskId=" + id + "#task");
    expect(replaceState.mock.calls[0][0]).toBe(state);
    frame?.(0);
    expect(replaceState).toHaveBeenCalledTimes(1);
    expect(mockRequest).toHaveBeenCalledTimes(1);
    view.unmount();
  });

  it("repairs a late router path before the list settles and cleans up on unmount", () => {
    href = "https://synthetic.invalid/home/notifications";
    const view = render(<TaskCenter />);
    expect(replaceState).not.toHaveBeenCalled();
    expect(frame).toBeDefined();
    href = address;
    frame?.(0);
    expect(href).toBe(address + "?taskId=" + id);
    view.unmount();
    expect(cancel).toHaveBeenCalledWith(42);
  });

  it("never replaces another task or writes to a different page", () => {
    href = address + "?taskId=647000000000000000000091";
    const view = render(<TaskCenter />);
    expect(frame).toBeDefined();
    href = "https://synthetic.invalid/home/notifications";
    frame?.(0);
    expect(replaceState).not.toHaveBeenCalled();
    view.unmount();
  });
});
