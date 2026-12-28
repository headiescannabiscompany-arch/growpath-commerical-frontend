import React from "react";
import { Platform } from "react-native";

import { act, fireEvent, render } from "@testing-library/react-native";

import FacilityIntegrationsRoute from "@/app/home/facility/(tabs)/integrations";


jest.setTimeout(20000);
jest.mock("@/config/facilityProbeReview", () => ({
  get allowFacilityProbeReview() { return mockEnable; }
}));
jest.mock("@/auth/tokenStore", () => ({ getToken: jest.fn(async () => "session") }));
jest.mock("@/api/apiRequest", () => {
  const env = globalThis as any;
  const previous = env.API_URL_OVERRIDE;
  try {
    env.API_URL_OVERRIDE = "https://growpath-api-staging.onrender.com";
    return jest.requireActual("@/api/apiRequest");
  } finally {
    if (previous === undefined) delete env.API_URL_OVERRIDE;
    else env.API_URL_OVERRIDE = previous;
  }
});


const mockPush = jest.fn();
const mockBuildPanel = jest.fn();
let mockFacilityRole = "OWNER";
const mockFacility = "640000000000000000000001";
let mockSelectedFacilityId = mockFacility;
let mockFocused = true;
let mockEnable = false;
let mockRows: any[] = [];

const mockGrow = {
  _id:"640000000000000000000002", facilityId:mockFacility, name:"Synthetic room",
  isActive:true, deletedAt:null, isArchived:false, archived:false, archivedAt:null, visibility:"facility"
};
jest.mock("@react-navigation/native", () => ({
  ...jest.requireActual("@react-navigation/native"), useIsFocused: () => mockFocused
}));
let mockAuth = { user: { id: "640000000000000000000003" }, token: "session",
  meStatus: "ready", isAuthed: true, isHydrating: false };
jest.mock("@/auth/AuthContext", () => ({ useAuth: () => mockAuth }));

jest.mock("expo-router", () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock("@/entitlements", () => ({
  useEntitlements: () => ({
    ready:true, mode:"facility", facilityId:mockFacility, bootstrapError:null,
    facilityRole: mockFacilityRole,
    selectedFacilityId: mockSelectedFacilityId
  })
}));
jest.mock("@/state/useFacility", () => ({
  useFacility: () => ({ selectedId: mockSelectedFacilityId })
}));
jest.mock("@/components/integrations/GrowIntegrationBuildPanel", () => {
  const React = require("react");
  const { Text } = require("react-native");
  return function MockGrowIntegrationBuildPanel(props: any) {
    mockBuildPanel(props);
    return React.createElement(
      Text,
      { testID: "facility-grow-integration-panel" },
      "Grow integration panel"
    );
  };
});
jest.mock("@/components/ScreenBoundary", () => {
  const React = require("react");
  const { View } = require("react-native");
  return {
    ScreenBoundary: ({ children }: any) => React.createElement(View, null, children)
  };
});

const webOS = Object.getOwnPropertyDescriptor(Platform,"OS")!;
const label = "Open probe review and history";
const origin = "https://growpath-api-staging.onrender.com";
const root = origin + "/api/facility/" + mockFacility + "/sensor-import/";
const history = {"rows":[{"ts":"2026-12-01T14:15:00.000Z","readings":{"waterPct":54.7,"ecMsCm":3.43,"rootTempC":21.9}},{"ts":"2026-12-01T14:00:00.000Z","readings":{"waterPct":56.2,"ecMsCm":3.35,"rootTempC":21.7}}]};
const reply = (value: unknown, status = 200) => ({
  ok: status >= 200 && status < 300, status, text: async () => JSON.stringify(value)
});
const originalFetch = globalThis.fetch;
const accessURL = origin + "/api/sensor-archive/access";
const access = jest.fn();
const posts = jest.fn();
const all = jest.fn();
const other = { ...mockGrow, _id: "640000000000000000000008", name: "Other grow" };
const fresh = () => ({
  user: { id: "640000000000000000000003" }, token: "session",
  meStatus: "ready", isAuthed: true, isHydrating: false
});
async function destination() {
  const page = render(<FacilityIntegrationsRoute />);
  await page.findByText("Synthetic room");
  expect(page.queryByText(label)).toBeNull();
  fireEvent.press(page.getByLabelText("Use Synthetic room for Facility integrations"));
  return page;
}
async function start() {
  const page = await destination();
  expect(page.queryByLabelText("Probe name")).toBeNull();
  fireEvent.press(await page.findByText(label));
  expect(posts).not.toHaveBeenCalled();
  return page;
}

const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
const webOrigin = "https://growpath-web-staging.onrender.com";
describe("Staging owner removal route", () => {
  beforeEach(() => {
    Object.defineProperty(Platform, "OS", { configurable: true, value: "web" });
    Object.defineProperty(globalThis, "window", {
      configurable: true, value: { location: { origin: webOrigin } }
    });
    jest.clearAllMocks();
    mockAuth = fresh();
    mockFacilityRole = "OWNER";
    mockSelectedFacilityId = mockFacility;
    mockFocused = true;
    mockEnable = true;
    mockRows = [mockGrow, other];
    access.mockReset().mockImplementation(async () => reply({ allowed: true }));
    posts.mockReset();
    all.mockReset().mockImplementation(async (url, options) => {
      if (options.method === "GET" && url === origin + "/api/facility/" + mockFacility + "/grows")
        return reply({ grows: mockRows });
      if (options.method === "POST" && url === accessURL) return access(url, options);
      if (options.method === "POST" && url.startsWith(root)) return posts(url, options);
      throw new Error("Unexpected synthetic route");
    });
    globalThis.fetch = all;
  });
  afterEach(() => {
    if (originalWindow) Object.defineProperty(globalThis, "window", originalWindow);
    else Reflect.deleteProperty(globalThis, "window");
    globalThis.fetch = originalFetch;
    Object.defineProperty(Platform, "OS", webOS);
  });

  it("hides owner controls and local probe preview under the actual staging default", async () => {
    mockEnable = jest.requireActual("@/config/facilityProbeReview").allowFacilityProbeReview;
    expect(mockEnable).toBe(false);
    const page = await destination();
    expect(page.queryByText(label)).toBeNull();
    expect(page.queryByText("Preview Grodan GroSens CSV")).toBeNull();
    expect(access).not.toHaveBeenCalled();
    expect(posts).not.toHaveBeenCalled();
  });

  describe("Owner probe lookup", () => {
    const find = "Find saved probe names";
    const grodan = "Find Grodan GroSens probes";
    const more = "More probe names";
    const select = (name: string) => "Use saved probe " + name;
    const labels = ["A", "B", "C", "D", "E", "F", "G", "H", "Probe A", "Probe Z"];
    const scope = { targetRef: mockGrow._id, provider: "grodan" };
    const probe = "probe  A-2._x";
    const item = history.rows[0];
    const reviewId = "00000000-0000-4000-8000-000000000002";
    const list = root + "remove-probes";

    async function lookup() {
      const page = await start();
      expect(page.getByText(
        "This trial accepts only the exact Bluelab and Grodan example CSV files. The probe name is fixed to QA Example. Do not choose a real file."
      )).toBeTruthy();
      fireEvent.press(page.getByText(find));
      expect(posts).not.toHaveBeenCalled();
      return page;
    }

    function pendingFile(page: ReturnType<typeof render>) {
      const original = Object.getOwnPropertyDescriptor(globalThis, "document");
      const picker: any = { click: jest.fn() };
      let rejectRead!: (error: Error) => void;
      let done!: Promise<void>;
      Object.defineProperty(globalThis, "document", {
        configurable: true, value: { createElement: () => picker }
      });
      try {
        fireEvent.press(page.getByText("Choose Bluelab / Edenic file"));
        picker.files = [{
          name: "example.csv", size: 116,
          arrayBuffer: () => new Promise<ArrayBuffer>((_, reject) => { rejectRead = reject; })
        }];
        act(() => { done = picker.onchange(); });
        expect(typeof rejectRead).toBe("function");
        expect(page.getByText(/Reading file/)).toBeTruthy();
      } finally {
        if (original) Object.defineProperty(globalThis, "document", original);
        else Reflect.deleteProperty(globalThis, "document");
      }
      return async () => {
        await act(async () => {
          rejectRead(new Error("PRIVATE FILE FAILURE"));
          await done;
        });
        expect(page.queryByText(/PRIVATE FILE FAILURE/)).toBeNull();
      };
    }

    it("keeps the saved reading list when a canceled file fails later", async () => {
      const page = await start();
      const fail = pendingFile(page);
      fireEvent.press(page.getByText("Cancel probe review"));
      posts.mockResolvedValueOnce(reply(history));
      fireEvent.press(page.getByText("View saved Grodan GroSens readings"));
      await page.findByText(item.ts);
      await fail();
      expect(page.getByText(item.ts)).toBeTruthy();
      expect(page.getByText("Hide saved readings")).toBeTruthy();
      expect(page.queryByText(/read the file|Send file for review|Save new readings/)).toBeNull();
      expect(posts.mock.calls.map(([url, init]) => [url, JSON.parse(init.body)])).toEqual([
        [root + "recent", { ...scope, probe: "QA Example" }]
      ]);
    });

    it("preserves a pending owner deletion and its receipt when a canceled file fails later", async () => {
      const page = await start();
      const fail = pendingFile(page);
      fireEvent.press(page.getByText("Cancel probe review"));
      let finish!: (value: unknown) => void;
      posts.mockResolvedValueOnce(reply(history))
        .mockResolvedValueOnce(reply({ ...item, reviewId }))
        .mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }))
        .mockResolvedValueOnce(reply({ rows: history.rows.slice(1) }));
      fireEvent.press(page.getByText("Manage saved readings"));
      fireEvent.press(page.getByText("Load latest Grodan GroSens readings"));
      fireEvent.press(await page.findByText("Review deletion for " + item.ts));
      const confirm = await page.findByText("Permanently delete this reading");
      await act(async () => { fireEvent.press(confirm); });
      expect(posts).toHaveBeenCalledTimes(3);
      await fail();
      expect(page.getByText("Deleting one reading...")).toBeTruthy();
      expect(posts.mock.calls[2][1].signal.aborted).toBe(false);
      await act(async () => { finish(reply({ removed: 1, ts: item.ts })); });
      await page.findByText("One reading deleted.");
      expect(page.queryByText("Review deletion for " + item.ts)).toBeNull();
      expect(page.getByText("Review deletion for " + history.rows[1].ts)).toBeTruthy();
      const bound = { ...scope, probe: "QA Example" };
      const recent = [root + "recent", { ...bound, purpose: "remove" }];
      expect(posts.mock.calls.map(([url, init]) => [url, JSON.parse(init.body)])).toEqual([
        recent, [root + "remove-preview", { ...bound, ...item }],
        [root + "remove-confirm", { ...bound, ...item, reviewId }], recent
      ]);
    });

    it("still reports a current file failure and sends nothing", async () => {
      const page = await start();
      const fail = pendingFile(page);
      await fail();
      expect(page.getByText(/read the file\. Choose a UTF-8 CSV/)).toBeTruthy();
      expect(page.getByText("Choose Bluelab / Edenic file")).toBeTruthy();
      expect(page.queryByText(/Send file for review|Save new readings/)).toBeNull();
      expect(posts).not.toHaveBeenCalled();
    });

    it("uses the exclusive case-sensitive cursor and exact selected name through owner deletion", async () => {
      const page = await lookup();
      posts.mockResolvedValueOnce(reply({ probes: labels }))
        .mockResolvedValueOnce(reply({ probes: [probe] }))
        .mockResolvedValueOnce(reply(history))
        .mockResolvedValueOnce(reply({ ...item, reviewId }))
        .mockResolvedValueOnce(reply({ removed: 1, ts: item.ts }))
        .mockResolvedValueOnce(reply({ rows: history.rows.slice(1) }));
      fireEvent.press(page.getByText(grodan));
      fireEvent.press(await page.findByText(more));
      const choice = await page.findByText(select(probe), { normalizer: text => text });
      expect(page.queryByText(more)).toBeNull();
      expect(posts).toHaveBeenCalledTimes(2);
      fireEvent.press(choice);
      fireEvent.press(await page.findByText("Review deletion for " + item.ts));
      const confirm = await page.findByText("Permanently delete this reading");
      expect(posts).toHaveBeenCalledTimes(4);
      fireEvent.press(confirm);
      await page.findByText("One reading deleted.");
      for (const [, init] of posts.mock.calls) {
        expect(init.headers.Authorization).toBe("Bearer session");
        expect(init).toMatchObject({ method: "POST", cache: "no-store", redirect: "error" });
      }
      const recent = [root + "recent", { ...scope, probe, purpose: "remove" }];
      expect(posts.mock.calls.map(([url, init]) => [url, JSON.parse(init.body)])).toEqual([
        [list, scope], [list, { ...scope, after: "Probe Z" }], recent,
        [root + "remove-preview", { ...scope, probe, ...item }],
        [root + "remove-confirm", { ...scope, probe, ...item, reviewId }], recent
      ]);
    });

  });

  describe("Grow admission", () => {
    it("requests only the selected grow and labels both trial files before any data is sent", async () => {
      const page = await start();
      expect(access).toHaveBeenCalledTimes(1);
      const [url, init] = access.mock.calls[0];
      expect(url).toBe(accessURL);
      expect(init).toMatchObject({ method: "POST", redirect: "error", cache: "no-store",
        headers: { Authorization: "Bearer session", "Content-Type": "application/json" } });
      expect(JSON.parse(init.body)).toEqual({ facilityId: mockFacility, targetRef: mockGrow._id });
      expect(page.getByText(/exact Bluelab and Grodan example CSV files/)).toBeTruthy();
      expect(page.getByLabelText("Probe name").props).toMatchObject({ value: "QA Example", editable: false });
      posts.mockResolvedValueOnce(reply({ rows: [] }));
      fireEvent.press(page.getByText("View saved Grodan GroSens readings"));
      await page.findByText("No saved readings found for this probe.");
      expect(posts).toHaveBeenCalledTimes(1);
      expect(JSON.parse(posts.mock.calls[0][1].body)).toEqual({
        targetRef: mockGrow._id, provider: "grodan", probe: "QA Example"
      });
    });

    it("does not ask for access without a selected eligible grow", async () => {
      mockFacilityRole = "VIEWER";
      const page = render(<FacilityIntegrationsRoute />);
      await page.findByText("Synthetic room");
      expect(access).not.toHaveBeenCalled();
      fireEvent.press(page.getByLabelText("Use Synthetic room for Facility integrations"));
      await act(async () => {});
      expect(access).not.toHaveBeenCalled();
      expect(page.queryByText(label)).toBeNull();
      expect(page.queryByText("Preview Grodan GroSens CSV")).toBeNull();
    });

    it("withholds a late approval after changing the selected grow", async () => {
      let resolve!: (x: unknown) => void;
      access.mockImplementationOnce(() => new Promise(done => { resolve = done; }))
        .mockResolvedValueOnce(reply({ allowed: false }));
      const page = await destination();
      expect(access).toHaveBeenCalledTimes(1);
      expect(page.queryByText(label)).toBeNull();
      fireEvent.press(page.getByLabelText("Use Other grow for Facility integrations"));
      expect(access.mock.calls[0][1].signal.aborted).toBe(true);
      await act(async () => { resolve(reply({ allowed: true })); });
      expect(access.mock.calls.map(([, args]) => JSON.parse(args.body))).toEqual([
        { facilityId: mockFacility, targetRef: mockGrow._id },
        { facilityId: mockFacility, targetRef: other._id }
      ]);
      expect(page.queryByText(label)).toBeNull();
      expect(page.queryByText("Preview Grodan GroSens CSV")).toBeNull();
      expect(posts).not.toHaveBeenCalled();
    });

    it("abandons an open review when a different grow is denied", async () => {
      const page = await start();
      access.mockResolvedValueOnce(reply({ allowed: false }));
      fireEvent.press(page.getByLabelText("Use Other grow for Facility integrations"));
      expect(page.queryByLabelText("Probe name")).toBeNull();
      await act(async () => {});
      expect(page.queryByText(label)).toBeNull();
      expect(access).toHaveBeenCalledTimes(2);
      expect(posts).not.toHaveBeenCalled();
    });

    it("closes an active review on blur and fetches a new decision on return", async () => {
      const page = await start();
      mockFocused = false;
      page.rerender(<FacilityIntegrationsRoute />);
      expect(page.queryByLabelText("Probe name")).toBeNull();
      mockFocused = true;
      access.mockResolvedValueOnce(reply({ allowed: true }, 206));
      await act(async () => { page.rerender(<FacilityIntegrationsRoute />); });
      expect(access).toHaveBeenCalledTimes(2);
      expect(page.queryByText(label)).toBeNull();
      expect(posts).not.toHaveBeenCalled();
    });

    // Admission is still cached when the server closes the Facility or retires the grow.
    // Exercise the actual mounted handlers, including references retained after reset.
    function retainedPress(page: ReturnType<typeof render>, text: string): () => Promise<void> {
      let node: any = page.getByText(text);
      while (node && !node.props.onPress) node = node.parent;
      expect(typeof node?.props.onPress).toBe("function");
      return node.props.onPress;
    }

    async function deniedImport(phase: "preview" | "confirm") {
      const page = await start();
      const priorRequests = all.mock.calls.length;
      const confirm = phase === "confirm";
      const provider = confirm ? "bluelab" : "grodan";
      const source = confirm ? "Bluelab / Edenic" : "Grodan GroSens";
      const csv = confirm ? "timestamp,ph,ecMsCm,solutionTempC\n2026-12-01T09:00:00-05:00,5.85,1.82,20.6\n2026-12-01T09:15:00-05:00,5.89,1.86,20.9\n" : "timestamp,waterPct,ecMsCm,rootTempC\n2026-12-01T09:00:00-05:00,56.2,3.35,21.7\n2026-12-01T09:15:00-05:00,54.7,3.43,21.9\n";
      const input = { provider, targetRef: mockGrow._id, csv, probe: "QA Example" };
      const id = "00000000-0000-4000-8000-000000000004";
      const bytes = Uint8Array.from(csv, ch => ch.charCodeAt(0));
      const picker: any = { click: jest.fn() };
      const original = Object.getOwnPropertyDescriptor(globalThis, "document");
      const decoder = Object.getOwnPropertyDescriptor(globalThis, "TextDecoder");
      const choose = async () => {
        picker.files = [{ size: bytes.length, name: "example.csv", arrayBuffer: async () => bytes.buffer }];
        fireEvent.press(page.getByText("Choose " + source + " file"));
        await act(async () => { await picker.onchange(); });
      };
      try {
        if (!decoder) Object.defineProperty(globalThis, "TextDecoder", {
          configurable: true, value: require("util").TextDecoder
        });
        Object.defineProperty(globalThis, "document", {
          configurable: true, value: { createElement: () => picker }
        });
        await choose();
        expect(posts).not.toHaveBeenCalled();
        const send = retainedPress(page, "Send file for review");
        if (confirm) {
          posts.mockResolvedValueOnce(reply({
            count: 2, newCount: 2, changedTimes: [], identicalTimes: [], reviewId: id,
            sample: [
              { ts: "2026-12-01T14:00:00.000Z", readings: { ph: 5.85, ecMsCm: 1.82, solutionTempC: 20.6 } },
              { ts: "2026-12-01T14:15:00.000Z", readings: { ph: 5.89, ecMsCm: 1.86, solutionTempC: 20.9 } }
            ]
          }));
        }
        posts.mockResolvedValueOnce(reply({ code: "SENSOR_ACCESS_DENIED" }, 403));
        fireEvent.press(page.getByText("Send file for review"));
        let save: (() => Promise<void>) | undefined;
        if (confirm) {
          await page.findByText("Save new readings");
          expect(page.getByText(/2 new of 2 readings/)).toBeTruthy();
          expect(page.getByText(/2026-12-01T14:00:00/)).toBeTruthy();
          save = retainedPress(page, "Save new readings");
          fireEvent.press(page.getByText("Save new readings"));
        }
        const refused = confirm
          ? "Review required. Choose the file again."
          : "Review unavailable. Check the file, destination and access before trying again.";
        await page.findByText(refused);
        const cleared = () => {
          expect(page.queryByText("Save new readings")).toBeNull();
          expect(page.queryByText(/2 new of 2 readings|2026-12-01T14:/)).toBeNull();
          expect(page.queryByText(/New readings saved|SENSOR_ACCESS_DENIED/)).toBeNull();
        };
        cleared();
        expect(page.queryByText("Send file for review")).toBeNull();
        expect(page.queryByText(/(Bluelab \/ Edenic|Grodan GroSens).*QA Example/)).toBeNull();
        expect(page.getByText("Choose " + source + " file")).toBeTruthy();
        await act(async () => { await send(); await save?.(); });
        expect(page.getByText(refused)).toBeTruthy();
        // Even re-selecting the same bytes cannot revive a retained button.
        await choose();
        await act(async () => { await send(); await save?.(); });
        cleared();
        expect(page.getByText("Send file for review")).toBeTruthy();
        expect(access).toHaveBeenCalledTimes(1);
        expect(posts.mock.calls.map(([url, init]) => [url, JSON.parse(init.body)])).toEqual([
          [root + "preview", input],
          ...(confirm ? [[root + "confirm", { ...input, reviewId: id }]] : [])
        ]);
        expect(all).toHaveBeenCalledTimes(priorRequests + (confirm ? 2 : 1));
        for (const [, init] of posts.mock.calls) {
          expect(init).toMatchObject({ method: "POST", redirect: "error", cache: "no-store",
            headers: { Authorization: "Bearer session", "Content-Type": "application/json" } });
        }
        expect(mockPush).not.toHaveBeenCalled();
      } finally {
        page.unmount();
        if (!decoder) Reflect.deleteProperty(globalThis, "TextDecoder");
        if (original) Object.defineProperty(globalThis, "document", original);
        else Reflect.deleteProperty(globalThis, "document");
      }
    }

    it("clears the chosen file on retired grow preview 403 and refuses the retained send handler", async () => {
      await deniedImport("preview");
    });

    it("clears the reviewed sample on closed Facility confirm 403 and refuses retained save and send handlers", async () => {
      await deniedImport("confirm");
    });

    it("rejects other files locally and sends only the exact two examples with QA Example", async () => {
      const page = await start();
      const original = Object.getOwnPropertyDescriptor(globalThis, "document");
      const decoder = Object.getOwnPropertyDescriptor(globalThis, "TextDecoder");
      if (!decoder) Object.defineProperty(globalThis, "TextDecoder", {
        configurable: true, value: require("util").TextDecoder
      });
      const picker: any = { click: jest.fn() };
      Object.defineProperty(globalThis, "document", {
        configurable: true, value: { createElement: () => picker }
      });
      const samples = [
        ["Bluelab / Edenic", "bluelab", "timestamp,ph,ecMsCm,solutionTempC\n2026-12-01T09:00:00-05:00,5.85,1.82,20.6\n2026-12-01T09:15:00-05:00,5.89,1.86,20.9\n"],
        ["Grodan GroSens", "grodan", "timestamp,waterPct,ecMsCm,rootTempC\n2026-12-01T09:00:00-05:00,56.2,3.35,21.7\n2026-12-01T09:15:00-05:00,54.7,3.43,21.9\n"]
      ];
      try {
        for (const [label, provider, sample] of samples) {
          const otherSample = samples.find(row => row[1] !== provider)![2];
          const choose = async (csv: string) => {
            const bytes = Uint8Array.from(csv, ch => ch.charCodeAt(0));
            picker.files = [{ size: bytes.length, name: "example.csv", arrayBuffer: async () => bytes.buffer }];
            fireEvent.press(page.getByText("Choose " + label + " file"));
            await act(async () => { await picker.onchange(); });
          };
          posts.mockClear();
          for (const wrong of [otherSample, sample.slice(0, -1), sample.replace("09:00", "08:59")]) {
            await choose(wrong);
            expect(page.getByText(/File not sent. Use the exact/)).toBeTruthy();
            expect(page.queryByText("Send file for review")).toBeNull();
          }
          expect(posts).not.toHaveBeenCalled();
          await choose(sample);
          expect(posts).not.toHaveBeenCalled();
          posts.mockResolvedValueOnce(reply({}, 409));
          await act(async () => { fireEvent.press(page.getByText("Send file for review")); });
          expect(posts).toHaveBeenCalledTimes(1);
          expect(posts.mock.calls[0][0]).toBe(root + "preview");
          expect(JSON.parse(posts.mock.calls[0][1].body)).toEqual({
            provider, targetRef: mockGrow._id, csv: sample, probe: "QA Example"
          });
          expect(page.queryByText("Save new readings")).toBeNull();
        }
      } finally {
        if (!decoder) Reflect.deleteProperty(globalThis, "TextDecoder");
        if (original) Object.defineProperty(globalThis, "document", original);
        else Reflect.deleteProperty(globalThis, "document");
      }
    });
  });
});
