import React from "react";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";

import CommercialBatchPlannerRoute from "@/app/home/commercial/batch-planner";
import CommercialTrialsRoute from "@/app/home/commercial/trials";

async function pressTwiceWhilePending(action: { props: Record<string, unknown> }) {
  const { onClick } = action.props;
  if (typeof onClick !== "function") throw new Error("Expected a native Pressable click handler");
  const event = { nativeEvent: {}, target: action, currentTarget: action };
  await act(async () => {
    onClick(event);
    onClick(event);
  });
}

const mockFetchProductTrials = jest.fn();
const mockCreateProductTrial = jest.fn();
const mockFetchProducts = jest.fn();
const mockFetchProductLines = jest.fn();
const mockFetchProductTrialEvidenceRuns = jest.fn();
const mockFetchSoilNutrientBatches = jest.fn();
const mockCreateSoilNutrientBatch = jest.fn();
const mockAskPersonalAssistant = jest.fn();

jest.mock("@/api/commercialWorkflows", () => ({
  fetchProductTrials: (...args: any[]) => mockFetchProductTrials(...args),
  createProductTrial: (...args: any[]) => mockCreateProductTrial(...args),
  fetchProducts: (...args: any[]) => mockFetchProducts(...args),
  fetchProductLines: (...args: any[]) => mockFetchProductLines(...args),
  fetchProductTrialEvidenceRuns: (...args: any[]) =>
    mockFetchProductTrialEvidenceRuns(...args),
  fetchSoilNutrientBatches: (...args: any[]) => mockFetchSoilNutrientBatches(...args),
  createSoilNutrientBatch: (...args: any[]) => mockCreateSoilNutrientBatch(...args)
}));

jest.mock("@/api/personalAssistant", () => ({
  askPersonalAssistant: (...args: any[]) => mockAskPersonalAssistant(...args)
}));

jest.mock("expo-router", () => {
  const React = require("react");
  return {
    Link: ({ children, href }: any) => {
      const child = React.Children.only(children);
      if (Array.isArray(child.props.style)) {
        throw new Error("Link children must receive a flattened web style");
      }
      return React.cloneElement(child, { href });
    }
  };
});

jest.mock("@/components/layout/AppPage", () => {
  const React = require("react");
  const { Text, View } = require("react-native");
  return ({ children, header, backFallbackHref, routeKey }: any) =>
    React.createElement(
      View,
      { accessibilityLabel: `app-page-${routeKey}` },
      React.createElement(Text, null, `Shared Back ${backFallbackHref}`),
      header,
      children
    );
});

jest.mock("@/components/layout/AppCard", () => {
  const React = require("react");
  const { View } = require("react-native");
  return ({ children }: any) => React.createElement(View, null, children);
});

describe("Commercial Product Trial and Batch routes", () => {
  beforeEach(() => {
    jest.resetAllMocks();
    mockFetchProductTrials.mockResolvedValue([]);
    mockFetchProducts.mockResolvedValue([]);
    mockFetchProductLines.mockResolvedValue([]);
    mockFetchProductTrialEvidenceRuns.mockResolvedValue([]);
    mockFetchSoilNutrientBatches.mockResolvedValue([]);
  });

  it("keeps pending trial records unknown and both creation actions unavailable", async () => {
    let resolveRead!: (value: any[]) => void;
    mockFetchProductTrials.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveRead = resolve;
        })
    );
    const screen = await render(<CommercialTrialsRoute />);
    await fireEvent.changeText(screen.getByLabelText("Product trial name"), "Unsaved trial");
    await fireEvent.changeText(
      screen.getByLabelText("Hypothetical hat trial price in US dollars"),
      "34"
    );
    expect(screen.queryByText("No product trials yet.")).toBeNull();
    expect(screen.queryByText(/No saved trial product records/)).toBeNull();
    expect(screen.getByLabelText("Create product trial")).toBeDisabled();
    expect(
      screen.getByLabelText("Start purchase-intent hat concept trial")
    ).toBeDisabled();
    await fireEvent.press(screen.getByLabelText("Create product trial"));
    await fireEvent.press(screen.getByLabelText("Start purchase-intent hat concept trial"));
    expect(mockCreateProductTrial).not.toHaveBeenCalled();
    await act(async () => resolveRead([]));
    expect(screen.getByText("No product trials yet.")).toBeTruthy();
    expect(screen.getByLabelText("Create product trial")).toBeEnabled();
  });

  it.each(["trials", "products", "lines", "batches", "evidence runs"])(
    "does not call a failed %s read empty or permit a trial write",
    async (failedRead) => {
      const readers: Record<string, jest.Mock> = {
        trials: mockFetchProductTrials,
        products: mockFetchProducts,
        lines: mockFetchProductLines,
        batches: mockFetchSoilNutrientBatches,
        "evidence runs": mockFetchProductTrialEvidenceRuns
      };
      readers[failedRead].mockRejectedValueOnce(new Error("Trial records unavailable"));
      const screen = await render(<CommercialTrialsRoute />);
      await waitFor(() =>
        expect(screen.getByText("Trial records unavailable")).toBeTruthy()
      );
      await fireEvent.changeText(screen.getByLabelText("Product trial name"), "Retained trial");
      await fireEvent.changeText(screen.getByLabelText("Trial notes"), "Retained notes");
      await fireEvent.changeText(
        screen.getByLabelText("Hypothetical hat trial price in US dollars"),
        "34"
      );
      expect(screen.queryByText("No product trials yet.")).toBeNull();
      expect(screen.queryAllByText(/No saved trial/)).toHaveLength(0);
      expect(
        screen.getByText("Trial records are unavailable. Retry before creating a trial.")
      ).toBeTruthy();
      expect(screen.getByLabelText("Create product trial")).toBeDisabled();
      expect(
        screen.getByLabelText("Start purchase-intent hat concept trial")
      ).toBeDisabled();

      let resolveRetry!: (value: any[]) => void;
      mockFetchProductTrials.mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveRetry = resolve;
          })
      );
      mockFetchProducts.mockResolvedValue([{ id: "product-1", name: "Saved product" }]);
      const retry = screen.getByLabelText("Retry product trials");
      await pressTwiceWhilePending(retry);
      expect(mockFetchProductTrials).toHaveBeenCalledTimes(2);
      expect(screen.getByLabelText("Create product trial")).toBeDisabled();
      await act(async () => resolveRetry([{ id: "trial-1", trialName: "Saved trial" }]));
      expect(screen.getByText("Saved trial")).toBeTruthy();
      expect(screen.getByLabelText("Trial product: Saved product")).toBeTruthy();
      expect(screen.getByLabelText("Product trial name").props.value).toBe(
        "Retained trial"
      );
      expect(screen.getByLabelText("Trial notes").props.value).toBe("Retained notes");
      expect(
        screen.getByLabelText("Hypothetical hat trial price in US dollars").props.value
      ).toBe("34");
      expect(screen.getByLabelText("Create product trial")).toBeEnabled();
      expect(
        screen.getByLabelText("Start purchase-intent hat concept trial")
      ).toBeEnabled();
      expect(mockCreateProductTrial).not.toHaveBeenCalled();
    }
  );

  it("rejects an invalid Product Trial plant count without sending a write", async () => {
    const screen = await render(<CommercialTrialsRoute />);
    await waitFor(() =>
      expect(screen.queryByText("Loading product trials...")).toBeNull()
    );
    expect(screen.getByText("Shared Back /home/commercial/more")).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText("Product trial name"), "Veg response");
    await fireEvent.changeText(screen.getByLabelText("Trial plant count"), "-2");
    await fireEvent.press(screen.getByLabelText("Create product trial"));

    expect(
      screen.getByText("Plant count must be a whole number greater than zero.")
    ).toBeTruthy();
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(mockCreateProductTrial).not.toHaveBeenCalled();
  });

  it("creates one Product Trial, locks its draft, and announces progress", async () => {
    let resolveCreate: ((value: any) => void) | undefined;
    mockCreateProductTrial.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveCreate = resolve;
        })
    );
    const screen = await render(<CommercialTrialsRoute />);
    await waitFor(() =>
      expect(screen.queryByText("Loading product trials...")).toBeNull()
    );
    await fireEvent.changeText(screen.getByLabelText("Product trial name"), "Flower trial");
    const createAction = screen.getByLabelText("Create product trial");

    await pressTwiceWhilePending(createAction);

    expect(mockCreateProductTrial).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText("Creating product trial in progress")).toBeTruthy();
    expect(screen.getByLabelText("Product trial name").props.editable).toBe(false);

    await act(async () => {
      resolveCreate?.({ id: "trial-1", trialName: "Flower trial", status: "planned" });
    });
    await waitFor(() => expect(screen.getByText("Product trial created.")).toBeTruthy());
  });

  it("retains a Product Trial draft after a create failure", async () => {
    mockCreateProductTrial.mockRejectedValue(new Error("Trial service unavailable"));
    const screen = await render(<CommercialTrialsRoute />);
    await waitFor(() =>
      expect(screen.queryByText("Loading product trials...")).toBeNull()
    );
    await fireEvent.changeText(screen.getByLabelText("Product trial name"), "Retained trial");
    await fireEvent.press(screen.getByLabelText("Create product trial"));

    await waitFor(() =>
      expect(screen.getByText("Trial service unavailable")).toBeTruthy()
    );
    expect(screen.getByLabelText("Product trial name").props.value).toBe(
      "Retained trial"
    );
  });

  it("starts an owner-approved not-for-sale hat concept trial with a hypothetical price", async () => {
    mockCreateProductTrial.mockResolvedValue({
      id: "concept-trial-1",
      trialName: "GrowPathAI Circuit Leaf — Midnight purchase-intent trial",
      status: "active"
    });
    const screen = await render(<CommercialTrialsRoute />);
    await waitFor(() =>
      expect(screen.queryByText("Loading product trials...")).toBeNull()
    );

    await fireEvent.changeText(
      screen.getByLabelText("Hypothetical hat trial price in US dollars"),
      "34"
    );
    const createAction = screen.getByLabelText("Start purchase-intent hat concept trial");
    await fireEvent.press(createAction);

    await waitFor(() => expect(mockCreateProductTrial).toHaveBeenCalledTimes(1));
    expect(mockCreateProductTrial).toHaveBeenCalledWith(
      expect.objectContaining({
        trialType: "purchase_intent_concept",
        conceptAssetId: "growpathai-hat-circuit-leaf-midnight-purchase-intent-trial",
        question: "Would you buy this hat for $34.00?",
        candidatePrice: 34,
        priceCurrency: "USD",
        publicTrial: true,
        ownerApprovedArtwork: true,
        rightsReviewStatus: "not_required",
        itemForSale: false,
        saleEnabled: false,
        responseCreatesOrder: false,
        status: "active"
      })
    );
    expect(
      screen.getByText(
        "Purchase-intent concept trial started. It is not a product listing and cannot accept orders or payment."
      )
    ).toBeTruthy();
  });

  it.each(["batches", "products", "lines", "evidence"])(
    "blocks Batch creation and AI fill after a failed %s read",
    async (failedRead) => {
      const readers: Record<string, jest.Mock> = {
        batches: mockFetchSoilNutrientBatches,
        products: mockFetchProducts,
        lines: mockFetchProductLines,
        evidence: mockFetchProductTrialEvidenceRuns
      };
      readers[failedRead].mockRejectedValueOnce(new Error("Batch records unavailable"));
      const screen = await render(<CommercialBatchPlannerRoute />);
      await screen.findByText("Batch records unavailable");
      await fireEvent.changeText(
        screen.getByLabelText("Commercial batch name"),
        "Retained batch"
      );
      expect(screen.queryByText("No commercial batches yet.")).toBeNull();
      expect(screen.queryAllByText(/No saved batch/)).toHaveLength(0);
      expect(screen.queryAllByText("0")).toHaveLength(0);
      expect(screen.getByLabelText("Create commercial batch")).toBeDisabled();
      expect(
        screen.getByLabelText("Fill commercial batch from saved records")
      ).toBeDisabled();
      await fireEvent.press(screen.getByLabelText("Create commercial batch"));
      await fireEvent.press(screen.getByLabelText("Fill commercial batch from saved records"));
      expect(mockCreateSoilNutrientBatch).not.toHaveBeenCalled();
      expect(mockAskPersonalAssistant).not.toHaveBeenCalled();
      await fireEvent.press(screen.getByLabelText("Retry commercial batches"));
      await screen.findByText("No commercial batches yet.");
      expect(screen.getByLabelText("Commercial batch name").props.value).toBe(
        "Retained batch"
      );
      expect(screen.getByLabelText("Create commercial batch")).toBeEnabled();
      expect(
        screen.getByLabelText("Fill commercial batch from saved records")
      ).toBeEnabled();
    }
  );

  it("keeps pending Batch metrics and choices unknown until all reads settle", async () => {
    let resolveRead!: (value: any[]) => void;
    mockFetchProductLines.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveRead = resolve;
        })
    );
    const screen = await render(<CommercialBatchPlannerRoute />);
    await fireEvent.changeText(screen.getByLabelText("Commercial batch name"), "Unsaved batch");
    expect(screen.queryAllByText("0")).toHaveLength(0);
    expect(screen.queryAllByText(/No saved batch/)).toHaveLength(0);
    expect(screen.queryByText("No commercial batches yet.")).toBeNull();
    expect(screen.getByLabelText("Create commercial batch")).toBeDisabled();
    expect(
      screen.getByLabelText("Fill commercial batch from saved records")
    ).toBeDisabled();
    await act(async () => resolveRead([]));
    expect(screen.getByText("No commercial batches yet.")).toBeTruthy();
    expect(screen.getByLabelText("Create commercial batch")).toBeEnabled();
  });

  it("rejects invalid Batch volume without silently omitting it", async () => {
    const screen = await render(<CommercialBatchPlannerRoute />);
    await waitFor(() => expect(screen.queryByText("Loading batches...")).toBeNull());
    expect(screen.getByText("Shared Back /home/commercial/more")).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText("Commercial batch name"), "Veg Mix");
    await fireEvent.changeText(screen.getByLabelText("Commercial batch volume"), "-1");
    await fireEvent.press(screen.getByLabelText("Create commercial batch"));

    expect(
      screen.getByText("Batch volume must be a number that is zero or greater.")
    ).toBeTruthy();
    expect(mockCreateSoilNutrientBatch).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Commercial batch name").props.value).toBe("Veg Mix");
  });

  it("creates one Batch, includes notes, locks its draft, and announces progress", async () => {
    let resolveCreate: ((value: any) => void) | undefined;
    mockCreateSoilNutrientBatch.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveCreate = resolve;
        })
    );
    const screen = await render(<CommercialBatchPlannerRoute />);
    await waitFor(() => expect(screen.queryByText("Loading batches...")).toBeNull());
    await fireEvent.changeText(screen.getByLabelText("Commercial batch name"), "Living Mix");
    await fireEvent.changeText(screen.getByLabelText("Commercial batch notes"), "Hold for QA");
    const createAction = screen.getByLabelText("Create commercial batch");

    await pressTwiceWhilePending(createAction);

    expect(mockCreateSoilNutrientBatch).toHaveBeenCalledTimes(1);
    expect(mockCreateSoilNutrientBatch).toHaveBeenCalledWith(
      expect.objectContaining({ batchName: "Living Mix", notes: "Hold for QA" })
    );
    expect(screen.getByLabelText("Creating commercial batch in progress")).toBeTruthy();
    expect(screen.getByLabelText("Commercial batch name").props.editable).toBe(false);

    await act(async () => {
      resolveCreate?.({ id: "batch-1", batchName: "Living Mix", status: "planned" });
    });
    await waitFor(() =>
      expect(screen.getByText("Commercial batch created.")).toBeTruthy()
    );
  });

  it("prefills once without erasing owner-entered values when AI leaves fields blank", async () => {
    let resolvePrefill: ((value: any) => void) | undefined;
    mockAskPersonalAssistant.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolvePrefill = resolve;
        })
    );
    const screen = await render(<CommercialBatchPlannerRoute />);
    await waitFor(() => expect(screen.queryByText("Loading batches...")).toBeNull());
    await fireEvent.changeText(screen.getByLabelText("Commercial batch name"), "Owner draft");
    const prefillAction = screen.getByLabelText(
      "Fill commercial batch from saved records"
    );

    await pressTwiceWhilePending(prefillAction);

    expect(mockAskPersonalAssistant).toHaveBeenCalledTimes(1);
    expect(
      screen.getByLabelText("Filling commercial batch from saved records in progress")
    ).toBeTruthy();
    await act(async () => {
      resolvePrefill?.({
        reply: JSON.stringify({
          batchName: "",
          purpose: "trial_batch",
          notes: "Review COA"
        })
      });
    });

    await waitFor(() =>
      expect(screen.getByText(/Draft filled from saved records/)).toBeTruthy()
    );
    expect(screen.getByLabelText("Commercial batch name").props.value).toBe(
      "Owner draft"
    );
    expect(screen.getByLabelText("Commercial batch purpose").props.value).toBe(
      "trial_batch"
    );
  });
});
