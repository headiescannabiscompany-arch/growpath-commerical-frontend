import React from "react";
import { RefreshControl } from "react-native";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import { findEventHandler } from "@testing-library/react-native/dist/events/propagation";

import FacilityComplianceTab from "@/app/home/facility/(tabs)/compliance";
import { ApiError } from "@/api/apiRequest";

const mockRouter = { push: jest.fn(), replace: jest.fn() };
const mockClearError = jest.fn();
const mockHandleApiError = jest.fn();
const mockGetSOPTemplates = jest.fn();
const mockCreateDeviation = jest.fn();
const mockGetDeviations = jest.fn();
const mockResolveDeviation = jest.fn();
const mockApproveVerification = jest.fn();
const mockGetVerifications = jest.fn();
const mockRejectVerification = jest.fn();
const mockCreateAuditLog = jest.fn();
const mockListAuditLogs = jest.fn();
const mockWasteRequest = jest.fn();
const mockEntitlementState = {
  can: jest.fn((_capability?: string) => true),
  facilityRole: "OWNER"
};
let mockFacilityState: any;
let mockAuth = { user: { id: "qa-owner" }, token: "test-token" };
jest.mock("@/auth/AuthContext", () => ({ useAuth: () => mockAuth }));
jest.mock("@/api/apiRequest", () => ({
  ...jest.requireActual("@/api/apiRequest"),
  apiRequest: (...args: any[]) => mockWasteRequest(...args)
}));

jest.mock("expo-router", () => ({
  useRouter: () => mockRouter
}));

jest.mock("@/state/useFacility", () => ({
  useFacility: () => mockFacilityState
}));

jest.mock("@/entitlements", () => ({
  CAPABILITY_KEYS: {
    COMPLIANCE_READ: "COMPLIANCE_READ",
    COMPLIANCE_WRITE: "COMPLIANCE_WRITE",
    AUDIT_READ: "AUDIT_READ"
  },
  useEntitlements: () => mockEntitlementState
}));

jest.mock("@/hooks/useApiErrorHandler", () => ({
  useApiErrorHandler: () => ({
    error: null,
    handleApiError: mockHandleApiError,
    clearError: mockClearError,
    toInlineError: (error: any) => ({ message: error.message || "Unavailable" })
  })
}));

jest.mock("@/api/deviations", () => ({
  createDeviation: (...args: any[]) => mockCreateDeviation(...args),
  getDeviations: (...args: any[]) => mockGetDeviations(...args),
  resolveDeviation: (...args: any[]) => mockResolveDeviation(...args)
}));

jest.mock("@/api/verification", () => ({
  approveVerification: (...args: any[]) => mockApproveVerification(...args),
  getVerifications: (...args: any[]) => mockGetVerifications(...args),
  rejectVerification: (...args: any[]) => mockRejectVerification(...args)
}));

jest.mock("@/api/sop", () => ({
  createSOPTemplate: jest.fn(),
  getSOPTemplates: (...args: any[]) => mockGetSOPTemplates(...args)
}));

jest.mock("@/api/audit", () => ({
  createAuditLog: (...args: any[]) => mockCreateAuditLog(...args),
  listAuditLogs: (...args: any[]) => mockListAuditLogs(...args)
}));

function getRefresh(screen: Awaited<ReturnType<typeof render>>) {
  type RefreshProps = React.ComponentProps<typeof RefreshControl>;
  const controls = screen.container
    .queryAll((node) => node.type === "RCTScrollView")
    .map((node) => node.props.refreshControl)
    .filter((control): control is React.ReactElement<RefreshProps> =>
      React.isValidElement<RefreshProps>(control) && control.type === RefreshControl
    );
  const callback = controls[0]?.props.onRefresh;
  if (controls.length !== 1 || !callback) {
    throw new Error("Expected one Facility scroll view with its actual refresh control.");
  }
  return callback;
}

async function startPendingPress(target: Awaited<ReturnType<typeof render>>["container"]) {
  const { handler } = findEventHandler(target, "press", { bubbles: true });
  if (!handler) throw new Error("Expected the existing Facility action to have a press handler.");
  let pending: unknown;
  await act(() => {
    pending = handler();
  });
  return { pending };
}

describe("Facility Compliance facility label", () => {
  const deferred = () => {
    let resolve!: (value: any) => void;
    let reject!: (error: any) => void;
    const promise = new Promise<any>((yes, no) => {
      resolve = yes;
      reject = no;
    });
    return { promise, resolve, reject };
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockWasteRequest.mockReset().mockResolvedValue({ success: true, logs: [] });
    mockAuth = { user: { id: "qa-owner" }, token: "test-token" };
    mockEntitlementState.can.mockReturnValue(true);
    mockEntitlementState.facilityRole = "OWNER";
    mockGetSOPTemplates.mockResolvedValue([]);
    mockGetDeviations.mockResolvedValue([]);
    mockGetVerifications.mockResolvedValue([]);
    mockListAuditLogs.mockResolvedValue({ data: [] });
    mockCreateAuditLog.mockResolvedValue({ id: "audit-1" });
    mockCreateDeviation.mockResolvedValue({ id: "deviation-1" });
    mockResolveDeviation.mockResolvedValue({ id: "deviation-1" });
    mockApproveVerification.mockResolvedValue({ id: "verification-1" });
    mockRejectVerification.mockResolvedValue({ id: "verification-1" });
    mockFacilityState = {
      selectedId: "507f1f77bcf86cd799439011",
      selected: {
        id: "507f1f77bcf86cd799439011",
        name: "Readable Test Facility"
      }
    };
  });

  it("shows the selected facility name without exposing its database ID", async () => {
    const screen = await render(<FacilityComplianceTab />);
    await act(async () => {
      await Promise.resolve();
    });

    expect(screen.getByText("Facility: Readable Test Facility")).toBeTruthy();
    expect(screen.queryByText(/507f1f77bcf86cd799439011/)).toBeNull();
  });

  it("keeps initial counts unknown, blocks writes and offers draft-preserving single-flight Retry", async () => {
    const first = deferred();
    const retry = deferred();
    mockGetDeviations
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(retry.promise);
    const screen = await render(<FacilityComplianceTab />);
    expect(screen.getAllByText("—")).toHaveLength(4);
    expect(screen.queryByText("No open deviations.")).toBeNull();
    await fireEvent.changeText(screen.getByLabelText("Deviation title"), "Unsent draft");
    await fireEvent.press(screen.getByLabelText("Create compliance deviation"));
    expect(mockCreateDeviation).not.toHaveBeenCalled();
    await act(async () => first.reject(new Error("Read failed")));
    expect(screen.getByText("Retry")).toBeTruthy();
    expect(screen.queryByText("No SOP templates yet.")).toBeNull();
    const started = await startPendingPress(screen.getByLabelText("Refresh facility compliance"));
    try {
      await fireEvent.press(screen.getByLabelText("Refresh facility compliance"));
      expect(mockGetDeviations).toHaveBeenCalledTimes(2);
    } finally {
      await act(async () => {
        retry.resolve([]);
        await started.pending;
      });
    }
    expect(screen.getByDisplayValue("Unsent draft")).toBeTruthy();
    expect(
      screen.getByLabelText("Create compliance deviation").props.accessibilityState
        .disabled
    ).toBe(false);
    expect(screen.getByText("No open deviations.")).toBeTruthy();
  });

  it("labels a failed refresh, retains records and disables record-backed actions", async () => {
    mockGetDeviations
      .mockResolvedValueOnce([{ id: "dev1", title: "Saved deviation", status: "open" }])
      .mockRejectedValueOnce(new Error("Refresh failed"));
    mockGetVerifications.mockResolvedValue([
      { id: "verify1", name: "Saved verification", status: "pending" }
    ]);
    mockGetSOPTemplates.mockResolvedValue([{ id: "sop1", title: "Saved SOP" }]);
    const screen = await render(<FacilityComplianceTab />);
    await waitFor(() => expect(screen.getByText("Saved deviation")).toBeTruthy());
    await fireEvent.changeText(
      screen.getByLabelText("Verification reject reason"),
      "Unsent reason"
    );
    await fireEvent.press(screen.getByLabelText("Refresh facility compliance"));
    await waitFor(() => expect(screen.getByText("Retry")).toBeTruthy());
    expect(screen.getByText(/Previously loaded compliance records/)).toBeTruthy();
    expect(screen.getByText("Saved deviation")).toBeTruthy();
    expect(screen.getByDisplayValue("Unsent reason")).toBeTruthy();
    for (const name of [
      "Resolve deviation Saved deviation",
      "Approve verification Saved verification",
      "Reject verification Saved verification",
      "Start SOP run from Saved SOP"
    ]) {
      expect(screen.getByLabelText(name).props.accessibilityState.disabled).toBe(true);
      await fireEvent.press(screen.getByLabelText(name));
    }
    expect(mockResolveDeviation).not.toHaveBeenCalled();
    expect(mockApproveVerification).not.toHaveBeenCalled();
    expect(mockRejectVerification).not.toHaveBeenCalled();
    expect(mockRouter.push).not.toHaveBeenCalled();
  });

  it("serializes refresh with creation and preserves confirmed-write feedback when refresh fails", async () => {
    const write = deferred();
    mockCreateDeviation.mockReturnValueOnce(write.promise);
    const screen = await render(<FacilityComplianceTab />);
    await waitFor(() => expect(screen.getByText("No open deviations.")).toBeTruthy());
    await fireEvent.changeText(screen.getByLabelText("Deviation title"), "Reviewed draft");
    const started = await startPendingPress(screen.getByLabelText("Create compliance deviation"));
    try {
      await fireEvent.press(screen.getByLabelText("Create compliance deviation"));
      await fireEvent.press(screen.getByLabelText("Refresh facility compliance"));
      await act(async () => {
        await getRefresh(screen)();
      });
      expect(mockCreateDeviation).toHaveBeenCalledTimes(1);
      expect(mockGetDeviations).toHaveBeenCalledTimes(1);
      expect(screen.getByLabelText("Deviation title").props.editable).toBe(false);
      mockGetDeviations.mockRejectedValueOnce(new Error("After-write read failed"));
    } finally {
      await act(async () => {
        write.resolve({ id: "created" });
        await started.pending;
      });
    }
    await waitFor(() =>
      expect(
        screen.getByText(/Deviation created\. Records could not refresh/)
      ).toBeTruthy()
    );
    expect(screen.getByText("Retry")).toBeTruthy();
    expect(
      screen.getByLabelText("Create compliance deviation").props.accessibilityState
        .disabled
    ).toBe(true);
  });

  it("retains a failed write draft for a deliberate retry", async () => {
    mockCreateDeviation.mockRejectedValueOnce(new Error("Save failed"));
    const screen = await render(<FacilityComplianceTab />);
    await waitFor(() => expect(screen.getByText("No open deviations.")).toBeTruthy());
    await fireEvent.changeText(screen.getByLabelText("Deviation title"), "Keep title");
    await fireEvent.changeText(
      screen.getByLabelText("Deviation description"),
      "Keep description"
    );
    await fireEvent.press(screen.getByLabelText("Create compliance deviation"));
    await waitFor(() => expect(screen.getByText("Save failed")).toBeTruthy());
    expect(screen.getByDisplayValue("Keep title")).toBeTruthy();
    expect(screen.getByDisplayValue("Keep description")).toBeTruthy();
    expect(mockGetDeviations).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["resolve", "Resolve deviation Saved deviation", "Deviation resolved."],
    ["approve", "Approve verification Saved verification", "Verification approved."],
    ["reject", "Reject verification Saved verification", "Verification rejected."]
  ])(
    "serializes %s and keeps confirmed feedback when its follow-up read fails",
    async (kind, label, success) => {
      mockGetDeviations.mockResolvedValue([
        { id: "dev1", title: "Saved deviation", status: "open" }
      ]);
      mockGetVerifications.mockResolvedValue([
        { id: "ver1", name: "Saved verification", status: "pending" }
      ]);
      const write = deferred();
      const mutation =
        kind === "resolve"
          ? mockResolveDeviation
          : kind === "approve"
            ? mockApproveVerification
            : mockRejectVerification;
      mutation.mockReturnValueOnce(write.promise);
      const screen = await render(<FacilityComplianceTab />);
      await waitFor(() => expect(screen.getByText("Saved verification")).toBeTruthy());
      const started = await startPendingPress(screen.getByLabelText(label));
      try {
        await fireEvent.press(screen.getByLabelText(label));
        await fireEvent.press(screen.getByLabelText("Refresh facility compliance"));
        expect(mutation).toHaveBeenCalledTimes(1);
        expect(mockGetDeviations).toHaveBeenCalledTimes(1);
        mockGetDeviations.mockRejectedValueOnce(new Error("Read unavailable"));
      } finally {
        await act(async () => {
          write.resolve({ id: "confirmed" });
          await started.pending;
        });
      }
      await waitFor(() =>
        expect(
          screen.getByText(
            success + " Records could not refresh. Retry the read before another change."
          )
        ).toBeTruthy()
      );
      expect(screen.getByLabelText(label).props.accessibilityState.disabled).toBe(true);
    }
  );

  it("rejects malformed returned collections instead of claiming no records", async () => {
    mockGetDeviations.mockResolvedValueOnce({ unexpected: true });
    const screen = await render(<FacilityComplianceTab />);
    await waitFor(() => expect(screen.getByText("Retry")).toBeTruthy());
    expect(screen.queryByText("No open deviations.")).toBeNull();
    expect(screen.getAllByText("—")).toHaveLength(4);
  });

  it.each(["account", "session", "Facility", "role"])(
    "discards old drafts and late reads after changing %s",
    async (kind) => {
      const oldRead = deferred();
      mockGetDeviations.mockReturnValueOnce(oldRead.promise);
      const screen = await render(<FacilityComplianceTab />);
      await fireEvent.changeText(screen.getByLabelText("Deviation title"), "Old draft");
      if (kind === "account") mockAuth = { ...mockAuth, user: { id: "other" } };
      if (kind === "session") mockAuth = { ...mockAuth, token: "other-session" };
      if (kind === "Facility")
        mockFacilityState = {
          selectedId: "other-facility",
          selected: { name: "Other Facility" }
        };
      if (kind === "role") mockEntitlementState.facilityRole = "MANAGER";
      await screen.rerender(<FacilityComplianceTab />);
      await waitFor(() => expect(screen.getByText("No open deviations.")).toBeTruthy());
      await act(async () => oldRead.resolve([{ id: "old", title: "Old late record" }]));
      expect(screen.queryByText("Old late record")).toBeNull();
      expect(screen.queryByDisplayValue("Old draft")).toBeNull();
    }
  );

  it("does not add an audit or refresh after a late old-account write", async () => {
    const write = deferred();
    mockCreateDeviation.mockReturnValueOnce(write.promise);
    const screen = await render(<FacilityComplianceTab />);
    await waitFor(() => expect(screen.getByText("No open deviations.")).toBeTruthy());
    await fireEvent.changeText(screen.getByLabelText("Deviation title"), "Old write");
    const started = await startPendingPress(screen.getByLabelText("Create compliance deviation"));
    try {
      mockAuth = { ...mockAuth, user: { id: "other" } };
      await screen.rerender(<FacilityComplianceTab />);
      await waitFor(() => expect(mockGetDeviations).toHaveBeenCalledTimes(2));
    } finally {
      await act(async () => {
        write.resolve({ id: "old-created" });
        await started.pending;
      });
    }
    expect(mockCreateAuditLog).not.toHaveBeenCalled();
    expect(mockGetDeviations).toHaveBeenCalledTimes(2);
    expect(screen.queryByText("Deviation created.")).toBeNull();
  });

  it("does not report unavailable audit access as zero events", async () => {
    mockEntitlementState.can.mockImplementation((key) => key !== "AUDIT_READ");
    const screen = await render(<FacilityComplianceTab />);
    await waitFor(() => expect(screen.getByText("No open deviations.")).toBeTruthy());
    expect(screen.getAllByText("—")).toHaveLength(1);
    expect(mockListAuditLogs).not.toHaveBeenCalled();
  });

  it("keeps Staff resolution excluded without changing its existing write role", async () => {
    mockEntitlementState.facilityRole = "STAFF";
    mockGetDeviations.mockResolvedValue([{ id: "dev1", title: "Review needed" }]);
    const screen = await render(<FacilityComplianceTab />);
    await waitFor(() => expect(screen.getByText("Review needed")).toBeTruthy());
    expect(screen.queryByLabelText("Resolve deviation Review needed")).toBeNull();
    expect(screen.getByLabelText("Create compliance deviation")).toBeTruthy();
  });

  it("does not call compliance APIs without read access", async () => {
    mockEntitlementState.can.mockReturnValue(false);
    const screen = await render(<FacilityComplianceTab />);
    await waitFor(() => expect(screen.getByText("No Compliance Access")).toBeTruthy());
    expect(mockGetDeviations).not.toHaveBeenCalled();
    expect(mockGetSOPTemplates).not.toHaveBeenCalled();
    expect(screen.queryByLabelText("Create compliance deviation")).toBeNull();
  });

  it("uses a neutral label when the store only has an identifier", async () => {
    mockFacilityState = {
      selectedId: "507f1f77bcf86cd799439011",
      selected: {
        id: "507f1f77bcf86cd799439011",
        name: "507f1f77bcf86cd799439011"
      }
    };

    const screen = await render(<FacilityComplianceTab />);
    await act(async () => {
      await Promise.resolve();
    });

    expect(screen.getByText("Facility: Selected facility")).toBeTruthy();
    expect(screen.queryByText(/507f1f77bcf86cd799439011/)).toBeNull();
  });

  it("routes SOP authoring through the reviewed SOP Library", async () => {
    const screen = await render(<FacilityComplianceTab />);
    await act(async () => {
      await Promise.resolve();
    });

    expect(screen.queryByLabelText("Create SOP template")).toBeNull();
    await fireEvent.press(screen.getByLabelText("Open SOP Library"));
    expect(mockRouter.push).toHaveBeenCalledWith("/home/facility/sop-runs/presets");
  });

  it("announces loading, marks navigation as links, and serializes refreshes", async () => {
    let finishLoad: ((value: unknown) => void) | undefined;
    mockGetDeviations.mockImplementationOnce(
      () => new Promise((resolve) => (finishLoad = resolve))
    );
    const screen = await render(<FacilityComplianceTab />);

    expect(screen.getByLabelText("Loading facility compliance").props).toMatchObject({
      accessibilityRole: "progressbar"
    });
    const refresh = getRefresh(screen);
    try {
      await act(async () => {
        await Promise.all([refresh(), refresh()]);
      });
      expect(mockGetDeviations).toHaveBeenCalledTimes(1);
    } finally {
      await act(async () => {
        finishLoad?.([]);
      });
    }
    expect(screen.getByLabelText("Open compliance export reports").props).toMatchObject({
      accessibilityRole: "link"
    });
    expect(screen.getByLabelText("Open SOP Library").props).toMatchObject({
      accessibilityRole: "link"
    });
  });

  it("uses explicit severity choices and prevents duplicate deviation writes", async () => {
    const screen = await render(<FacilityComplianceTab />);
    await waitFor(() => expect(screen.getByText("No SOP templates yet.")).toBeTruthy());

    expect(screen.getByLabelText("Set deviation severity minor").props).toMatchObject({
      accessibilityRole: "radio",
      accessibilityState: { checked: true }
    });
    await fireEvent.press(screen.getByLabelText("Set deviation severity major"));
    expect(screen.getByLabelText("Set deviation severity major").props).toMatchObject({
      accessibilityState: { checked: true }
    });
    await fireEvent.changeText(screen.getByLabelText("Deviation title"), "Humidity drift");

    let finishCreate: ((value: unknown) => void) | undefined;
    mockCreateDeviation.mockImplementationOnce(
      () => new Promise((resolve) => (finishCreate = resolve))
    );
    const createButton = screen.getByLabelText("Create compliance deviation");
    const started = await startPendingPress(createButton);
    try {
      await fireEvent.press(createButton);

      expect(mockCreateDeviation).toHaveBeenCalledTimes(1);
      expect(mockCreateDeviation).toHaveBeenCalledWith(
        "507f1f77bcf86cd799439011",
        expect.objectContaining({ severity: "major", title: "Humidity drift" })
      );
    } finally {
      await act(async () => {
        finishCreate?.({ id: "deviation-2" });
        await started.pending;
      });
    }
    await waitFor(() => expect(screen.getByText("Deviation created.")).toBeTruthy());
  });

  it("keeps SOP run creation hidden for a viewer", async () => {
    mockGetSOPTemplates.mockResolvedValue([
      { id: "sop-1", title: "Sanitation evidence check", version: 1 }
    ]);
    mockEntitlementState.can.mockImplementation(
      (capability?: string) => capability === "COMPLIANCE_READ"
    );
    mockEntitlementState.facilityRole = "VIEWER";
    const screen = await render(<FacilityComplianceTab />);
    await act(async () => {
      await Promise.resolve();
    });

    expect(screen.queryByLabelText("Start new SOP run")).toBeNull();
    expect(
      screen.queryByLabelText("Start SOP run from Sanitation evidence check")
    ).toBeNull();
    expect(
      screen.getByRole("header", { name: "Facility Compliance" }).props["aria-level"]
    ).toBe(1);
    expect(
      screen.getByRole("header", { name: "Inspection readiness" }).props["aria-level"]
    ).toBe(2);
    expect(
      screen.getByRole("header", { name: "SOP Templates" }).props["aria-level"]
    ).toBe(2);
    expect(
      screen.getByText("You do not have permission to create compliance records.")
    ).toBeTruthy();
  });

  it("keeps SOP template run navigation available to a compliance writer", async () => {
    mockGetSOPTemplates.mockResolvedValue([
      { id: "sop-1", title: "Sanitation evidence check", version: 1 }
    ]);
    const screen = await render(<FacilityComplianceTab />);
    await act(async () => {
      await Promise.resolve();
    });

    await fireEvent.press(
      screen.getByLabelText("Start SOP run from Sanitation evidence check")
    );
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: "/home/facility/sop-runs/start",
      params: {
        templateId: "sop-1",
        templateTitle: "Sanitation evidence check"
      }
    });
  });

  describe("Facility Waste records", () => {
    const facilityId = "507f1f77bcf86cd799439011";
    const recordId = "507f1f77bcf86cd799439012";
    const list = `/api/facility/${facilityId}/green-waste`;
    const summary = {
      id: recordId,
      facilityId,
      wasteNumber: "WASTE-2026-0010",
      weight: 22,
      unit: "g"
    };
    const item = {
      wasteType: "trim",
      wetWeight: 22,
      dryWeight: 2,
      plantId: "507f1f77bcf86cd799439013",
      plantIdentifier: "QA-10",
      strain: "QA plant",
      notes: "Keep the item note"
    };
    const existing = {
      ...summary,
      items: [item, { wasteType: "soil", wetWeight: 0 }],
      totalWetWeight: 22,
      totalDryWeight: 2,
      disposalMethod: "composting",
      disposalDetails: "Original disposal details",
      notes: "Original record notes"
    };
    const pendingSave = () =>
      mockWasteRequest.mock.calls.filter(([, options]) => options.method);

    it("loads only the selected facility and does not expose a detail or edit action to Viewers", async () => {
      mockEntitlementState.facilityRole = "VIEWER";
      mockWasteRequest.mockResolvedValue({ success: true, logs: [summary] });
      const screen = await render(<FacilityComplianceTab />);
      expect(await screen.findByText("Recorded weight 22 g")).toBeTruthy();
      expect(
        screen.getByRole("header", { name: "Waste records" }).props["aria-level"]
      ).toBe(2);
      expect(screen.queryByLabelText("New waste record")).toBeNull();
      expect(screen.queryByLabelText("Edit WASTE-2026-0010")).toBeNull();
      expect(mockWasteRequest).toHaveBeenCalledTimes(1);
      expect(mockWasteRequest).toHaveBeenCalledWith(
        list,
        expect.objectContaining({ signal: expect.anything() })
      );
    });

    it("hides the section and requests no waste data without Facility compliance read access", async () => {
      mockEntitlementState.can.mockReturnValue(false);
      const screen = await render(<FacilityComplianceTab />);
      await act(async () => {});
      expect(screen.queryByRole("header", { name: "Waste records" })).toBeNull();
      expect(mockWasteRequest).not.toHaveBeenCalled();
    });

    it("saves separate gram fields and does not duplicate disposal details into blank record notes", async () => {
      mockWasteRequest
        .mockResolvedValueOnce({ success: true, logs: [] })
        .mockResolvedValueOnce({ success: true, log: summary })
        .mockResolvedValueOnce({ success: true, logs: [summary] });
      const screen = await render(<FacilityComplianceTab />);
      await screen.findByText("No waste records yet.");
      await fireEvent.press(screen.getByLabelText("New waste record"));
      await fireEvent.press(screen.getByLabelText("Add item"));
      await fireEvent.press(screen.getByLabelText("Item 1 type: Trim"));
      await fireEvent.changeText(screen.getByLabelText("Item 1 wet weight (g)"), "-1");
      await fireEvent.changeText(screen.getByLabelText("Item 1 dry weight (g)"), "0");
      await fireEvent.changeText(
        screen.getByLabelText("Disposal details"),
        "Separated for composting"
      );
      await fireEvent.press(screen.getByLabelText("Disposal method: Composting"));
      await fireEvent.press(screen.getByLabelText("Save waste record"));
      expect(
        screen.getByText("Enter a nonnegative weight in grams for item 1.")
      ).toBeTruthy();
      expect(pendingSave()).toHaveLength(0);
      await fireEvent.changeText(screen.getByLabelText("Item 1 wet weight (g)"), "22,5");
      const save = screen.getByLabelText("Save waste record");
      const { handler } = findEventHandler(save, "press", { bubbles: true });
      if (!handler) throw new Error("Expected an enabled Waste save button.");
      await act(async () => {
        const first = handler();
        const second = handler();
        await Promise.all([first, second]);
      });
      expect(await screen.findByText("Waste record saved.")).toBeTruthy();
      expect(await screen.findByText("Recorded weight 22 g")).toBeTruthy();
      expect(pendingSave()).toHaveLength(1);
      expect(pendingSave()[0]).toEqual([
        list,
        expect.objectContaining({
          method: "POST",
          retries: 0,
          body: {
            items: [{ wasteType: "trim", wetWeight: 22.5, dryWeight: 0 }],
            disposalMethod: "composting",
            disposalDetails: "Separated for composting",
            notes: ""
          }
        })
      ]);
    });

    it("opens a fresh scoped detail and replaces the complete edited item list in one PATCH", async () => {
      mockWasteRequest
        .mockResolvedValueOnce({ success: true, logs: [summary] })
        .mockResolvedValueOnce({ success: true, log: existing })
        .mockResolvedValueOnce({ success: true, log: summary });
      const screen = await render(<FacilityComplianceTab />);
      await fireEvent.press(await screen.findByLabelText("Edit WASTE-2026-0010"));
      expect(await screen.findByText(/Wet 22 g · Dry 2 g/)).toBeTruthy();
      expect(screen.getByDisplayValue("Original disposal details")).toBeTruthy();
      expect(screen.getByDisplayValue("Original record notes")).toBeTruthy();
      expect(mockWasteRequest.mock.calls[1][0]).toBe(`${list}/${recordId}`);
      await fireEvent.changeText(screen.getByLabelText("Item 1 wet weight (g)"), "0");
      await fireEvent.changeText(screen.getByLabelText("Item 1 dry weight (g)"), "");
      await fireEvent.press(screen.getByLabelText("Remove item 2"));
      await fireEvent.press(screen.getByLabelText("Save waste record"));
      await screen.findByText("Waste record saved.");
      expect(pendingSave()).toHaveLength(1);
      expect(pendingSave()[0]).toEqual([
        `${list}/${recordId}`,
        expect.objectContaining({
          method: "PATCH",
          retries: 0,
          body: {
            items: [{ ...item, wetWeight: 0, dryWeight: null }],
            disposalMethod: "composting",
            description: "Original disposal details",
            notes: "Original record notes"
          }
        })
      ]);
    });

    it("sends an explicitly empty item replacement and requires readback after an uncertain write", async () => {
      mockWasteRequest
        .mockResolvedValueOnce({ success: true, logs: [summary] })
        .mockResolvedValueOnce({ success: true, log: { ...existing, items: [item] } })
        .mockRejectedValueOnce(new Error("Connection dropped"))
        .mockResolvedValueOnce({ success: true, logs: [summary] });
      const screen = await render(<FacilityComplianceTab />);
      await fireEvent.press(await screen.findByLabelText("Edit WASTE-2026-0010"));
      await fireEvent.press(await screen.findByLabelText("Remove item 1"));
      await fireEvent.press(screen.getByLabelText("Save waste record"));
      expect(
        await screen.findByText(
          "Could not confirm the save. Check the list before saving again."
        )
      ).toBeTruthy();
      expect(screen.getByLabelText("Save waste record")).toBeDisabled();
      expect(screen.getByDisplayValue("Original disposal details")).toBeTruthy();
      expect(pendingSave()[0][1].body.items).toEqual([]);
      await fireEvent.press(screen.getByLabelText("Check waste records"));
      expect(await screen.findByLabelText("Edit WASTE-2026-0010")).toBeTruthy();
      expect(mockWasteRequest).toHaveBeenCalledTimes(4);
      expect(pendingSave()).toHaveLength(1);
    });

    it.each<[number, string]>([
      [402, "refresh"],
      [402, "open"],
      [402, "save"],
      [401, "open"],
      [403, "save"]
    ])("hides waste records on HTTP %i during %s and retries by reading only", async (status, step) => {
      mockWasteRequest.mockResolvedValueOnce({ success: true, logs: [summary] });
      if (step === "save") mockWasteRequest.mockResolvedValueOnce({ success: true, log: existing });
      mockWasteRequest
        .mockRejectedValueOnce(new ApiError(status === 402 ? "FACILITY_PLAN_REQUIRED" : "ACCESS_DENIED", status))
        .mockResolvedValueOnce({ success: true, logs: [] });

      const screen = await render(<FacilityComplianceTab />);
      await screen.findByText("WASTE-2026-0010");
      if (step === "refresh") {
        await fireEvent.press(screen.getByLabelText("Refresh waste records"));
      } else {
        await fireEvent.press(screen.getByLabelText("Edit WASTE-2026-0010"));
        if (step === "save") {
          await screen.findByDisplayValue("Original record notes");
          await fireEvent.press(screen.getByLabelText("Save waste record"));
        }
      }
      await screen.findByLabelText("Retry waste records");
      expect(screen.queryByText("WASTE-2026-0010")).toBeNull();
      expect(screen.queryByDisplayValue("Original record notes")).toBeNull();
      expect(screen.queryByLabelText("Save waste record")).toBeNull();
      expect(screen.queryByText("Recorded weight 22 g")).toBeNull();
      expect(screen.queryByLabelText("Edit WASTE-2026-0010")).toBeNull();
      expect(screen.queryByText("No waste records yet.")).toBeNull();
      expect(screen.queryByText(/Could not confirm the save/)).toBeNull();
      expect(screen.getByLabelText("New waste record")).toBeDisabled();
      if (status === 402) {
        expect(screen.getByText("An active or trialing Facility plan is required to view waste records.")).toBeTruthy();
      }
      await fireEvent.press(screen.getByLabelText("Retry waste records"));
      await screen.findByText("No waste records yet.");
      expect(screen.queryByText(/trialing Facility plan/)).toBeNull();
      expect(mockWasteRequest.mock.calls[mockWasteRequest.mock.calls.length - 1][0]).toBe(list);
      expect(pendingSave()).toHaveLength(step === "save" ? 1 : 0);
    });

    it("preserves a correctable waste draft after a validation rejection", async () => {
      mockWasteRequest
        .mockResolvedValueOnce({ success: true, logs: [summary] })
        .mockResolvedValueOnce({ success: true, log: existing })
        .mockRejectedValueOnce(new ApiError("INVALID_INPUT", 400));
      const screen = await render(<FacilityComplianceTab />);
      await fireEvent.press(await screen.findByLabelText("Edit WASTE-2026-0010"));
      await fireEvent.press(await screen.findByLabelText("Save waste record"));
      await screen.findByText("Could not save this waste record.");
      expect(screen.getByDisplayValue("Original record notes")).toBeTruthy();
      expect(screen.getByLabelText("Save waste record")).toBeEnabled();
      expect(pendingSave()).toHaveLength(1);
    });

    it("shows load denial without any false empty result or stale summary", async () => {
      mockWasteRequest
        .mockResolvedValueOnce({ success: true, logs: [summary] })
        .mockRejectedValueOnce(new ApiError("FORBIDDEN", 403));
      const screen = await render(<FacilityComplianceTab />);
      await screen.findByText("WASTE-2026-0010");
      await fireEvent.press(screen.getByLabelText("Refresh waste records"));
      expect(await screen.findByText("Could not load waste records.")).toBeTruthy();
      expect(screen.queryByText("WASTE-2026-0010")).toBeNull();
      expect(screen.queryByText("No waste records yet.")).toBeNull();
      expect(screen.getByLabelText("New waste record")).toBeDisabled();
      expect(pendingSave()).toHaveLength(0);
    });

    it("rejects a wrong-record detail response before letting the editor change it", async () => {
      mockWasteRequest
        .mockResolvedValueOnce({ success: true, logs: [summary] })
        .mockResolvedValueOnce({
          success: true,
          log: { ...existing, id: "unexpected-record" }
        });
      const screen = await render(<FacilityComplianceTab />);
      await fireEvent.press(await screen.findByLabelText("Edit WASTE-2026-0010"));
      expect(await screen.findByText("Could not open this waste record.")).toBeTruthy();
      expect(screen.queryByLabelText("Save waste record")).toBeNull();
      expect(pendingSave()).toHaveLength(0);
    });

    it("cancels a pending detail across Facility and account/role changes", async () => {
      const oldDetail = deferred();
      const nextDetail = deferred();
      mockWasteRequest
        .mockResolvedValueOnce({ success: true, logs: [summary] })
        .mockReturnValueOnce(oldDetail.promise)
        .mockResolvedValueOnce({
          success: true,
          logs: [{ ...summary, wasteNumber: "WASTE-NEXT" }]
        })
        .mockReturnValueOnce(nextDetail.promise)
        .mockResolvedValueOnce({ success: true, logs: [] });
      const screen = await render(<FacilityComplianceTab />);
      await fireEvent.press(await screen.findByLabelText("Edit WASTE-2026-0010"));
      const firstSignal = mockWasteRequest.mock.calls[1][1].signal;
      mockFacilityState = {
        selectedId: "facility-next",
        selected: { name: "Next facility" }
      };
      await screen.rerender(<FacilityComplianceTab />);
      expect(firstSignal.aborted).toBe(true);
      await act(async () => oldDetail.resolve({ success: true, log: existing }));
      expect(screen.queryByLabelText("Save waste record")).toBeNull();
      await fireEvent.press(await screen.findByLabelText("Edit WASTE-NEXT"));
      const secondSignal = mockWasteRequest.mock.calls[3][1].signal;
      mockAuth = { user: { id: "other-user" }, token: "other-test-token" };
      mockEntitlementState.facilityRole = "VIEWER";
      await screen.rerender(<FacilityComplianceTab />);
      expect(secondSignal.aborted).toBe(true);
      await act(async () => nextDetail.resolve({ success: true, log: existing }));
      expect(await screen.findByText("No waste records yet.")).toBeTruthy();
      expect(screen.queryByLabelText("Save waste record")).toBeNull();
      expect(screen.queryByLabelText("New waste record")).toBeNull();
      expect(pendingSave()).toHaveLength(0);
    });
  });
});
