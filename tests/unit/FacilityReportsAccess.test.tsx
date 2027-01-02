import React from "react";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import { Platform } from "react-native";

import { checkMarylandLocationFile, planLocationCheck } from "@/utils/checkMarylandLocationFile";
import { buildMarylandCsv } from "@/utils/metrcMarylandCsv";
import FacilityReportsTab from "@/app/home/facility/(tabs)/reports";
import { getFacilityComplianceExport } from "@/api/complianceExport";
import { getFacilityReport } from "@/api/reports";

const mockClearError = jest.fn();
const mockHandleApiError = jest.fn();
const mockApiErrorState = {
  error: null,
  clearError: mockClearError,
  handleApiError: mockHandleApiError,
  toInlineError: (error: any) => ({ message: error.message || "Unavailable" })
};
const mockRouter = { push: jest.fn(), replace: jest.fn(), setParams: jest.fn() };
let mockReportsFocused = true;
jest.mock("@react-navigation/native", () => ({
  ...jest.requireActual("@react-navigation/native"),
  useIsFocused: () => mockReportsFocused
}));
let mockCanExport = false;
let mockCanWrite = false;
let mockManualCsv: string | string[] | undefined;
let mockScreenBoundaryProps: any = null;
let mockAuth = { user: { id: "qa-owner" }, token: "test-token" };
let mockDuplicateName = false;
let mockFacilityId = "facility-1";
let mockFacilityCanonicalId: string | undefined;
let mockEntitlementFacilityId = "facility-1";
let mockRole = "VIEWER";
jest.mock("@/auth/AuthContext", () => ({ useAuth: () => mockAuth }));

const reportFixture = (facilityId = "facility-1") => ({
  facilityId,
  tasks: { total: 11, open: 10, overdue: 0, completedLast7d: 0 },
  compliance: { totalLogs: 0, missedLast7d: null, byType: {} },
  team: { totalMembers: 5, byRole: {} },
  automation: { policiesEnabled: 0, triggersLast7d: 0 }
});
const packetFixture = () => ({
  success: true as const,
  exportType: "facility_compliance_packet" as const,
  facilityId: "facility-1",
  facilityName: "Viewer Facility",
  generatedAt: "2026-10-04T00:00:00.000Z",
  counts: { auditLogs: 1, sopRuns: 1 },
  filters: {},
  collections: { auditLogs: [{}], sopRuns: [{}] }
});

jest.mock("expo-router", () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => ({ manualCsv: mockManualCsv })
}));

jest.mock("@/state/useFacility", () => ({
  useFacility: () => ({
    selectedId: mockFacilityId,
    selected: mockDuplicateName ? jest.requireActual("@/features/facility/facilityChoiceLabel").labelFacilityChoices([
      { id: mockFacilityId, name: "Viewer Facility" },
      { id: "site-other", name: "viewer facility" }
    ])[0] : {
      id: mockFacilityId,
      canonicalFacilityId: mockFacilityCanonicalId,
      name: "Viewer Facility"
    }
  })
}));

jest.mock("@/entitlements", () => ({
  CAPABILITY_KEYS: { EXPORT_COMPLIANCE: "EXPORT_COMPLIANCE", PLANTS_WRITE: "PLANTS_WRITE" },
  useEntitlements: () => ({
    can: (key: string) => key === "PLANTS_WRITE" ? mockCanWrite : mockCanExport,
    facilityId: mockEntitlementFacilityId,
    facilityRole: mockRole
  })
}));

jest.mock("@/api/reports", () => ({
  getFacilityReport: jest.fn()
}));

jest.mock("@/api/complianceExport", () => ({
  getFacilityComplianceExport: jest.fn()
}));

jest.mock("@/hooks/useApiErrorHandler", () => ({
  useApiErrorHandler: () => mockApiErrorState
}));

jest.mock("@/components/InlineError", () => ({ InlineError: () => null }));
jest.mock("@/components/forms/CalendarDateField", () => {
  const { TextInput } = require("react-native");
  return {
    __esModule: true,
    default: ({
      accessibilityLabel,
      onChange,
      value
    }: {
      accessibilityLabel: string;
      onChange: (value: string) => void;
      value: string;
    }) => (
      <TextInput
        accessibilityLabel={accessibilityLabel}
        value={value}
        onChangeText={onChange}
      />
    )
  };
});
jest.mock("@/components/ScreenBoundary", () => {
  const React = require("react");
  const { View } = require("react-native");
  return {
    ScreenBoundary: (props: any) => {
      mockScreenBoundaryProps = props;
      return React.createElement(View, null, props.children);
    }
  };
});

describe("FacilityReportsTab viewer access", () => {
  beforeEach(() => {
    mockReportsFocused = true;
    jest.clearAllMocks();
    mockCanExport = false;
    mockCanWrite = false;
    mockManualCsv = undefined;
    mockScreenBoundaryProps = null;
    mockAuth = { user: { id: "qa-owner" }, token: "test-token" };
    mockDuplicateName = false;
    mockFacilityId = "facility-1";
    mockFacilityCanonicalId = undefined;
    mockEntitlementFacilityId = "facility-1";
    mockRole = "VIEWER";
    jest.mocked(getFacilityReport).mockReset().mockResolvedValue(reportFixture());
    jest
      .mocked(getFacilityComplianceExport)
      .mockReset()
      .mockResolvedValue(packetFixture());
  });

  it("keeps compliance export hidden for a viewer", async () => {
    const screen = render(<FacilityReportsTab />);
    expect(screen.getByLabelText("Loading facility reports").props).toMatchObject({
      accessibilityLiveRegion: "polite",
      accessibilityRole: "progressbar"
    });
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    await waitFor(() =>
      expect(
        screen.getByRole("header", { name: "Facility Reports" }).props["aria-level"]
      ).toBe(1)
    );
    expect(screen.queryByLabelText("Export compliance packet")).toBeNull();
    expect(
      screen.getByLabelText("Refresh facility reports").props.accessibilityState
    ).toMatchObject({ busy: false, disabled: false });
    expect(mockScreenBoundaryProps).toMatchObject({
      showBack: true,
      backFallbackHref: "/home/facility/dashboard"
    });
  });

  it("keeps a dispatched web file alive and releases it on replacement, scope exit and failure", async () => {
    mockCanExport = true;
    const previousDocument = Object.getOwnPropertyDescriptor(globalThis, "document");
    const previousCreate = Object.getOwnPropertyDescriptor(URL, "createObjectURL");
    const previousRevoke = Object.getOwnPropertyDescriptor(URL, "revokeObjectURL");
    const revoke = jest.fn();
    const click = jest.fn();
    const remove = jest.fn();
    Object.defineProperty(globalThis, "document", {
      configurable: true,
      value: {
        createElement: () => ({ href: "", download: "", click, remove }),
        body: { appendChild: jest.fn() }
      }
    });
    Object.defineProperty(URL, "createObjectURL", {
      configurable: true,
      value: jest
        .fn()
        .mockReturnValueOnce("blob:packet-1")
        .mockReturnValueOnce("blob:packet-2")
        .mockReturnValueOnce("blob:packet-3")
    });
    Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: revoke });
    let screen: ReturnType<typeof render> | undefined;
    try {
      screen = render(<FacilityReportsTab />);
      await screen.findByText("Tasks");
      fireEvent.press(screen.getByLabelText("Export compliance packet"));
      await screen.findByText(/Download requested:/);
      expect(click).toHaveBeenCalledTimes(1);
      expect(remove).toHaveBeenCalledTimes(1);
      expect(revoke).not.toHaveBeenCalled();
      expect(screen.queryByText(/Export ready/)).toBeNull();
      fireEvent.press(screen.getByLabelText("Export compliance packet"));
      await waitFor(() => expect(click).toHaveBeenCalledTimes(2));
      expect(revoke.mock.calls).toEqual([["blob:packet-1"]]);
      mockAuth = { user: { id: "another-owner" }, token: "another-session" };
      screen.rerender(<FacilityReportsTab />);
      expect(revoke.mock.calls).toEqual([["blob:packet-1"], ["blob:packet-2"]]);
      expect(screen.queryByText(/Download requested:/)).toBeNull();
      click.mockImplementationOnce(() => {
        throw new Error("Browser download unavailable");
      });
      fireEvent.press(screen.getByLabelText("Export compliance packet"));
      await waitFor(() => expect(revoke).toHaveBeenCalledWith("blob:packet-3"));
      expect(revoke.mock.calls).toEqual([
        ["blob:packet-1"],
        ["blob:packet-2"],
        ["blob:packet-3"]
      ]);
      expect(screen.queryByText(/Download requested:/)).toBeNull();
      expect(screen.queryByRole("header", { name: "Export packet coverage" })).toBeNull();
    } finally {
      screen?.unmount();
      for (const [target, key, descriptor] of [
        [globalThis, "document", previousDocument],
        [URL, "createObjectURL", previousCreate],
        [URL, "revokeObjectURL", previousRevoke]
      ] as const) {
        if (descriptor) Object.defineProperty(target, key, descriptor);
        else Reflect.deleteProperty(target, key);
      }
    }
  });

  it("prevents duplicate compliance exports and announces the completed packet", async () => {
    mockCanExport = true;
    let finishExport: ((value: any) => void) | undefined;
    jest.mocked(getFacilityComplianceExport).mockImplementation(
      () =>
        new Promise((resolve) => {
          finishExport = resolve;
        })
    );
    const screen = render(<FacilityReportsTab />);
    await waitFor(() =>
      expect(screen.getByRole("header", { name: "Facility Reports" })).toBeTruthy()
    );
    const exportButton = screen.getByLabelText("Export compliance packet");

    fireEvent.press(exportButton);
    fireEvent.press(exportButton);

    expect(getFacilityComplianceExport).toHaveBeenCalledTimes(1);
    expect(
      screen.getByLabelText("Export compliance packet").props.accessibilityState
    ).toMatchObject({ busy: true, disabled: true });
    finishExport?.({
      ...packetFixture(),
      facilityName: "Viewer Facility",
      generatedAt: "2026-08-11T00:00:00.000Z",
      counts: { auditLogs: 1, sopRuns: 1 },
      evidenceSummary: {
        sopRuns: {
          totalRuns: 1,
          completedRuns: 1,
          inProgressRuns: 0,
          totalSteps: 1,
          doneSteps: 1,
          skippedSteps: 0,
          pendingSteps: 0,
          runsMissingSteps: 0
        },
        deviations: {
          totalDeviations: 0,
          openDeviations: 0,
          resolvedDeviations: 0,
          cancelledDeviations: 0
        }
      }
    });

    const feedback = await screen.findByText("Export ready with 2 records.");
    expect(feedback.props.accessibilityLiveRegion).toBe("polite");
    expect(screen.getByRole("header", { name: "Export packet coverage" })).toBeTruthy();
  });

  it("keeps first-load failure unknown and recovers through single-flight Retry", async () => {
    jest.mocked(getFacilityReport).mockRejectedValueOnce(new Error("offline"));
    const screen = render(<FacilityReportsTab />);
    await screen.findByText("Report unavailable");
    expect(screen.queryByText("No report available")).toBeNull();
    expect(screen.queryByRole("header", { name: "Tasks" })).toBeNull();
    let finish: any;
    jest.mocked(getFacilityReport).mockImplementationOnce(
      () =>
        new Promise((r) => {
          finish = r;
        })
    );
    fireEvent.press(screen.getByLabelText("Refresh facility reports"));
    fireEvent.press(screen.getByLabelText("Refresh facility reports"));
    expect(getFacilityReport).toHaveBeenCalledTimes(2);
    await act(async () => {
      finish(reportFixture());
    });
    expect(screen.getByText("11")).toBeTruthy();
    expect(screen.queryByText("Report unavailable")).toBeNull();
  });

  it("retains a labeled summary after failed refresh and clears the label on recovery", async () => {
    const screen = render(<FacilityReportsTab />);
    await screen.findByText("11");
    jest.mocked(getFacilityReport).mockRejectedValueOnce(new Error("offline"));
    fireEvent.press(screen.getByLabelText("Refresh facility reports"));
    await screen.findByText("Retry");
    expect(screen.getByText("11")).toBeTruthy();
    expect(screen.getByText(/Previously loaded report/)).toBeTruthy();
    await waitFor(() =>
      expect(
        screen.getByLabelText("Refresh facility reports").props.accessibilityState.busy
      ).toBe(false)
    );
    await act(async () => {
      fireEvent.press(screen.getByLabelText("Refresh facility reports"));
    });
    await waitFor(() =>
      expect(screen.queryByText(/Previously loaded report/)).toBeNull()
    );
  });

  it.each([
    {},
    { ...reportFixture(), facilityId: "other" },
    { ...reportFixture(), tasks: { total: -1 } }
  ])("rejects malformed or wrong-Facility summaries", async (value) => {
    jest.mocked(getFacilityReport).mockResolvedValueOnce(value as any);
    const screen = render(<FacilityReportsTab />);
    await screen.findByText("Report unavailable");
    expect(screen.queryByRole("header", { name: "Tasks" })).toBeNull();
  });

  it.each(["account", "session", "facility", "role", "capability"])(
    "discards late reads and exports after a %s change",
    async (kind) => {
      mockCanExport = true;
      let finishReport: any;
      let finishExport: any;
      jest.mocked(getFacilityReport).mockImplementationOnce(
        () =>
          new Promise((r) => {
            finishReport = r;
          })
      );
      jest.mocked(getFacilityComplianceExport).mockImplementationOnce(
        () =>
          new Promise((r) => {
            finishExport = r;
          })
      );
      const screen = render(<FacilityReportsTab />);
      fireEvent.press(screen.getByLabelText("Export compliance packet"));
      if (kind === "account") mockAuth = { ...mockAuth, user: { id: "new-user" } };
      if (kind === "session") mockAuth = { ...mockAuth, token: "new-token" };
      if (kind === "facility") mockFacilityId = "facility-2";
      if (kind === "role") mockRole = "STAFF";
      if (kind === "capability") mockCanExport = false;
      jest.mocked(getFacilityReport).mockResolvedValue({
        ...reportFixture(mockFacilityId),
        tasks: { ...reportFixture().tasks, total: 22 }
      });
      screen.rerender(<FacilityReportsTab />);
      await screen.findByText("22");
      await act(async () => {
        finishReport(reportFixture());
        finishExport(packetFixture());
      });
      expect(screen.queryByText("11")).toBeNull();
      expect(screen.queryByRole("header", { name: "Export packet coverage" })).toBeNull();
      expect(screen.queryByText(/Export ready/)).toBeNull();
    }
  );

  it("removes earlier export success during a retry and does not retain it after failure", async () => {
    mockCanExport = true;
    const screen = render(<FacilityReportsTab />);
    await screen.findByText("11");
    fireEvent.press(screen.getByLabelText("Export compliance packet"));
    await screen.findByText("Export ready with 2 records.");
    jest.mocked(getFacilityComplianceExport).mockRejectedValueOnce(new Error("offline"));
    fireEvent.press(screen.getByLabelText("Export compliance packet"));
    await waitFor(() =>
      expect(
        screen.getByLabelText("Export compliance packet").props.accessibilityState.busy
      ).toBe(false)
    );
    expect(screen.queryByText(/Export ready/)).toBeNull();
    expect(screen.queryByRole("header", { name: "Export packet coverage" })).toBeNull();
    expect(screen.getByText("11")).toBeTruthy();
  });

  it.each([
    {},
    { ...packetFixture(), facilityId: "other" },
    { ...packetFixture(), generatedAt: "bad" },
    { ...packetFixture(), counts: { auditLogs: -1 } }
  ])("rejects invalid export metadata", async (packet) => {
    mockCanExport = true;
    jest.mocked(getFacilityComplianceExport).mockResolvedValueOnce(packet as any);
    const screen = render(<FacilityReportsTab />);
    await screen.findByText("11");
    fireEvent.press(screen.getByLabelText("Export compliance packet"));
    await waitFor(() =>
      expect(
        screen.getByLabelText("Export compliance packet").props.accessibilityState.busy
      ).toBe(false)
    );
    expect(screen.queryByText(/Export ready/)).toBeNull();
  });

  describe("Maryland Plants Location CSV", () => {
    let restorePlatform: () => void;

    beforeEach(() => {
      const previous = Object.getOwnPropertyDescriptor(Platform, "OS");
      Object.defineProperty(Platform, "OS", { configurable: true, value: "web" });
      restorePlatform = () => {
        if (previous) Object.defineProperty(Platform, "OS", previous);
        else Reflect.deleteProperty(Platform, "OS");
      };
      mockRole = "OWNER";
      mockCanExport = true;
    });

    afterEach(() => {
      restorePlatform();
    });

    function openForm(screen: ReturnType<typeof render>) {
      fireEvent.press(screen.getByRole("button", { name: "Prepare a manual CSV" }));
    }

    it("blocks duplicate whole-plant harvest rows and keeps both weights editable", async () => {
      const screen = render(<FacilityReportsTab />);
      await act(async () => {
        await Promise.resolve();
        await Promise.resolve();
      });
      await screen.findByText("Tasks");
      await openForm(screen);
      const press = (name: string) => fireEvent.press(screen.getByRole("button", { name }));
      const enter = (field: string, value: string) =>
        fireEvent.changeText(screen.getByLabelText(field), value);
      await press("Harvest Plants");
      for (const index of [1, 2]) {
        if (index === 2) await press("Add row");
        const row = "Row " + index + " ";
        await enter(row + "Plant", "0001");
        await enter(row + "Weight", index === 1 ? "1.20" : "0.80");
        await enter(row + "Unit of weight", "Grams");
        await enter(row + "Drying location", "A");
        await enter(row + "Actual date", "2026-12-20");
      }
      await press("Preview CSV");
      expect(screen.getByText("Row 2: This plant is already listed for whole-plant harvest in row 1. Use one row per plant.")).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Download CSV" })).toBeNull();
      expect(screen.getByLabelText("Row 1 Weight").props.value).toBe("1.20");
      expect(screen.getByLabelText("Row 2 Weight").props.value).toBe("0.80");
      await enter("Row 2 Plant", "001");
      await press("Preview CSV");
      expect(screen.getByText("Preview 2 rows")).toBeTruthy();
      expect(screen.getByRole("button", { name: "Download CSV" })).toBeDisabled();
      expect(getFacilityComplianceExport).not.toHaveBeenCalled();
    });

    it("rejects a later whole-plant repeat without changing distinct plant labels", () => {
      const first = {
        Plant: "0001", Weight: "1.20", UnitOfWeight: "Grams",
        DryingLocation: "A", ActualDate: "2026-12-20"
      };
      const second = { ...first, Plant: "001" };
      expect(() => buildMarylandCsv("harvest", [first, second, { ...first, Weight: "0.80" }]))
        .toThrow(/Row 3: .*whole-plant harvest in row 1/);
      expect(buildMarylandCsv("harvest", [first, second]).split("\r\n").slice(1)).toEqual([
        "0001,1.20,Grams,A,,,,2026-12-20", "001,1.20,Grams,A,,,,2026-12-20"
      ]);
    });

    it("preserves separate manicure rows for the same plant", () => {
      const first = {
        Plant: "0001", Weight: "1.20", UnitOfWeight: "Grams",
        DryingLocation: "A", ActualDate: "2026-12-20", PlantCount: "1"
      };
      expect(buildMarylandCsv("manicure", [first, { ...first, Weight: "0.80" }]).split("\r\n")).toEqual([
        "Plant,Weight,UnitOfWeight,DryingLocation,DryingSublocation,HarvestName,PatientLicenseNumber,ActualDate,PlantCount",
        "0001,1.20,Grams,A,,,,2026-12-20,1", "0001,0.80,Grams,A,,,,2026-12-20,1"
      ]);
    });

    it("keeps conflicting growth tags editable until corrected and requires fresh review", async () => {
      const screen = await render(<FacilityReportsTab />);
      await screen.findByText("Tasks");
      await openForm(screen);
      const press = (name: string) => fireEvent.press(screen.getByRole("button", { name }));
      const enter = (field: string, value: string) =>
        fireEvent.changeText(screen.getByLabelText(field), value);
      await press("Plants Growth Phase");
      for (const index of [1, 2]) {
        if (index === 2) await press("Add row");
        const row = "Row " + index + " ";
        await enter(row + "Plant label", "000" + index);
        await enter(row + "New tag", index === 1 ? "0002" : "0004");
        await enter(row + "Growth phase", "Flowering");
        await enter(row + "New location", "Room A");
        await enter(row + "Growth date", "2028-02-29");
      }
      await press("Preview CSV");
      expect(screen.getByText("Row 1: New tag is the current plant label in row 2. Enter a different tag.")).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Download CSV" })).toBeNull();
      expect(screen.getByLabelText("Row 2 New tag").props.value).toBe("0004");
      await enter("Row 1 New tag", "0003");
      await press("Preview CSV");
      expect(screen.getByText("Preview 2 rows")).toBeTruthy();
      expect(screen.getByText("New tag: 0003")).toBeTruthy();
      expect(screen.getByRole("button", { name: "Download CSV" })).toBeDisabled();
      expect(getFacilityComplianceExport).not.toHaveBeenCalled();
    });

    it("rejects reused labels and replacement tags in either row order without exporting a partial file", () => {
      const change = (Label: string, NewTag: string) => ({
        Label, NewTag, GrowthPhase: "Flowering", NewLocation: "Room A", GrowthDate: "2028-02-29"
      });
      const one = change("0001", "0003");
      for (const rows of [
        [change("0001", "0001")],
        [one, change("0001", "0004")],
        [one, change("0002", "0003")],
        [one, change("0003", "0004")],
        [change("0003", "0004"), one],
        [change("0001", "0002"), change("0002", "0001")]
      ]) {
        expect(() => buildMarylandCsv("tagged", rows)).toThrow(/Row [12]:/);
      }
      expect(buildMarylandCsv("tagged", [one, change("001", "003")]).split("\r\n").slice(1)).toEqual([
        "0001,0003,Flowering,Room A,,2028-02-29", "001,003,Flowering,Room A,,2028-02-29"
      ]);
    });

    it("rejects repeated starting tags while preserving distinct groups in one batch", () => {
      const group = { Name: "Batch A", Count: "2", StartingTag: "0005",
        GrowthPhase: "Flowering", NewLocation: "Room A", GrowthDate: "2028-02-29" };
      expect(() => buildMarylandCsv("immature", [group, { ...group, Count: "1" }]))
        .toThrow("Row 2: Starting tag is already used in row 1. Enter a different tag.");
      expect(buildMarylandCsv("immature", [group, { ...group, StartingTag: "0010" }]).split("\r\n")).toHaveLength(3);
    });

    function enterFirstRow(screen: ReturnType<typeof render>) {
      fireEvent.changeText(screen.getByLabelText("Row 1 Plant label"), "00000123");
      fireEvent.changeText(screen.getByLabelText("Row 1 Location"), 'Room "A", North');
      fireEvent.changeText(screen.getByLabelText("Row 1 Actual move date"), "2026-12-05");
    }

    it.each(["OWNER", "MANAGER"])("opens the plant detail handoff for %s only after current report access", async (role) => {
      mockRole = role;
      mockCanWrite = true;
      mockManualCsv = "move";
      const screen = render(<FacilityReportsTab />);
      expect(screen.queryByText("Maryland Metrc Plants Location")).toBeNull();
      await screen.findByText("Maryland Metrc Plants Location");
      expect(screen.getByRole("button", { name: "Plants Location" }).props.accessibilityState).toMatchObject({ selected: true });
      expect(screen.getByLabelText("Row 1 Plant label").props.value).toBe("");
      expect(screen.getByLabelText("Row 1 Location").props.value).toBe("");
      expect(screen.getByLabelText("Row 1 Actual move date").props.value).toBe("");
      expect(screen.queryByRole("button", { name: "Download CSV" })).toBeNull();
      expect(mockRouter.setParams).toHaveBeenCalledTimes(1);
      expect(mockRouter.setParams).toHaveBeenCalledWith({ manualCsv: "" });
      expect(getFacilityComplianceExport).not.toHaveBeenCalled();
    });

    it.each([
      ["tagged", "Plants Growth Phase", "New tag"],
      ["manicure", "Manicure Plants", "Plant count"],
      ["harvest", "Harvest Plants", "Weight"]
    ])("plant CSV link selects %s after report access and opens blank", async (action, name, field) => {
      mockRole = "MANAGER";
      mockCanWrite = true;
      mockManualCsv = action;
      const screen = render(<FacilityReportsTab />);
      expect(screen.queryByText("Maryland Metrc " + name)).toBeNull();
      await screen.findByText("Maryland Metrc " + name);
      expect(screen.getByLabelText("Row 1 " + field).props.value).toBe("");
      expect(screen.getByLabelText(action === "tagged" ? "Row 1 Plant label" : "Row 1 Plant").props.value).toBe("");
      expect(screen.getByRole("button", { name }).props.accessibilityState.selected).toBe(true);
      expect(mockRouter.setParams.mock.calls).toEqual([[{ manualCsv: "" }]]);
      expect(screen.queryByRole("button", { name: "Download CSV" })).toBeNull();
      expect(getFacilityComplianceExport).not.toHaveBeenCalled();
    });

    it.each(["immature", "destruction", "unknown", "constructor"])(
      "plant CSV link ignores unsupported selector %s",
      async (selector) => {
        mockCanWrite = true;
        mockManualCsv = selector;
        const screen = render(<FacilityReportsTab />);
        await screen.findByRole("button", { name: "Prepare a manual CSV" });
        expect(screen.queryByText(/^Maryland Metrc /)).toBeNull();
        expect(mockRouter.setParams).not.toHaveBeenCalled();
        expect(getFacilityComplianceExport).not.toHaveBeenCalled();
      }
    );

    it("plant CSV link keeps an unsaved manicure when harvest is declined or superseded", async () => {
      mockCanWrite = true;
      mockManualCsv = "manicure";
      const screen = render(<FacilityReportsTab />);
      await screen.findByText("Maryland Metrc Manicure Plants");
      fireEvent.changeText(screen.getByLabelText("Row 1 Plant"), "draft-1");
      mockManualCsv = "harvest";
      screen.rerender(<FacilityReportsTab />);
      await screen.findByText("Discard the current rows and switch to Harvest Plants?");
      fireEvent.press(screen.getByRole("button", { name: "Keep editing" }));
      expect(screen.getByLabelText("Row 1 Plant").props.value).toBe("draft-1");
      mockManualCsv = "tagged";
      screen.rerender(<FacilityReportsTab />);
      await screen.findByText("Discard the current rows and switch to Plants Growth Phase?");
      mockManualCsv = "manicure";
      screen.rerender(<FacilityReportsTab />);
      expect(screen.queryByRole("button", { name: "Discard and switch" })).toBeNull();
      expect(screen.getByLabelText("Row 1 Plant").props.value).toBe("draft-1");
      expect(mockRouter.setParams).toHaveBeenCalledTimes(4);
      expect(getFacilityComplianceExport).not.toHaveBeenCalled();
    });

    it("plant CSV link cannot override a rejected server permission", async () => {
      mockCanWrite = true;
      mockManualCsv = "harvest";
      jest.mocked(getFacilityReport).mockResolvedValueOnce({
        ...reportFixture(), viewerAccess: { canPrepareMarylandCsv: false }
      });
      const screen = render(<FacilityReportsTab />);
      await screen.findByText("The plant CSV review is unavailable with the current Facility access.");
      expect(screen.queryByText("Maryland Metrc Harvest Plants")).toBeNull();
      expect(mockRouter.setParams).not.toHaveBeenCalled();
      expect(getFacilityComplianceExport).not.toHaveBeenCalled();
    });

    it("consumes the primary alias handoff and keeps refresh and later workspace entry blank", async () => {
      mockCanWrite = true;
      mockEntitlementFacilityId = "canonical-1";
      mockFacilityCanonicalId = "canonical-1";
      mockManualCsv = "move";
      const screen = render(<FacilityReportsTab />);
      await screen.findByText("Maryland Metrc Plants Location");
      enterFirstRow(screen);
      mockManualCsv = "";
      screen.rerender(<FacilityReportsTab />);
      fireEvent.press(screen.getByLabelText("Refresh facility reports"));
      fireEvent.press(screen.getByRole("button", { name: "Clear CSV and refresh" }));
      await waitFor(() => expect(screen.getByRole("button", { name: "Prepare a manual CSV" })).toBeTruthy());
      expect(screen.queryByText("Maryland Metrc Plants Location")).toBeNull();
      mockFacilityId = "facility-2";
      mockEntitlementFacilityId = "facility-2";
      mockFacilityCanonicalId = undefined;
      jest.mocked(getFacilityReport).mockResolvedValueOnce(reportFixture("facility-2"));
      screen.rerender(<FacilityReportsTab />);
      await waitFor(() => expect(screen.getByRole("button", { name: "Prepare a manual CSV" })).toBeTruthy());
      expect(screen.queryByText("Maryland Metrc Plants Location")).toBeNull();
      openForm(screen);
      expect(screen.getByLabelText("Row 1 Plant label").props.value).toBe("");
      expect(mockRouter.setParams).toHaveBeenCalledTimes(1);
    });

    it.each(["no write", "no export", "staff", "viewer", "secondary", "server denial", "failed report", "native", "ambiguous selector"])(
      "does not auto-open the plant move handoff for %s",
      async (reason) => {
        mockCanWrite = true;
        mockManualCsv = "move";
        if (reason === "no write") mockCanWrite = false;
        if (reason === "no export") mockCanExport = false;
        if (reason === "staff") mockRole = "STAFF";
        if (reason === "viewer") mockRole = "VIEWER";
        if (reason === "secondary") {
          mockEntitlementFacilityId = "other-facility";
          jest.mocked(getFacilityReport).mockResolvedValueOnce({
            ...reportFixture(), viewerAccess: { canPrepareMarylandCsv: true }
          });
        }
        if (reason === "server denial") jest.mocked(getFacilityReport).mockResolvedValueOnce({
          ...reportFixture(), viewerAccess: { canPrepareMarylandCsv: false }
        });
        if (reason === "failed report") jest.mocked(getFacilityReport).mockRejectedValueOnce(new Error("Unavailable"));
        if (reason === "native") Object.defineProperty(Platform, "OS", { configurable: true, value: "ios" });
        if (reason === "ambiguous selector") mockManualCsv = ["move", "harvest"];
        const screen = render(<FacilityReportsTab />);
        await waitFor(() => expect(screen.getByLabelText("Refresh facility reports")).toBeEnabled());
        expect(screen.queryByText("Maryland Metrc Plants Location")).toBeNull();
        expect(mockRouter.setParams).not.toHaveBeenCalled();
        expect(getFacilityComplianceExport).not.toHaveBeenCalled();
        if (reason === "no write" || reason === "secondary") {
          expect(screen.getByRole("button", { name: "Prepare a manual CSV" })).toBeTruthy();
        }
      }
    );

    it("keeps an existing populated CSV draft on the plant detail handoff until explicitly discarded", async () => {
      mockCanWrite = true;
      const screen = render(<FacilityReportsTab />);
      await screen.findByText("Tasks");
      openForm(screen);
      fireEvent.press(screen.getByRole("button", { name: "Harvest Plants" }));
      fireEvent.changeText(screen.getByLabelText("Row 1 Plant"), "existing-draft");
      mockManualCsv = "move";
      screen.rerender(<FacilityReportsTab />);
      expect(await screen.findByText("Discard the current rows and switch to Plants Location?")).toBeTruthy();
      mockManualCsv = "";
      screen.rerender(<FacilityReportsTab />);
      fireEvent.press(screen.getByRole("button", { name: "Keep editing" }));
      expect(screen.getByLabelText("Row 1 Plant").props.value).toBe("existing-draft");
      mockManualCsv = "move";
      screen.rerender(<FacilityReportsTab />);
      await screen.findByText("Discard the current rows and switch to Plants Location?");
      fireEvent.press(screen.getByRole("button", { name: "Discard and switch" }));
      expect(screen.getByText("Maryland Metrc Plants Location")).toBeTruthy();
      expect(screen.getByLabelText("Row 1 Plant label").props.value).toBe("");
      expect(mockRouter.setParams).toHaveBeenCalledTimes(2);
      expect(getFacilityComplianceExport).not.toHaveBeenCalled();
    });

    it.each([
      ["Move tagged plants", "Plants Location", "Location"],
      ["Change a tagged plant’s growth phase", "Plants Growth Phase", "New tag"],
      ["Change an immature batch’s growth phase", "Immature Plants Growth Phase", "Batch name"],
      ["Record a manicure", "Manicure Plants", "Plant count"],
      ["Record a harvest", "Harvest Plants", "Weight"]
    ])("opens the matching manual form for %s without exporting", async (task, form, field) => {
      const screen = render(<FacilityReportsTab />);
      await screen.findByText("Tasks");
      const press = (name: string) => fireEvent.press(screen.getByRole("button", { name }));
      expect(screen.queryByRole("button", { name: task })).toBeNull();
      press("External reporting options");
      expect(screen.getByText(/GrowPath does not submit/)).toBeTruthy();
      press(task);
      expect(screen.getByText("Maryland Metrc " + form)).toBeTruthy();
      expect(screen.getByLabelText("Row 1 " + field).props.value).toBe("");
      expect(screen.queryByRole("button", { name: "Download CSV" })).toBeNull();
      expect(screen.getByRole("button", { name: "Preview CSV" })).toBeEnabled();
      expect(getFacilityReport).toHaveBeenCalledTimes(1);
      expect(getFacilityComplianceExport).not.toHaveBeenCalled();
    });

    const fileAction = "Check a Plants Location CSV";
    const moveHeader = "Label,Location,Sublocation,ActualDate";
    const moveData = '000125,"Room ""A"", North",,2026-12-04';

    function syntheticFile(content: string | Uint8Array) {
      const bytes = typeof content === "string" ? new TextEncoder().encode(content) : content;
      return {
        name: "private-filename.csv",
        size: bytes.byteLength,
        arrayBuffer: jest.fn(async () => bytes.buffer)
      } as unknown as File;
    }

    function locationRow(Label: string, Location = 'Room "A", East') {
      return { Label, Location, Sublocation: "B1", ActualDate: "2026-12-05" };
    }

    async function checkParts(rows: ReturnType<typeof locationRow>[]) {
      const { parts, oversizedRow } = planLocationCheck(rows);
      expect(oversizedRow).toBeUndefined();
      const lines = [moveHeader];
      for (const part of parts) {
        const csv = buildMarylandCsv("move", rows.slice(part.start, part.end));
        const file = syntheticFile(csv);
        expect(file.size).toBeLessThanOrEqual(256 * 1024);
        expect(part.end - part.start).toBeLessThanOrEqual(1000);
        expect(await checkMarylandLocationFile(file)).toMatch(/passed GrowPath/);
        lines.push(...csv.split("\r\n").slice(1));
      }
      expect(lines.join("\r\n")).toBe(buildMarylandCsv("move", rows));
    }

    it("round trips exactly 1000 rows and the next row without dropping a label", async () => {
      const rows = Array.from({ length: 1000 }, (_, i) => locationRow(String(i).padStart(6, "0")));
      expect(planLocationCheck(rows).parts).toEqual([{ start: 0, end: 1000 }]);
      await checkParts(rows);
      rows.push(locationRow("001000"));
      expect(planLocationCheck(rows).parts).toEqual([{ start: 0, end: 1000 }, { start: 1000, end: 1001 }]);
      expect(await checkMarylandLocationFile(syntheticFile(buildMarylandCsv("move", rows)))).toMatch(/1,000/);
      await checkParts(rows);
      rows[1000] = rows[0];
      expect(() => planLocationCheck(rows)).toThrow(/Row 1001: Label must be unique/);
    });

    it("round trips 256 KiB and one byte over including escaping and UTF-8", async () => {
      const rows = [locationRow("00001"), locationRow("00002", 'Étage "B", 南')];
      const limit = 256 * 1024;
      rows[1].Location += "x".repeat(limit - syntheticFile(buildMarylandCsv("move", rows)).size);
      expect(syntheticFile(buildMarylandCsv("move", rows)).size).toBe(limit);
      expect(planLocationCheck(rows).parts).toHaveLength(1);
      await checkParts(rows);
      rows[1].Location += "x";
      const over = syntheticFile(buildMarylandCsv("move", rows));
      expect(over.size).toBe(limit + 1);
      expect(await checkMarylandLocationFile(over)).toMatch(/256 KB/);
      expect(planLocationCheck(rows).parts).toEqual([{ start: 0, end: 1 }, { start: 1, end: 2 }]);
      await checkParts(rows);
    });

    it("withholds every part when a single location row exceeds the byte limit", () => {
      const rows = [locationRow("1"), locationRow("2", "é".repeat(131072)), locationRow("3")];
      expect(planLocationCheck(rows)).toEqual({ parts: [], oversizedRow: 2 });
      expect(buildMarylandCsv("move", rows).split("\r\n")).toHaveLength(4);
    });

    async function withLocationDownload(
      check: (view: ReturnType<typeof render>, node: { download: string }, makeUrl: jest.Mock) => Promise<void>
    ) {
      const previousDocument = Object.getOwnPropertyDescriptor(globalThis, "document");
      const previousCreate = Object.getOwnPropertyDescriptor(URL, "createObjectURL");
      const previousRevoke = Object.getOwnPropertyDescriptor(URL, "revokeObjectURL");
      const revoke = jest.fn();
      const node = { href: "", download: "", click: jest.fn(), remove: jest.fn() };
      const makeUrl = jest.fn().mockReturnValue("blob:location");
      Object.defineProperty(globalThis, "document", {
        configurable: true,
        value: { createElement: () => node, body: { appendChild: jest.fn() } }
      });
      Object.defineProperty(URL, "createObjectURL", {
        configurable: true,
        value: makeUrl
      });
      Object.defineProperty(URL, "revokeObjectURL", {
        configurable: true,
        value: revoke
      });
      let screen: ReturnType<typeof render> | undefined;
      try {
        screen = render(<FacilityReportsTab />);
        await screen.findByText("Tasks");
        await check(screen, node, makeUrl);
      } finally {
        screen?.unmount();
        for (const [target, key, descriptor] of [
          [globalThis, "document", previousDocument],
          [URL, "createObjectURL", previousCreate],
          [URL, "revokeObjectURL", previousRevoke]
        ] as const) {
          if (descriptor) Object.defineProperty(target, key, descriptor);
          else Reflect.deleteProperty(target, key);
        }
      }
    }

    it("keeps the full location draft and requires fresh approval when part boundaries change", async () => {
      await withLocationDownload(async (view, node, makeUrl) => {
        const button = (name: string) => view.getByRole("button", { name });
        const press = (name: string) => fireEvent.press(button(name));
        const confirm = () => fireEvent.press(view.getByRole("checkbox", {
          name: "I reviewed the Facility, Maryland template and rows in this file."
        }));
        const enter = (key: string, value: string) => fireEvent.changeText(view.getByLabelText(key), value);
        openForm(view);
        enterFirstRow(view);
        const first = "東".repeat(44000);
        const second = "西".repeat(44000);
        enter("Row 1 Location", first);
        press("Add row");
        enter("Row 2 Plant label", "00000124");
        enter("Row 2 Location", second);
        enter("Row 2 Actual move date", "2026-12-06");
        press("Preview CSV");
        const p1 = "Download part 1 of 2 (row 1)";
        const p2 = "Download part 2 of 2 (row 2)";
        expect(button("Download full CSV")).toBeDisabled();
        expect(button(p1)).toBeDisabled();
        expect(button(p2)).toBeDisabled();
        expect(makeUrl).not.toHaveBeenCalled();
        confirm();
        press(p1);
        expect(node.download).toBe("maryland-plants-location-part-1-of-2.csv");
        const a = await makeUrl.mock.calls[0][0].text();
        press(p2);
        expect(node.download).toBe("maryland-plants-location-part-2-of-2.csv");
        const b = await makeUrl.mock.calls[1][0].text();
        for (const part of [a, b]) {
          expect(await checkMarylandLocationFile(syntheticFile(part))).toMatch(/^1 row passed/);
        }
        expect(view.getAllByText("Download requested")).toHaveLength(2);
        press("Download full CSV");
        expect(node.download).toBe("maryland-plants-location.csv");
        await expect(makeUrl.mock.calls[2][0].text()).resolves.toBe(a + b.slice(moveHeader.length));
        press("Edit rows");
        expect(view.getByLabelText("Row 1 Location").props.value).toBe(first);
        expect(view.getByLabelText("Row 2 Location").props.value).toBe(second);
        enter("Row 1 Location", "East");
        press("Preview CSV");
        expect(view.queryByText("Download requested")).toBeNull();
        expect(view.queryByRole("button", { name: p1 })).toBeNull();
        expect(button("Download CSV")).toBeDisabled();
        confirm();
        press("Download CSV");
        const revised = await makeUrl.mock.calls[3][0].text();
        expect(await checkMarylandLocationFile(syntheticFile(revised))).toMatch(/^2 rows passed/);
        expect(revised).toBe(moveHeader + "\r\n00000123,East,,2026-12-05\r\n00000124," + second + ",,2026-12-06");
        expect(getFacilityComplianceExport).not.toHaveBeenCalled();
      });
    });

    it("matches a rejected row to its numbered file and downloads only the corrected plant", async () => {
      await withLocationDownload(async (view, node, makeUrl) => {
        const button = (name: string) => view.getByRole("button", { name });
        const press = (name: string) => fireEvent.press(button(name));
        const confirm = () => fireEvent.press(view.getByRole("checkbox", {
          name: "I reviewed the Facility, Maryland template and rows in this file."
        }));
        const enter = (key: string, value: string) => fireEvent.changeText(view.getByLabelText(key), value);
        openForm(view);
        enterFirstRow(view);
        enter("Row 1 Location", "\u6771".repeat(44000));
        for (const row of [2, 3, 4]) {
          press("Add row");
          enter("Row " + row + " Plant label", "0000012" + (row + 2));
          enter("Row " + row + " Location", row === 3 ? "\u897f".repeat(44000) : "Room " + row);
          enter("Row " + row + " Actual move date", "2026-12-06");
        }
        press("Preview CSV");
        const fileRow = "Part 2 of 2, data row 1";
        expect(view.queryAllByText(fileRow).length).toBe(1);
        confirm();
        press("Download part 2 of 2 (rows 3–4)");
        expect(node.download).toBe("maryland-plants-location-part-2-of-2.csv");
        const part = await makeUrl.mock.calls[0][0].text();
        expect(part.split("\r\n").map((line: string) => line.split(",")[0]).slice(1)).toEqual(["00000125", "00000126"]);
        press("Correct rejected rows");
        expect(view.getByText(fileRow)).toBeTruthy();
        expect(view.getByText("Part 1 of 2, data row 2")).toBeTruthy();
        expect(view.getByText("Part 2 of 2, data row 2")).toBeTruthy();
        const select = () => fireEvent.press(view.getByRole("checkbox", {
          name: "Row 3 was rejected (" + fileRow + ")"
        }));
        select();
        press("Cancel and keep all rows");
        expect(view.getByText("Preview 4 rows")).toBeTruthy();
        press("Correct rejected rows");
        expect(button("Edit only selected rows")).toBeDisabled();
        select();
        press("Edit only selected rows");
        expect(view.getByLabelText("Row 1 Plant label").props.value).toBe("00000125");
        expect(view.queryByLabelText("Row 2 Plant label")).toBeNull();
        enter("Row 1 Location", "West");
        enter("Row 1 Sublocation (optional)", " \u2060");
        press("Preview CSV");
        expect(view.getByText("Row 1: Sublocation must be blank or contain text.")).toBeTruthy();
        expect(view.queryByRole("button", { name: "Download CSV" })).toBeNull();
        expect(view.getByLabelText("Row 1 Location").props.value).toBe("West");
        enter("Row 1 Sublocation (optional)", "");
        press("Preview CSV");
        expect(view.queryByText(fileRow)).toBeNull();
        expect(button("Download CSV")).toBeDisabled();
        expect(makeUrl).toHaveBeenCalledTimes(1);
        confirm();
        press("Download CSV");
        expect(node.download).toBe("maryland-plants-location.csv");
        await expect(makeUrl.mock.calls[1][0].text()).resolves.toBe(moveHeader + "\r\n00000125,West,,2026-12-06");
        expect(getFacilityComplianceExport).not.toHaveBeenCalled();
      });
    });

    function chooseLocationFile(screen: ReturnType<typeof render>, file: File) {
      const original = Object.getOwnPropertyDescriptor(globalThis, "document");
      const input = { type: "", accept: "", value: "", click: jest.fn(), files: [file],
        onchange: null as null | (() => Promise<void>) };
      const createElement = jest.fn(() => input);
      Object.defineProperty(globalThis, "document", { configurable: true, value: { createElement } });
      try {
        fireEvent.press(screen.getByRole("button", { name: fileAction }));
        expect(createElement).toHaveBeenCalledTimes(1);
        expect(createElement).toHaveBeenCalledWith("input");
        expect(input.type).toBe("file");
        expect(input.accept).toBe(".csv");
        expect(input.click).toHaveBeenCalledTimes(1);
        return input;
      } finally {
        if (original) Object.defineProperty(globalThis, "document", original);
        else Reflect.deleteProperty(globalThis, "document");
      }
    }

    it("checks an existing Plants Location file locally without replacing a manual draft", async () => {
      mockRole = "MANAGER";
      const screen = render(<FacilityReportsTab />);
      await screen.findByText("Tasks");
      const press = (name: string) => fireEvent.press(screen.getByRole("button", { name }));
      expect(screen.queryByRole("button", { name: fileAction })).toBeNull();
      press("External reporting options");
      expect(screen.getByText(/In testing · Plants Location file check/)).toBeTruthy();
      expect(screen.getByText(/does not upload the file/)).toBeTruthy();
      press("Move tagged plants");
      enterFirstRow(screen);
      openForm(screen);
      const file = syntheticFile(moveHeader + "\r\n" + moveData + "\r\n125,Room B,,2026-12-05\r\n");
      const picker = chooseLocationFile(screen, file);
      await act(async () => { await picker.onchange!(); });
      expect(screen.getByText("2 rows passed GrowPath’s file checks.")).toBeTruthy();
      expect(screen.queryByText(/private-filename|000125|Room B/)).toBeNull();
      expect(screen.queryByRole("button", { name: "Download CSV" })).toBeNull();
      openForm(screen);
      expect(screen.getByLabelText("Row 1 Plant label").props.value).toBe("00000123");
      expect(screen.queryByText(/passed GrowPath/)).toBeNull();
      expect(getFacilityReport).toHaveBeenCalledTimes(1);
      expect(getFacilityComplianceExport).not.toHaveBeenCalled();
      expect(mockRouter.push).not.toHaveBeenCalled();
    });

    it("rejects a stale Plants Location file picker when access is withdrawn", async () => {
      const screen = render(<FacilityReportsTab />);
      await screen.findByText("Tasks");
      fireEvent.press(screen.getByRole("button", { name: "External reporting options" }));
      const file = syntheticFile(moveHeader + "\n" + moveData);
      const picker = chooseLocationFile(screen, file);
      jest.mocked(getFacilityReport).mockResolvedValueOnce({
        ...reportFixture(), viewerAccess: { canPrepareMarylandCsv: false }
      });
      fireEvent.press(screen.getByLabelText("Refresh facility reports"));
      await waitFor(() => expect(screen.getByLabelText("Refresh facility reports")).toBeEnabled());
      await act(async () => { await picker.onchange!(); });
      expect(file.arrayBuffer).not.toHaveBeenCalled();
      expect(screen.queryByRole("button", { name: fileAction })).toBeNull();
      expect(getFacilityComplianceExport).not.toHaveBeenCalled();
    });

    it("ignores an earlier file result and clears it before checking another file", async () => {
      const screen = render(<FacilityReportsTab />);
      await screen.findByText("Tasks");
      fireEvent.press(screen.getByRole("button", { name: "External reporting options" }));
      const content = moveHeader + "\n" + moveData;
      const first = syntheticFile(content);
      let finish!: (value: ArrayBuffer) => void;
      first.arrayBuffer = () => new Promise<ArrayBuffer>((resolve) => { finish = resolve; });
      const earlier = chooseLocationFile(screen, first);
      let pending!: Promise<void>;
      act(() => { pending = earlier.onchange!(); });
      const next = chooseLocationFile(screen, syntheticFile(content + "\n" + moveData));
      await act(async () => { await next.onchange!(); });
      await act(async () => { finish(await syntheticFile(content).arrayBuffer()); await pending; });
      expect(screen.getByText("Row 2: Label must be unique in this file.")).toBeTruthy();
      expect(screen.queryByText(/passed GrowPath/)).toBeNull();
      chooseLocationFile(screen, syntheticFile(content));
      expect(screen.queryByText(/Label must be unique/)).toBeNull();
      expect(getFacilityComplianceExport).not.toHaveBeenCalled();
    });

    it.each<[string, string, RegExp]>([
      ["wrong header", "Plant,Location,Sublocation,ActualDate\n" + moveData, /columns in this order/],
      ["header only", moveHeader, /1 to 1,000/],
      ["extra column", moveHeader + "\n" + moveData + ",bad", /four fields/],
      ["bad quoting", moveHeader + '\n000125,"Room A,,2026-12-04', /valid CSV quoting/],
      ["invisible label", moveHeader + "\n \u2060\uFE0F,Room A,,2026-12-04", /Row 1: Label is required/],
      ["invisible location", moveHeader + "\n000125,\u200B,,2026-12-04", /Row 1: Location is required/],
      ["invisible sublocation", moveHeader + '\n000125,Room A," \u2060",2026-12-04', /Row 1: Sublocation must be blank or contain text/],
      ["empty label", moveHeader + "\n,Room A,,2026-12-04", /Row 1: Label is required/],
      ["invalid day", moveHeader + "\n000125,Room A,,2026-02-29", /valid calendar date/],
      ["too many rows", moveHeader + ("\n" + moveData).repeat(1001), /1 to 1,000/]
    ])("withholds a passing Plants Location file result for %s", async (_name, content, issue) => {
      const result = await checkMarylandLocationFile(syntheticFile(content));
      expect(result).toMatch(issue);
      expect(result).not.toMatch(/passed|000125|private-filename/);
    });

    it("refuses oversized and undecodable Plants Location files without exposing their contents", async () => {
      const file = syntheticFile("private");
      Object.defineProperty(file, "size", { value: 256 * 1024 + 1 });
      expect(await checkMarylandLocationFile(file)).toMatch(/256 KB/);
      expect(file.arrayBuffer).not.toHaveBeenCalled();
      expect(await checkMarylandLocationFile(syntheticFile(new Uint8Array([0xff])))).toMatch(/UTF-8/);
    });

    it("protects a collapsed review when a manager picks another reporting task", async () => {
      mockRole = "MANAGER";
      const screen = render(<FacilityReportsTab />);
      await screen.findByText("Tasks");
      const press = (name: string) => fireEvent.press(screen.getByRole("button", { name }));
      press("External reporting options");
      press("Move tagged plants");
      enterFirstRow(screen);
      press("Preview CSV");
      fireEvent.press(screen.getByRole("checkbox", { name: "I reviewed the Facility, Maryland template and rows in this file." }));
      press("Prepare a manual CSV");
      press("Record a harvest");
      expect(screen.getByText("Discard the current rows and switch to Harvest Plants?")).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Download CSV" })).toBeNull();
      press("Keep editing");
      expect(screen.getByText("Plant label: 00000123")).toBeTruthy();
      press("Prepare a manual CSV");
      press("Record a harvest");
      press("Discard and switch");
      expect(screen.getByText("Maryland Metrc Harvest Plants")).toBeTruthy();
      expect(screen.getByLabelText("Row 1 Plant").props.value).toBe("");
      expect(screen.queryByText("Plant label: 00000123")).toBeNull();
      expect(screen.queryByRole("button", { name: "Download CSV" })).toBeNull();
      expect(getFacilityComplianceExport).not.toHaveBeenCalled();
    });

    it("removes manual task shortcuts when refreshed report access is withdrawn", async () => {
      const screen = render(<FacilityReportsTab />);
      await screen.findByText("Tasks");
      fireEvent.press(screen.getByRole("button", { name: "External reporting options" }));
      expect(screen.getByRole("button", { name: "Record a harvest" })).toBeTruthy();
      jest.mocked(getFacilityReport).mockResolvedValueOnce({
        ...reportFixture(),
        viewerAccess: { canPrepareMarylandCsv: false }
      });
      fireEvent.press(screen.getByLabelText("Refresh facility reports"));
      await waitFor(() => expect(screen.getByLabelText("Refresh facility reports")).toBeEnabled());
      expect(screen.queryByRole("button", { name: "Record a harvest" })).toBeNull();
      expect(screen.queryByRole("button", { name: "Prepare a manual CSV" })).toBeNull();
      expect(getFacilityComplianceExport).not.toHaveBeenCalled();
    });

    it.each(["OWNER", "MANAGER"])(
      "opens manual preview for a capable %s",
      async (role) => {
        mockRole = role;
        const screen = render(<FacilityReportsTab />);
        await screen.findByText("Tasks");
        expect(screen.getByLabelText("Export compliance packet")).toBeTruthy();
        expect(screen.queryByText("Maryland Metrc Plants Location")).toBeNull();
        openForm(screen);
        expect(screen.getByText("Maryland Metrc Plants Location")).toBeTruthy();
        expect(screen.getByText("Workspace: Viewer Facility")).toBeTruthy();
        expect(screen.queryByRole("button", { name: "Download CSV" })).toBeNull();
      }
    );

    it.each([
      { role: "STAFF", capability: true, platform: "web" },
      { role: "VIEWER", capability: true, platform: "web" },
      { role: "OWNER", capability: false, platform: "web" },
      { role: "OWNER", capability: true, platform: "ios" }
    ])(
      "withholds manual CSV for $role, capability $capability on $platform",
      async ({ role, capability, platform }) => {
        mockRole = role;
        mockCanExport = capability;
        Object.defineProperty(Platform, "OS", { configurable: true, value: platform });
        const screen = render(<FacilityReportsTab />);
        await screen.findByText("Tasks");
        expect(screen.queryByRole("button", { name: "Prepare a manual CSV" })).toBeNull();
        const options = screen.queryByRole("button", { name: "External reporting options" });
        if (options) fireEvent.press(options);
        expect(screen.queryByRole("button", { name: "Move tagged plants" })).toBeNull();
        expect(screen.queryByRole("button", { name: fileAction })).toBeNull();
      }
    );

    const checks: {
      name: string;
      filename: string;
      fields: [string, string][];
      csv: string;
    }[] = [
      {
        name: "Plants Growth Phase",
        filename: "maryland-plants-growth-phase.csv",
        fields: [
          ["Plant label", "00017"], ["New tag", "00214"], ["Growth phase", "Vegetative"],
          ["New location", 'Room "A", West'], ["Growth date", "2028-02-29"]
        ],
        csv: 'Label,NewTag,GrowthPhase,NewLocation,NewSublocation,GrowthDate\r\n00017,00214,Vegetative,"Room ""A"", West",,2028-02-29'
      },
      {
        name: "Immature Plants Growth Phase",
        filename: "maryland-immature-plants-growth-phase.csv",
        fields: [
          ["Batch name", "Trial lot"], ["Count", "3"], ["Starting tag", "00021"],
          ["Growth phase", "Flowering"], ["New location", "South"],
          ["New sublocation (if applicable)", "A1"], ["Growth date", "2026-12-13"]
        ],
        csv: "Name,Count,StartingTag,GrowthPhase,NewLocation,NewSublocation,GrowthDate,PatientLicenseNumber\r\nTrial lot,3,00021,Flowering,South,A1,2026-12-13,"
      },
      {
        name: "Manicure Plants",
        filename: "maryland-manicure-plants.csv",
        fields: [
          ["Plant", "00005"], ["Weight", "50.10"], ["Unit of weight", "Grams"],
          ["Drying location", "Rack"], ["Actual date", "2026-12-06"], ["Plant count", "2"]
        ],
        csv: "Plant,Weight,UnitOfWeight,DryingLocation,DryingSublocation,HarvestName,PatientLicenseNumber,ActualDate,PlantCount\r\n00005,50.10,Grams,Rack,,,,2026-12-06,2"
      },
      {
        name: "Harvest Plants",
        filename: "maryland-harvest-plants.csv",
        fields: [
          ["Plant", "00001"], ["Weight", "15.03"], ["Unit of weight", "Grams"],
          ["Drying location", "Rack"], ["Drying sublocation (if applicable)", "02"],
          ["Harvest name (if applicable)", "Lot A"],
          ["Patient license number (if applicable)", "TEST-0007"], ["Actual date", "2026-12-06"]
        ],
        csv: "Plant,Weight,UnitOfWeight,DryingLocation,DryingSublocation,HarvestName,PatientLicenseNumber,ActualDate\r\n00001,15.03,Grams,Rack,02,Lot A,TEST-0007,2026-12-06"
      }
    ];

    it.each(checks)("blocks invisible fields in $name and keeps the rejected row editable", async (fixture) => {
      const view = render(<FacilityReportsTab />);
      await view.findByText("Tasks");
      openForm(view);
      const press = (name: string) => fireEvent.press(view.getByRole("button", { name }));
      const enter = (label: string, value: string) =>
        fireEvent.changeText(view.getByLabelText("Row 1 " + label), value);
      press(fixture.name);
      for (const [label, value] of fixture.fields) enter(label, value);
      press("Preview CSV");
      press("Correct rejected rows");
      fireEvent.press(view.getByRole("checkbox", { name: "Row 1 was rejected" }));
      press("Edit only selected rows");
      const [identity, original] = fixture.fields[0];
      const destination = fixture.fields.find(([label]) => label.endsWith("location"))!;
      enter(identity, " \u2060\uFE0F");
      enter(destination[0], "\u200B");
      press("Preview CSV");
      expect(view.getByText("Row 1: " + identity + " is required.")).toBeTruthy();
      expect(view.getByText("Row 1: " + destination[0] + " is required.")).toBeTruthy();
      expect(view.queryByRole("button", { name: "Download CSV" })).toBeNull();
      enter(identity, original);
      enter(destination[0], destination[1]);
      press("Preview CSV");
      expect(view.getByText(identity + ": " + original)).toBeTruthy();
      expect(view.getByRole("button", { name: "Download CSV" })).toBeDisabled();
      expect(getFacilityComplianceExport).not.toHaveBeenCalled();
    });

    it("blocks invisible fields in the writer without trimming valid labels or optional empty cells", () => {
      const row = {
        Label: "00017", NewTag: "00214", GrowthPhase: "Vegetative", NewLocation: "Étage 南",
        NewSublocation: "", GrowthDate: "2028-02-29"
      };
      expect(() => buildMarylandCsv("tagged", [row, { ...row, Label: "00018", NewTag: "\u200B" }]))
        .toThrow("Row 2: New tag is required.");
      expect(() => buildMarylandCsv("tagged", [{ ...row, NewSublocation: " \u2060" }]))
        .toThrow("Row 1: New sublocation must be blank or contain text.");
      expect(buildMarylandCsv("tagged", [row]).split("\r\n")[1])
        .toBe("00017,00214,Vegetative,Étage 南,,2028-02-29");
    });

    it.each(checks)("reviews and downloads only $name", async (fixture) => {
      const previousDocument = Object.getOwnPropertyDescriptor(globalThis, "document");
      const previousCreate = Object.getOwnPropertyDescriptor(URL, "createObjectURL");
      const previousRevoke = Object.getOwnPropertyDescriptor(URL, "revokeObjectURL");
      const revoke = jest.fn();
      const node = { href: "", download: "", click: jest.fn(), remove: jest.fn() };
      const makeUrl = jest.fn().mockReturnValue("blob:csv");
      Object.defineProperty(globalThis, "document", {
        configurable: true,
        value: { createElement: () => node, body: { appendChild: jest.fn() } }
      });
      Object.defineProperty(URL, "createObjectURL", {
        configurable: true,
        value: makeUrl
      });
      Object.defineProperty(URL, "revokeObjectURL", {
        configurable: true,
        value: revoke
      });
      let screen: ReturnType<typeof render> | undefined;
      try {
        screen = render(<FacilityReportsTab />);
        await screen.findByText("Tasks");
        openForm(screen);
        const view = screen;
        const press = (name: string) => fireEvent.press(view.getByRole("button", { name }));
        press(fixture.name);
        for (const [label, value] of fixture.fields) {
          fireEvent.changeText(view.getByLabelText("Row 1 " + label), value);
        }
        press("Preview CSV");
        expect(view.getByText("Maryland Metrc " + fixture.name)).toBeTruthy();
        expect(view.getByRole("button", { name: "Download CSV" })).toBeDisabled();
        const confirm = () => fireEvent.press(view.getByRole("checkbox", { name: "I reviewed the Facility, Maryland template and rows in this file." }));
        confirm();
        press("Edit rows");
        press("Preview CSV");
        expect(view.getByRole("button", { name: "Download CSV" })).toBeDisabled();
        expect(makeUrl).not.toHaveBeenCalled();
        confirm();
        press("Download CSV");
        expect(makeUrl).toHaveBeenCalledTimes(1);
        expect(node.click).toHaveBeenCalledTimes(1);
        expect(node.download).toBe(fixture.filename);
        await expect(makeUrl.mock.calls[0][0].text()).resolves.toBe(fixture.csv);
        expect(getFacilityComplianceExport).not.toHaveBeenCalled();
        press("Edit rows");
        press("Plants Location");
        press("Discard and switch");
        expect(revoke.mock.calls).toEqual([["blob:csv"]]);
        expect(view.getByLabelText("Row 1 Plant label").props.value).toBe("");
      } finally {
        screen?.unmount();
        for (const [target, key, descriptor] of [
          [globalThis, "document", previousDocument],
          [URL, "createObjectURL", previousCreate],
          [URL, "revokeObjectURL", previousRevoke]
        ] as const) {
          if (descriptor) Object.defineProperty(target, key, descriptor);
          else Reflect.deleteProperty(target, key);
        }
      }
    });

    it("keeps or discards current rows explicitly when changing CSV actions", async () => {
      const screen = render(<FacilityReportsTab />);
      await screen.findByText("Tasks");
      openForm(screen);
      const press = (name: string) => fireEvent.press(screen.getByRole("button", { name }));
      press("Harvest Plants");
      fireEvent.changeText(screen.getByLabelText("Row 1 Patient license number (if applicable)"), "TEST-0009");
      press("Manicure Plants");
      expect(screen.queryByRole("button", { name: "Preview CSV" })).toBeNull();
      press("Keep editing");
      expect(screen.getByLabelText("Row 1 Patient license number (if applicable)").props.value).toBe("TEST-0009");
      press("Manicure Plants");
      press("Discard and switch");
      expect(screen.getByLabelText("Row 1 Patient license number (if applicable)").props.value).toBe("");
      expect(screen.getByLabelText("Row 1 Plant count").props.value).toBe("");
    });

    it("blocks partial files when one manicure row is invalid", async () => {
      const screen = render(<FacilityReportsTab />);
      await screen.findByText("Tasks");
      openForm(screen);
      const press = (name: string) => fireEvent.press(screen.getByRole("button", { name }));
      press("Manicure Plants");
      press("Add row");
      for (const [label, value] of checks[2].fields) {
        for (const id of [1, 2]) fireEvent.changeText(screen.getByLabelText(`Row ${id} ${label}`), value);
      }
      fireEvent.changeText(screen.getByLabelText("Row 2 Plant count"), "1.2");
      fireEvent.changeText(screen.getByLabelText("Row 2 Weight"), "0.00");
      fireEvent.changeText(screen.getByLabelText("Row 2 Actual date"), "2026-02-29");
      press("Preview CSV");
      expect(screen.getByText(/Row 2: Plant count must be a positive whole number/)).toBeTruthy();
      expect(screen.getByText(/Row 2: Weight must be a positive weight/)).toBeTruthy();
      expect(screen.getByText(/Row 2: Actual date must be a valid calendar date/)).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Download CSV" })).toBeNull();
      for (const [label, value] of checks[2].fields) {
        fireEvent.changeText(screen.getByLabelText("Row 2 " + label), value);
      }
      press("Preview CSV");
      expect(screen.getByText("Preview 2 rows")).toBeTruthy();
    });

    it("prevents preview when a row is incomplete or a label repeats", async () => {
      const screen = render(<FacilityReportsTab />);
      await screen.findByText("Tasks");
      openForm(screen);
      fireEvent.press(screen.getByRole("button", { name: "Preview CSV" }));
      expect(screen.getByText("Row 1: Label is required.")).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Download CSV" })).toBeNull();
      enterFirstRow(screen);
      fireEvent.press(screen.getByRole("button", { name: "Add row" }));
      fireEvent.changeText(screen.getByLabelText("Row 2 Plant label"), "00000123");
      fireEvent.changeText(screen.getByLabelText("Row 2 Location"), "Room B");
      fireEvent.changeText(screen.getByLabelText("Row 2 Actual move date"), "2026-12-04");
      fireEvent.press(screen.getByRole("button", { name: "Preview CSV" }));
      expect(screen.getByText("Row 2: Label must be unique in this file.")).toBeTruthy();
      fireEvent.press(screen.getByRole("button", { name: "Remove row 2" }));
      fireEvent.press(screen.getByRole("button", { name: "Preview CSV" }));
      expect(screen.getByText("Preview 1 row")).toBeTruthy();
      expect(screen.getByRole("button", { name: "Download CSV" })).toBeDisabled();
    });

    it("keeps review navigation and internal JSON separate from the selected Facility CSV", async () => {
      const screen = render(<FacilityReportsTab />);
      await screen.findByText("Tasks");
      const button = (name: string) => screen.getByRole("button", { name });
      expect(button("Export compliance packet")).toBeEnabled();
      expect(screen.getByText(/Download evidence JSON for internal review/)).toBeTruthy();
      fireEvent.press(button("External reporting options"));
      expect(screen.getByText(/use the official reporting system/)).toBeTruthy();
      openForm(screen);
      enterFirstRow(screen);
      fireEvent.press(button("Preview CSV"));
      expect(screen.getByText("Plant label: 00000123")).toBeTruthy();
      expect(button("Download CSV")).toBeDisabled();
      fireEvent.press(button("External reporting options"));
      expect(screen.queryByText(/use the official reporting system/)).toBeNull();
      expect(button("Download CSV")).toBeDisabled();
      fireEvent.press(button("Review plants"));
      expect(mockRouter.push).toHaveBeenLastCalledWith("/home/facility/plants");
      fireEvent.press(button("Review compliance records"));
      expect(mockRouter.push).toHaveBeenLastCalledWith("/home/facility/compliance");
      expect(getFacilityComplianceExport).not.toHaveBeenCalled();
      expect(getFacilityReport).toHaveBeenCalledTimes(1);
    });

    it.each([
      ["Plants Location", ["Plant label", "Location", "Actual move date"]],
      ["Plants Growth Phase", ["Plant label", "New tag", "Growth phase", "New location", "Growth date"]],
      ["Immature Plants Growth Phase", ["Batch name", "Count", "Starting tag", "Growth phase", "New location", "Growth date"]],
      ["Manicure Plants", ["Plant", "Weight", "Unit of weight", "Drying location", "Actual date", "Plant count"]],
      ["Harvest Plants", ["Plant", "Weight", "Unit of weight", "Drying location", "Actual date"]]
    ] as [string, string[]][])("isolates rejected rows in %s and requires a fresh review", async (name, fields) => {
      const screen = render(<FacilityReportsTab />);
      await screen.findByText("Tasks");
      openForm(screen);
      const button = (label: string) => screen.getByRole("button", { name: label });
      const press = (label: string) => fireEvent.press(button(label));
      const choose = (id: number) => fireEvent.press(
        screen.getByRole("checkbox", { name: "Row " + id + " was rejected" })
      );
      press(name);
      for (let row = 1; row <= 3; row++) {
        if (row > 1) press("Add row");
        for (const field of fields) {
          const value = field.endsWith("date") ? "2026-12-05" :
            /count|^weight$/i.test(field) ? "1" : field === "New tag" ? "NEXT-" + row : "QA-" + row;
          fireEvent.changeText(screen.getByLabelText("Row " + row + " " + field), value);
        }
      }
      press("Preview CSV");
      fireEvent.press(screen.getByRole("checkbox", { name: "I reviewed the Facility, Maryland template and rows in this file." }));
      expect(button("Download CSV")).toBeEnabled();
      press("Correct rejected rows");
      expect(button("Edit only selected rows")).toBeDisabled();
      expect(screen.getByText(/cannot undo a filing/)).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Download CSV" })).toBeNull();
      choose(1);
      press("Cancel and keep all rows");
      expect(screen.getByText("Preview 3 rows")).toBeTruthy();
      expect(button("Download CSV")).toBeDisabled();
      press("Correct rejected rows");
      expect(button("Edit only selected rows")).toBeDisabled();
      choose(3);
      choose(2);
      choose(1);
      choose(2);
      press("Edit only selected rows");
      const key = fields[0];
      expect(screen.getByLabelText("Row 1 " + key).props.value).toBe("QA-1");
      expect(screen.getByLabelText("Row 2 " + key).props.value).toBe("QA-3");
      expect(screen.queryByLabelText("Row 3 " + key)).toBeNull();
      fireEvent.changeText(screen.getByLabelText("Row 1 " + key), "");
      press("Preview CSV");
      expect(screen.queryByRole("button", { name: "Download CSV" })).toBeNull();
      fireEvent.changeText(screen.getByLabelText("Row 1 " + key), "QA-corrected");
      press("Preview CSV");
      expect(screen.getByText("Preview 2 rows")).toBeTruthy();
      expect(screen.queryByText(/: QA-2$/)).toBeNull();
      expect(screen.getByText(key + ": QA-corrected")).toBeTruthy();
      expect(button("Download CSV")).toBeDisabled();
      expect(getFacilityReport).toHaveBeenCalledTimes(1);
      expect(getFacilityComplianceExport).not.toHaveBeenCalled();
    });

    it("keeps a duplicate workspace reference in review and outside the CSV and JSON", async () => {
      mockDuplicateName = true;
      const previousDocument = Object.getOwnPropertyDescriptor(globalThis, "document");
      const previousCreate = Object.getOwnPropertyDescriptor(URL, "createObjectURL");
      const previousRevoke = Object.getOwnPropertyDescriptor(URL, "revokeObjectURL");
      const revoke = jest.fn();
      const node = { href: "", download: "", click: jest.fn(), remove: jest.fn() };
      const makeUrl = jest
        .fn()
        .mockReturnValueOnce("blob:csv")
        .mockReturnValueOnce("blob:csv-retry")
        .mockReturnValueOnce("blob:json");
      Object.defineProperty(globalThis, "document", {
        configurable: true,
        value: { createElement: () => node, body: { appendChild: jest.fn() } }
      });
      Object.defineProperty(URL, "createObjectURL", {
        configurable: true,
        value: makeUrl
      });
      Object.defineProperty(URL, "revokeObjectURL", {
        configurable: true,
        value: revoke
      });
      let screen: ReturnType<typeof render> | undefined;
      try {
        screen = render(<FacilityReportsTab />);
        await screen.findByText("Tasks");
        openForm(screen);
        enterFirstRow(screen);
        fireEvent.press(screen.getByRole("button", { name: "Preview CSV" }));
        expect(screen.getByText("Workspace: Viewer Facility (workspace lity-1)")).toBeTruthy();
        expect(screen.getByText("Plant label: 00000123")).toBeTruthy();
        expect(screen.getByText("Sublocation: Blank")).toBeTruthy();
        expect(screen.getByText("Actual date: 2026-12-05")).toBeTruthy();
        expect(screen.getByRole("button", { name: "Download CSV" })).toBeDisabled();
        fireEvent.press(
          screen.getByRole("checkbox", { name: "I reviewed the Facility, Maryland template and rows in this file." })
        );
        fireEvent.press(screen.getByRole("button", { name: "Download CSV" }));
        expect(screen.getByText(/Check your browser’s downloads/)).toBeTruthy();
        expect(node.download).toBe("maryland-plants-location.csv");
        expect(node.href).toBe("blob:csv");
        const csvBlob = makeUrl.mock.calls[0][0];
        expect(csvBlob.type).toBe("text/csv;charset=utf-8");
        await expect(csvBlob.text()).resolves.toBe(
          'Label,Location,Sublocation,ActualDate\r\n00000123,"Room ""A"", North",,2026-12-05'
        );
        expect(getFacilityComplianceExport).not.toHaveBeenCalled();
        expect(revoke).not.toHaveBeenCalled();

        fireEvent.press(screen.getByRole("button", { name: "Edit rows" }));
        expect(screen.getByLabelText("Row 1 Plant label").props.value).toBe("00000123");
        fireEvent.press(screen.getByRole("button", { name: "Preview CSV" }));
        expect(screen.getByRole("button", { name: "Download CSV" })).toBeDisabled();
        fireEvent.press(
          screen.getByRole("checkbox", { name: "I reviewed the Facility, Maryland template and rows in this file." })
        );
        node.click.mockImplementationOnce(() => {
          throw new Error("Browser download unavailable");
        });
        fireEvent.press(screen.getByRole("button", { name: "Download CSV" }));
        expect(screen.getByRole("alert").props.children).toMatch(/Try again/);
        expect(revoke.mock.calls).toEqual([["blob:csv"], ["blob:csv-retry"]]);

        fireEvent.press(screen.getByLabelText("Export compliance packet"));
        await screen.findByText(/Download requested:/);
        expect(node.download).toBe("viewer-facility-compliance-export.json");
        expect(makeUrl.mock.calls[2][0].type).toBe("application/json");
        expect(await makeUrl.mock.calls[2][0].text()).not.toContain("workspace lity-1");
        expect(getFacilityComplianceExport).toHaveBeenCalledWith("facility-1");
      } finally {
        screen?.unmount();
        for (const [target, key, descriptor] of [
          [globalThis, "document", previousDocument],
          [URL, "createObjectURL", previousCreate],
          [URL, "revokeObjectURL", previousRevoke]
        ] as const) {
          if (descriptor) Object.defineProperty(target, key, descriptor);
          else Reflect.deleteProperty(target, key);
        }
      }
    });

    it("keeps dirty secondary edits until an explicit decision to clear and refresh", async () => {
      mockFacilityId = "facility-2";
      mockCanExport = false;
      mockRole = "VIEWER";
      const granted = { ...reportFixture(mockFacilityId), viewerAccess: { canPrepareMarylandCsv: true } };
      const reports = jest.mocked(getFacilityReport).mockResolvedValue(granted);
      const screen = render(<FacilityReportsTab />);
      await screen.findByText("Tasks");
      openForm(screen);
      enterFirstRow(screen);
      fireEvent.press(screen.getByLabelText("Refresh facility reports"));
      expect(screen.getByLabelText("Row 1 Plant label").props.value).toBe("00000123");
      expect(reports).toHaveBeenCalledTimes(1);
      fireEvent.press(screen.getByRole("button", { name: "Keep CSV draft" }));
      expect(screen.getByLabelText("Row 1 Location").props.value).toBe('Room "A", North');
      expect(screen.queryByRole("button", { name: "Clear CSV and refresh" })).toBeNull();
      fireEvent.press(screen.getByRole("button", { name: "Preview CSV" }));
      fireEvent.press(screen.getByRole("checkbox", { name: "I reviewed the Facility, Maryland template and rows in this file." }));
      expect(screen.getByRole("button", { name: "Download CSV" })).toBeEnabled();
      fireEvent.press(screen.getByLabelText("Refresh facility reports"));
      fireEvent.press(screen.getByRole("button", { name: "Clear CSV and refresh" }));
      await screen.findByRole("button", { name: "Prepare a manual CSV" });
      openForm(screen);
      expect(screen.getByLabelText("Row 1 Plant label").props.value).toBe("");
      expect(screen.queryByRole("button", { name: "Download CSV" })).toBeNull();
      expect(reports.mock.calls).toEqual([["facility-2"], ["facility-2"]]);
      expect(getFacilityComplianceExport).not.toHaveBeenCalled();
    });

    it("drops pending refresh consent after changing sites and ignores late replies", async () => {
      mockFacilityId = "facility-2";
      const granted = (id: string) => ({ ...reportFixture(id), viewerAccess: { canPrepareMarylandCsv: true } });
      let resolvePrevious!: (value: ReturnType<typeof granted>) => void;
      const reports = jest.mocked(getFacilityReport)
        .mockResolvedValueOnce(granted("facility-2"))
        .mockResolvedValueOnce(granted("facility-3"))
        .mockImplementationOnce(() => new Promise((resolve) => { resolvePrevious = resolve; }))
        .mockResolvedValueOnce(granted("facility-2"));
      const screen = render(<FacilityReportsTab />);
      await screen.findByText("Tasks");
      openForm(screen);
      enterFirstRow(screen);
      fireEvent.press(screen.getByLabelText("Refresh facility reports"));
      expect(screen.getByRole("button", { name: "Keep CSV draft" })).toBeEnabled();
      mockFacilityId = "facility-3";
      screen.rerender(<FacilityReportsTab />);
      await screen.findByText("Tasks");
      expect(screen.queryByRole("button", { name: "Clear CSV and refresh" })).toBeNull();
      openForm(screen);
      expect(screen.getByLabelText("Row 1 Plant label").props.value).toBe("");
      enterFirstRow(screen);
      fireEvent.press(screen.getByRole("button", { name: "Preview CSV" }));
      fireEvent.press(screen.getByRole("checkbox", { name: "I reviewed the Facility, Maryland template and rows in this file." }));
      fireEvent.press(screen.getByLabelText("Refresh facility reports"));
      fireEvent.press(screen.getByRole("button", { name: "Clear CSV and refresh" }));
      expect(screen.queryByRole("button", { name: "Download CSV" })).toBeNull();
      mockFacilityId = "facility-2";
      screen.rerender(<FacilityReportsTab />);
      await screen.findByText("Tasks");
      openForm(screen);
      fireEvent.changeText(screen.getByLabelText("Row 1 Plant label"), "new-draft");
      await act(async () => resolvePrevious(granted("facility-3")));
      expect(screen.getByLabelText("Row 1 Plant label").props.value).toBe("new-draft");
      expect(screen.queryByRole("button", { name: "Download CSV" })).toBeNull();
      expect(reports.mock.calls).toEqual([["facility-2"], ["facility-3"], ["facility-3"], ["facility-2"]]);
      expect(getFacilityComplianceExport).not.toHaveBeenCalled();
    });

    it("protects unsaved manual rows on browser reload and removes the warning on clear", async () => {
      const previousAdd = Object.getOwnPropertyDescriptor(window, "addEventListener");
      const previousRemove = Object.getOwnPropertyDescriptor(window, "removeEventListener");
      const listeners = new Set<(event: BeforeUnloadEvent) => void>();
      const dispatch = () => {
        const event = { preventDefault: jest.fn(), returnValue: true };
        listeners.forEach((listener) => listener(event as unknown as BeforeUnloadEvent));
        return event.preventDefault.mock.calls.length;
      };
      try {
        Object.defineProperty(window, "addEventListener", { configurable: true, value:
          (name: string, fn: (event: BeforeUnloadEvent) => void) => { if (name === "beforeunload") listeners.add(fn); } });
        Object.defineProperty(window, "removeEventListener", { configurable: true, value:
          (name: string, fn: (event: BeforeUnloadEvent) => void) => { if (name === "beforeunload") listeners.delete(fn); } });
        const screen = render(<FacilityReportsTab />);
        await screen.findByText("Tasks");
        openForm(screen);
        expect(dispatch()).toBe(0);
        fireEvent.changeText(screen.getByLabelText("Row 1 Plant label"), "unsaved");
        expect(dispatch()).toBe(1);
        fireEvent.changeText(screen.getByLabelText("Row 1 Plant label"), "");
        expect(dispatch()).toBe(0);
        enterFirstRow(screen);
        expect(dispatch()).toBe(1);
        screen.unmount();
        expect(dispatch()).toBe(0);
      } finally {
        if (previousAdd) Object.defineProperty(window, "addEventListener", previousAdd);
        else Reflect.deleteProperty(window, "addEventListener");
        if (previousRemove) Object.defineProperty(window, "removeEventListener", previousRemove);
        else Reflect.deleteProperty(window, "removeEventListener");
      }
    });

    it("discards draft values and confirmation when the selected Facility changes", async () => {
      mockFacilityCanonicalId = "facility-1-public";
      mockEntitlementFacilityId = "facility-1-public";
      const screen = render(<FacilityReportsTab />);
      await screen.findByText("Tasks");
      openForm(screen);
      enterFirstRow(screen);
      fireEvent.press(screen.getByRole("button", { name: "Preview CSV" }));
      fireEvent.press(screen.getByRole("checkbox", { name: "I reviewed the Facility, Maryland template and rows in this file." }));
      expect(screen.getByRole("button", { name: "Download CSV" })).toBeEnabled();

      mockFacilityId = "facility-2";
      mockFacilityCanonicalId = undefined;
      jest.mocked(getFacilityReport).mockResolvedValue(reportFixture("facility-2"));
      screen.rerender(<FacilityReportsTab />);
      await screen.findByText("Tasks");
      expect(screen.queryByRole("button", { name: "Prepare a manual CSV" })).toBeNull();
      expect(screen.queryByRole("button", { name: "Download CSV" })).toBeNull();

      mockEntitlementFacilityId = "facility-2";
      screen.rerender(<FacilityReportsTab />);
      await screen.findByRole("button", { name: "Prepare a manual CSV" });
      openForm(screen);
      expect(screen.getByLabelText("Row 1 Plant label").props.value).toBe("");

      mockFacilityId = "facility-1";
      mockFacilityCanonicalId = "facility-1-public";
      jest.mocked(getFacilityReport).mockResolvedValue(reportFixture());
      screen.rerender(<FacilityReportsTab />);
      await screen.findByText("Tasks");
      expect(screen.queryByRole("button", { name: "Prepare a manual CSV" })).toBeNull();

      mockEntitlementFacilityId = "facility-1-public";
      screen.rerender(<FacilityReportsTab />);
      await screen.findByRole("button", { name: "Prepare a manual CSV" });
      openForm(screen);
      expect(screen.getByLabelText("Row 1 Plant label").props.value).toBe("");
      enterFirstRow(screen);
      fireEvent.press(screen.getByRole("button", { name: "Preview CSV" }));
      expect(screen.getByRole("button", { name: "Download CSV" })).toBeDisabled();
    });

    it("checks the secondary role again on return and ignores the earlier file picker", async () => {
      mockCanExport = false;
      mockRole = "VIEWER";
      mockFacilityId = "facility-2";
      const reports = jest.mocked(getFacilityReport);
      const withRole = (allowed: boolean) => ({
        ...reportFixture(mockFacilityId), viewerAccess: { canPrepareMarylandCsv: allowed }
      });
      let reply!: (report: ReturnType<typeof withRole>) => void;
      reports.mockResolvedValueOnce(withRole(true))
        .mockImplementationOnce(() => new Promise(resolve => { reply = resolve; }));
      const screen = render(<FacilityReportsTab />);
      const options = { name: "External reporting options" };
      fireEvent.press(await screen.findByRole("button", options));
      const file = syntheticFile(moveHeader + "\n" + moveData);
      const picker = chooseLocationFile(screen, file);

      mockReportsFocused = false;
      screen.rerender(<FacilityReportsTab />);
      mockReportsFocused = true;
      screen.rerender(<FacilityReportsTab />);
      await act(async () => { await picker.onchange!(); });
      expect(file.arrayBuffer).not.toHaveBeenCalled();
      expect(screen.queryByRole("button", options)).toBeNull();
      expect(reports.mock.calls).toEqual([["facility-2"], ["facility-2"]]);
      await act(async () => reply(withRole(false)));
      await screen.findByText("Tasks");
      expect(screen.queryByRole("button", { name: "Prepare a manual CSV" })).toBeNull();
      expect(screen.queryByRole("button", { name: fileAction })).toBeNull();
      expect(screen.queryByText(/passed GrowPath/)).toBeNull();
      expect(getFacilityComplianceExport).not.toHaveBeenCalled();
    });

    it("does not carry a blocked plant shortcut to a different Facility", async () => {
      mockCanExport = false;
      mockCanWrite = false;
      mockRole = "VIEWER";
      mockFacilityId = "facility-2";
      mockManualCsv = "move";
      const reports = jest.mocked(getFacilityReport);
      reports.mockResolvedValueOnce({
        ...reportFixture(mockFacilityId), viewerAccess: { canPrepareMarylandCsv: true }
      });
      const screen = render(<FacilityReportsTab />);
      await screen.findByText("The plant CSV review is unavailable with the current Facility access.");
      expect(mockRouter.setParams).not.toHaveBeenCalled();
      mockFacilityId = "facility-1";
      mockCanExport = mockCanWrite = true;
      mockRole = "OWNER";
      reports.mockResolvedValueOnce(reportFixture(mockFacilityId));
      screen.rerender(<FacilityReportsTab />);
      await screen.findByRole("button", { name: "Prepare a manual CSV" });
      expect(screen.queryByText("Maryland Metrc Plants Location")).toBeNull();
      expect(screen.queryByText("The plant CSV review is unavailable with the current Facility access.")).toBeNull();
      expect(mockRouter.setParams.mock.calls).toEqual([[{ manualCsv: "" }]]);
      mockManualCsv = "";
      screen.rerender(<FacilityReportsTab />);
      mockManualCsv = "move";
      screen.rerender(<FacilityReportsTab />);
      await screen.findByText("Maryland Metrc Plants Location");
      expect(screen.getByLabelText("Row 1 Plant label").props.value).toBe("");
      expect(getFacilityComplianceExport).not.toHaveBeenCalled();
    });

    it("resets secondary approval and a confirmed file when the Facility alias changes", async () => {
      mockRole = "VIEWER";
      mockCanExport = false;
      mockFacilityId = "facility-2";
      mockFacilityCanonicalId = "canonical-a";
      const reports = jest.mocked(getFacilityReport);
      const granted = { ...reportFixture(mockFacilityId), viewerAccess: { canPrepareMarylandCsv: true } };
      reports.mockResolvedValueOnce(granted).mockResolvedValueOnce(granted);
      const screen = render(<FacilityReportsTab />);
      await screen.findByRole("button", { name: "Prepare a manual CSV" });
      openForm(screen);
      enterFirstRow(screen);
      fireEvent.press(screen.getByRole("button", { name: "Preview CSV" }));
      fireEvent.press(screen.getByRole("checkbox", { name: "I reviewed the Facility, Maryland template and rows in this file." }));
      expect(screen.getByRole("button", { name: "Download CSV" })).toBeEnabled();
      mockFacilityCanonicalId = "canonical-b";
      screen.rerender(<FacilityReportsTab />);
      await screen.findByRole("button", { name: "Prepare a manual CSV" });
      expect(screen.queryByRole("button", { name: "Download CSV" })).toBeNull();
      expect(reports).toHaveBeenCalledTimes(2);
      openForm(screen);
      expect(screen.getByLabelText("Row 1 Plant label").props.value).toBe("");
      expect(getFacilityComplianceExport).not.toHaveBeenCalled();
    });

    it("opens the selected secondary Facility file check and task shortcuts without JSON export", async () => {
      mockCanExport = false;
      mockRole = "VIEWER";
      mockFacilityId = "facility-2";
      mockManualCsv = "move";
      jest.mocked(getFacilityReport).mockResolvedValueOnce({
        ...reportFixture(mockFacilityId), viewerAccess: { canPrepareMarylandCsv: true }
      });
      const screen = render(<FacilityReportsTab />);
      const options = await screen.findByRole("button", { name: "External reporting options" });
      expect(options.props.accessibilityState.expanded).toBe(false);
      expect(screen.queryByLabelText("Export compliance packet")).toBeNull();
      expect(screen.queryByText("Review records before exporting")).toBeNull();
      expect(screen.queryByText("Maryland Metrc Plants Location")).toBeNull();
      expect(mockRouter.setParams).not.toHaveBeenCalled();
      fireEvent.press(options);
      expect(screen.getByRole("button", { name: "External reporting options" }).props.accessibilityState.expanded).toBe(true);
      for (const name of ["Move tagged plants", "Change a tagged plant’s growth phase",
        "Change an immature batch’s growth phase", "Record a manicure", "Record a harvest"]) {
        expect(screen.getByRole("button", { name })).toBeEnabled();
      }
      const file = syntheticFile(moveHeader + "\n" + moveData);
      const picker = chooseLocationFile(screen, file);
      await act(async () => { await picker.onchange!(); });
      expect(screen.getByText("1 row passed GrowPath’s file checks.")).toBeTruthy();
      fireEvent.press(screen.getByRole("button", { name: "Move tagged plants" }));
      expect(screen.getByLabelText("Row 1 Plant label").props.value).toBe("");
      expect(screen.queryByText(/private-filename|000125/)).toBeNull();
      expect(getFacilityReport).toHaveBeenCalledTimes(1);
      expect(getFacilityReport).toHaveBeenCalledWith("facility-2");
      expect(getFacilityComplianceExport).not.toHaveBeenCalled();
    });

    it("requires a fresh secondary report after a failed refresh before checking files", async () => {
      mockRole = "VIEWER";
      mockCanExport = false;
      mockFacilityId = "facility-2";
      const yes = { ...reportFixture(mockFacilityId), viewerAccess: { canPrepareMarylandCsv: true } };
      const reports = jest.mocked(getFacilityReport);
      reports.mockResolvedValueOnce(yes).mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(yes);
      const screen = render(<FacilityReportsTab />);
      const button = { name: "External reporting options" };
      fireEvent.press(await screen.findByRole("button", button));
      const file = syntheticFile(moveHeader + "\n" + moveData);
      const picker = chooseLocationFile(screen, file);
      fireEvent.press(screen.getByLabelText("Refresh facility reports"));
      expect(screen.queryByRole("button", button)).toBeNull();
      await screen.findByText("Retry");
      expect(screen.queryByRole("button", { name: fileAction })).toBeNull();
      expect(screen.queryByRole("button", button)).toBeNull();
      fireEvent.press(screen.getByLabelText("Refresh facility reports"));
      await screen.findByRole("button", { name: fileAction });
      await act(async () => { await picker.onchange!(); });
      expect(file.arrayBuffer).not.toHaveBeenCalled();
      expect(screen.queryByText(/passed GrowPath/)).toBeNull();
      expect(reports.mock.calls).toEqual([["facility-2"], ["facility-2"], ["facility-2"]]);
      expect(getFacilityComplianceExport).not.toHaveBeenCalled();
    });

    it("withholds secondary file options on absent, revoked or wrong Facility authority", async () => {
      mockRole = "VIEWER";
      mockCanExport = false;
      mockFacilityId = "facility-2";
      const reports = jest.mocked(getFacilityReport);
      reports.mockResolvedValueOnce(reportFixture(mockFacilityId))
        .mockResolvedValueOnce({ ...reportFixture(mockFacilityId), viewerAccess: { canPrepareMarylandCsv: true } })
        .mockResolvedValueOnce({ ...reportFixture(mockFacilityId), viewerAccess: { canPrepareMarylandCsv: false } })
        .mockResolvedValueOnce({ ...reportFixture("other"), viewerAccess: { canPrepareMarylandCsv: true } });
      const screen = render(<FacilityReportsTab />);
      await screen.findByText("Tasks");
      const button = { name: "External reporting options" };
      expect(screen.queryByRole("button", button)).toBeNull();
      const refresh = () => fireEvent.press(screen.getByLabelText("Refresh facility reports"));
      refresh();
      fireEvent.press(await screen.findByRole("button", button));
      expect(screen.getByRole("button", { name: fileAction })).toBeEnabled();
      refresh();
      await waitFor(() => expect(screen.getByLabelText("Refresh facility reports")).toBeEnabled());
      expect(screen.queryByRole("button", button)).toBeNull();
      expect(screen.queryByRole("button", { name: fileAction })).toBeNull();
      refresh();
      await screen.findByText("Retry");
      expect(screen.queryByRole("button", button)).toBeNull();
      expect(screen.queryByRole("button", { name: fileAction })).toBeNull();
      expect(getFacilityComplianceExport).not.toHaveBeenCalled();
    });

    it("uses current secondary Facility authority and discards late or withdrawn access", async () => {
      const reportWithAccess = (facilityId: string, canPrepareMarylandCsv: boolean) => ({
        ...reportFixture(facilityId),
        viewerAccess: { canPrepareMarylandCsv }
      });
      let finishPrevious!: (value: ReturnType<typeof reportWithAccess>) => void;
      let finishRefresh!: (value: ReturnType<typeof reportWithAccess>) => void;
      const getReport = jest.mocked(getFacilityReport);
      const prepareButton = { name: "Prepare a manual CSV" };

      mockCanExport = false;
      mockRole = "VIEWER";
      mockFacilityId = "facility-2";
      getReport.mockImplementationOnce(
        () => new Promise((resolve) => { finishPrevious = resolve; })
      );
      const screen = render(<FacilityReportsTab />);
      expect(screen.queryByRole("button", prepareButton)).toBeNull();

      mockFacilityId = "facility-3";
      getReport.mockResolvedValueOnce(reportWithAccess("facility-3", false));
      screen.rerender(<FacilityReportsTab />);
      await screen.findByText("Tasks");
      await act(async () => finishPrevious(reportWithAccess("facility-2", true)));
      expect(screen.queryByRole("button", prepareButton)).toBeNull();

      mockFacilityId = "facility-2";
      getReport.mockResolvedValueOnce(reportWithAccess("facility-2", true));
      screen.rerender(<FacilityReportsTab />);
      await screen.findByRole("button", prepareButton);
      openForm(screen);
      enterFirstRow(screen);
      fireEvent.press(screen.getByRole("button", { name: "Preview CSV" }));
      fireEvent.press(screen.getByRole("checkbox", { name: "I reviewed the Facility, Maryland template and rows in this file." }));
      expect(screen.getByRole("button", { name: "Download CSV" })).toBeEnabled();

      getReport.mockImplementationOnce(
        () => new Promise((resolve) => { finishRefresh = resolve; })
      );
      fireEvent.press(screen.getByLabelText("Refresh facility reports"));
      fireEvent.press(screen.getByRole("button", { name: "Clear CSV and refresh" }));
      expect(screen.queryByRole("button", { name: "Download CSV" })).toBeNull();
      expect(screen.queryByRole("button", prepareButton)).toBeNull();
      await act(async () => finishRefresh(reportWithAccess("facility-2", false)));
      expect(screen.queryByRole("button", prepareButton)).toBeNull();

      getReport.mockResolvedValueOnce(reportWithAccess("facility-2", true));
      fireEvent.press(screen.getByLabelText("Refresh facility reports"));
      await screen.findByRole("button", prepareButton);
      openForm(screen);
      expect(screen.getByLabelText("Row 1 Plant label").props.value).toBe("");
      enterFirstRow(screen);
      fireEvent.press(screen.getByRole("button", { name: "Preview CSV" }));
      expect(screen.getByRole("button", { name: "Download CSV" })).toBeDisabled();

      mockEntitlementFacilityId = "facility-2";
      getReport.mockResolvedValueOnce(reportWithAccess("facility-2", true));
      screen.rerender(<FacilityReportsTab />);
      await screen.findByText("Tasks");
      expect(screen.queryByRole("button", prepareButton)).toBeNull();
      expect(getFacilityComplianceExport).not.toHaveBeenCalled();
    });
  });
});
