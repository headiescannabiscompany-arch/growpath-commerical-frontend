import React from "react";
import * as browserStore from "@/features/personal/logs/journalBrowserStore";
import { AppState, Platform, StyleSheet } from "react-native";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";

import NewLogScreen, { createNewLogStyles } from "@/app/home/personal/(tabs)/logs/new";
import CalendarDateField from "@/components/forms/CalendarDateField";
import { localCalendarDate } from "@/features/grows/routeUtils";
import {
  createToolPlantContextPickerStyles,
  ToolPlantContextPicker
} from "@/features/personal/tools/ToolPlantContextPicker";
import { getThemePalette } from "@/theme/appTheme";
import * as photoStorage from "@/features/personal/logs/journalPhotoDraft";
import * as nativePhotoStorage from "@/features/personal/logs/journalNativePhotoDraft";

const mockReplace = jest.fn();
const mockPush = jest.fn();
const mockCheckSave = jest.fn();
const mockCreatePersonalLog = jest.fn();
const mockCreateCommercialLog = jest.fn();
const mockApiRequest = jest.fn();
const mockSuggestLogInsights = jest.fn();
const mockListToolRuns = jest.fn();
const mockListPersonalPlants = jest.fn();
const mockPersistImageUris = jest.fn();
const mockRequestMediaLibraryPermissionsAsync = jest.fn();
const mockLaunchImageLibraryAsync = jest.fn();
const mockEntitlementsCan = jest.fn();
let mockSearchParams: Record<string, string> = {};
let mockJournalAccount: string | undefined;
let mockJournalBearer: string | null;
let mockVerifiedJournalSession = false;
let mockVerificationFailed = false;
const mockDeviceStorage = new Map<string, string>();
const mockDeviceRead = jest.fn();
const mockDeviceWrite = jest.fn();
const mockDeviceRemove = jest.fn();

type TestScreen = ReturnType<typeof render>;

async function pressCreateLog(screen: TestScreen) {
  await waitFor(() => expect(screen.getByLabelText("Create log")).toBeEnabled());
  fireEvent.press(screen.getByLabelText("Create log"));
}

function webPhotoFixture() {
  const platform = Object.getOwnPropertyDescriptor(Platform, "OS")!;
  Object.defineProperty(Platform, "OS", { ...platform, value: "web" });
  const events = ["addEventListener", "removeEventListener"].map((key) => ({
    key,
    descriptor: Object.getOwnPropertyDescriptor(window, key)
  }));
  for (const { key } of events)
    Object.defineProperty(window, key, { configurable: true, value: jest.fn() });
  return () => {
    for (const { key, descriptor } of events) {
      if (descriptor) Object.defineProperty(window, key, descriptor);
      else Reflect.deleteProperty(window, key);
    }
    Object.defineProperty(Platform, "OS", platform);
  };
}

function deferred<T = any>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: Error) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

function fillDraft(screen: TestScreen, title = "Draft canopy check") {
  fireEvent.changeText(screen.getByLabelText("Log title"), title);
  fireEvent.changeText(screen.getByLabelText("Log notes"), "Keep these draft notes.");
  act(() => screen.UNSAFE_getByType(CalendarDateField).props.onChange("2026-01-12"));
  fireEvent.press(screen.getByLabelText("Log type feed"));
}

async function attachPhoto(screen: TestScreen) {
  fireEvent.press(screen.getByLabelText("Attach log photos"));
  await waitFor(() =>
    expect(screen.getByLabelText("Remove attached photo 1")).toBeTruthy()
  );
}

function expectEmptyDraft(screen: TestScreen) {
  expect(screen.getByLabelText("Log title").props.value).toBe("");
  expect(screen.getByLabelText("Log notes").props.value).toBe("");
  expect(screen.getByLabelText("Photo URL").props.value).toBe("");
  expect(screen.UNSAFE_getByType(CalendarDateField).props.value).toBe(
    localCalendarDate()
  );
  expect(screen.queryByLabelText("Remove attached photo 1")).toBeNull();
  expect(screen.queryByText(/Suggestions \|/)).toBeNull();
}

function expectRetainedDraft(screen: TestScreen) {
  expect(screen.getByLabelText("Log title").props.value).toBe("Draft canopy check");
  expect(screen.getByLabelText("Log notes").props.value).toBe("Keep these draft notes.");
  expect(screen.UNSAFE_getByType(CalendarDateField).props.value).toBe("2026-01-12");
  expect(screen.getByLabelText("Remove attached photo 1")).toBeTruthy();
}

function pressCallback(screen: TestScreen, label: string): () => unknown {
  let node: any = screen.getByLabelText(label);
  while (node && typeof node.props.onPress !== "function") node = node.parent;
  if (!node) throw new Error(`No press callback for ${label}`);
  return node.props.onPress;
}

jest.mock("expo-router", () => ({
  useLocalSearchParams: () => mockSearchParams,
  useRouter: () => ({
    replace: mockReplace,
    push: mockPush,
    back: jest.fn()
  }),
  Link: ({ children }: any) => children
}));

jest.mock("@/auth/AuthContext", () => ({
  ...jest.requireActual("@/auth/AuthContext"),
  useOptionalAuth: () =>
    mockJournalAccount
      ? {
          user: { id: mockJournalAccount },
          token: mockJournalBearer,
          isAuthed: Boolean(mockJournalBearer),
          meStatus: mockVerifiedJournalSession ? "ready" : mockVerificationFailed ? "error" : "loading"
        }
      : null
}));

jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: {
    getItem: (...args: any[]) => mockDeviceRead(...args),
    setItem: (...args: any[]) => mockDeviceWrite(...args),
    removeItem: (...args: any[]) => mockDeviceRemove(...args)
  }
}));

jest.mock("expo-image-picker", () => ({
  MediaTypeOptions: { Images: "Images" },
  requestMediaLibraryPermissionsAsync: (...args: any[]) =>
    mockRequestMediaLibraryPermissionsAsync(...args),
  launchImageLibraryAsync: (...args: any[]) => mockLaunchImageLibraryAsync(...args)
}));

jest.mock("@/entitlements", () => ({
  CAPABILITY_KEYS: {
    DIAGNOSE_AI: "DIAGNOSE_AI",
    LOGS_PERSONAL_WRITE: "LOGS_PERSONAL_WRITE"
  },
  useEntitlements: () => ({ can: mockEntitlementsCan })
}));

jest.mock("@/theme/appTheme", () => {
  const actual = jest.requireActual("@/theme/appTheme");
  return {
    ...actual,
    useAppTheme: () => ({
      palette: actual.getThemePalette("night", "dark")
    })
  };
});

jest.mock("@/api/logs", () => ({
  checkJournalSave: (...args: any[]) => mockCheckSave(...args),
  createPersonalLog: (...args: any[]) => mockCreatePersonalLog(...args)
}));

jest.mock("@/api/apiRequest", () => ({
  API_URL: "https://synthetic-journal.invalid",
  apiRequest: (...args: any[]) => mockApiRequest(...args)
}));

jest.mock("@/api/toolRuns", () => ({
  listToolRuns: (...args: any[]) => mockListToolRuns(...args)
}));

jest.mock("@/api/plants", () => ({
  listPersonalPlants: (...args: any[]) => mockListPersonalPlants(...args)
}));

jest.mock("@/utils/photoUploads", () => ({
  persistImageUris: (...args: any[]) => mockPersistImageUris(...args),
  isPersistedImageUri: (uri: string) =>
    /^https?:\/\//.test(uri) || uri.startsWith("/uploads/"),
  resolveImageUri: (uri: string) =>
    uri.startsWith("/uploads/") ? `https://api.example.test${uri}` : uri
}));

jest.mock("@/api/logInsights", () => ({
  suggestLogInsights: (...args: any[]) => mockSuggestLogInsights(...args)
}));

jest.mock("@/components/ScreenBoundary", () => {
  const React = require("react");
  const { Text, View } = require("react-native");
  return {
    ScreenBoundary: ({ children, showBack, backFallbackHref }: any) =>
      React.createElement(
        View,
        null,
        showBack
          ? React.createElement(Text, null, `Shared Back ${backFallbackHref}`)
          : null,
        children
      )
  };
});

describe("NewLogScreen plant/photo context", () => {
  beforeEach(() => {
    jest.resetAllMocks();
    jest.spyOn(AppState, "addEventListener").mockReturnValue({ remove: jest.fn() });
    mockJournalAccount = "private-account-a";
    mockJournalBearer = "synthetic-owner-token";
    mockVerifiedJournalSession = true;
    mockVerificationFailed = false;
    mockDeviceStorage.clear();
    mockDeviceRead.mockImplementation(
      async (key: string) => mockDeviceStorage.get(key) ?? null
    );
    mockDeviceWrite.mockImplementation(async (key: string, value: string) => {
      mockDeviceStorage.set(key, value);
    });
    mockDeviceRemove.mockImplementation(async (key: string) => {
      mockDeviceStorage.delete(key);
    });
    mockSearchParams = {
      growId: "grow-1",
      plantId: "plant-olive-1",
      toolRunId: "toolrun-vpd-1"
    };
    mockEntitlementsCan.mockReturnValue(true);
    mockListPersonalPlants.mockResolvedValue([
      {
        id: "plant-olive-1",
        growId: "grow-1",
        name: "Olive patio tree",
        cropCommonName: "Olive",
        scientificName: "Olea europaea",
        cultivar: "Arbequina",
        cropProfileId: "crop-olive-1",
        growthProfile: {
          phenoLabel: "compact-container",
          sizeMetrics: { canopyWidthCm: 140 }
        }
      }
    ]);
    mockListToolRuns.mockResolvedValue([
      {
        id: "toolrun-vpd-1",
        _id: "toolrun-vpd-1",
        growId: "grow-1",
        plantId: "plant-olive-1",
        toolType: "vpd",
        selectedPlantContext: {
          id: "plant-olive-1",
          name: "Olive patio tree"
        }
      }
    ]);
    mockRequestMediaLibraryPermissionsAsync.mockResolvedValue({ granted: true });
    mockLaunchImageLibraryAsync.mockResolvedValue({
      canceled: false,
      assets: [
        {
          uri: "file:///tmp/olive-leaf.jpg",
          width: 1200,
          height: 900,
          mimeType: "image/jpeg",
          fileSize: 345678
        }
      ]
    });
    mockPersistImageUris.mockImplementation(async (uris: string[]) =>
      uris.map((uri) =>
        uri === "file:///tmp/olive-leaf.jpg"
          ? "https://cdn.example.com/olive-leaf.jpg"
          : uri
      )
    );
    mockCreatePersonalLog.mockResolvedValue({ id: "log-1" });
    mockCreateCommercialLog.mockResolvedValue({ id: "log-1" });
    mockApiRequest.mockImplementation(async (path, options) => {
      if (path === "/api/commercial/grows/grow-1/plants") {
        return { plants: await mockListPersonalPlants() };
      }
      if (path === "/api/commercial/grows/grow-1/logs" && options?.method === "POST") {
        return { log: await mockCreateCommercialLog(options.body) };
      }
      throw new Error(`Unexpected test request: ${path}`);
    });
    mockSuggestLogInsights.mockResolvedValue({
      tags: ["reviewed-tag", "rejected-tag"],
      summary: "Reviewed draft summary",
      provider: "test-provider"
    });
  });

  it.each([
    ["Planting", "other"], ["Move", "other"], ["Batch stage change", "other"],
    ["Plant stage change", "other"], ["Trim", "training"], ["Harvest", "harvest"], ["Waste", "other"]
  ])("records a personal activity %s only after explicit save", async (name, type) => {
    mockSearchParams = { growId: "grow-1", plantId: "plant-olive-1", from: "plant-card" };
    const form = render(<NewLogScreen />);
    fireEvent.changeText(form.getByLabelText("Log notes"), "My earlier notes");
    fireEvent.press(form.getByLabelText(`Record ${name}`));
    expect(form.getByLabelText("Log title").props.value).toBe(name);
    expect(form.getByLabelText("Log notes").props.value).toBe("My earlier notes");
    expect(mockCreatePersonalLog).not.toHaveBeenCalled();
    expect(mockSuggestLogInsights).not.toHaveBeenCalled();
    await pressCreateLog(form);
    await waitFor(() => expect(mockCreatePersonalLog).toHaveBeenCalledTimes(1));
    expect(mockCreatePersonalLog.mock.calls[0][0]).toMatchObject({
      growId: "grow-1", plantId: "plant-olive-1", title: name, type, notes: "My earlier notes"
    });
    expect(mockCreateCommercialLog).not.toHaveBeenCalled();
  });

  it("keeps a custom title and supports activities on a grow without a plant", async () => {
    mockSearchParams = { growId: "grow-1" };
    const form = render(<NewLogScreen />);
    fireEvent.changeText(form.getByLabelText("Log title"), "Keep this");
    fireEvent.press(form.getByText("Record a grow activity"));
    expect(form.getByLabelText("Record Move")).toBeDisabled();
    expect(form.getByLabelText("Log title").props.value).toBe("Keep this");
    fireEvent.changeText(form.getByLabelText("Log title"), "");
    fireEvent.press(form.getByLabelText("Record Move"));
    await pressCreateLog(form);
    await waitFor(() => expect(mockCreatePersonalLog).toHaveBeenCalledTimes(1));
    expect(mockCreatePersonalLog.mock.calls[0][0]).toMatchObject({ growId: "grow-1", title: "Move" });
    expect(mockCreatePersonalLog.mock.calls[0][0].plantId).toBeFalsy();
  });

  it("blocks an activity linked to a missing plant", async () => {
    mockSearchParams = { growId: "grow-1", plantId: "missing", from: "plant-card" };
    const form = render(<NewLogScreen />);
    fireEvent.press(form.getByLabelText("Record Harvest"));
    await waitFor(() => expect(mockListPersonalPlants).toHaveBeenCalled());
    expect(form.getByText(/Select a plant from this grow before saving/)).toBeTruthy();
    expect(form.getByLabelText("Create log")).toBeDisabled();
    expect(mockCreatePersonalLog).not.toHaveBeenCalled();
  });

  describe("Personal Journal queue during account verification", () => {
    let resetWeb: () => void;
    beforeAll(() => {
      resetWeb = webPhotoFixture();
    });

    beforeEach(() => {
      jest.spyOn(browserStore, "readBrowserJournalRecord")
        .mockImplementation((key) => mockDeviceRead(key));
      jest.spyOn(browserStore, "updateBrowserJournalRecord").mockImplementation(
        async (key, update) => {
          const { next, result } = update(mockDeviceStorage.get(key) ?? null);
          if (next == null) mockDeviceStorage.delete(key);
          else mockDeviceStorage.set(key, next);
          return result;
        }
      );
    });

    afterAll(() => {
      jest.restoreAllMocks();
      resetWeb();
    });

    function seedQueue(overrides: Record<string, unknown> = {}) {
      mockSearchParams = { growId: "grow-1" };
      const scope = "personal-journal-text-queue-v2:" +
        JSON.stringify(["https://synthetic-journal.invalid", mockJournalAccount, "grow-1"]);
      const row = {
        title: "Queued before closing",
        date: "2026-12-29",
        notes: "Private queued text",
        logType: "watering",
        saveKey: "55555555-5555-4555-8555-555555555555",
        attempted: false,
        status: "pending",
        ...overrides
      };
      const raw = JSON.stringify([row]);
      mockDeviceStorage.set(scope, raw);
      return { scope, raw, row };
    }

    it.each(["loading", "error"])(
      "waits for a verified login before sending previously queued text when verification is %s",
      async (status) => {
        const { scope, raw, row } = seedQueue();
        mockVerifiedJournalSession = false;
        mockVerificationFailed = status === "error";
        const id = "6".repeat(24);
        mockCreatePersonalLog.mockResolvedValue({ id });
        const screen = render(<NewLogScreen />);
        await act(async () => {});
        expect(mockCreatePersonalLog).not.toHaveBeenCalled();
        expect(mockCheckSave).not.toHaveBeenCalled();
        expect(mockDeviceRead).not.toHaveBeenCalledWith(scope);
        expect(screen.queryByText(/Queued before closing/)).toBeNull();
        expect(screen.queryByText("Queue text entry")).toBeNull();
        expect(mockDeviceStorage.get(scope)).toBe(raw);

        mockVerifiedJournalSession = true;
        mockVerificationFailed = false;
        screen.rerender(<NewLogScreen />);
        await screen.findByText(/Queued before closing.*Synced/);
        expect(mockCreatePersonalLog).toHaveBeenCalledTimes(1);
        expect(mockCreatePersonalLog).toHaveBeenCalledWith(
          expect.objectContaining({ growId: "grow-1", clientSaveKey: row.saveKey, notes: row.notes }),
          expect.objectContaining({ bearer: mockJournalBearer })
        );
        expect(JSON.parse(mockDeviceStorage.get(scope)!)[0]).toMatchObject({
          saveKey: row.saveKey, logId: id, status: "synced", notes: ""
        });
      }
    );

    it("hides a refused note until revalidation without retrying on sign-in", async () => {
      const { scope, raw } = seedQueue({ attempted: true, status: "failed", failure: "refused" });
      const screen = render(<NewLogScreen />);
      await screen.findByText(/Private queued text/);
      mockVerifiedJournalSession = false;
      screen.rerender(<NewLogScreen />);
      expect(screen.queryByText(/Private queued text/)).toBeNull();
      expect(screen.queryByText("Retry queued entries")).toBeNull();
      mockVerifiedJournalSession = true;
      screen.rerender(<NewLogScreen />);
      await screen.findByText(/Private queued text/);
      expect(screen.queryByText("Retry queued entries")).toBeNull();
      expect(mockCheckSave).not.toHaveBeenCalled();
      expect(mockCreatePersonalLog).not.toHaveBeenCalled();
      expect(mockDeviceStorage.get(scope)).toBe(raw);
    });

    it("stops an unfinished receipt check when account verification lapses", async () => {
      const { scope, raw } = seedQueue({ attempted: true, status: "failed", failure: "retry" });
      const reply = deferred();
      mockCheckSave.mockReturnValueOnce(reply.promise);
      const screen = render(<NewLogScreen />);
      await waitFor(() => expect(mockCheckSave).toHaveBeenCalledTimes(1));
      const signal = mockCheckSave.mock.calls[0][2].signal;
      expect(signal.aborted).toBe(false);
      mockVerifiedJournalSession = false;
      screen.rerender(<NewLogScreen />);
      await act(async () => {
        reply.resolve({ status: "unconfirmed" });
        await reply.promise;
      });
      expect(signal.aborted).toBe(true);
      expect(mockCreatePersonalLog).not.toHaveBeenCalled();
      expect(mockDeviceStorage.get(scope)).toBe(raw);
    });
  });

  describe("Personal plant continuity", () => {
    const olive = { growId: "grow-1", plantId: "plant-olive-1", from: "plant-card" };
    const mint = { ...olive, plantId: "plant-mint-2" };
    beforeEach(() => {
      mockListPersonalPlants.mockResolvedValue([
        { id: olive.plantId, growId: olive.growId, name: "Olive" },
        { id: mint.plantId, growId: mint.growId, name: "Mint" }
      ]);
      mockListToolRuns.mockResolvedValue([]);
      mockSearchParams = olive;
    });

    async function oliveEntry() {
      const form = render(<NewLogScreen />);
      await form.findByLabelText("Run tool for Olive");
      fireEvent.press(form.getByLabelText("Record Trim"));
      fireEvent.changeText(form.getByLabelText("Log notes"), "Only the olive");
      return form;
    }

    async function storeOlive() {
      const form = await oliveEntry();
      await waitFor(() => expect(form.getByText("Save text draft on this device")).toBeEnabled());
      fireEvent.press(form.getByText("Save text draft on this device"));
      await form.findByText("Text draft saved on this device.");
      form.unmount();
    }

    const actionLink = "Manage selected plant lifecycle";

    function retainWholeGrowConflict() {
      const key = "personal-journal-text-queue-v2:" +
        JSON.stringify(["https://synthetic-journal.invalid", mockJournalAccount, olive.growId]);
      const stored = JSON.stringify([{
        title: "Earlier check", notes: "Unmatched whole grow text", date: "2026-03-06",
        logType: "feed", saveKey: "00000000-0000-4000-8000-000000000012",
        attempted: true, logId: "a".repeat(24), status: "failed", failure: "refused"
      }]);
      mockDeviceStorage.set(key, stored);
      return () => {
        expect(mockDeviceStorage.get(key)).toBe(stored);
        expect(mockCreatePersonalLog).not.toHaveBeenCalled();
        expect(mockCheckSave).not.toHaveBeenCalled();
      };
    }

    function captureAction(screen: TestScreen): () => void {
      let node: any = screen.getByText(actionLink);
      while (node && typeof node.props.onPress !== "function") node = node.parent;
      if (!node) throw new Error("Missing plant action");
      return node.props.onPress;
    }

    it("preserves a whole-grow queue conflict when opening a verified plant and returning", async () => {
      const unchanged = retainWholeGrowConflict();
      const form = render(<NewLogScreen />);
      await form.findByText(/Unmatched whole grow text/);
      expect(form.getByLabelText("Log notes").props.value).toBe("");
      fireEvent.press(await form.findByText(actionLink));
      expect(mockPush).toHaveBeenCalledTimes(1);
      expect(mockPush).toHaveBeenCalledWith("/home/personal/grows/grow-1/plants?plantId=plant-olive-1");
      form.unmount();
      mockSearchParams = mint;
      const other = render(<NewLogScreen />);
      await other.findByLabelText("Run tool for Mint");
      expect((await other.findByText(/Unmatched whole grow text/)).props.selectable).toBe(true);
      unchanged();
    });

    it("keeps the queued conflict separate from a plant draft through reopen", async () => {
      await storeOlive();
      const unchanged = retainWholeGrowConflict();
      const form = render(<NewLogScreen />);
      await form.findByText(/Unmatched whole grow text/);
      fireEvent.press(await form.findByText("Reopen text draft"));
      expect(form.getByLabelText("Log notes").props.value).toBe("Only the olive");
      expect(form.queryByText(actionLink)).toBeNull();
      expect(form.getByText(/Unmatched whole grow text/).props.selectable).toBe(true);
      expect(mockPush).not.toHaveBeenCalled();
      unchanged();
    });

    it("ignores a retained plant action after typing beside a queued conflict", async () => {
      const unchanged = retainWholeGrowConflict();
      const form = render(<NewLogScreen />);
      await form.findByText(/Unmatched whole grow text/);
      await form.findByText(actionLink);
      const press = captureAction(form);
      fireEvent.changeText(form.getByLabelText("Log notes"), "Unsaved plant note");
      expect(form.queryByText(actionLink)).toBeNull();
      act(() => { press(); });
      expect(form.getByLabelText("Log notes").props.value).toBe("Unsaved plant note");
      unchanged();
      expect(mockPush).not.toHaveBeenCalled();
    });

    it("ignores a retained plant action after switching the selected plant", async () => {
      const form = render(<NewLogScreen />);
      await form.findByText(actionLink);
      const press = captureAction(form);
      mockSearchParams = mint;
      form.rerender(<NewLogScreen />);
      await form.findByLabelText("Run tool for Mint");
      act(() => { press(); });
      expect(mockPush).not.toHaveBeenCalled();
      fireEvent.press(await form.findByText(actionLink));
      expect(mockPush).toHaveBeenCalledTimes(1);
      expect(mockPush).toHaveBeenCalledWith("/home/personal/grows/grow-1/plants?plantId=plant-mint-2");
    });

    it("expires the prior plant action when the verified Journal session changes", async () => {
      const form = render(<NewLogScreen />);
      await form.findByText(actionLink);
      const previous = captureAction(form);
      mockJournalBearer = "replacement-owner-token";
      form.rerender(<NewLogScreen />);
      await form.findByText(actionLink);
      act(() => { previous(); });
      expect(mockPush).not.toHaveBeenCalled();
      const current = captureAction(form);
      form.unmount();
      act(() => { current(); });
      expect(mockPush).not.toHaveBeenCalled();
    });

    it("requires a verified account before showing the plant action link", async () => {
      mockVerifiedJournalSession = false;
      const form = await render(<NewLogScreen />);
      await form.findByLabelText("Run tool for Olive");
      expect(form.queryByText(actionLink)).toBeNull();
      expect(mockPush).not.toHaveBeenCalled();
    });

    it("keeps the plant action link closed while reading a saved draft", async () => {
      let release!: () => void;
      const pending = new Promise<null>((resolve) => {
        release = () => resolve(null);
      });
      mockDeviceRead.mockImplementation(async (key: string) =>
        key.startsWith("personal-journal-device-v2:") ? pending : null
      );
      const form = await render(<NewLogScreen />);
      await form.findByLabelText("Run tool for Olive");
      expect(mockDeviceRead).toHaveBeenCalledWith(expect.stringMatching(/^personal-journal-device-v2:/));
      const early = Boolean(form.queryByText(actionLink));
      await act(async () => release());
      await form.findByText(actionLink);
      expect(early).toBe(false);
    });

    it("keeps a stored draft available before plant actions", async () => {
      await storeOlive();
      const form = await render(<NewLogScreen />);
      await form.findByLabelText("Run tool for Olive");
      await form.findByText("Reopen text draft");
      expect(form.queryByText(actionLink)).toBeNull();
      await fireEvent.press(form.getByText("Reopen text draft"));
      expect(form.getByLabelText("Log notes").props.value).toBe("Only the olive");
      expect(mockPush).not.toHaveBeenCalled();
      expect(mockCreatePersonalLog).not.toHaveBeenCalled();
    });

    it("keeps plant actions closed when draft storage fails", async () => {
      mockDeviceRead.mockImplementation(async (key: string) => {
        if (key.startsWith("personal-journal-device-v2:")) throw new Error("unavailable");
        return null;
      });
      const form = await render(<NewLogScreen />);
      await form.findByLabelText("Run tool for Olive");
      await form.findByText(/read the text draft on this device/);
      expect(form.queryByText(actionLink)).toBeNull();
      expect(mockPush).not.toHaveBeenCalled();
    });

    it("opens only the verified selected plant from an empty Journal", async () => {
      const form = await render(<NewLogScreen />);
      await form.findByLabelText("Run tool for Olive");
      await fireEvent.press(await form.findByText(actionLink));
      expect(mockPush).toHaveBeenCalledTimes(1);
      expect(mockPush).toHaveBeenCalledWith("/home/personal/grows/grow-1/plants?plantId=plant-olive-1");
      expect(mockCreatePersonalLog).not.toHaveBeenCalled();
    });

    async function expectOlive(form: TestScreen) {
      expect(mockCreatePersonalLog).not.toHaveBeenCalled();
      await pressCreateLog(form);
      await waitFor(() => expect(mockCreatePersonalLog).toHaveBeenCalledTimes(1));
      expect(mockCreatePersonalLog.mock.calls[0][0]).toMatchObject({
        growId: olive.growId, plantId: olive.plantId, notes: "Only the olive",
        title: "Trim", type: "training"
      });
    }

    it("keeps a reopened activity on its original plant", async () => {
      await storeOlive();
      mockSearchParams = mint;
      const reopened = render(<NewLogScreen />);
      await reopened.findByLabelText("Run tool for Mint");
      fireEvent.press(await reopened.findByText("Reopen text draft"));
      await expectOlive(reopened);
    });

    it("keeps an edited activity on its plant when the route changes", async () => {
      const form = await oliveEntry();
      mockSearchParams = mint;
      form.rerender(<NewLogScreen />);
      await act(async () => {});
      await expectOlive(form);
    });
    it("blocks a missing draft plant and allows an explicit replacement", async () => {
      await storeOlive();
      mockSearchParams = { growId: olive.growId };
      mockListPersonalPlants.mockResolvedValue([{ id: mint.plantId, growId: mint.growId, name: "Mint" }]);
      const form = render(<NewLogScreen />);
      await form.findByLabelText("Run tool for Mint");
      fireEvent.press(await form.findByText("Reopen text draft"));
      expect(form.getByLabelText("Create log")).toBeDisabled();
      expect(form.getByText(/Select a plant from this grow/)).toBeTruthy();
      expect(mockCreatePersonalLog).not.toHaveBeenCalled();
      fireEvent.press(form.getByLabelText("Run tool for Mint"));
      await pressCreateLog(form);
      await waitFor(() => expect(mockCreatePersonalLog).toHaveBeenCalledTimes(1));
      expect(mockCreatePersonalLog.mock.calls[0][0].plantId).toBe(mint.plantId);
    });

    it("lets a blank form follow the next plant link", async () => {
      const form = render(<NewLogScreen />);
      await form.findByLabelText("Run tool for Olive");
      mockSearchParams = mint;
      form.rerender(<NewLogScreen />);
      fireEvent.press(form.getByLabelText("Record Move"));
      await pressCreateLog(form);
      await waitFor(() => expect(mockCreatePersonalLog).toHaveBeenCalledTimes(1));
      expect(mockCreatePersonalLog.mock.calls[0][0].plantId).toBe(mint.plantId);
    });

    it("reopens a whole grow draft without attaching the current plant", async () => {
      mockSearchParams = { growId: olive.growId };
      const form = render(<NewLogScreen />);
      await form.findByLabelText("Run tool for Olive");
      fireEvent.changeText(form.getByLabelText("Log title"), "Both plants");
      fireEvent.press(form.getByText("Save text draft on this device"));
      await form.findByText("Text draft saved on this device.");
      form.unmount();
      mockSearchParams = mint;
      const next = render(<NewLogScreen />);
      await next.findByLabelText("Run tool for Mint");
      fireEvent.press(await next.findByText("Reopen text draft"));
      await pressCreateLog(next);
      await waitFor(() => expect(mockCreatePersonalLog).toHaveBeenCalledTimes(1));
      expect(mockCreatePersonalLog.mock.calls[0][0].plantId).toBeUndefined();
    });

    it("keeps photos and text separate when the draft has a different plant", async () => {
      await storeOlive();
      mockSearchParams = mint;
      const form = render(<NewLogScreen />);
      await form.findByLabelText("Run tool for Mint");
      await attachPhoto(form);
      fireEvent.press(await form.findByText("Reopen text draft"));
      expect(form.getByText(/This draft has a different plant selection/)).toBeTruthy();
      expect(form.getByLabelText("Log title").props.value).toBe("");
      expect(form.getByLabelText("Remove attached photo 1")).toBeTruthy();
      expect(mockCreatePersonalLog).not.toHaveBeenCalled();
    });

    it("lets older text reopen without inheriting a plant link", async () => {
      await storeOlive();
      const key = [...mockDeviceStorage.keys()].find(id => id.startsWith("personal-journal-device-v2:"))!;
      const old = JSON.parse(mockDeviceStorage.get(key)!);
      delete old.plantId;
      mockDeviceStorage.set(key, JSON.stringify(old));
      mockSearchParams = mint;
      const form = render(<NewLogScreen />);
      await form.findByLabelText("Run tool for Mint");
      fireEvent.press(await form.findByText("Reopen text draft"));
      expect(form.getByLabelText("Log notes").props.value).toBe("Only the olive");
      expect(form.getByText(/older text draft has no saved plant/)).toBeTruthy();
      expect(form.getByLabelText("Create log")).toBeDisabled();
      expect(mockCreatePersonalLog).not.toHaveBeenCalled();
    });
  });

  describe("Discard text draft", () => {
    async function withDraft() {
      const form = render(<NewLogScreen />);
      fillDraft(form);
      await waitFor(() => expect(form.getByText("Save text draft on this device")).toBeEnabled());
      fireEvent.press(form.getByText("Save text draft on this device"));
      await form.findByText("Text draft saved on this device.");
      const key = [...mockDeviceStorage.keys()].find((id) =>
        id.startsWith("personal-journal-device-v2:")
      )!;
      const raw = mockDeviceStorage.get(key)!;
      expect(JSON.parse(raw).title).toBe("Draft canopy check");
      return { form, key, raw };
    }

    it("cancels without changing saved text or current edits", async () => {
      const { form, key, raw } = await withDraft();
      fireEvent.changeText(form.getByLabelText("Log title"), "Unsaved edit");
      fireEvent.press(form.getByText("Discard text draft"));
      expect(form.getByText("Discard this text draft?")).toBeTruthy();
      expect(form.getByText(/Draft canopy check · 2026-01-12/)).toBeTruthy();
      fireEvent.press(form.getByText("Cancel"));
      expect(form.queryByText("Confirm discard")).toBeNull();
      expect(form.getByLabelText("Log title").props.value).toBe("Unsaved edit");
      expect(mockDeviceStorage.get(key)).toBe(raw);
      expect(mockDeviceRemove).not.toHaveBeenCalled();
      expect(mockCreatePersonalLog).not.toHaveBeenCalled();
    });

    it("removes only the confirmed revision and leaves photos, the editor and other scopes intact", async () => {
      const { form, key, raw } = await withDraft();
      const other = key.replace("grow-1", "grow-2");
      expect(other).not.toBe(key);
      mockDeviceStorage.set(other, raw);
      await attachPhoto(form);
      fireEvent.changeText(form.getByLabelText("Log notes"), "Keep my newer form text");
      fireEvent.press(form.getByText("Discard text draft"));
      fireEvent.press(form.getByText("Confirm discard"));
      await form.findByText("Text draft discarded from this device.");
      expect(mockDeviceRemove).toHaveBeenCalledTimes(1);
      expect(mockDeviceRemove).toHaveBeenCalledWith(key);
      expect(mockDeviceStorage.has(key)).toBe(false);
      expect(mockDeviceStorage.get(other)).toBe(raw);
      expect(form.queryByText("Reopen text draft")).toBeNull();
      expect(form.getByLabelText("Log notes").props.value).toBe("Keep my newer form text");
      expect(form.getByLabelText("Remove attached photo 1")).toBeTruthy();
      expect(mockPersistImageUris).not.toHaveBeenCalled();
      expect(mockCreatePersonalLog).not.toHaveBeenCalled();
      fireEvent.press(form.getByText("Save text draft on this device"));
      await form.findByText("Text draft saved on this device.");
      expect(JSON.parse(mockDeviceStorage.get(key)!).saveKey).not.toBe(JSON.parse(raw).saveKey);
    });

    it.each(["revision", "attempt"] as const)("protects a concurrent %s change", async (change) => {
      const { form, key, raw } = await withDraft();
      fireEvent.press(form.getByText("Discard text draft"));
      const updated = JSON.parse(raw);
      if (change === "attempt") updated.attempted = true;
      else {
        updated.revision = "f9e438bc-a008-4a2a-8c13-927a59226f02";
        updated.title = "Newer draft from another tab";
      }
      mockDeviceStorage.set(key, JSON.stringify(updated));
      fireEvent.press(form.getByText("Confirm discard"));
      await form.findByText("The saved draft changed. Review it again before discarding.");
      expect(form.queryByText("Confirm discard")).toBeNull();
      expect(mockDeviceRemove).not.toHaveBeenCalled();
      expect(mockDeviceStorage.get(key)).toBe(JSON.stringify(updated));
      fireEvent.press(form.getByText("Reopen text draft"));
      expect(form.getByLabelText("Log title").props.value).toBe(updated.title);
      if (change === "attempt") expect(form.queryByText("Discard text draft")).toBeNull();
    });

    it("preserves the copy on a storage failure and requires fresh confirmation", async () => {
      const { form, key, raw } = await withDraft();
      mockDeviceRemove.mockRejectedValueOnce(new Error("Storage busy"));
      fireEvent.press(form.getByText("Discard text draft"));
      fireEvent.press(form.getByText("Confirm discard"));
      await form.findByText("Couldn’t discard the text draft. Please try again.");
      expect(mockDeviceStorage.get(key)).toBe(raw);
      expect(form.queryByText("Confirm discard")).toBeNull();
      expect(form.getByText("Reopen text draft")).toBeTruthy();
      expect(mockCreatePersonalLog).not.toHaveBeenCalled();
    });

    it("does not expose confirmation to another grow or an unverified session", async () => {
      const { form, key, raw } = await withDraft();
      fireEvent.press(form.getByText("Discard text draft"));
      mockVerifiedJournalSession = false;
      form.rerender(<NewLogScreen />);
      expect(form.queryByText("Confirm discard")).toBeNull();
      expect(form.queryByText("Discard text draft")).toBeNull();
      mockVerifiedJournalSession = true;
      mockSearchParams = { growId: "grow-2" };
      form.rerender(<NewLogScreen />);
      await act(async () => {});
      expect(form.queryByText("Confirm discard")).toBeNull();
      expect(form.queryByText("Discard text draft")).toBeNull();
      expect(mockDeviceStorage.get(key)).toBe(raw);
    });

    it("protects text and receipt until an interrupted save is resolved", async () => {
      const { form, key } = await withDraft();
      mockCreatePersonalLog.mockRejectedValueOnce(new Error("Reply lost"));
      await pressCreateLog(form);
      await form.findByText("Check earlier save");
      expect(form.queryByText("Discard text draft")).toBeNull();
      expect(JSON.parse(mockDeviceStorage.get(key)!).attempted).toBe(true);
      expect([...mockDeviceStorage.keys()].some((id) => id.startsWith("personal-journal-save-v1:"))).toBe(true);
      expect(mockCreatePersonalLog).toHaveBeenCalledTimes(1);
    });
  });

  it("reopens saved Personal text without a connection only for the same account and grow", async () => {
    mockJournalAccount = "private-account-a";
    mockListPersonalPlants.mockRejectedValue(new Error("Offline"));
    mockListToolRuns.mockRejectedValue(new Error("Offline"));
    const screen = render(<NewLogScreen />);
    fillDraft(screen);
    await attachPhoto(screen);
    fireEvent.press(screen.getByText("Save text draft on this device"));
    await screen.findByText("Text draft saved on this device.");
    expect(mockCreatePersonalLog).not.toHaveBeenCalled();
    expect(mockPersistImageUris).not.toHaveBeenCalled();
    expect([...mockDeviceStorage.values()].join("")).not.toContain("olive-leaf");
    screen.unmount();

    mockJournalAccount = "private-account-b";
    const other = render(<NewLogScreen />);
    await act(async () => {});
    expect(other.queryByText("Reopen text draft")).toBeNull();
    expect(other.getByLabelText("Log notes").props.value).toBe("");

    mockJournalAccount = "private-account-a";
    mockSearchParams = { growId: "grow-other" };
    other.rerender(<NewLogScreen />);
    await act(async () => {});
    expect(other.queryByText("Reopen text draft")).toBeNull();

    mockSearchParams = { growId: "grow-1" };
    other.rerender(<NewLogScreen />);
    fireEvent.press(await other.findByText("Reopen text draft"));
    expect(other.getByLabelText("Log title").props.value).toBe("Draft canopy check");
    expect(other.getByLabelText("Log notes").props.value).toBe("Keep these draft notes.");
    expect(other.UNSAFE_getByType(CalendarDateField).props.value).toBe("2026-01-12");
    expect(other.queryByLabelText("Remove attached photo 1")).toBeNull();
    expect(mockCreatePersonalLog).not.toHaveBeenCalled();
  });

  it("reuses a reopened device-draft save key after a lost response and clears it on confirmation", async () => {
    mockJournalAccount = "private-account-a";
    mockCreatePersonalLog.mockRejectedValueOnce(new Error("Lost response"));
    const original = render(<NewLogScreen />);
    fillDraft(original);
    await act(async () => {});
    fireEvent.press(original.getByText("Save text draft on this device"));
    await original.findByText("Text draft saved on this device.");
    await pressCreateLog(original);
    await original.findByText("Check earlier save");
    const first = mockCreatePersonalLog.mock.calls[0][0];
    original.unmount();
    for (const key of mockDeviceStorage.keys()) {
      if (key.startsWith("personal-journal-save-v1:")) mockDeviceStorage.delete(key);
    }

    const reopened = render(<NewLogScreen />);
    fireEvent.press(await reopened.findByText("Reopen text draft"));
    await reopened.findByText("Check earlier save");
    await pressCreateLog(reopened);
    await waitFor(() => expect(mockReplace).toHaveBeenCalledTimes(1));
    expect(mockCreatePersonalLog.mock.calls[1][0]).toEqual(first);
    expect(reopened.queryByText("Reopen text draft")).toBeNull();
    expect(
      [...mockDeviceStorage.keys()].filter((key) =>
        key.startsWith("personal-journal-device-v2:")
      )
    ).toEqual([]);
  });

  it("keeps a replacement local draft when a previous online save finishes later", async () => {
    mockJournalAccount = "private-account-a";
    const earlierSave = deferred();
    mockCreatePersonalLog.mockReturnValueOnce(earlierSave.promise);
    const previous = render(<NewLogScreen />);
    fillDraft(previous, "First draft");
    await act(async () => {});
    fireEvent.press(previous.getByText("Save text draft on this device"));
    await previous.findByText("Text draft saved on this device.");
    await pressCreateLog(previous);
    await waitFor(() => expect(mockCreatePersonalLog).toHaveBeenCalledTimes(1));
    previous.unmount();

    const replacement = render(<NewLogScreen />);
    fillDraft(replacement, "Replacement draft");
    fireEvent.press(
      await replacement.findByText("Replace the text draft on this device")
    );
    await replacement.findByText("Text draft saved on this device.");
    await act(async () => {
      earlierSave.resolve({ id: "log-1" });
    });
    replacement.unmount();

    const later = render(<NewLogScreen />);
    fireEvent.press(await later.findByText("Reopen text draft"));
    expect(later.getByLabelText("Log title").props.value).toBe("Replacement draft");
  });

  it("restores native photos only for a verified owner and remaps attachments before exact discard or confirmed save", async () => {
    const platform = Object.getOwnPropertyDescriptor(Platform, "OS")!;
    Object.defineProperty(Platform, "OS", { ...platform, value: "ios" });
    mockJournalAccount = "private-account-a";
    mockJournalBearer = "synthetic-owner-token";
    mockVerifiedJournalSession = true;
    type Store = Awaited<
      ReturnType<typeof nativePhotoStorage.openNativeJournalPhotoStore>
    >;
    type Draft = NonNullable<Awaited<ReturnType<Store["read"]>>["draft"]>;
    let draft: Draft | null = null;
    const clear = jest.fn(async (revision: string) => {
      const removed = draft?.revision === revision;
      if (removed) draft = null;
      return { removed, cleanupPending: false };
    });
    const read = jest.fn(async () => ({ draft, cleanupPending: false }));
    const write = jest.fn<ReturnType<Store["write"]>, Parameters<Store["write"]>>(
      async (revision, attachments) => {
        draft = {
          revision,
          attachments: attachments.map((photo, index) => ({
            uri: "file:///documents/" + revision + "/photo-" + index + ".jpg",
            width: photo.width ?? null,
            height: photo.height ?? null,
            mimeType: "image/jpeg",
            nativePickerFile: true,
            sizeBytes: 10
          }))
        };
        return { draft, cleanupPending: false };
      }
    );
    const open = jest
      .spyOn(nativePhotoStorage, "openNativeJournalPhotoStore")
      .mockResolvedValue({ read, write, clear });
    try {
      const initial = render(<NewLogScreen />);
      await attachPhoto(initial);
      fireEvent.press(initial.getByText("Save selected photos on this device"));
      await initial.findByText("Photo draft saved on this device.");
      expect(open).toHaveBeenCalledWith({
        accountId: "private-account-a",
        growId: "grow-1",
        environment: "https://synthetic-journal.invalid"
      });
      expect(
        initial.getByLabelText("Attached journal photo 1").props.source.uri
      ).toContain("file:///documents/");
      expect(mockPersistImageUris).not.toHaveBeenCalled();
      initial.unmount();

      mockVerifiedJournalSession = false;
      const inactive = render(<NewLogScreen />);
      await act(async () => {});
      expect(inactive.queryByText("Reopen saved photos")).toBeNull();
      expect(open).toHaveBeenCalledTimes(1);
      inactive.unmount();
      mockVerifiedJournalSession = true;

      const active = render(<NewLogScreen />);
      fireEvent.press(await active.findByText("Reopen saved photos"));
      await active.findByLabelText("Remove attached photo 1");
      expect(read).toHaveBeenCalledWith(true);
      const previousRevision = write.mock.calls[0][0];
      fireEvent.press(active.getByText("Discard saved photos"));
      await active.findByText("Saved photo draft discarded.");
      expect(clear).toHaveBeenCalledWith(previousRevision);
      expect(active.queryByLabelText("Remove attached photo 1")).toBeNull();

      await attachPhoto(active);
      fireEvent.press(active.getByText("Save selected photos on this device"));
      await active.findByText("Photo draft saved on this device.");
      const secondRevision = write.mock.calls[1][0];
      const stableUri = "file:///documents/" + secondRevision + "/photo-0.jpg";
      mockPersistImageUris.mockImplementationOnce(async (uris, options) => {
        expect(uris).toEqual([stableUri]);
        options.onUploaded(stableUri, "/uploads/approved.png", {});
        return ["/uploads/approved.png"];
      });
      fillDraft(active);
      await pressCreateLog(active);
      await waitFor(() => expect(mockReplace).toHaveBeenCalledTimes(1));
      expect(clear).toHaveBeenLastCalledWith(secondRevision);
      expect(mockCreatePersonalLog).toHaveBeenCalledTimes(1);
      active.unmount();
    } finally {
      open.mockRestore();
      Object.defineProperty(Platform, "OS", platform);
    }
  });

  it("reopens explicitly saved web photo bytes for their owner and clears them only on a confirmed journal save", async () => {
    const restoreWeb = webPhotoFixture();
    mockJournalAccount = "private-account-a";
    const saved = new Map<string, photoStorage.JournalPhotoDraft>();
    const capable = jest
      .spyOn(photoStorage, "canStoreJournalPhotoDraft")
      .mockReturnValue(true);
    const read = jest
      .spyOn(photoStorage, "readJournalPhotoDraft")
      .mockImplementation(async (key) => saved.get(key) ?? null);
    const write = jest
      .spyOn(photoStorage, "writeJournalPhotoDraft")
      .mockImplementation(async (key, draft) => {
        saved.set(key, draft);
      });
    const clear = jest
      .spyOn(photoStorage, "clearJournalPhotoDraft")
      .mockImplementation(
        async (key, revision) =>
          saved.get(key)?.revision === revision && saved.delete(key)
      );
    const previews = jest
      .spyOn(photoStorage, "makeJournalPhotoPreviews")
      .mockImplementation((draft) =>
        draft.photos.map(({ bytes }) => ({
          uri: "blob:reopened-attachment",
          localBytes: bytes,
          mimeType: bytes.type,
          sizeBytes: bytes.size,
          width: 2,
          height: 3
        }))
      );
    const bytes = new Blob(["synthetic image"], { type: "image/png" });
    mockLaunchImageLibraryAsync.mockResolvedValue({
      canceled: false,
      assets: [{ uri: "blob:ephemeral-picker", file: bytes, width: 2, height: 3 }]
    });
    try {
      const screen = render(<NewLogScreen />);
      await attachPhoto(screen);
      fireEvent.press(screen.getByText("Save selected photos on this device"));
      await screen.findByText("Photo draft saved on this device.");
      expect([...saved.values()][0].photos[0].bytes).toBe(bytes);
      expect(mockCreatePersonalLog).not.toHaveBeenCalled();
      expect(mockPersistImageUris).not.toHaveBeenCalled();
      screen.unmount();

      mockJournalAccount = "private-account-b";
      const reopened = render(<NewLogScreen />);
      await act(async () => {});
      expect(reopened.queryByText("Reopen saved photos")).toBeNull();
      mockJournalAccount = "private-account-a";
      reopened.rerender(<NewLogScreen />);
      fireEvent.press(await reopened.findByText("Reopen saved photos"));
      await reopened.findByLabelText("Remove attached photo 1");
      expect(previews).toHaveBeenCalledTimes(1);
      expect(mockPersistImageUris).not.toHaveBeenCalled();

      mockPersistImageUris.mockImplementationOnce(async (_uris, options) => {
        options.onUploaded("blob:reopened-attachment", "/uploads/logo.png", {});
        return ["/uploads/logo.png"];
      });
      fillDraft(reopened);
      await pressCreateLog(reopened);
      await waitFor(() => expect(mockReplace).toHaveBeenCalledTimes(1));
      expect(mockCreatePersonalLog).toHaveBeenCalledWith(
        expect.objectContaining({
          photos: ["/uploads/logo.png"]
        }),
        expect.objectContaining({ bearer: mockJournalBearer, signal: expect.anything() })
      );
      expect(clear).toHaveBeenCalledTimes(1);
      expect(saved.size).toBe(0);
      reopened.unmount();
    } finally {
      capable.mockRestore();
      read.mockRestore();
      write.mockRestore();
      clear.mockRestore();
      previews.mockRestore();
      restoreWeb();
    }
  });

  it("discards only the checked web photo revision and preserves other environments and accounts", async () => {
    const restoreWeb = webPhotoFixture();
    const environment = "https://synthetic-journal.invalid";
    const ownerKey = photoStorage.browserJournalPhotoScope(environment, mockJournalAccount, "grow-1")!;
    const anotherOwnerKey = photoStorage.browserJournalPhotoScope(environment, "private-account-b", "grow-1")!;
    const anotherEnvironmentKey = photoStorage.browserJournalPhotoScope(
      "https://second-target.invalid",
      mockJournalAccount,
      "grow-1"
    )!;
    const legacyKey = 'personal-journal-device-v1:["private-account-a","grow-1"]';
    const photo = { bytes: new Blob(["synthetic image"], { type: "image/png" }) };
    const makeDraft = (revision: string) => ({ revision, photos: [photo] });
    const saved = new Map([
      [ownerKey, makeDraft("observed")],
      [anotherOwnerKey, makeDraft("other-owner")],
      [anotherEnvironmentKey, makeDraft("other-environment")],
      [legacyKey, makeDraft("ambiguous")]
    ]);
    const capable = jest.spyOn(photoStorage, "canStoreJournalPhotoDraft").mockReturnValue(true);
    const read = jest.spyOn(photoStorage, "readJournalPhotoDraft")
      .mockImplementation(async (key) => saved.get(key) ?? null);
    const clear = jest.spyOn(photoStorage, "clearJournalPhotoDraft")
      .mockImplementation(async (key, revision) =>
        saved.get(key)?.revision === revision && saved.delete(key)
      );
    try {
      const screen = render(<NewLogScreen />);
      await screen.findByText("Discard saved photos");
      saved.set(ownerKey, makeDraft("replacement"));
      fireEvent.press(screen.getByText("Discard saved photos"));
      await screen.findByText("The saved photo draft changed. Check it before discarding.");
      expect(clear).toHaveBeenNthCalledWith(1, ownerKey, "observed");
      expect(saved.get(ownerKey)?.revision).toBe("replacement");

      fireEvent.press(screen.getByText("Discard saved photos"));
      await screen.findByText("Saved photo draft discarded.");
      expect(clear).toHaveBeenNthCalledWith(2, ownerKey, "replacement");
      expect([...saved.keys()]).toEqual([anotherOwnerKey, anotherEnvironmentKey, legacyKey]);
      expect(read).toHaveBeenCalledTimes(2);
      expect(read.mock.calls).toEqual([[ownerKey], [ownerKey]]);
      expect(mockCreatePersonalLog).not.toHaveBeenCalled();
      expect(mockPersistImageUris).not.toHaveBeenCalled();
      screen.unmount();
    } finally {
      capable.mockRestore();
      read.mockRestore();
      clear.mockRestore();
      restoreWeb();
    }
  });

  it("stops the explicit journal write when the originating photo session leaves", async () => {
    const upload = deferred<string[]>();
    mockPersistImageUris.mockReturnValueOnce(upload.promise);
    const screen = render(<NewLogScreen />);
    fillDraft(screen);
    await attachPhoto(screen);
    await pressCreateLog(screen);
    await waitFor(() => expect(mockPersistImageUris).toHaveBeenCalledTimes(1));
    const session = mockPersistImageUris.mock.calls[0][1].journalSession;
    expect(session.bearer).toBe("synthetic-owner-token");

    mockJournalAccount = "private-account-b";
    mockJournalBearer = "replacement-owner-token";
    screen.rerender(<NewLogScreen />);
    expect(session.signal.aborted).toBe(true);
    await act(async () => upload.resolve(["/uploads/old-account.jpg"]));
    expect(mockCreatePersonalLog).not.toHaveBeenCalled();
    expect(mockReplace).not.toHaveBeenCalled();
    screen.unmount();
  });

  it("shows the retained queued notes only to their owner when a receipt cannot be matched", async () => {
    mockSearchParams = { growId: "grow-1" };
    const scope = "personal-journal-text-queue-v2:" +
      JSON.stringify(["https://synthetic-journal.invalid", mockJournalAccount, "grow-1"]);
    mockDeviceStorage.set(scope, JSON.stringify([{
      title: "Canopy check", notes: "Second tab private text", date: "2026-01-12",
      logType: "feed", saveKey: "00000000-0000-4000-8000-000000000001",
      attempted: true, logId: "a".repeat(24), status: "failed", failure: "refused"
    }]));
    const screen = render(<NewLogScreen />);
    try {
      await screen.findByText(/Couldn’t match this text/);
      const note = screen.getByText(/Second tab private text/);
      expect(note.props.selectable).toBe(true);
      expect(note.props.accessibilityLiveRegion).toBeUndefined();
      expect(screen.queryByText("Retry queued entries")).toBeNull();
      mockJournalAccount = "private-account-b";
      mockJournalBearer = "other-token";
      screen.rerender(<NewLogScreen />);
      await act(async () => {});
      expect(screen.queryByText(/Second tab private text/)).toBeNull();
      expect(mockCreatePersonalLog).not.toHaveBeenCalled();
      expect(mockCheckSave).not.toHaveBeenCalled();
    } finally {
      screen.unmount();
    }
  });

  it("keeps a saved draft private until explicit queueing and syncs the queued text when the app returns", async () => {
    mockJournalAccount = "private-account-a";
    mockJournalBearer = "synthetic-owner-token";
    mockSearchParams = { growId: "grow-1" };
    const logId = "3".repeat(24);
    mockCreatePersonalLog.mockResolvedValue({ id: logId });
    const before = AppState.currentState;
    let foreground: ((state: "active") => void) | undefined;
    const event = jest
      .spyOn(AppState, "addEventListener")
      .mockImplementation((_, listener) => {
        foreground = listener;
        return { remove: jest.fn() };
      });
    AppState.currentState = "background";
    try {
      const screen = render(<NewLogScreen />);
      fillDraft(screen);
      await act(async () => {});
      fireEvent.press(screen.getByText("Save text draft on this device"));
      await screen.findByText("Text draft saved on this device.");
      expect(mockCreatePersonalLog).not.toHaveBeenCalled();
      const saved = [...mockDeviceStorage].find(([key]) =>
        key.startsWith("personal-journal-device-v2:")
      );
      const saveKey = JSON.parse(saved![1]).saveKey;

      fireEvent.press(screen.getByText("Queue text entry"));
      await screen.findByText("Draft canopy check · Pending");
      expect(mockCreatePersonalLog).not.toHaveBeenCalled();
      screen.unmount();

      const reopened = render(<NewLogScreen />);
      await reopened.findByText("Draft canopy check · Pending");
      expect(reopened.queryByText("Reopen text draft")).toBeNull();
      await act(async () => {
        foreground?.("active");
      });
      await reopened.findByText("Draft canopy check · Synced");
      expect(mockCreatePersonalLog).toHaveBeenCalledTimes(1);
      expect(mockCreatePersonalLog.mock.calls[0][0]).toEqual({
        clientSaveKey: saveKey,
        growId: "grow-1",
        title: "Draft canopy check",
        notes: "Keep these draft notes.",
        type: "feed",
        date: "2026-01-12"
      });
      expect(mockPersistImageUris).not.toHaveBeenCalled();
      reopened.unmount();
    } finally {
      AppState.currentState = before;
      event.mockRestore();
    }
  });

  it("reports local storage failure and keeps the draft and online save available", async () => {
    mockJournalAccount = "private-account-a";
    mockDeviceWrite.mockRejectedValueOnce(new Error("Storage full"));
    const screen = render(<NewLogScreen />);
    fillDraft(screen);
    await act(async () => {});
    fireEvent.press(screen.getByText("Save text draft on this device"));
    await screen.findByText("Couldn’t save the text draft on this device.");
    expect(screen.getByLabelText("Log notes").props.value).toBe(
      "Keep these draft notes."
    );
    await pressCreateLog(screen);
    await waitFor(() => expect(mockReplace).toHaveBeenCalledTimes(1));
  });

  it("reuses the save reference after a lost reply and renews it after a confirmed save", async () => {
    mockCreatePersonalLog.mockRejectedValueOnce(new Error("Reply lost"));
    const screen = render(<NewLogScreen />);
    fillDraft(screen);
    await attachPhoto(screen);
    await pressCreateLog(screen);
    await screen.findByText("Check earlier save");
    expectRetainedDraft(screen);
    const first = mockCreatePersonalLog.mock.calls[0][0];
    expect(first.clientSaveKey).toMatch(/^[a-f0-9-]{36}$/i);
    await pressCreateLog(screen);
    await waitFor(() => expect(mockReplace).toHaveBeenCalledTimes(1));
    expect(mockCreatePersonalLog.mock.calls[1][0]).toEqual(first);
    fillDraft(screen);
    await attachPhoto(screen);
    await pressCreateLog(screen);
    await waitFor(() => expect(mockReplace).toHaveBeenCalledTimes(2));
    expect(mockCreatePersonalLog.mock.calls[2][0].clientSaveKey).not.toEqual(
      first.clientSaveKey
    );
  });

  it("checks an ambiguous save and can explicitly start a separate entry without losing edits", async () => {
    mockCreatePersonalLog.mockRejectedValueOnce(new Error("Reply lost"));
    const logId = "a".repeat(24);
    mockCheckSave.mockResolvedValue({ status: "saved", logId });
    const screen = render(<NewLogScreen />);
    fillDraft(screen);
    await pressCreateLog(screen);
    fireEvent.press(await screen.findByText("Check earlier save"));
    const firstKey = mockCreatePersonalLog.mock.calls[0][0].clientSaveKey;
    fireEvent.press(await screen.findByText("Open saved entry"));
    expect(mockCheckSave).toHaveBeenCalledWith(
      "grow-1",
      firstKey,
      expect.objectContaining({ bearer: mockJournalBearer, signal: expect.anything() })
    );
    expect(mockPush).toHaveBeenCalledWith("/home/personal/logs/" + logId);
    expect(mockCreatePersonalLog).toHaveBeenCalledTimes(1);
    fireEvent.changeText(screen.getByLabelText("Log notes"), "Another watering");
    fireEvent.press(screen.getByText("Start a separate entry"));
    await pressCreateLog(screen);
    await waitFor(() => expect(mockReplace).toHaveBeenCalledTimes(1));
    expect(mockCreatePersonalLog.mock.calls[1][0]).toMatchObject({
      notes: "Another watering"
    });
    expect(mockCreatePersonalLog.mock.calls[1][0].clientSaveKey).not.toBe(firstKey);
  });

  it("renders a persisted relative preview from the API host after a failed save", async () => {
    mockPersistImageUris.mockImplementation(async (uris: string[], options: any) =>
      uris.map((uri) => {
        const url = "/uploads/prepared.jpg";
        options.onUploaded(uri, url, { mimeType: "image/jpeg", sizeBytes: 2000000 });
        return url;
      })
    );
    mockCreatePersonalLog.mockRejectedValueOnce(new Error("Temporary save failure"));
    const screen = render(<NewLogScreen />);
    fillDraft(screen);
    await attachPhoto(screen);
    expect(screen.getByLabelText("Attached journal photo 1").props.source).toEqual({
      uri: "file:///tmp/olive-leaf.jpg"
    });
    await pressCreateLog(screen);
    await screen.findByText("Temporary save failure");
    expect(screen.getByLabelText("Attached journal photo 1").props.source).toEqual({
      uri: "https://api.example.test/uploads/prepared.jpg"
    });
    expectRetainedDraft(screen);
  });

  it("retains prepared upload metadata and its URL when a failed journal save is retried", async () => {
    const metadata = {
      mimeType: "image/jpeg",
      sizeBytes: 2000000,
      width: null,
      height: null
    };
    mockPersistImageUris.mockImplementation(async (uris: string[], options: any) =>
      uris.map((uri) => {
        if (uri.startsWith("https://")) return uri;
        const url = "https://cdn.example.com/prepared.jpg";
        options.onUploaded(uri, url, metadata);
        return url;
      })
    );
    mockCreatePersonalLog.mockRejectedValueOnce(new Error("Temporary save failure"));
    const screen = render(<NewLogScreen />);
    fillDraft(screen);
    await attachPhoto(screen);
    await pressCreateLog(screen);
    await waitFor(() => expect(screen.getByText("Temporary save failure")).toBeTruthy());
    await pressCreateLog(screen);
    await waitFor(() => expect(mockCreatePersonalLog).toHaveBeenCalledTimes(2));
    expect(mockPersistImageUris.mock.calls[1][0]).toEqual([
      "https://cdn.example.com/prepared.jpg"
    ]);
    for (const [payload] of mockCreatePersonalLog.mock.calls) {
      expect(payload.photoMetadata).toEqual([
        expect.objectContaining({
          ...metadata,
          url: "https://cdn.example.com/prepared.jpg"
        })
      ]);
    }
  });

  it("keeps journal creation available for free personal accounts", async () => {
    mockEntitlementsCan.mockImplementation(
      (capability) => capability !== "LOGS_PERSONAL_WRITE"
    );

    const { getByLabelText, getByText, queryByText } = render(<NewLogScreen />);

    expect(getByText("Shared Back /home/personal/grows/grow-1/journal")).toBeTruthy();
    expect(queryByText("Create journal entries with Pro")).toBeNull();
    await waitFor(() =>
      expect(mockListToolRuns).toHaveBeenCalledWith({
        growId: "grow-1",
        workspaceType: "personal"
      })
    );
    fireEvent.changeText(getByLabelText("Log title"), "Free grow journal");
    fireEvent.changeText(getByLabelText("Log notes"), "Basic grow log for free plan.");
    await waitFor(() => expect(getByLabelText("Create log")).toBeEnabled());
    fireEvent.press(getByLabelText("Create log"));

    await waitFor(() => expect(mockCreatePersonalLog).toHaveBeenCalled());
    expect(mockCreatePersonalLog).toHaveBeenCalledWith(
      expect.objectContaining({
        growId: "grow-1",
        title: "Free grow journal",
        notes: "Basic grow log for free plan."
      }),
      expect.objectContaining({ bearer: mockJournalBearer, signal: expect.anything() })
    );
    expect(mockReplace).toHaveBeenCalledWith("/home/personal/grows/grow-1/journal");
  });

  it("uses the active Night palette for journal fields, photos, and action states", async () => {
    const palette = getThemePalette("night", "dark");
    const styles = createNewLogStyles(palette);
    const plantPickerStyles = createToolPlantContextPickerStyles(palette);
    const screen = render(<NewLogScreen />);

    expect(styles.container.backgroundColor).toBe(palette.page);
    expect(styles.input).toEqual(
      expect.objectContaining({
        backgroundColor: palette.surface,
        borderColor: palette.border,
        color: palette.text
      })
    );
    expect(styles.photoTile).toEqual(
      expect.objectContaining({
        backgroundColor: palette.card,
        borderColor: palette.border
      })
    );
    expect(styles.error).toEqual(
      expect.objectContaining({
        backgroundColor: palette.surfaceMuted,
        borderColor: palette.danger,
        color: palette.danger
      })
    );
    expect(styles.primaryButton.backgroundColor).toBe(palette.accent);
    expect(styles.secondaryButton).toEqual(
      expect.objectContaining({
        backgroundColor: palette.surface,
        borderColor: palette.accent
      })
    );
    expect(plantPickerStyles.pill).toEqual(
      expect.objectContaining({
        backgroundColor: palette.surface,
        borderColor: palette.border
      })
    );
    expect(plantPickerStyles.pillText.color).toBe(palette.text);
    expect(plantPickerStyles.pillOn.backgroundColor).toBe(palette.accent);

    for (const label of ["Log title", "Log notes", "Photo URL"]) {
      const input = screen.getByLabelText(label);
      expect(input.props.placeholderTextColor).toBe(palette.textMuted);
      expect(StyleSheet.flatten(input.props.style)).toEqual(
        expect.objectContaining({
          backgroundColor: palette.surface,
          borderColor: palette.border,
          color: palette.text
        })
      );
    }

    const plantContextLabel = await screen.findByText("Plant context");
    expect(StyleSheet.flatten(plantContextLabel.props.style).color).toBe(palette.text);
    expect(
      StyleSheet.flatten(screen.getByText("Olive patio tree").props.style).color
    ).toBe(palette.accentText);

    fireEvent.press(screen.getByLabelText("Attach log photos"));
    const remove = await screen.findByText("Remove");
    expect(remove).toBeTruthy();
  });

  it("creates logs and photo metadata with selected plant context", async () => {
    const { getByLabelText, getByText } = render(<NewLogScreen />);

    expect(getByText("Shared Back /home/personal/grows/grow-1/journal")).toBeTruthy();
    await waitFor(() =>
      expect(mockListPersonalPlants).toHaveBeenCalledWith(
        expect.objectContaining({ growId: "grow-1" })
      )
    );
    await waitFor(() =>
      expect(mockListToolRuns).toHaveBeenCalledWith({
        growId: "grow-1",
        workspaceType: "personal"
      })
    );

    fireEvent.changeText(getByLabelText("Log title"), "Olive canopy check");
    fireEvent.changeText(
      getByLabelText("Log notes"),
      "Checked leaf color and canopy size."
    );
    fireEvent.press(getByLabelText("Attach log photos"));
    await waitFor(() => expect(getByText("Remove")).toBeTruthy());

    await waitFor(() => expect(getByLabelText("Create log")).toBeEnabled());
    fireEvent.press(getByLabelText("Create log"));

    await waitFor(() => expect(mockCreatePersonalLog).toHaveBeenCalled());
    expect(mockPersistImageUris).toHaveBeenCalledWith(
      ["file:///tmp/olive-leaf.jpg"],
      expect.objectContaining({ prepareForJournal: true })
    );
    expect(mockCreatePersonalLog).toHaveBeenCalledWith(
      expect.objectContaining({
        growId: "grow-1",
        plantId: "plant-olive-1",
        toolRunId: "toolrun-vpd-1",
        title: "Olive canopy check",
        photos: ["https://cdn.example.com/olive-leaf.jpg"],
        photoMetadata: [
          expect.objectContaining({
            growId: "grow-1",
            plantId: "plant-olive-1",
            url: "https://cdn.example.com/olive-leaf.jpg",
            mimeType: "image/jpeg",
            width: 1200,
            height: 900,
            sizeBytes: 345678,
            consentForAI: false,
            consentForTraining: false
          })
        ]
      }),
      expect.objectContaining({ bearer: mockJournalBearer, signal: expect.anything() })
    );
    expect(mockReplace).toHaveBeenCalledWith("/home/personal/grows/grow-1/journal");
  });

  it.each(["personal", "commercial"] as const)(
    "clears a saved %s draft on the retained screen and submits the next entry cleanly",
    async (workspace) => {
      const screen = render(<NewLogScreen workspace={workspace} />);
      const create =
        workspace === "personal" ? mockCreatePersonalLog : mockCreateCommercialLog;
      await screen.findByText("Olive patio tree");
      fillDraft(screen);
      await attachPhoto(screen);
      fireEvent.changeText(screen.getByLabelText("Photo URL"), "/uploads/not-added.jpg");
      fireEvent.press(screen.getByLabelText("Suggest tags and summary"));
      await screen.findByText("Reviewed draft summary");
      fireEvent.press(screen.getByLabelText("Accept tag reviewed-tag"));
      fireEvent.press(screen.getByLabelText("Reject tag rejected-tag"));
      await pressCreateLog(screen);

      await waitFor(() => expect(mockReplace).toHaveBeenCalledTimes(1));
      expect(mockReplace).toHaveBeenCalledWith(`/home/${workspace}/grows/grow-1/journal`);
      expect(create.mock.calls[0][0]).toEqual(
        expect.objectContaining({
          title: "Draft canopy check",
          date: "2026-01-12",
          type: "feed",
          plantId: "plant-olive-1",
          toolRunId: "toolrun-vpd-1",
          photos: ["https://cdn.example.com/olive-leaf.jpg"],
          tags: ["reviewed-tag"],
          rejectedTags: ["rejected-tag"],
          aiInsight: expect.objectContaining({ summary: "Reviewed draft summary" })
        })
      );
      // Navigation deliberately does not unmount this instance.
      screen.rerender(<NewLogScreen workspace={workspace} />);
      expectEmptyDraft(screen);
      fireEvent.changeText(screen.getByLabelText("Log title"), "Next photo-free entry");
      await pressCreateLog(screen);

      await waitFor(() => expect(create).toHaveBeenCalledTimes(2));
      expect(mockPersistImageUris).toHaveBeenLastCalledWith(
        [],
        expect.objectContaining({ prepareForJournal: true })
      );
      expect(create.mock.calls[1][0]).toEqual(
        expect.objectContaining({
          growId: "grow-1",
          plantId: "plant-olive-1",
          title: "Next photo-free entry",
          notes: "",
          date: localCalendarDate(),
          type: "other",
          photos: [],
          photoMetadata: [],
          tags: [],
          rejectedTags: []
        })
      );
      expect(create.mock.calls[1][0].toolRunId).toBeUndefined();
      expect(create.mock.calls[1][0].aiInsight).toBeUndefined();
      await waitFor(() => expect(mockReplace).toHaveBeenCalledTimes(2));
    }
  );

  it.each(["upload", "create", "empty result"])(
    "preserves the completed input for retry after %s failure",
    async (failure) => {
      const screen = render(<NewLogScreen />);
      fillDraft(screen);
      await attachPhoto(screen);
      fireEvent.changeText(screen.getByLabelText("Photo URL"), "/uploads/not-added.jpg");
      if (failure === "upload") {
        mockPersistImageUris.mockRejectedValueOnce(new Error("Upload unavailable"));
      } else if (failure === "create") {
        mockCreatePersonalLog.mockRejectedValueOnce(new Error("Save unavailable"));
      } else {
        mockCreatePersonalLog.mockResolvedValueOnce(null);
      }
      await pressCreateLog(screen);

      await screen.findByText(
        failure === "upload"
          ? "Upload unavailable"
          : failure === "create"
            ? "Save unavailable"
            : "Failed to create log."
      );
      screen.rerender(<NewLogScreen />);
      expectRetainedDraft(screen);
      expect(screen.getByLabelText("Photo URL").props.value).toBe(
        "/uploads/not-added.jpg"
      );
      expect(mockReplace).not.toHaveBeenCalled();
      if (failure === "upload") expect(mockCreatePersonalLog).not.toHaveBeenCalled();
      await pressCreateLog(screen);
      await waitFor(() => expect(mockReplace).toHaveBeenCalledTimes(1));
      expect(mockCreatePersonalLog).toHaveBeenLastCalledWith(
        expect.objectContaining({
          title: "Draft canopy check",
          type: "feed",
          date: "2026-01-12",
          photos: ["https://cdn.example.com/olive-leaf.jpg"]
        }),
        expect.objectContaining({ bearer: mockJournalBearer, signal: expect.anything() })
      );
    }
  );

  it("preserves an unfinished draft across ordinary rerenders", async () => {
    const screen = render(<NewLogScreen />);
    fillDraft(screen);
    await attachPhoto(screen);
    fireEvent.press(screen.getByLabelText("Suggest tags and summary"));
    await screen.findByText("Reviewed draft summary");
    fireEvent.press(screen.getByLabelText("Accept tag reviewed-tag"));
    screen.rerender(<NewLogScreen />);

    expectRetainedDraft(screen);
    expect(screen.getByText("Reviewed draft summary")).toBeTruthy();
    expect(mockCreatePersonalLog).not.toHaveBeenCalled();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("guards duplicate in-flight saves and locks draft changes until a failed save finishes", async () => {
    const pendingCreate = deferred();
    mockCreatePersonalLog.mockReturnValueOnce(pendingCreate.promise);
    const screen = render(<NewLogScreen />);
    await screen.findByText("Olive patio tree");
    fillDraft(screen);
    await attachPhoto(screen);
    fireEvent.changeText(screen.getByLabelText("Photo URL"), "/uploads/not-added.jpg");
    const submit = pressCallback(screen, "Create log");
    act(() => {
      void submit();
      void submit();
    });
    await waitFor(() => expect(mockCreatePersonalLog).toHaveBeenCalledTimes(1));
    expect(mockPersistImageUris).toHaveBeenCalledTimes(1);
    for (const label of ["Log title", "Log notes", "Photo URL"]) {
      expect(screen.getByLabelText(label).props.editable).toBe(false);
      act(() =>
        screen.getByLabelText(label).props.onChangeText("Must not replace draft")
      );
    }
    const calendar = screen.UNSAFE_getByType(CalendarDateField);
    expect(calendar.props.disabled).toBe(true);
    act(() => calendar.props.onChange("2026-08-08"));
    for (const label of [
      "Log type watering",
      "Attach log photos",
      "Remove attached photo 1",
      "Add photo URL",
      "Suggest tags and summary",
      "Attach no tool result",
      "Create log"
    ]) {
      expect(screen.getByLabelText(label)).toBeDisabled();
      act(() => {
        void pressCallback(screen, label)();
      });
    }
    act(() => screen.UNSAFE_getByType(ToolPlantContextPicker).props.onSelect(""));
    expectRetainedDraft(screen);
    expect(screen.getByLabelText("Photo URL").props.value).toBe("/uploads/not-added.jpg");
    expect(screen.UNSAFE_getByType(ToolPlantContextPicker).props.plantId).toBe(
      "plant-olive-1"
    );
    expect(mockRequestMediaLibraryPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(mockSuggestLogInsights).not.toHaveBeenCalled();
    expect(mockCreatePersonalLog).toHaveBeenCalledTimes(1);

    await act(async () => pendingCreate.reject(new Error("Save unavailable")));
    expectRetainedDraft(screen);
    expect(screen.getByLabelText("Log title").props.editable).toBe(true);
    expect(screen.UNSAFE_getByType(CalendarDateField).props.disabled).toBe(false);
    await pressCreateLog(screen);
    await waitFor(() => expect(mockReplace).toHaveBeenCalledTimes(1));
    expect(mockCreatePersonalLog).toHaveBeenLastCalledWith(
      expect.objectContaining({
        title: "Draft canopy check",
        notes: "Keep these draft notes.",
        date: "2026-01-12",
        type: "feed",
        plantId: "plant-olive-1",
        toolRunId: "toolrun-vpd-1",
        photos: ["https://cdn.example.com/olive-leaf.jpg"]
      }),
      expect.objectContaining({ bearer: mockJournalBearer, signal: expect.anything() })
    );
  });

  it.each(["granted", "denied", "rejected"])(
    "ignores a completed draft's late %s photo permission response",
    async (outcome) => {
      const permission = deferred();
      mockRequestMediaLibraryPermissionsAsync.mockReturnValueOnce(permission.promise);
      const screen = render(<NewLogScreen />);
      fillDraft(screen);
      fireEvent.press(screen.getByLabelText("Attach log photos"));
      await pressCreateLog(screen);
      await waitFor(() => expect(mockReplace).toHaveBeenCalledTimes(1));
      expectEmptyDraft(screen);
      fireEvent.changeText(screen.getByLabelText("Log title"), "Next draft");

      await act(async () => {
        if (outcome === "rejected") permission.reject(new Error("Old permission error"));
        else permission.resolve({ granted: outcome === "granted" });
      });
      expect(mockLaunchImageLibraryAsync).not.toHaveBeenCalled();
      expect(screen.getByLabelText("Log title").props.value).toBe("Next draft");
      expect(screen.queryByLabelText("Remove attached photo 1")).toBeNull();
      expect(
        screen.queryByText("Photo-library permission is required to attach images.")
      ).toBeNull();
      expect(screen.queryByText("Old permission error")).toBeNull();
    }
  );

  it.each(["resolved", "rejected"])(
    "ignores a completed draft's late %s picker result",
    async (outcome) => {
      const picker = deferred();
      mockLaunchImageLibraryAsync.mockReturnValueOnce(picker.promise);
      const screen = render(<NewLogScreen />);
      fillDraft(screen);
      fireEvent.press(screen.getByLabelText("Attach log photos"));
      await waitFor(() => expect(mockLaunchImageLibraryAsync).toHaveBeenCalledTimes(1));
      await pressCreateLog(screen);
      await waitFor(() => expect(mockReplace).toHaveBeenCalledTimes(1));
      expectEmptyDraft(screen);
      fireEvent.changeText(screen.getByLabelText("Log title"), "Next draft");

      await act(async () => {
        if (outcome === "rejected") picker.reject(new Error("Old picker error"));
        else
          picker.resolve({ canceled: false, assets: [{ uri: "file:///old-draft.jpg" }] });
      });
      expect(screen.getByLabelText("Log title").props.value).toBe("Next draft");
      expect(screen.queryByLabelText("Remove attached photo 1")).toBeNull();
      expect(screen.queryByText("Old picker error")).toBeNull();
      await attachPhoto(screen);
      await pressCreateLog(screen);
      await waitFor(() => expect(mockCreatePersonalLog).toHaveBeenCalledTimes(2));
      expect(mockPersistImageUris).toHaveBeenLastCalledWith(
        ["file:///tmp/olive-leaf.jpg"],
        expect.objectContaining({ prepareForJournal: true })
      );
    }
  );

  it.each(["resolved", "rejected"])(
    "ignores old AI %s results and does not finish a newer draft's analysis",
    async (outcome) => {
      const oldAnalysis = deferred();
      const nextAnalysis = deferred();
      mockSuggestLogInsights
        .mockReturnValueOnce(oldAnalysis.promise)
        .mockReturnValueOnce(nextAnalysis.promise);
      const screen = render(<NewLogScreen />);
      fillDraft(screen);
      fireEvent.press(screen.getByLabelText("Suggest tags and summary"));
      await waitFor(() => expect(mockSuggestLogInsights).toHaveBeenCalledTimes(1));
      await pressCreateLog(screen);
      await waitFor(() => expect(mockReplace).toHaveBeenCalledTimes(1));
      expectEmptyDraft(screen);
      fillDraft(screen, "Next draft");
      fireEvent.press(screen.getByLabelText("Suggest tags and summary"));
      await waitFor(() => expect(mockSuggestLogInsights).toHaveBeenCalledTimes(2));

      await act(async () => {
        if (outcome === "rejected") oldAnalysis.reject(new Error("Old analysis error"));
        else oldAnalysis.resolve({ tags: ["old-tag"], summary: "Old draft summary" });
      });
      expect(screen.queryByText("Old draft summary")).toBeNull();
      expect(screen.queryByText("Old analysis error")).toBeNull();
      expect(screen.queryByLabelText("Accept tag old-tag")).toBeNull();
      expect(screen.getByText("Analyzing...")).toBeTruthy();
      expect(screen.getByLabelText("Suggest tags and summary")).toBeDisabled();

      await act(async () =>
        nextAnalysis.resolve({ tags: ["next-tag"], summary: "Next draft summary" })
      );
      expect(screen.getByText("Next draft summary")).toBeTruthy();
      expect(screen.getByLabelText("Accept tag next-tag")).toBeTruthy();
      expect(screen.queryByText("Analyzing...")).toBeNull();
    }
  );

  it("keeps pending AI work attached to an unfinished draft after a failed save", async () => {
    const analysis = deferred();
    mockSuggestLogInsights.mockReturnValueOnce(analysis.promise);
    mockCreatePersonalLog.mockRejectedValueOnce(new Error("Save unavailable"));
    const screen = render(<NewLogScreen />);
    fillDraft(screen);
    await attachPhoto(screen);
    fireEvent.press(screen.getByLabelText("Suggest tags and summary"));
    await pressCreateLog(screen);
    await screen.findByText("Save unavailable");
    await act(async () =>
      analysis.resolve({ summary: "Still belongs to this draft", tags: ["retained-tag"] })
    );

    expectRetainedDraft(screen);
    expect(screen.getByText("Still belongs to this draft")).toBeTruthy();
    expect(screen.getByLabelText("Accept tag retained-tag")).toBeTruthy();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it.each(["photo", "AI"])(
    "retains a pending %s result that arrives before the save fails, including on retry",
    async (operation) => {
      const result = deferred();
      const create = deferred();
      mockCreatePersonalLog.mockReturnValueOnce(create.promise);
      const screen = render(<NewLogScreen />);
      fillDraft(screen);
      if (operation === "photo") {
        mockLaunchImageLibraryAsync.mockReturnValueOnce(result.promise);
        fireEvent.press(screen.getByLabelText("Attach log photos"));
        await waitFor(() => expect(mockLaunchImageLibraryAsync).toHaveBeenCalledTimes(1));
      } else {
        mockSuggestLogInsights.mockReturnValueOnce(result.promise);
        fireEvent.press(screen.getByLabelText("Suggest tags and summary"));
        await waitFor(() => expect(mockSuggestLogInsights).toHaveBeenCalledTimes(1));
      }
      await pressCreateLog(screen);
      await waitFor(() => expect(mockCreatePersonalLog).toHaveBeenCalledTimes(1));
      await act(async () => {
        result.resolve(
          operation === "photo"
            ? { canceled: false, assets: [{ uri: "file:///tmp/olive-leaf.jpg" }] }
            : { tags: ["retained-tag"], summary: "Analysis returned during save" }
        );
      });
      await act(async () => create.reject(new Error("Save unavailable")));

      expect(screen.getByLabelText("Log title").props.value).toBe("Draft canopy check");
      expect(screen.getByText("Save unavailable")).toBeTruthy();
      expect(mockReplace).not.toHaveBeenCalled();
      if (operation === "photo") {
        expect(screen.getByLabelText("Remove attached photo 1")).toBeTruthy();
      } else {
        expect(screen.getByText("Analysis returned during save")).toBeTruthy();
        fireEvent.press(screen.getByLabelText("Accept tag retained-tag"));
      }
      await pressCreateLog(screen);
      await waitFor(() => expect(mockReplace).toHaveBeenCalledTimes(1));
      expect(mockCreatePersonalLog).toHaveBeenCalledTimes(2);
      expect(mockCreatePersonalLog.mock.calls[1][0]).toEqual(
        expect.objectContaining(
          operation === "photo"
            ? { photos: ["https://cdn.example.com/olive-leaf.jpg"] }
            : {
                tags: ["retained-tag"],
                aiInsight: expect.objectContaining({
                  summary: "Analysis returned during save"
                })
              }
        )
      );
    }
  );

  it("keeps the completed draft cleared when opening the journal fails after saving", async () => {
    mockReplace.mockImplementationOnce(() => {
      throw new Error("Navigation unavailable");
    });
    const screen = render(<NewLogScreen />);
    fillDraft(screen);
    await attachPhoto(screen);
    await pressCreateLog(screen);

    await screen.findByText("Journal entry saved. Open the grow journal to view it.");
    expectEmptyDraft(screen);
    expect(mockCreatePersonalLog).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText("Create log")).toBeDisabled();
    expect(screen.queryByText("Failed to create log.")).toBeNull();
    fireEvent.press(screen.getByLabelText("Create log"));
    expect(mockCreatePersonalLog).toHaveBeenCalledTimes(1);
  });
});
