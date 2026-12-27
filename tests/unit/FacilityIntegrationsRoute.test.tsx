import React from "react";
import { Platform } from "react-native";
import { previewSensorCsv } from "@/utils/previewSensorCsv";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";

import FacilityIntegrationsRoute, {
  createFacilityIntegrationsStyles
} from "@/app/home/facility/(tabs)/integrations";
import { getThemePalette } from "@/theme/appTheme";

jest.setTimeout(20000);

const mockApiRequest = jest.fn();
const mockPush = jest.fn();
const mockBuildPanel = jest.fn();
let mockFacilityRole = "OWNER";
let mockSelectedFacilityId = "facility-1";
let mockAuth = { user: { id: "owner" }, token: "session" };
jest.mock("@/auth/AuthContext", () => ({ useAuth: () => mockAuth }));

jest.mock("expo-router", () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock("@/api/apiRequest", () => ({
  apiRequest: (...args: any[]) => mockApiRequest(...args)
}));
jest.mock("@/api/endpoints", () => ({
  endpoints: { grows: (facilityId: string) => `/api/facilities/${facilityId}/grows` }
}));
jest.mock("@/entitlements", () => ({
  useEntitlements: () => ({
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

describe("FacilityIntegrationsRoute", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockFacilityRole = "OWNER";
    mockSelectedFacilityId = "facility-1";
    mockAuth = { user: { id: "owner" }, token: "session" };
    mockApiRequest.mockReset();
    mockApiRequest.mockResolvedValue({
      grows: [
        { id: "grow-1", name: "Flower Cycle 12", roomName: "Flower A" },
        { id: "grow-2", name: "Mother Room" }
      ]
    });
  });

  it.each([
    {},
    null,
    { success: false, grows: [] },
    { grows: {} },
    { grows: [null] },
    { grows: [{ id: { value: "grow" } }] },
    { grows: [{ id: "grow-1" }, { id: "grow-1" }] }
  ])("rejects malformed or unavailable grow choices: %p", async (response) => {
    mockApiRequest.mockResolvedValueOnce(response);
    const screen = render(<FacilityIntegrationsRoute />);
    await screen.findByText("Retry grow choices");
    expect(screen.queryByText(/No Facility grows are available/)).toBeNull();
    expect(screen.getByLabelText("Import Facility grow history")).toBeDisabled();
    fireEvent.press(
      screen.getByLabelText("Refresh Facility grow choices for integrations")
    );
    await screen.findByText("Flower Cycle 12");
    expect(mockApiRequest).toHaveBeenCalledTimes(2);
    expect(mockPush).not.toHaveBeenCalled();
  });

  it("shows empty guidance only after a successful empty read", async () => {
    let resolve!: (value: any) => void;
    mockApiRequest.mockReturnValueOnce(
      new Promise((r) => {
        resolve = r;
      })
    );
    const screen = render(<FacilityIntegrationsRoute />);
    expect(screen.queryByText(/No Facility grows are available/)).toBeNull();
    expect(screen.getByLabelText("Import Facility grow history")).toBeDisabled();
    await act(async () => resolve({ grows: [] }));
    await screen.findByText(/No Facility grows are available/);
    expect(screen.getByLabelText("Open Facility grows")).toBeTruthy();
  });

  it("preserves the selected destination through a failed refresh but locks its actions", async () => {
    const screen = render(<FacilityIntegrationsRoute />);
    await screen.findByText("Flower Cycle 12");
    fireEvent.press(
      screen.getByLabelText("Use Flower Cycle 12 for Facility integrations")
    );
    mockApiRequest.mockRejectedValueOnce(new Error("Synthetic failed read"));
    fireEvent.press(
      screen.getByLabelText("Refresh Facility grow choices for integrations")
    );
    await screen.findByText("Retry grow choices");
    expect(screen.getByText(/Previously loaded grow choices shown/)).toBeTruthy();
    expect(screen.getByText("Destination: Flower Cycle 12")).toBeTruthy();
    expect(
      screen.getByLabelText("Use Mother Room for Facility integrations")
    ).toBeDisabled();
    expect(screen.getByLabelText("Import Facility grow history")).toBeDisabled();
    expect(mockBuildPanel).toHaveBeenLastCalledWith(
      expect.objectContaining({ canConfigure: false, targetRef: "grow-1" })
    );
    let resolveRetry!: (value: any) => void;
    mockApiRequest.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveRetry = resolve;
      })
    );
    fireEvent.press(
      screen.getByLabelText("Refresh Facility grow choices for integrations")
    );
    await act(async () =>
      resolveRetry({
        grows: [
          { id: "grow-1", name: "Flower Cycle 12", roomName: "Flower A" },
          { id: "grow-2", name: "Mother Room" }
        ]
      })
    );
    expect(screen.queryByText(/Previously loaded grow choices shown/)).toBeNull();
    expect(mockBuildPanel).toHaveBeenLastCalledWith(
      expect.objectContaining({ canConfigure: true, targetRef: "grow-1" })
    );
    expect(mockPush).not.toHaveBeenCalled();
  });

  it("serializes Refresh and waits for in-progress integration work", async () => {
    const screen = render(<FacilityIntegrationsRoute />);
    await screen.findByText("Flower Cycle 12");
    fireEvent.press(
      screen.getByLabelText("Use Flower Cycle 12 for Facility integrations")
    );
    const props = mockBuildPanel.mock.calls.at(-1)[0];
    act(() => props.onBusyChange(true));
    expect(
      screen.getByLabelText("Refresh Facility grow choices for integrations")
    ).toBeDisabled();
    expect(
      screen.getByLabelText("Use Mother Room for Facility integrations")
    ).toBeDisabled();
    act(() => props.onBusyChange(false));
    let resolve!: (value: any) => void;
    mockApiRequest.mockReturnValueOnce(
      new Promise((r) => {
        resolve = r;
      })
    );
    const refresh = screen.getByLabelText(
      "Refresh Facility grow choices for integrations"
    );
    fireEvent.press(refresh);
    fireEvent.press(refresh);
    expect(mockApiRequest).toHaveBeenCalledTimes(2);
    expect(refresh).toBeDisabled();
    await act(async () => resolve({ grows: [] }));
    expect(screen.queryByTestId("facility-grow-integration-panel")).toBeNull();
    expect(screen.queryByText(/Destination:/)).toBeNull();
  });

  it.each(["account", "session", "facility", "role"])(
    "isolates %s changes and ignores late reads",
    async (change) => {
      const screen = render(<FacilityIntegrationsRoute />);
      await screen.findByText("Flower Cycle 12");
      fireEvent.press(
        screen.getByLabelText("Use Flower Cycle 12 for Facility integrations")
      );
      let resolve!: (value: any) => void;
      mockApiRequest.mockReturnValueOnce(
        new Promise((r) => {
          resolve = r;
        })
      );
      fireEvent.press(
        screen.getByLabelText("Refresh Facility grow choices for integrations")
      );
      if (change === "account") mockAuth = { ...mockAuth, user: { id: "other" } };
      if (change === "session") mockAuth = { ...mockAuth, token: "new-session" };
      if (change === "facility") mockSelectedFacilityId = "facility-2";
      if (change === "role") mockFacilityRole = "VIEWER";
      mockApiRequest.mockResolvedValueOnce({
        grows: [{ id: "new-grow", name: "Current grow" }]
      });
      screen.rerender(<FacilityIntegrationsRoute />);
      await screen.findByText("Current grow");
      await act(async () =>
        resolve({ grows: [{ id: "old-grow", name: "Late old grow" }] })
      );
      expect(screen.queryByText("Late old grow")).toBeNull();
      expect(screen.queryByText("Flower Cycle 12")).toBeNull();
      expect(screen.queryByTestId("facility-grow-integration-panel")).toBeNull();
    }
  );

  it("uses the active Night palette for its page, cards, and controls", () => {
    const palette = getThemePalette("night", "dark");
    const styles = createFacilityIntegrationsStyles(palette);

    expect(styles.container.backgroundColor).toBe(palette.page);
    expect(styles.card.backgroundColor).toBe(palette.card);
    expect(styles.providerChoice.backgroundColor).toBe(palette.surface);
    expect(styles.title.color).toBe(palette.text);
    expect(styles.input.color).toBe(palette.text);
    expect(styles.primaryAction.backgroundColor).toBe(palette.accent);
  });

  it("does not let a Viewer open either integration write flow", async () => {
    mockFacilityRole = "VIEWER";
    const screen = render(<FacilityIntegrationsRoute />);

    const pulseAction = screen.getByLabelText("Connect Facility Pulse");
    const historyAction = screen.getByLabelText("Import Facility grow history");
    expect(pulseAction).toBeDisabled();
    expect(historyAction).toBeDisabled();
    fireEvent.press(historyAction);
    expect(mockPush).not.toHaveBeenCalled();
    await waitFor(() => expect(mockApiRequest).toHaveBeenCalled());
  });

  it("shows optional read-only hardware checks and safe feedback before grow selection", async () => {
    const page = render(<FacilityIntegrationsRoute />);
    expect(page.getByText("In testing")).toBeTruthy();
    expect(
      page.getByText(
        "You can try a read-only check with your Pulse, UbiBot or METER / ZENTRA device. TrolMaster previews require a supported controller and an enabled account."
      )
    ).toBeTruthy();
    expect(
      page.getByText(
        "Before using the first reading, compare its value, unit and time with what your provider shows."
      )
    ).toBeTruthy();
    expect(
      page.getByText(
        "If you use Report Bug, describe the model and any mismatch. Leave out keys, tokens, IDs and private data."
      )
    ).toBeTruthy();

    await page.findByText("Flower Cycle 12");
    expect(mockApiRequest).toHaveBeenCalledTimes(1);
    expect(mockApiRequest).toHaveBeenCalledWith("/api/facilities/facility-1/grows", {
      method: "GET",
      cache: "no-store"
    });
    expect(mockBuildPanel).not.toHaveBeenCalled();
    expect(mockPush).not.toHaveBeenCalled();
  });

  it("states provider readiness without claiming unfinished adapters are live", async () => {
    const screen = render(<FacilityIntegrationsRoute />);

    expect(screen.getByText("Read-only setup available")).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Select trolmaster integration"));
    expect(screen.getByText("Read-only preview · API access required")).toBeTruthy();
    expect(screen.getByText(/Otherwise only key storage is available/)).toBeTruthy();
    expect(screen.getByText("Available · review required")).toBeTruthy();
    expect(screen.getByText("UbiBot")).toBeTruthy();
    expect(screen.getByText("METER / ZENTRA")).toBeTruthy();
    await waitFor(() => expect(mockApiRequest).toHaveBeenCalled());
  });

  it.each(["ubibot", "zentra"] as const)(
    "opens the chosen %s setup only after grow selection and locks it while busy",
    async (id) => {
      const page = render(<FacilityIntegrationsRoute />);
      const provider = page.getByLabelText("Select " + id + " integration");
      fireEvent.press(provider);
      await page.findByText("Flower Cycle 12");
      expect(mockBuildPanel).not.toHaveBeenCalled();
      expect(page.getByText(/Saving a key or testing access/)).toBeTruthy();
      fireEvent.press(page.getByLabelText("Use Flower Cycle 12 for Facility integrations"));
      const props = mockBuildPanel.mock.calls.at(-1)[0];
      expect(props).toMatchObject({
        setupProvider: id, targetRef: "grow-1", facilityId: "facility-1", canConfigure: true
      });
      act(() => props.onBusyChange(true));
      expect(page.getByLabelText("Select pulse integration")).toBeDisabled();
      expect(page.getByLabelText("Select trolmaster integration")).toBeDisabled();
      expect(mockPush).not.toHaveBeenCalled();
      expect(mockApiRequest).toHaveBeenCalledTimes(1);
    }
  );

  describe("local probe preview", () => {
    const blue = "timestamp,ph,ecMsCm,solutionTempC\n2026-12-01T09:00:00-05:00,5.85,1.82,20.6\n2026-12-01T09:15:00-05:00,5.89,1.86,20.9\n";
    const grodan = "timestamp,waterPct,ecMsCm,rootTempC\n2026-12-01T09:00:00-05:00,56.2,3.35,21.7\n2026-12-01T09:15:00-05:00,54.7,3.43,21.9\n";
    const blueButton = "Preview Bluelab / Edenic CSV";
    const grodanButton = "Preview Grodan GroSens CSV";
    const platform = Object.getOwnPropertyDescriptor(Platform, "OS")!;
    beforeEach(() => {
      Object.defineProperty(Platform, "OS", { configurable: true, value: "web" });
    });
    afterEach(() => { Object.defineProperty(Platform, "OS", platform); });

    function file(data: string) {
      const bytes = Uint8Array.from(data, (letter) => letter.charCodeAt(0));
      return { name: "private-probe.csv", size: bytes.length,
        arrayBuffer: jest.fn(async () => bytes.buffer) } as unknown as File;
    }

    function choose(page: ReturnType<typeof render>, action: string, selected?: File) {
      const original = Object.getOwnPropertyDescriptor(globalThis, "document");
      const input = { type: "", accept: "", value: "", click: jest.fn(),
        files: selected ? [selected] : [], onchange: null as null | (() => Promise<void>) };
      const createElement = jest.fn(() => input);
      Object.defineProperty(globalThis, "document", { configurable: true, value: { createElement } });
      try {
        fireEvent.press(page.getByRole("button", { name: action }));
        expect(createElement).toHaveBeenCalledWith("input");
        expect(input.type).toBe("file");
        expect(input.accept).toBe(".csv");
        expect(input.click).toHaveBeenCalledTimes(1);
        return input.onchange!;
      } finally {
        if (original) Object.defineProperty(globalThis, "document", original);
        else Reflect.deleteProperty(globalThis, "document");
      }
    }

    it("shows both normalized examples locally without sending or importing readings", async () => {
      mockFacilityRole = "VIEWER";
      const page = render(<FacilityIntegrationsRoute />);
      await page.findByText("Flower Cycle 12");
      expect(page.getByText("In testing · Local probe CSV preview")).toBeTruthy();
      expect(page.getByText(/No upload, import or cloud connection/)).toBeTruthy();
      expect(page.getByLabelText("Import Facility grow history")).toBeDisabled();
      const first = choose(page, blueButton, file(blue));
      await act(async () => { await first(); });
      for (const line of ["Bluelab / Edenic · First 2 of 2 in file order (UTC)",
        "2026-12-01T14:00:00.000Z", "pH 5.85", "EC 1.82 mS/cm", "Solution temperature 20.6 °C",
        "2026-12-01T14:15:00.000Z", "pH 5.89", "EC 1.86 mS/cm", "Solution temperature 20.9 °C"]) {
        expect(page.getByText(line)).toBeTruthy();
      }
      const second = choose(page, grodanButton, file(grodan));
      expect(page.queryByText("pH 5.85")).toBeNull();
      await act(async () => { await second(); });
      for (const line of ["Grodan GroSens · First 2 of 2 in file order (UTC)",
        "2026-12-01T14:00:00.000Z", "Water 56.2%", "EC 3.35 mS/cm", "Root temperature 21.7 °C",
        "2026-12-01T14:15:00.000Z", "Water 54.7%", "EC 3.43 mS/cm", "Root temperature 21.9 °C"]) {
        expect(page.getByText(line)).toBeTruthy();
      }
      expect(page.queryByText(/private-probe/)).toBeNull();
      fireEvent.press(page.getByText("Clear probe preview"));
      expect(page.queryByText("Water 56.2%")).toBeNull();
      expect(mockApiRequest).toHaveBeenCalledTimes(1);
      expect(mockApiRequest).toHaveBeenCalledWith("/api/facilities/facility-1/grows", {
        method: "GET", cache: "no-store"
      });
      expect(mockBuildPanel).not.toHaveBeenCalled();
      expect(mockPush).not.toHaveBeenCalled();
    });

    it("drops superseded file reads and rejects old pickers after switching Facility", async () => {
      const page = render(<FacilityIntegrationsRoute />);
      await page.findByText("Flower Cycle 12");
      const slow = file(blue);
      let finish!: (bytes: ArrayBuffer) => void;
      slow.arrayBuffer = () => new Promise<ArrayBuffer>((resolve) => { finish = resolve; });
      const previous = choose(page, blueButton, slow);
      let pending!: Promise<void>;
      act(() => { pending = previous(); });
      const next = choose(page, grodanButton, file(grodan));
      await act(async () => { await next(); });
      await act(async () => { finish(await file(blue).arrayBuffer()); await pending; });
      expect(page.getByText("Water 56.2%")).toBeTruthy();
      expect(page.queryByText("pH 5.85")).toBeNull();
      const old = file(blue);
      const stale = choose(page, blueButton, old);
      mockSelectedFacilityId = "facility-2";
      page.rerender(<FacilityIntegrationsRoute />);
      await page.findByText("Flower Cycle 12");
      await act(async () => { await stale(); });
      expect(old.arrayBuffer).not.toHaveBeenCalled();
      expect(page.queryByText("pH 5.85")).toBeNull();
      expect(mockApiRequest).toHaveBeenCalledTimes(2);
      expect(mockPush).not.toHaveBeenCalled();
    });

    it("hides the browser picker off web", async () => {
      Object.defineProperty(Platform, "OS", { configurable: true, value: "ios" });
      const page = render(<FacilityIntegrationsRoute />);
      await page.findByText("Flower Cycle 12");
      expect(page.queryByText(blueButton)).toBeNull();
      expect(page.queryByText(grodanButton)).toBeNull();
    });

    it("samples three rows in file order with explicit zeros and no invented measurements", async () => {
      const sample = "timestamp,ecMsCm\r\n2026-12-01T01:45:00-05:00,0\r\n" +
        "2026-12-01T01:45:00-04:00,1\r\n2026-12-01T07:00Z,2\r\n2026-12-01T07:15Z,3";
      expect(await previewSensorCsv("bluelab", file(sample))).toEqual([
        "Bluelab / Edenic · First 3 of 4 in file order (UTC)",
        "2026-12-01T06:45:00.000Z", "EC 0 mS/cm", "2026-12-01T05:45:00.000Z", "EC 1 mS/cm",
        "2026-12-01T07:00:00.000Z", "EC 2 mS/cm"
      ]);
    });

    it.each<[string, string, RegExp]>([
      ["other provider", grodan, /column names/],
      ["probe identity", blue.replace("ph,", "private-identifier,"), /column names/],
      ["unverified units", blue.replace("solutionTempC", "solutionTempF"), /column names/],
      ["missing offset", blue.replace("-05:00", ""), /UTC offset on row 2/],
      ["same instant", blue.replace("09:15:00-05:00", "14:00:00Z"), /Duplicate timestamp on row 3/],
      ["invalid fourth reading", blue + "2026-12-01T15:00Z,6,2,20\n2026-12-01T16:00Z,15,2,20", /units on row 5/],
      ["empty reading", blue.replace("5.85", ""), /units on row 2/]
    ])("rejects %s before showing any values", async (_name, data, expected) => {
      const result = await previewSensorCsv("bluelab", file(data));
      expect(result).toHaveLength(1);
      expect(result[0]).toMatch(expected);
      expect(result[0]).not.toMatch(/2026-|private-|5\.85|56\.2/);
    });

    it("withholds oversized and undecodable files without exposing names or contents", async () => {
      const large = file("x".repeat(64003));
      expect((await previewSensorCsv("grodan", large))[0]).toMatch(/64,000/);
      expect(large.arrayBuffer).not.toHaveBeenCalled();
      expect((await previewSensorCsv("bluelab", file("\xff")))[0]).toMatch(/UTF-8/);
    });
  });

  it("keeps planned probes separate from active setup for a viewer", async () => {
    mockFacilityRole = "VIEWER";
    const page = render(<FacilityIntegrationsRoute />);
    fireEvent.press(page.getByLabelText("Select ubibot integration"));
    expect(page.getByText(/Only Facility owners and managers/)).toBeTruthy();
    expect(page.getByText(/Bluelab .* Grodan GroSens probe imports/)).toBeTruthy();
    expect(page.getByText(/Growlink requires customer API access/)).toBeTruthy();
    await page.findByText("Flower Cycle 12");
    fireEvent.press(page.getByLabelText("Use Flower Cycle 12 for Facility integrations"));
    expect(mockBuildPanel.mock.calls.at(-1)[0].canConfigure).toBe(false);
    expect(mockPush).not.toHaveBeenCalled();
  });

  it("never uses a Facility id as the grow target and requires an explicit grow", async () => {
    const screen = render(<FacilityIntegrationsRoute />);

    expect(screen.queryByTestId("facility-grow-integration-panel")).toBeNull();
    expect(screen.getByText(/No grow selected/)).toBeTruthy();
    expect(mockBuildPanel).not.toHaveBeenCalled();

    await waitFor(() => expect(screen.getByText("Flower Cycle 12")).toBeTruthy());
    fireEvent.press(
      screen.getByLabelText("Use Flower Cycle 12 for Facility integrations")
    );

    await waitFor(() =>
      expect(mockBuildPanel).toHaveBeenLastCalledWith(
        expect.objectContaining({
          mode: "facility",
          targetRef: "grow-1",
          facilityId: "facility-1",
          canConfigure: true
        })
      )
    );
    expect(mockBuildPanel).not.toHaveBeenCalledWith(
      expect.objectContaining({ targetRef: "facility-1" })
    );
    expect(screen.getByText("Destination: Flower Cycle 12")).toBeTruthy();

    fireEvent.press(screen.getByLabelText("Import Facility grow history"));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: "/home/facility/tools/history-import",
      params: {
        growId: "grow-1",
        growName: "Flower Cycle 12",
        roomId: "",
        roomName: "Flower A"
      }
    });
  });
});

it("sends only a single scoped preview POST without putting device details in the URL", async () => {
  const { readTrolMasterCurrent } = jest.requireActual("@/api/integrations");
  const request = {
    model: "NFS-1", controllerId: "EE00000000000011",
    targetType: "grow", targetRef: "6b31500e8afc928d2150e954",
    connectionId: "6b31501e8afc928d2150e978",
    facilityId: "6b31500e8afc928d2150e956",
    connectionRevision: "ab".repeat(32)
  };
  const report = { model: request.model, kind: "current", status: "no_readings", samples: [] };
  mockApiRequest.mockReset().mockResolvedValueOnce({ ok: true, data: { report } });
  await expect(readTrolMasterCurrent(request)).resolves.toEqual(report);
  expect(mockApiRequest.mock.calls).toEqual([[
    "/api/integrations/connections/trolmaster/current",
    { method: "POST", retries: 0, expectedStatus: 200, body: request }
  ]]);
  mockApiRequest.mockResolvedValueOnce({ ok: false, data: { report } });
  await expect(readTrolMasterCurrent(request)).rejects.toThrow("Could not verify");
});
