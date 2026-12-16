import React from "react";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";

import CommercialEvidenceRunDetailRoute from "@/app/home/commercial/evidence-runs/[id]";
import CommercialEvidenceRunsRoute from "@/app/home/commercial/evidence-runs";

const mockFetchCommercialGrows = jest.fn();
const mockCreateCommercialGrow = jest.fn();
const mockFetchCommercialGrow = jest.fn();
const mockUpdateCommercialGrow = jest.fn();
const mockFetchProducts = jest.fn();
const mockFetchProductLines = jest.fn();
const mockFetchSoilNutrientBatches = jest.fn();
const mockExportVisualTimeline = jest.fn();
let mockGrowId = "grow-1";

jest.mock("@/utils/exportVisualTimeline", () => ({
  exportVisualTimeline: (...args: any[]) => mockExportVisualTimeline(...args)
}));

jest.mock("@/api/commercialWorkflows", () => ({
  createCommercialGrow: (...args: any[]) => mockCreateCommercialGrow(...args),
  fetchCommercialGrow: (...args: any[]) => mockFetchCommercialGrow(...args),
  fetchCommercialGrows: (...args: any[]) => mockFetchCommercialGrows(...args),
  fetchProductLines: (...args: any[]) => mockFetchProductLines(...args),
  fetchProducts: (...args: any[]) => mockFetchProducts(...args),
  fetchSoilNutrientBatches: (...args: any[]) => mockFetchSoilNutrientBatches(...args),
  updateCommercialGrow: (...args: any[]) => mockUpdateCommercialGrow(...args)
}));

jest.mock("expo-router", () => {
  const React = require("react");
  return {
    Link: ({ children, href }: any) =>
      React.cloneElement(React.Children.only(children), { href }),
    useLocalSearchParams: () => ({ id: mockGrowId, growId: mockGrowId })
  };
});

jest.mock("@/auth/AuthContext", () => ({
  useAuth: () => ({ user: { email: "owner@example.com" } })
}));

jest.mock("@/entitlements", () => ({
  useEntitlements: () => ({ plan: "commercial" })
}));

jest.mock("@/components/commercial/CommercialContextualTools", () => {
  const React = require("react");
  const { Text } = require("react-native");
  return function MockContextualTools() {
    return React.createElement(Text, null, "Evidence run AI tools");
  };
});

jest.mock("@/components/layout/AppPage", () => {
  const React = require("react");
  const { Text, View } = require("react-native");
  return function MockAppPage({ children, header, backFallbackHref, routeKey }: any) {
    return React.createElement(
      View,
      { accessibilityLabel: `app-page-${routeKey}` },
      React.createElement(Text, null, `Shared Back ${backFallbackHref || "default"}`),
      header,
      children
    );
  };
});

jest.mock("@/components/layout/AppCard", () => {
  const React = require("react");
  const { View } = require("react-native");
  return function MockAppCard({ children }: any) {
    return React.createElement(View, null, children);
  };
});

const evidenceRun = {
  id: "grow-1",
  name: "Bloom Formula Trial",
  purpose: "product_trial",
  cropType: "cannabis",
  cultivar: "Test Cultivar",
  medium: "living soil",
  plantCount: 8,
  productId: "product-1",
  productLineId: "line-1",
  batchId: "batch-1",
  formulaVersion: "v1",
  measurementPlan: "Weekly pH and vigor review",
  harvestQualityNotes: "Existing quality notes",
  commercialCropSummary: "Existing crop summary",
  notes: "Existing evidence notes",
  publicShareStatus: "evidence_building",
  status: "active"
};

describe("Commercial Evidence Run workflow state", () => {
  beforeEach(() => {
    jest.resetAllMocks();
    mockGrowId = "grow-1";
    mockExportVisualTimeline.mockResolvedValue("web-download");
    mockFetchCommercialGrows.mockResolvedValue([evidenceRun]);
    mockFetchCommercialGrow.mockResolvedValue(evidenceRun);
    mockFetchProducts.mockResolvedValue([{ id: "product-1", name: "Product One" }]);
    mockFetchProductLines.mockResolvedValue([{ id: "line-1", name: "Line One" }]);
    mockFetchSoilNutrientBatches.mockResolvedValue([
      { id: "batch-1", batchName: "Batch One" }
    ]);
  });

  it("keeps pending evidence totals and record choices unknown", async () => {
    mockFetchCommercialGrows.mockReturnValue(new Promise(() => {}));
    const screen = await render(<CommercialEvidenceRunsRoute />);
    expect(screen.getAllByText("—")).toHaveLength(3);
    expect(screen.queryByText(/No saved .* yet\./)).toBeNull();
    expect(screen.queryByText("No product trial evidence runs yet.")).toBeNull();
    expect(screen.getByText("Linked records are loading.")).toBeTruthy();
    expect(
      screen.getByLabelText("Create product trial evidence run").props.accessibilityState
        .disabled
    ).toBe(true);
  });

  it("retries unknown records once, preserving the draft before showing real empty results", async () => {
    let resolveRetry: (value: any) => void = () => {};
    mockFetchCommercialGrows
      .mockRejectedValueOnce(new Error("Evidence list unavailable"))
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveRetry = resolve;
          })
      );
    mockFetchProducts.mockResolvedValue([]);
    mockFetchProductLines.mockResolvedValue([]);
    mockFetchSoilNutrientBatches.mockResolvedValue([]);
    const screen = await render(<CommercialEvidenceRunsRoute />);
    await waitFor(() =>
      expect(screen.getByText("Evidence list unavailable")).toBeTruthy()
    );
    expect(screen.getAllByText("—")).toHaveLength(3);
    expect(screen.queryByText("No product trial evidence runs yet.")).toBeNull();
    expect(screen.queryByText(/No saved .* yet\./)).toBeNull();
    expect(
      screen.getByText("Linked records are unavailable. Retry the load above.")
    ).toBeTruthy();
    await fireEvent.changeText(
      screen.getByLabelText("Product trial evidence run name"),
      "Keep draft"
    );
    const retry = screen.getByLabelText("Retry product trial evidence runs");
    const retrying = fireEvent.press(retry);
    await screen.findByLabelText("Loading product trial evidence runs");
    await fireEvent.press(retry);
    expect(mockFetchCommercialGrows).toHaveBeenCalledTimes(2);
    await act(async () => {
      resolveRetry([]);
      await retrying;
    });
    await waitFor(() =>
      expect(screen.getByText("No product trial evidence runs yet.")).toBeTruthy()
    );
    expect(screen.getAllByText("0")).toHaveLength(3);
    expect(screen.getByLabelText("Product trial evidence run name").props.value).toBe(
      "Keep draft"
    );
    expect(
      screen.getByLabelText("Create product trial evidence run").props.accessibilityState
        .disabled
    ).toBe(false);
    expect(mockCreateCommercialGrow).not.toHaveBeenCalled();
  });

  it("does not mistake a failed related-product read for an empty evidence workspace", async () => {
    mockFetchProducts.mockRejectedValueOnce(new Error("Products unavailable"));
    const screen = await render(<CommercialEvidenceRunsRoute />);
    await waitFor(() => expect(screen.getByText("Products unavailable")).toBeTruthy());
    expect(screen.queryByText("Bloom Formula Trial")).toBeNull();
    expect(screen.getAllByText("—")).toHaveLength(3);
    expect(screen.queryByText(/No saved .* yet\./)).toBeNull();
    expect(screen.queryByText("No product trial evidence runs yet.")).toBeNull();
    await fireEvent.press(screen.getByLabelText("Retry product trial evidence runs"));
    await waitFor(() => expect(screen.getByText("Bloom Formula Trial")).toBeTruthy());
    expect(screen.getByLabelText("Evidence run product: Product One")).toBeTruthy();
  });

  it("rejects a fractional plant count and retains the Evidence Run draft", async () => {
    const screen = await render(<CommercialEvidenceRunsRoute />);
    await waitFor(() =>
      expect(screen.getByLabelText("Evidence run product: Product One")).toBeTruthy()
    );

    await fireEvent.changeText(
      screen.getByLabelText("Product trial evidence run name"),
      "Retained trial draft"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Product trial evidence run plant count"),
      "2.5"
    );
    await fireEvent.press(screen.getByLabelText("Create product trial evidence run"));

    expect(
      screen.getByText("Plant count must be a whole number greater than zero.")
    ).toBeTruthy();
    expect(mockCreateCommercialGrow).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Product trial evidence run name").props.value).toBe(
      "Retained trial draft"
    );
    expect(
      screen.getByLabelText("Product trial evidence run plant count").props.value
    ).toBe("2.5");
  });

  it("creates an Evidence Run once and locks its conflicting form controls", async () => {
    let resolveCreate: ((value: any) => void) | undefined;
    mockCreateCommercialGrow.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveCreate = resolve;
        })
    );
    const screen = await render(<CommercialEvidenceRunsRoute />);
    await waitFor(() =>
      expect(screen.getByLabelText("Evidence run product: Product One")).toBeTruthy()
    );
    await fireEvent.changeText(
      screen.getByLabelText("Product trial evidence run name"),
      "New evidence run"
    );
    const createAction = screen.getByLabelText("Create product trial evidence run");

    const creating = fireEvent.press(createAction);
    await screen.findByLabelText("Creating product trial evidence run in progress");
    await fireEvent.press(createAction);

    expect(mockCreateCommercialGrow).toHaveBeenCalledTimes(1);
    expect(
      screen.getByLabelText("Creating product trial evidence run in progress")
    ).toBeTruthy();
    expect(screen.getByLabelText("Product trial evidence run name").props.editable).toBe(
      false
    );
    expect(
      screen.getByLabelText("Evidence run product: Product One").props.accessibilityState
        .disabled
    ).toBe(true);
    expect(
      screen.getByLabelText("Public share status: Evidence building").props
        .accessibilityState.disabled
    ).toBe(true);

    await act(async () => {
      resolveCreate?.({ ...evidenceRun, id: "grow-2", name: "New evidence run" });
      await creating;
    });
    await waitFor(() =>
      expect(screen.getByText("Product trial evidence run created.")).toBeTruthy()
    );
    expect(screen.getAllByText("New evidence run").length).toBeGreaterThan(0);
  });

  it("offers an in-page retry after the Evidence Run list fails to load", async () => {
    mockFetchCommercialGrows
      .mockRejectedValueOnce(new Error("Evidence list unavailable"))
      .mockResolvedValueOnce([evidenceRun]);
    const screen = await render(<CommercialEvidenceRunsRoute />);

    await waitFor(() =>
      expect(screen.getByText("Evidence list unavailable")).toBeTruthy()
    );
    await fireEvent.press(screen.getByLabelText("Retry product trial evidence runs"));

    await waitFor(() => expect(mockFetchCommercialGrows).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.getByText("Bloom Formula Trial")).toBeTruthy());
  });

  it("saves Evidence Run detail once using named status choices", async () => {
    let resolveSave: ((value: any) => void) | undefined;
    mockUpdateCommercialGrow.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveSave = resolve;
        })
    );
    const screen = await render(<CommercialEvidenceRunDetailRoute />);
    await waitFor(() =>
      expect(
        screen.getByLabelText("Product trial evidence run detail notes")
      ).toBeTruthy()
    );
    await act(() => {
      const event = {
        currentTarget: 1,
        nativeEvent: { pageX: 0, pageY: 0 },
        persist: jest.fn(),
        target: 1
      };
      const statusNode = screen.getByLabelText("Evidence run status: Completed");
      statusNode.props.onResponderGrant(event);
      statusNode.props.onResponderRelease(event);
      const shareNode = screen.getByLabelText(
        "Evidence run public share status: Public ready"
      );
      shareNode.props.onResponderGrant(event);
      shareNode.props.onResponderRelease(event);
    });
    await waitFor(() =>
      expect(
        screen.getByLabelText("Evidence run status: Completed").props.accessibilityState
          .checked
      ).toBe(true)
    );
    await waitFor(() =>
      expect(
        screen.getByLabelText("Evidence run public share status: Public ready").props
          .accessibilityState.checked
      ).toBe(true)
    );
    await fireEvent.changeText(
      screen.getByLabelText("Product trial evidence run detail notes"),
      "Reviewed public evidence"
    );
    const saveAction = screen.getByLabelText("Save product trial evidence run detail");

    const saving = fireEvent.press(saveAction);
    await screen.findByLabelText("Saving product trial evidence run detail in progress");
    await fireEvent.press(saveAction);

    expect(mockUpdateCommercialGrow).toHaveBeenCalledTimes(1);
    expect(mockUpdateCommercialGrow).toHaveBeenCalledWith(
      "grow-1",
      expect.objectContaining({
        status: "completed",
        publicShareStatus: "public_ready",
        notes: "Reviewed public evidence"
      })
    );
    expect(
      screen.getByLabelText("Saving product trial evidence run detail in progress")
    ).toBeTruthy();
    expect(
      screen.getByLabelText("Product trial evidence run detail notes").props.editable
    ).toBe(false);
    expect(
      screen.getByLabelText("Evidence run status: Active").props.accessibilityState
        .disabled
    ).toBe(true);

    await act(async () => {
      resolveSave?.({
        ...evidenceRun,
        status: "completed",
        publicShareStatus: "public_ready",
        notes: "Reviewed public evidence"
      });
      await saving;
    });
    await waitFor(() =>
      expect(screen.getByText("Product trial evidence run updated.")).toBeTruthy()
    );
  });

  it("retains failed Evidence Run detail edits and reports the failure in page", async () => {
    mockUpdateCommercialGrow.mockRejectedValue(new Error("Evidence update unavailable"));
    const screen = await render(<CommercialEvidenceRunDetailRoute />);
    await waitFor(() =>
      expect(
        screen.getByLabelText("Product trial evidence run detail notes")
      ).toBeTruthy()
    );
    await fireEvent.changeText(
      screen.getByLabelText("Product trial evidence run detail notes"),
      "Keep this failed evidence note"
    );
    await fireEvent.press(screen.getByLabelText("Save product trial evidence run detail"));

    await waitFor(() =>
      expect(screen.getByText("Evidence update unavailable")).toBeTruthy()
    );
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(
      screen.getByLabelText("Product trial evidence run detail notes").props.value
    ).toBe("Keep this failed evidence note");
  });

  it("uses one H1 and explicit H2 sections on Evidence Run detail", async () => {
    const screen = await render(<CommercialEvidenceRunDetailRoute />);
    await waitFor(() =>
      expect(screen.getByRole("header", { name: "Bloom Formula Trial" })).toBeTruthy()
    );

    expect(
      screen.getByRole("header", { name: "Bloom Formula Trial" }).props["aria-level"]
    ).toBe(1);
    [
      "Commercial Context",
      "Linked Evidence",
      "Measurement Plan",
      "Harvest Quality Notes",
      "Product Trial Crop Summary",
      "Update Evidence Run Status",
      "Next Commercial Actions"
    ].forEach((heading) => {
      expect(screen.getByRole("header", { name: heading }).props["aria-level"]).toBe(2);
    });
  });

  it("prepares one timeline export at a time and announces its completed handoff", async () => {
    let resolveExport: (value: string) => void = () => {};
    mockExportVisualTimeline.mockReturnValue(
      new Promise((resolve) => {
        resolveExport = resolve;
      })
    );
    const screen = await render(<CommercialEvidenceRunDetailRoute />);
    await waitFor(() =>
      expect(screen.getByLabelText("Export commercial visual grow timeline")).toBeTruthy()
    );
    const button = screen.getByLabelText("Export commercial visual grow timeline");
    const exporting = fireEvent.press(button);
    await screen.findByText("Preparing...");
    await fireEvent.press(button);
    expect(mockExportVisualTimeline).toHaveBeenCalledTimes(1);
    expect(mockExportVisualTimeline).toHaveBeenCalledWith(
      "Bloom Formula Trial — Visual Grow Timeline",
      expect.arrayContaining([expect.objectContaining({ sourceId: "grow-1" })])
    );
    expect(screen.getByText("Preparing...")).toBeTruthy();
    expect(button.props.accessibilityState).toMatchObject({ disabled: true, busy: true });
    await act(async () => {
      resolveExport("web-download");
      await exporting;
    });
    expect(screen.getByText("Visual timeline download prepared.")).toBeTruthy();
    expect(
      screen.getByLabelText("Export commercial visual grow timeline").props
        .accessibilityState
    ).toMatchObject({ disabled: false, busy: false });
    expect(mockUpdateCommercialGrow).not.toHaveBeenCalled();
    expect(mockCreateCommercialGrow).not.toHaveBeenCalled();
  });

  it("clears old export success, reports a safe failure, and permits deliberate retry", async () => {
    const screen = await render(<CommercialEvidenceRunDetailRoute />);
    await waitFor(() =>
      expect(screen.getByLabelText("Export commercial visual grow timeline")).toBeTruthy()
    );
    await fireEvent.press(screen.getByLabelText("Export commercial visual grow timeline"));
    await waitFor(() =>
      expect(screen.getByText("Visual timeline download prepared.")).toBeTruthy()
    );
    mockExportVisualTimeline.mockRejectedValueOnce(
      new Error("https://private.example/photo?token=secret private-storage-id")
    );
    await fireEvent.press(screen.getByLabelText("Export commercial visual grow timeline"));
    expect(screen.queryByText("Visual timeline download prepared.")).toBeNull();
    await waitFor(() =>
      expect(
        screen.getByText(
          "The visual timeline could not be prepared. Check its photos, then try again."
        )
      ).toBeTruthy()
    );
    expect(
      screen.queryByText(/private\.example|token=secret|private-storage-id/)
    ).toBeNull();
    expect(screen.queryByText("Visual timeline download prepared.")).toBeNull();
    expect(screen.getByRole("alert")).toBeTruthy();
    mockExportVisualTimeline.mockResolvedValueOnce("native-share");
    await fireEvent.press(screen.getByLabelText("Export commercial visual grow timeline"));
    expect(screen.queryByText("Timeline export unavailable")).toBeNull();
    await waitFor(() =>
      expect(screen.getByText("Visual timeline share sheet opened.")).toBeTruthy()
    );
    expect(mockExportVisualTimeline).toHaveBeenCalledTimes(3);
    expect(mockUpdateCommercialGrow).not.toHaveBeenCalled();
  });

  it.each(["success", "failure"])(
    "ignores a late export %s after grow A changes to B and back to A",
    async (outcome) => {
      let resolveExport: (value: string) => void = () => {};
      let rejectExport: (error: Error) => void = () => {};
      mockExportVisualTimeline.mockReturnValueOnce(
        new Promise((resolve, reject) => {
          resolveExport = resolve;
          rejectExport = reject;
        })
      );
      mockFetchCommercialGrow.mockImplementation(async (id) => ({ ...evidenceRun, id }));
      const screen = await render(<CommercialEvidenceRunDetailRoute />);
      await waitFor(() =>
        expect(
          screen.getByLabelText("Export commercial visual grow timeline")
        ).toBeTruthy()
      );
      const exporting = fireEvent.press(
        screen.getByLabelText("Export commercial visual grow timeline")
      );
      await screen.findByText("Preparing...");
      mockGrowId = "grow-2";
      await screen.rerender(<CommercialEvidenceRunDetailRoute />);
      await waitFor(() => expect(mockFetchCommercialGrow).toHaveBeenCalledWith("grow-2"));
      mockGrowId = "grow-1";
      await screen.rerender(<CommercialEvidenceRunDetailRoute />);
      await waitFor(() => expect(mockFetchCommercialGrow).toHaveBeenCalledTimes(3));
      await act(async () => {
        if (outcome === "success") resolveExport("web-download");
        else rejectExport(new Error("Late private export error"));
        await exporting;
      });
      expect(screen.queryByText("Visual timeline download prepared.")).toBeNull();
      expect(screen.queryByText("Timeline export unavailable")).toBeNull();
      expect(screen.queryByText("Late private export error")).toBeNull();
      expect(screen.queryByText("Preparing...")).toBeNull();
      await fireEvent.press(screen.getByLabelText("Export commercial visual grow timeline"));
      await waitFor(() =>
        expect(screen.getByText("Visual timeline download prepared.")).toBeTruthy()
      );
      expect(mockExportVisualTimeline).toHaveBeenCalledTimes(2);
      expect(mockUpdateCommercialGrow).not.toHaveBeenCalled();
    }
  );

  it.each(["success", "failure"])(
    "settles an export %s after unmount without feedback in the next mounted screen",
    async (outcome) => {
      let resolveExport: (value: string) => void = () => {};
      let rejectExport: (error: Error) => void = () => {};
      mockExportVisualTimeline.mockReturnValueOnce(
        new Promise((resolve, reject) => {
          resolveExport = resolve;
          rejectExport = reject;
        })
      );
      const previous = await render(<CommercialEvidenceRunDetailRoute />);
      await waitFor(() =>
        expect(
          previous.getByLabelText("Export commercial visual grow timeline")
        ).toBeTruthy()
      );
      const exporting = fireEvent.press(
        previous.getByLabelText("Export commercial visual grow timeline")
      );
      await previous.findByText("Preparing...");
      await previous.unmount();
      const screen = await render(<CommercialEvidenceRunDetailRoute />);
      await waitFor(() =>
        expect(
          screen.getByLabelText("Export commercial visual grow timeline")
        ).toBeTruthy()
      );
      await act(async () => {
        if (outcome === "success") resolveExport("web-download");
        else rejectExport(new Error("Late private export error"));
        await exporting;
      });
      expect(screen.queryByText("Visual timeline download prepared.")).toBeNull();
      expect(screen.queryByText("Timeline export unavailable")).toBeNull();
      expect(screen.queryByText("Late private export error")).toBeNull();
      expect(mockUpdateCommercialGrow).not.toHaveBeenCalled();
    }
  );
});
