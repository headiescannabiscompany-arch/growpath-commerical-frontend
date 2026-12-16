import React from "react";
import { fireEvent, render as baseRender, waitFor } from "@testing-library/react-native";

import ExpenseReceiptTool from "@/features/businessDesk/ExpenseReceiptTool";

async function render(...args: Parameters<typeof baseRender>) {
  const screen = await baseRender(...args);
  await fireEvent.changeText(screen.getByLabelText("Currency"), "USD");
  return screen;
}

const mockArchive = jest.fn();
const mockCreate = jest.fn();
const mockExport = jest.fn();
const mockList = jest.fn();
const mockPreviewBatch = jest.fn();
const mockPrepareBatch = jest.fn();
const mockUpdate = jest.fn();
let mockUploadTypes: string[] = [];
let mockCapabilityLoading = false;
let mockCapabilityError: Error | null = null;
const mockReloadCapabilities = jest.fn();

jest.mock("@/api/businessDesk", () => ({
  archiveBusinessDeskRecord: (...args: any[]) => mockArchive(...args),
  businessDeskWorkspaceKey: (workspace: any) =>
    workspace.workspaceType === "facility"
      ? `facility:${workspace.facilityId}`
      : "commercial",
  createBusinessDeskRecord: (...args: any[]) => mockCreate(...args),
  listBusinessDeskRecords: (...args: any[]) => mockList(...args),
  requireBusinessDeskWorkspace: (workspace: any) => workspace,
  updateBusinessDeskRecord: (...args: any[]) => mockUpdate(...args)
}));

jest.mock("@/api/businessDeskArtifacts", () => ({
  ...jest.requireActual("@/api/businessDeskArtifacts"),
  previewBusinessDeskArtifact: (...args: any[]) => mockPreviewBatch(...args),
  prepareBusinessDeskArtifact: (...args: any[]) => mockPrepareBatch(...args)
}));

jest.mock("@/utils/exportToCsv", () => ({
  exportCsvContent: (...args: any[]) => mockExport(...args)
}));

jest.mock("@/features/businessDesk/useBusinessDeskProviderOperation", () => ({
  useBusinessDeskProviderCapabilities: () => ({
    capabilities: {
      receiptUploadTypes: mockUploadTypes,
      expenseReceiptExtraction: {
        enabled: false,
        requiresReview: true,
        creditCost: 1,
        code: "capability_unavailable"
      },
      businessAsk: {
        enabled: false,
        createsDraftOnly: true,
        creditCost: 1,
        code: "capability_unavailable"
      },
      maxAskRecords: 50,
      maxAskDateRangeDays: 366,
      askRecordKinds: [
        "price_margin_scenario",
        "quote",
        "lead",
        "job",
        "expense",
        "vendor_comparison",
        "cash_flow_snapshot"
      ],
      inventorySelection: "explicit_boolean"
    },
    loading: mockCapabilityLoading,
    error: mockCapabilityError,
    reload: mockReloadCapabilities
  }),
  useBusinessDeskProviderOperation: () => ({
    operation: null,
    busy: null,
    error: null,
    notice: "",
    start: jest.fn(),
    refresh: jest.fn(),
    cancel: jest.fn(),
    startNewAttempt: jest.fn()
  })
}));

jest.mock("@/features/businessDesk/ProtectedAttachmentField", () => {
  const React = require("react");
  const { Pressable, Text, View } = require("react-native");
  return ({
    attachmentIds,
    onChange,
    onReadyAttachmentIdsChange,
    onUserEdit,
    purpose,
    allowedMimeTypes,
    title
  }: any) => {
    const id = "507f191e810c19729de86101";
    return React.createElement(
      View,
      null,
      React.createElement(Text, null, title),
      React.createElement(
        Text,
        null,
        `Protected attachment IDs: ${attachmentIds.join(",")}`
      ),
      React.createElement(
        Pressable,
        {
          accessibilityLabel: `Test add ${purpose} attachment`,
          disabled: !allowedMimeTypes?.length,
          accessibilityState: { disabled: !allowedMimeTypes?.length },
          onPress: () => {
            onChange([...attachmentIds, id]);
            onReadyAttachmentIdsChange?.([...attachmentIds, id]);
            onUserEdit?.();
          }
        },
        React.createElement(Text, null, "Test add ready attachment")
      )
    );
  };
});

jest.mock("@/components/layout/AppPage", () => {
  const React = require("react");
  const { View } = require("react-native");
  return ({ header, children }: any) => React.createElement(View, null, header, children);
});

jest.mock("@/components/layout/AppCard", () => {
  const React = require("react");
  const { Text, View } = require("react-native");
  return ({ title, subtitle, children }: any) =>
    React.createElement(
      View,
      null,
      title ? React.createElement(Text, null, title) : null,
      subtitle ? React.createElement(Text, null, subtitle) : null,
      children
    );
});

jest.mock("@/components/forms/CalendarDateField", () => {
  const React = require("react");
  const { Pressable, Text } = require("react-native");
  return ({ accessibilityLabel, label, onChange }: any) =>
    React.createElement(
      Pressable,
      {
        accessibilityLabel: accessibilityLabel || label,
        onPress: () => onChange("2026-08-22")
      },
      React.createElement(Text, null, label)
    );
});

function expenseArtifactPreview() {
  const content = '"section","field"\r\n';
  const artifact = {
    mode: "csv" as const,
    contentType: "text/csv; charset=utf-8" as const,
    filename: "expenses-1-reviewed.csv",
    content,
    projectionVersion: "business-desk-artifact-projection-v1" as const,
    redactionProfile: "expense_private_csv_v1" as const,
    fieldManifest: ["section", "field"],
    checksumSha256: "a".repeat(64),
    bytes: content.length,
    rowCount: 1,
    recordCount: 1,
    deliveryStatus: "not_observed" as const
  };
  return {
    artifactKind: "expense_csv_batch" as const,
    artifact,
    recordPins: [
      {
        recordId: "507f191e810c19729de86020",
        revisionId: "507f191e810c19729de86022",
        recordKind: "expense" as const,
        version: 4
      }
    ],
    previewConfirmationSha256: "b".repeat(64)
  };
}

function expensePreparedArtifact(replay = false) {
  const preview = expenseArtifactPreview();
  const { content: _content, ...metadata } = preview.artifact;
  return {
    artifactKind: preview.artifactKind,
    receipt: {
      id: "507f191e810c19729de86023",
      artifactKind: preview.artifactKind,
      exportKind: preview.artifactKind,
      recordPins: preview.recordPins,
      preparedArtifact: metadata,
      actorRelationship: { prepared: true },
      createdAt: "2026-08-22T18:00:00.000Z"
    },
    artifact: preview.artifact,
    recordPins: preview.recordPins,
    idempotentReplay: replay
  };
}

describe("ExpenseReceiptTool", () => {
  beforeEach(() => {
    mockUploadTypes = ["image/jpeg", "application/pdf"];
    mockCapabilityLoading = false;
    mockCapabilityError = null;
    mockReloadCapabilities.mockReset();
    mockArchive.mockReset();
    mockCreate.mockReset();
    mockExport.mockReset().mockResolvedValue({
      ok: true,
      filename: "growpath-business-expenses",
      rowCount: 0,
      method: "web-download"
    });
    mockList.mockReset().mockResolvedValue([]);
    mockPreviewBatch.mockReset();
    mockPrepareBatch.mockReset();
    mockUpdate.mockReset();
  });

  it.each(["loading", "failed", "unsupported"])(
    "withholds new uploads for %s readiness and preserves manual entry",
    async (state) => {
      mockCapabilityLoading = state === "loading";
      mockCapabilityError = state === "failed" ? new Error("Unavailable") : null;
      if (state === "unsupported") mockUploadTypes = [];
      const screen = await render(
        <ExpenseReceiptTool
          workspace={{ workspaceType: "commercial" }}
          workspaceLabel="Commercial"
          basePath="/home/commercial/business-desk"
        />
      );
      await waitFor(() => expect(mockList).toHaveBeenCalled());
      expect(screen.getByLabelText("Test add expense_receipt attachment")).toBeDisabled();
      expect(screen.queryByText(/uploads are available for/i)).toBeNull();
      await fireEvent.changeText(
        screen.getByLabelText("Record title"),
        "Manual receipt retained"
      );
      if (state !== "loading") {
        await fireEvent.press(screen.getByLabelText("Retry receipt availability check"));
        expect(mockReloadCapabilities).toHaveBeenCalledTimes(1);
        expect(screen.getByLabelText("Record title").props.value).toBe(
          "Manual receipt retained"
        );
      }
      expect(mockCreate).not.toHaveBeenCalled();
    }
  );

  it("allows supported uploads while AI extraction remains unavailable", async () => {
    const screen = await render(
      <ExpenseReceiptTool
        workspace={{ workspaceType: "commercial" }}
        workspaceLabel="Commercial"
        basePath="/home/commercial/business-desk"
      />
    );
    await waitFor(() => expect(mockList).toHaveBeenCalled());
    expect(
      screen.getByLabelText("Test add expense_receipt attachment")
    ).not.toBeDisabled();
    expect(
      screen.getByText(/uploads are available for the supported file types/i)
    ).toBeTruthy();
    expect(
      screen.getByLabelText("Extract a review draft from the saved READY receipt")
    ).toBeDisabled();
  });

  it("creates only a draft with exact manual minor units and no extraction claim", async () => {
    mockCreate.mockImplementation(async (_workspace, input) => ({
      _id: "expense-1",
      kind: "expense",
      title: input.title,
      status: input.status,
      version: 1,
      payload: input.payload
    }));
    const screen = await render(
      <ExpenseReceiptTool
        workspace={{ workspaceType: "facility", facilityId: "facility-1" }}
        workspaceLabel="Facility"
        basePath="/home/facility/business-desk"
      />
    );
    await waitFor(() => expect(mockList).toHaveBeenCalled());

    await fireEvent.changeText(screen.getByLabelText("Record title"), "Supply receipt");
    await fireEvent.changeText(screen.getByLabelText("Merchant or vendor"), "Garden Supply");
    await fireEvent.press(screen.getByLabelText("Expense date"));
    await fireEvent.changeText(screen.getByLabelText("Full amount"), "15.25");
    await fireEvent.changeText(screen.getByLabelText("Tax shown on source"), "1.25");
    await fireEvent.changeText(screen.getByLabelText("Category"), "supplies");
    await fireEvent.press(screen.getByLabelText("Add expense item line"));
    await fireEvent.changeText(screen.getByLabelText("Expense item 1 description"), "Soil bag");
    await fireEvent.changeText(screen.getByLabelText("Expense item 1 quantity"), "1.5");
    await fireEvent.changeText(screen.getByLabelText("Expense item 1 unit amount"), "9.00");
    await fireEvent.press(screen.getByLabelText("Save expense draft"));

    await waitFor(() => expect(mockCreate).toHaveBeenCalledTimes(1));
    expect(mockCreate).toHaveBeenCalledWith(
      { workspaceType: "facility", facilityId: "facility-1" },
      expect.objectContaining({
        kind: "expense",
        title: "Supply receipt",
        status: "draft",
        idempotencyKey: expect.stringMatching(/^expense-create-/),
        payload: {
          expense: expect.objectContaining({
            merchant: "Garden Supply",
            amountMinor: 1525,
            taxMinor: 125,
            currency: "USD",
            minorUnitDigits: 2,
            category: "supplies",
            receiptAssetId: "",
            extractionProvenance: expect.objectContaining({ origin: "manual" }),
            review: expect.objectContaining({ status: "draft" }),
            itemLines: [
              expect.objectContaining({
                description: "Soil bag",
                quantityMicros: 1_500_000,
                unitAmountMinor: 900,
                lineTotalMinor: 1350
              })
            ]
          })
        }
      })
    );
  });

  it("preserves blank manual tax as unknown when saving and reopening", async () => {
    mockCreate.mockImplementation(async (_workspace, input) => ({
      _id: "expense-unknown-tax",
      kind: "expense",
      title: input.title,
      status: input.status,
      version: 1,
      payload: input.payload
    }));
    const screen = await render(
      <ExpenseReceiptTool
        workspace={{ workspaceType: "commercial" }}
        workspaceLabel="Commercial"
        basePath="/home/commercial/business-desk"
      />
    );
    await waitFor(() => expect(mockList).toHaveBeenCalled());

    await fireEvent.changeText(screen.getByLabelText("Record title"), "Unknown-tax receipt");
    await fireEvent.press(screen.getByLabelText("Expense date"));
    await fireEvent.changeText(screen.getByLabelText("Currency"), "USD");
    await fireEvent.changeText(screen.getByLabelText("Full amount"), "10.00");
    await fireEvent.press(screen.getByLabelText("Save expense draft"));

    await waitFor(() => expect(mockCreate).toHaveBeenCalledTimes(1));
    expect(mockCreate.mock.calls[0][1].payload.expense.taxMinor).toBeNull();
    expect(screen.getByLabelText("Tax shown on source").props.value).toBe("");
  });

  it.each([
    [null, ""],
    [0, "0.00"]
  ])("reloads saved tax %p as %p", async (taxMinor, expectedInput) => {
    mockList.mockResolvedValue([
      {
        _id: `expense-tax-${String(taxMinor)}`,
        kind: "expense",
        title: `Saved tax ${String(taxMinor)}`,
        status: "draft",
        version: 1,
        payload: {
          expense: {
            occurredAt: "2026-08-22T00:00:00.000Z",
            amountMinor: 1000,
            taxMinor,
            currency: "USD",
            minorUnitDigits: 2,
            category: "supplies",
            itemLines: []
          }
        }
      }
    ]);
    const screen = await render(
      <ExpenseReceiptTool
        workspace={{ workspaceType: "commercial" }}
        workspaceLabel="Commercial"
        basePath="/home/commercial/business-desk"
      />
    );

    await fireEvent.press(
      await screen.findByLabelText(
        `Open expense / receipt helper Saved tax ${String(taxMinor)}`
      )
    );
    expect(screen.getByLabelText("Tax shown on source").props.value).toBe(expectedInput);
  });

  it.each([
    ["Review saved expense draft", "reviewed"],
    ["Mark saved expense needs correction", "correction_required"],
    ["Reject saved expense draft", "rejected"]
  ])("uses a transition-only request for %s", async (actionLabel, expectedStatus) => {
    const draftRecord = {
      _id: "expense-1",
      kind: "expense",
      title: "Receipt",
      status: "draft",
      version: 3,
      payload: {
        expense: {
          merchant: "Garden Supply",
          occurredAt: "2026-08-22T16:00:00.000Z",
          amountMinor: 1000,
          taxMinor: 0,
          currency: "USD",
          minorUnitDigits: 2,
          category: "supplies",
          paymentMethod: "",
          itemLines: [],
          notes: ""
        }
      }
    };
    mockList.mockResolvedValue([draftRecord]);
    mockUpdate.mockImplementation(async (_workspace, _id, input) => ({
      ...draftRecord,
      status: input.status,
      version: 4
    }));

    const screen = await render(
      <ExpenseReceiptTool
        workspace={{ workspaceType: "commercial" }}
        workspaceLabel="Commercial"
        basePath="/home/commercial/business-desk"
      />
    );
    await fireEvent.press(
      await screen.findByLabelText("Open expense / receipt helper Receipt")
    );
    await fireEvent.press(screen.getByLabelText(actionLabel));

    await waitFor(() => expect(mockUpdate).toHaveBeenCalledTimes(1));
    expect(mockUpdate).toHaveBeenCalledWith(
      { workspaceType: "commercial" },
      "expense-1",
      {
        expectedVersion: 3,
        status: expectedStatus,
        idempotencyKey: expect.stringMatching(/^expense-transition-/)
      }
    );
    const transitionInput = mockUpdate.mock.calls[0][2];
    expect(transitionInput).not.toHaveProperty("title");
    expect(transitionInput).not.toHaveProperty("payload");
    expect(transitionInput).not.toHaveProperty("sourceLinks");
  });

  it("keeps review disabled until an exact draft has been saved", async () => {
    const screen = await render(
      <ExpenseReceiptTool
        workspace={{ workspaceType: "commercial" }}
        workspaceLabel="Commercial"
        basePath="/home/commercial/business-desk"
      />
    );
    await waitFor(() => expect(mockList).toHaveBeenCalled());
    await fireEvent.changeText(screen.getByLabelText("Record title"), "Receipt");
    await fireEvent.press(screen.getByLabelText("Expense date"));
    await fireEvent.changeText(screen.getByLabelText("Full amount"), "10");
    expect(
      screen.getByLabelText("Review saved expense draft").props.accessibilityState
        .disabled
    ).toBe(true);
    expect(mockCreate).not.toHaveBeenCalled();
    expect(screen.getByText(/Protected receipt uploads are available/i)).toBeTruthy();
  });

  it("binds only the protected receipt ID supplied by the attachment field", async () => {
    mockCreate.mockImplementation(async (_workspace, input) => ({
      _id: "expense-with-receipt",
      kind: "expense",
      title: input.title,
      status: input.status,
      version: 1,
      payload: input.payload
    }));
    const screen = await render(
      <ExpenseReceiptTool
        workspace={{ workspaceType: "commercial" }}
        workspaceLabel="Commercial"
        basePath="/home/commercial/business-desk"
      />
    );
    await waitFor(() => expect(mockList).toHaveBeenCalled());
    await fireEvent.press(screen.getByLabelText("Test add expense_receipt attachment"));
    await fireEvent.changeText(screen.getByLabelText("Record title"), "Protected receipt");
    await fireEvent.press(screen.getByLabelText("Expense date"));
    await fireEvent.changeText(screen.getByLabelText("Full amount"), "10.00");
    await fireEvent.press(screen.getByLabelText("Save expense draft"));

    await waitFor(() => expect(mockCreate).toHaveBeenCalledTimes(1));
    expect(mockCreate.mock.calls[0][1].payload.expense.receiptAssetId).toBe(
      "507f191e810c19729de86101"
    );
  });

  it("clears the saved receipt reference when the operator starts a new record", async () => {
    const savedReceiptId = "507f191e810c19729de86102";
    mockList.mockResolvedValue([
      {
        _id: "expense-saved-receipt",
        kind: "expense",
        title: "Saved protected receipt",
        status: "draft",
        version: 2,
        payload: {
          expense: {
            merchant: "Garden Supply",
            occurredAt: "2026-08-22T16:00:00.000Z",
            amountMinor: 1000,
            taxMinor: 0,
            currency: "USD",
            minorUnitDigits: 2,
            category: "supplies",
            receiptAssetId: savedReceiptId,
            itemLines: [],
            notes: ""
          }
        }
      }
    ]);
    const screen = await render(
      <ExpenseReceiptTool
        workspace={{ workspaceType: "commercial" }}
        workspaceLabel="Commercial"
        basePath="/home/commercial/business-desk"
      />
    );
    await fireEvent.press(
      await screen.findByLabelText(
        "Open expense / receipt helper Saved protected receipt"
      )
    );
    expect(screen.getByText(`Protected attachment IDs: ${savedReceiptId}`)).toBeTruthy();
    await fireEvent.press(screen.getByLabelText("Start new expense / receipt helper record"));
    expect(screen.getByText("Protected attachment IDs: ")).toBeTruthy();
    expect(screen.getByLabelText("Currency").props.value).toBe("");
  });

  it("fails closed for new and legacy-blank Expense currency through review and export", async () => {
    const legacyExpense = (status: "draft" | "reviewed", id: string) => ({
      _id: id,
      kind: "expense",
      title: `Legacy ${status} expense`,
      status,
      version: 2,
      payload: {
        expense: {
          merchant: "Legacy merchant",
          occurredAt: "2026-08-22T16:00:00.000Z",
          amountMinor: 1000,
          taxMinor: null,
          currency: "",
          minorUnitDigits: 2,
          category: "supplies",
          itemLines: [],
          review: { status }
        }
      }
    });
    mockList.mockResolvedValue([
      legacyExpense("draft", "expense-legacy-draft"),
      legacyExpense("reviewed", "expense-legacy-reviewed")
    ]);
    const screen = await baseRender(
      <ExpenseReceiptTool
        workspace={{ workspaceType: "commercial" }}
        workspaceLabel="Commercial"
        basePath="/home/commercial/business-desk"
      />
    );

    expect(screen.getByLabelText("Currency").props.value).toBe("");
    expect(
      screen.getByLabelText("Save expense draft").props.accessibilityState.disabled
    ).toBe(true);
    expect(screen.getByText(/No currency is assumed/i)).toBeTruthy();

    expect(await screen.findByText("Legacy reviewed expense")).toBeTruthy();
    expect(
      screen.getByText(/1 reviewed Expense revision has an unknown currency/i)
    ).toBeTruthy();
    expect(
      screen.getByLabelText("Preview filtered reviewed Expense CSV").props
        .accessibilityState.disabled
    ).toBe(true);

    await fireEvent.press(
      screen.getByLabelText("Open expense / receipt helper Legacy draft expense")
    );
    expect(screen.getByLabelText("Currency").props.value).toBe("");
    expect(
      screen.getByLabelText("Review saved expense draft").props.accessibilityState
        .disabled
    ).toBe(true);

    await fireEvent.changeText(screen.getByLabelText("Currency"), "CAD");
    expect(
      screen.getByLabelText("Save expense draft").props.accessibilityState.disabled
    ).toBe(false);
    await fireEvent.press(screen.getByLabelText("Start new expense / receipt helper record"));
    expect(screen.getByLabelText("Currency").props.value).toBe("");
  });

  it("prepares only reviewed filtered revisions through the audited batch contract", async () => {
    mockList.mockResolvedValue([
      {
        _id: "507f191e810c19729de86020",
        kind: "expense",
        title: "Receipt",
        status: "reviewed",
        version: 4,
        payload: {
          expense: {
            merchant: "Garden Supply",
            occurredAt: "2026-08-22T16:00:00.000Z",
            amountMinor: 1000,
            taxMinor: 0,
            currency: "USD",
            minorUnitDigits: 2,
            category: "supplies",
            paymentMethod: "",
            itemLines: [],
            review: { status: "reviewed" },
            notes: ""
          }
        }
      },
      {
        _id: "507f191e810c19729de86021",
        kind: "expense",
        title: "Draft receipt",
        status: "draft",
        version: 2,
        payload: {
          expense: {
            merchant: "Unreviewed merchant",
            occurredAt: "2026-08-21T16:00:00.000Z",
            amountMinor: 500,
            taxMinor: 0,
            currency: "USD",
            minorUnitDigits: 2,
            category: "supplies",
            review: { status: "draft" }
          }
        }
      }
    ]);
    mockPreviewBatch.mockResolvedValue(expenseArtifactPreview());
    mockPrepareBatch.mockResolvedValue(expensePreparedArtifact());
    mockExport.mockResolvedValue({
      ok: true,
      filename: "growpath-business-expenses",
      rowCount: 0,
      method: "native-share-text"
    });
    const screen = await render(
      <ExpenseReceiptTool
        workspace={{ workspaceType: "commercial" }}
        workspaceLabel="Commercial"
        basePath="/home/commercial/business-desk"
      />
    );
    await screen.findByText("Receipt");
    expect(screen.getByText(/2 matching saved records/i)).toBeTruthy();
    expect(screen.getByText(/1 reviewed revision eligible/i)).toBeTruthy();
    await fireEvent.press(screen.getByLabelText("Preview filtered reviewed Expense CSV"));
    await screen.findByLabelText("Reviewed filtered Expense CSV preview content");
    await fireEvent.press(screen.getByLabelText("Confirm and export reviewed Expense CSV"));

    await waitFor(() => expect(mockPrepareBatch).toHaveBeenCalledTimes(1));
    expect(mockPreviewBatch).toHaveBeenCalledWith(
      { workspaceType: "commercial" },
      expect.objectContaining({
        artifactKind: "expense_csv_batch",
        revisionSelections: [{ recordId: "507f191e810c19729de86020", revisionNumber: 4 }]
      }),
      expect.objectContaining({ signal: expect.any(Object) })
    );
    expect(mockPrepareBatch.mock.calls[0][1]).toEqual(
      expect.objectContaining({
        artifactKind: "expense_csv_batch",
        revisionSelections: [{ recordId: "507f191e810c19729de86020", revisionNumber: 4 }],
        confirmed: true,
        previewConfirmationSha256: "b".repeat(64)
      })
    );
    expect(mockExport).toHaveBeenCalledWith(
      "expenses-1-reviewed.csv",
      '"section","field"\r\n'
    );
    expect(
      await screen.findByText(
        /audited preparation for 1 exact saved revision.*system export\/share flow closed.*did not observe whether the file was saved, shared, or delivered/i
      )
    ).toBeTruthy();
  });

  it("reuses the same export identity after an ambiguous failure", async () => {
    mockList.mockResolvedValue([
      {
        _id: "507f191e810c19729de86020",
        kind: "expense",
        title: "Receipt",
        status: "reviewed",
        version: 4,
        payload: {
          expense: {
            merchant: "Garden Supply",
            occurredAt: "2026-08-22T16:00:00.000Z",
            amountMinor: 1000,
            taxMinor: 0,
            currency: "USD",
            minorUnitDigits: 2,
            category: "supplies",
            review: { status: "reviewed" }
          }
        }
      }
    ]);
    mockPreviewBatch.mockResolvedValue(expenseArtifactPreview());
    mockPrepareBatch
      .mockRejectedValueOnce(new Error("Connection interrupted"))
      .mockResolvedValueOnce(expensePreparedArtifact(true));
    const screen = await render(
      <ExpenseReceiptTool
        workspace={{ workspaceType: "commercial" }}
        workspaceLabel="Commercial"
        basePath="/home/commercial/business-desk"
      />
    );
    await screen.findByText("Receipt");

    await fireEvent.press(screen.getByLabelText("Preview filtered reviewed Expense CSV"));
    await screen.findByLabelText("Reviewed filtered Expense CSV preview content");
    await fireEvent.press(screen.getByLabelText("Confirm and export reviewed Expense CSV"));
    expect(await screen.findByText("Connection interrupted")).toBeTruthy();
    await fireEvent.press(screen.getByLabelText("Confirm and export reviewed Expense CSV"));
    await waitFor(() => expect(mockPrepareBatch).toHaveBeenCalledTimes(2));

    expect(mockPrepareBatch.mock.calls[0][1].idempotencyKey).toBe(
      mockPrepareBatch.mock.calls[1][1].idempotencyKey
    );
    expect(
      await screen.findByText(/Recovered the same audited preparation/i)
    ).toBeTruthy();
  });
});
