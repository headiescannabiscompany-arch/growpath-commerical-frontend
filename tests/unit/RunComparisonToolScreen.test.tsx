import fs from "fs";
import path from "path";
import React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import { getCurrentFiber } from "@testing-library/react-native/dist/helpers/fiber";
import { Pressable } from "react-native";

import RunComparisonToolRoute, {
  createRunComparisonRouteStyles
} from "@/app/home/personal/(tabs)/tools/run-comparison";
import RunComparisonWorkspace, {
  createRunComparisonStyles
} from "@/features/personal/tools/RunComparisonWorkspace";
import { getThemePalette } from "@/theme/appTheme";

const mockListPersonalGrows = jest.fn();
const mockListCommercialGrows = jest.fn();
const mockCompareSavedGrows = jest.fn();
const mockSaveToolRunToLog = jest.fn();
const mockCreateTaskFromToolRun = jest.fn();
const mockSaveToolRunAndCreateTasks = jest.fn();
let mockPlan = "pro";

jest.mock("expo-router", () => ({
  useLocalSearchParams: () => ({ growId: "grow-1" }),
  useRouter: () => ({
    back: jest.fn(),
    canGoBack: jest.fn(() => true),
    push: jest.fn(),
    replace: jest.fn()
  })
}));

jest.mock("@/entitlements", () => ({
  useEntitlements: () => ({
    plan: mockPlan,
    mode: "personal",
    can: () => mockPlan !== "free"
  })
}));

jest.mock("@/auth/AuthContext", () => ({
  useAuth: () => ({ user: { id: "user-1" }, token: "session-1", isHydrating: false })
}));

jest.mock("@/utils/localPaidPreview", () => ({
  hasLocalPaidPreviewOverride: () => false
}));

jest.mock("@/components/feed/PersonalFeedPlacement", () => {
  const React = require("react");
  const { View } = require("react-native");
  return function MockPersonalFeedPlacement() {
    return React.createElement(View, { testID: "feed-placement" });
  };
});

jest.mock("@/api/grows", () => ({
  listPersonalGrows: (...args: any[]) => mockListPersonalGrows(...args)
}));

jest.mock("@/api/toolRuns", () => ({
  compareSavedGrows: (...args: any[]) => mockCompareSavedGrows(...args),
  createTaskFromToolRun: (...args: any[]) => mockCreateTaskFromToolRun(...args),
  saveToolRunToLog: (...args: any[]) => mockSaveToolRunToLog(...args)
}));

jest.mock("@/features/grows/workspaceData", () => ({
  listWorkspaceGrows: (workspace: string, options: unknown) =>
    workspace === "commercial"
      ? mockListCommercialGrows(options)
      : mockListPersonalGrows(options)
}));

jest.mock("@/features/personal/tools/saveToolRunAndOpenJournal", () => ({
  saveToolRunAndCreateTasks: (...args: any[]) => mockSaveToolRunAndCreateTasks(...args)
}));

describe("RunComparisonToolRoute", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockPlan = "pro";
    mockListPersonalGrows.mockResolvedValue([
      {
        id: "grow-1",
        name: "Reference grow",
        cropCommonName: "Cannabis",
        cultivar: "Shared line",
        status: "harvested"
      },
      {
        id: "grow-2",
        name: "Comparison grow",
        cropCommonName: "Cannabis",
        cultivar: "Shared line",
        status: "harvested"
      },
      {
        id: "grow-3",
        name: "Different crop",
        cropCommonName: "Tomato",
        status: "harvested"
      }
    ]);
    mockListCommercialGrows.mockResolvedValue([
      { id: "grow-1", name: "Commercial reference", status: "harvested" },
      { id: "grow-2", name: "Commercial comparison", status: "harvested" }
    ]);
    mockCompareSavedGrows.mockResolvedValue({
      toolRun: { id: "toolrun-1", _id: "toolrun-1" },
      outputs: {
        comparisonTitle: "Reference vs comparison",
        evidenceStatus: "limited_comparison",
        providerLabel: "GrowPath saved-history comparison (deterministic, no AI credit)",
        summary:
          "Two recorded differences were found; associations are not proof of cause.",
        confidence: "low_to_moderate",
        methodIds: ["run-comparison"],
        sourceIds: ["growpath-method", "user-observation"],
        structuredSummary: { sharedMetricCount: 2 },
        snapshots: [
          {
            growId: "grow-1",
            name: "Reference grow",
            crop: "Cannabis",
            cultivar: "Shared line",
            evidenceInventory: {
              logs: 3,
              tasks: 2,
              toolRuns: 4,
              diagnoses: 1,
              telemetryPoints: 2,
              excludedSyntheticTelemetryPoints: 1
            },
            taskCount: 2
          },
          {
            growId: "grow-2",
            name: "Comparison grow",
            crop: "Cannabis",
            cultivar: "Shared line",
            evidenceInventory: {
              logs: 4,
              tasks: 2,
              toolRuns: 5,
              diagnoses: 0,
              telemetryPoints: 2
            },
            taskCount: 2
          }
        ],
        keyDifferences: [
          {
            category: "yieldAmount",
            label: "Recorded yield",
            referenceGrowId: "grow-1",
            referenceRun: "Reference grow",
            referenceValue: 14,
            comparisonGrowId: "grow-2",
            comparisonRun: "Comparison grow",
            comparisonValue: 18,
            delta: 4,
            unit: "oz",
            interpretation: "Comparison grow is 4 oz higher than the reference record.",
            limitation: "This recorded difference does not establish what caused it."
          }
        ],
        associatedDrivers: [
          {
            driver: "Environment changed alongside an outcome",
            evidence: "Average recorded VPD changed by 0.2 kPa",
            possibleAssociation: "Environment may be associated with the outcome.",
            alternatives: ["cultivar", "nutrition"],
            nextCheck: "Repeat one controlled change."
          }
        ],
        missingData: [
          {
            growId: "grow-1",
            growName: "Reference grow",
            field: "recorded dry/cure duration",
            reason: "No comparable saved evidence was found."
          }
        ],
        limitations: [
          "This is an observational comparison of saved records and cannot establish causation."
        ],
        recommendations: ["Review the saved evidence inventory."],
        tasksToCreate: [
          {
            title: "Review run-comparison evidence gaps",
            description: "Fill missing evidence.",
            dueInDays: 1,
            priority: "high",
            sourceStage: "run_comparison_evidence_review"
          }
        ]
      }
    });
    mockSaveToolRunToLog.mockResolvedValue({ ok: true });
    mockCreateTaskFromToolRun.mockResolvedValue({ ok: true });
    mockSaveToolRunAndCreateTasks.mockResolvedValue({ ok: true, taskIds: ["task-1"] });
  });

  it("themes the route and comparison workspace in Night and Day modes", () => {
    const nightPalette = getThemePalette("night", "dark");
    const dayPalette = getThemePalette("day", "light");
    const nightRoute = createRunComparisonRouteStyles(nightPalette);
    const dayRoute = createRunComparisonRouteStyles(dayPalette);
    const nightStyles = createRunComparisonStyles(nightPalette);
    const dayStyles = createRunComparisonStyles(dayPalette);

    expect(nightRoute.container.backgroundColor).toBe(nightPalette.page);
    expect(nightRoute.title.color).toBe(nightPalette.text);
    expect(dayRoute.container.backgroundColor).toBe(dayPalette.page);
    expect(dayRoute.subtitle.color).toBe(dayPalette.textMuted);

    expect(nightStyles.introCard).toEqual(
      expect.objectContaining({
        backgroundColor: nightPalette.accentSoft,
        borderColor: nightPalette.accent
      })
    );
    expect(nightStyles.sectionCard.backgroundColor).toBe(nightPalette.surface);
    expect(nightStyles.growCard.backgroundColor).toBe(nightPalette.surfaceMuted);
    expect(nightStyles.growCardSelected.backgroundColor).toBe(nightPalette.accent);
    expect(nightStyles.referenceButton.backgroundColor).toBe(nightPalette.surface);
    expect(nightStyles.optionCardOn.backgroundColor).toBe(nightPalette.accentSoft);
    expect(nightStyles.input).toEqual(
      expect.objectContaining({
        backgroundColor: nightPalette.surface,
        borderColor: nightPalette.border,
        color: nightPalette.text
      })
    );
    expect(nightStyles.runButton.backgroundColor).toBe(nightPalette.accent);
    expect(nightStyles.runButtonText.color).toBe(nightPalette.accentText);
    expect(nightStyles.errorText.color).toBe(nightPalette.danger);
    expect(nightStyles.evidenceCard.backgroundColor).toBe(nightPalette.surfaceMuted);
    expect(nightStyles.driverCard.backgroundColor).toBe(nightPalette.surfaceStrong);
    expect(nightStyles.cautionText.color).toBe(nightPalette.warning);
    expect(nightStyles.missingText.color).toBe(nightPalette.danger);

    expect(dayStyles.sectionCard.backgroundColor).toBe(dayPalette.surface);
    expect(dayStyles.optionTitle.color).toBe(dayPalette.text);
    expect(dayStyles.nextCheckText.color).toBe(dayPalette.link);
  });

  it("keeps every comparison input and source color palette-aware", () => {
    const sources = [
      "src/app/home/personal/(tabs)/tools/run-comparison.tsx",
      "src/features/personal/tools/RunComparisonWorkspace.tsx"
    ].map((file) => fs.readFileSync(path.join(process.cwd(), file), "utf8"));
    const workspaceSource = sources[1];
    const fields = workspaceSource.match(/<TextInput\b/g) || [];

    expect(
      workspaceSource.match(/placeholderTextColor={palette\.textMuted}/g) || []
    ).toHaveLength(fields.length);
    expect(workspaceSource.match(/selectionColor={palette\.accent}/g) || []).toHaveLength(
      fields.length
    );
    for (const source of sources) {
      expect(source).not.toMatch(/#[0-9a-f]{3,8}|rgba?\(/i);
    }
  });

  it("retries failed Personal grow reads without comparing or clearing the draft", async () => {
    mockListPersonalGrows.mockRejectedValueOnce(new Error("read unavailable"));
    const screen = await render(<RunComparisonToolRoute />);

    await screen.findByText("Unable to load saved grows.");
    expect(screen.queryByText(/No saved grows are available/)).toBeNull();
    expect(screen.getByLabelText("Compare saved grow histories")).toBeDisabled();
    await fireEvent.changeText(screen.getByLabelText("Run comparison report title"), "My draft");
    await fireEvent.press(screen.getByRole("button", { name: "Retry loading saved grows" }));

    const grow = await screen.findByLabelText("Compare saved grow Comparison grow");
    expect(screen.queryByText("Unable to load saved grows.")).toBeNull();
    expect(screen.getByLabelText("Use Reference grow as reference run")).toBeChecked();
    expect(screen.getByDisplayValue("My draft")).toBeTruthy();
    expect(mockListPersonalGrows.mock.calls).toEqual([
      [{ verifyRecords: true }],
      [{ verifyRecords: true }]
    ]);
    expect(mockListCommercialGrows).not.toHaveBeenCalled();
    await fireEvent.press(grow);
    expect(screen.getByLabelText("Compare saved grow histories")).toBeEnabled();
    expect(mockCompareSavedGrows).not.toHaveBeenCalled();
  });

  it("excludes a route grow missing from the verified workspace list", async () => {
    const screen = await render(<RunComparisonWorkspace initialGrowId="missing-grow" />);

    const grow = await screen.findByLabelText("Compare saved grow Comparison grow");
    expect(screen.getByText("0 selected · choose a reference")).toBeTruthy();
    await fireEvent.press(grow);
    expect(screen.getByText("1 selected · reference chosen")).toBeTruthy();
    expect(screen.getByLabelText("Compare saved grow histories")).toBeDisabled();
    expect(mockCompareSavedGrows).not.toHaveBeenCalled();
  });

  it("exposes the checked state of saved grows and their reference controls on web", async () => {
    const screen = await render(<RunComparisonWorkspace initialGrowId="grow-1" />);
    const firstGrow = "Compare saved grow Reference grow";
    const secondGrow = "Compare saved grow Comparison grow";
    const firstReference = "Use Reference grow as reference run";
    const secondReference = "Use Comparison grow as reference run";

    function expectChecked(label: string, checked: boolean) {
      const role = label === firstGrow || label === secondGrow ? "checkbox" : "radio";
      const host = screen.getByRole(role, { name: label, checked });
      // Native Pressable merges aria-checked into accessibilityState. Check both
      // original inputs on this control as well as its exposed checked state.
      let owner = host.unstable_fiber;
      while (owner) {
        const current = getCurrentFiber(owner);
        if (current.elementType === Pressable || current.type === Pressable) {
          const props = current.memoizedProps;
          expect(props["aria-checked"]).toBe(checked);
          expect(props.accessibilityState?.checked).toBe(checked);
          return;
        }
        owner = current.return;
      }
      throw new Error("Missing Pressable for " + label);
    }

    await screen.findByRole("checkbox", { name: secondGrow });
    expectChecked(firstGrow, true);
    expectChecked(secondGrow, false);
    expectChecked(firstReference, true);

    await fireEvent.press(screen.getByRole("checkbox", { name: secondGrow }));
    expectChecked(secondGrow, true);
    expectChecked(secondReference, false);

    await fireEvent.press(screen.getByRole("radio", { name: secondReference }));
    expectChecked(firstReference, false);
    expectChecked(secondReference, true);

    await fireEvent.press(screen.getByRole("checkbox", { name: secondGrow }));
    expectChecked(secondGrow, false);
    expectChecked(firstReference, true);
    expect(screen.queryByRole("radio", { name: secondReference })).toBeNull();
    expect(mockCompareSavedGrows).not.toHaveBeenCalled();
  });

  it("compares selected owned saved grows without demo rows and creates linked actions", async () => {
    const screen = await render(<RunComparisonToolRoute />);

    expect(screen.queryByText(/Run 1, Sour Diesel/)).toBeNull();
    expect(screen.getByText("Compare saved evidence—not demo rows")).toBeTruthy();
    await waitFor(() => expect(screen.getByText("Comparison grow")).toBeTruthy());

    await fireEvent.press(screen.getByLabelText("Compare saved grow Comparison grow"));
    await fireEvent.press(
      screen.getByLabelText("Run comparison scope: Harvest / final outcome")
    );
    await fireEvent.press(screen.getByLabelText("Run comparison objective: Recorded yield"));
    await fireEvent.changeText(
      screen.getByLabelText("Run comparison report title"),
      "Reference vs comparison"
    );
    await fireEvent.press(screen.getByLabelText("Compare saved grow histories"));

    await waitFor(() =>
      expect(mockCompareSavedGrows).toHaveBeenCalledWith({
        growIds: ["grow-1", "grow-2"],
        referenceGrowId: "grow-1",
        scope: "harvest_final",
        objective: "yield",
        title: "Reference vs comparison",
        notes: "",
        workspaceType: "personal"
      })
    );
    await waitFor(() =>
      expect(screen.getByText("Run-To-Run Comparison result")).toBeTruthy()
    );
    expect(screen.getByText("Recorded differences")).toBeTruthy();
    expect(screen.getByText("Possible associations—not causes")).toBeTruthy();
    expect(screen.getByText(/Excluded 1 synthetic telemetry/)).toBeTruthy();

    await fireEvent.press(screen.getByText("Save Comparison to Grow Log"));
    await waitFor(() =>
      expect(mockSaveToolRunToLog).toHaveBeenCalledWith(
        "toolrun-1",
        expect.objectContaining({ growId: "grow-1", linkedToolRunId: "toolrun-1" }),
        { workspaceType: "personal" }
      )
    );
    await waitFor(() =>
      expect(screen.getByText("Saved comparison to the reference grow log.")).toBeTruthy()
    );

    await fireEvent.press(screen.getByText("Create Reviewed Next-Run Tasks"));
    await waitFor(() =>
      expect(mockSaveToolRunAndCreateTasks).toHaveBeenCalledWith(
        expect.objectContaining({
          workspaceType: "personal",
          growId: "grow-1",
          toolKey: "run-comparison",
          toolRunId: "toolrun-1",
          tasks: [
            expect.objectContaining({
              title: "Review run-comparison evidence gaps",
              priority: "high",
              allDay: true,
              calendarType: "run_comparison_followup",
              sourceStage: "run_comparison_evidence_review"
            })
          ]
        })
      )
    );
  });

  it("keeps a Commercial-plan user's Personal comparison and follow-ups explicitly Personal", async () => {
    mockPlan = "commercial";
    const screen = await render(<RunComparisonToolRoute />);
    await screen.findByText("Comparison grow");
    expect(mockListPersonalGrows).toHaveBeenCalled();
    expect(mockListCommercialGrows).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByLabelText("Compare saved grow Comparison grow"));
    await fireEvent.press(screen.getByLabelText("Use Comparison grow as reference run"));
    await fireEvent.press(screen.getByLabelText("Compare saved grow histories"));

    await waitFor(() =>
      expect(mockCompareSavedGrows).toHaveBeenCalledWith({
        growIds: ["grow-1", "grow-2"],
        referenceGrowId: "grow-2",
        scope: "whole_run",
        objective: "balanced_review",
        title: "",
        notes: "",
        workspaceType: "personal"
      })
    );
    await fireEvent.press(await screen.findByText("Save Comparison to Grow Log"));
    await waitFor(() =>
      expect(mockSaveToolRunToLog).toHaveBeenCalledWith(
        "toolrun-1",
        expect.objectContaining({ growId: "grow-2", linkedGrowId: "grow-2" }),
        { workspaceType: "personal" }
      )
    );
    await screen.findByText("Saved comparison to the reference grow log.");
    await fireEvent.press(screen.getByText("Create Reviewed Next-Run Tasks"));
    await waitFor(() =>
      expect(mockSaveToolRunAndCreateTasks).toHaveBeenCalledWith(
        expect.objectContaining({
          workspaceType: "personal",
          growId: "grow-2",
          toolRunId: "toolrun-1"
        })
      )
    );
    expect(mockCreateTaskFromToolRun).not.toHaveBeenCalled();
  });

  it("keeps the workflow locked for Personal Free", async () => {
    mockPlan = "free";
    const screen = await render(<RunComparisonToolRoute />);
    expect(screen.getByText("Run-To-Run Comparison is a Pro tool")).toBeTruthy();
    expect(mockListPersonalGrows).not.toHaveBeenCalled();
  });

  it("keeps Commercial compare reads, runs, logs, and tasks in Commercial", async () => {
    const screen = await render(
      <RunComparisonWorkspace workspace="commercial" initialGrowId="grow-1" />
    );
    await waitFor(() => expect(screen.getByText("Commercial comparison")).toBeTruthy());
    expect(mockListCommercialGrows).toHaveBeenCalled();
    expect(mockListPersonalGrows).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByLabelText("Compare saved grow Commercial comparison"));
    await fireEvent.press(screen.getByLabelText("Compare saved grow histories"));

    await waitFor(() =>
      expect(mockCompareSavedGrows).toHaveBeenCalledWith(
        expect.objectContaining({
          growIds: ["grow-1", "grow-2"],
          referenceGrowId: "grow-1",
          workspaceType: "commercial"
        })
      )
    );
    await fireEvent.press(await screen.findByText("Save Comparison to Grow Log"));
    await waitFor(() =>
      expect(mockSaveToolRunToLog).toHaveBeenCalledWith(
        "toolrun-1",
        expect.objectContaining({ growId: "grow-1", linkedGrowId: "grow-1" }),
        { workspaceType: "commercial" }
      )
    );
    await waitFor(() =>
      expect(screen.getByText("Saved comparison to the reference grow log.")).toBeTruthy()
    );

    await fireEvent.press(screen.getByText("Create Reviewed Next-Run Tasks"));
    await waitFor(() =>
      expect(mockCreateTaskFromToolRun).toHaveBeenCalledWith(
        "toolrun-1",
        expect.objectContaining({
          growId: "grow-1",
          linkedGrowId: "grow-1",
          title: "Review run-comparison evidence gaps"
        }),
        { workspaceType: "commercial" }
      )
    );
    expect(mockSaveToolRunAndCreateTasks).not.toHaveBeenCalled();
  });
});
