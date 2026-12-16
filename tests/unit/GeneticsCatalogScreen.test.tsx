import React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import GeneticsCatalogScreen from "@/features/genetics/GeneticsCatalogScreen";
import { crossFlowText, type GeneticsRecord } from "@/features/genetics/catalogContract";
import {
  getGeneticsRecord,
  listGeneticsCatalog,
  saveGeneticsRecord
} from "@/api/geneticsCatalog";
import { listPersonalGrows } from "@/api/grows";
import { listPersonalPlants } from "@/api/plants";

jest.mock("@/api/geneticsCatalog", () => ({
  getGeneticsRecord: jest.fn(),
  listGeneticsCatalog: jest.fn(),
  saveGeneticsRecord: jest.fn()
}));
jest.mock("@/api/grows", () => ({ listPersonalGrows: jest.fn(async () => []) }));
jest.mock("@/api/plants", () => ({ listPersonalPlants: jest.fn(async () => []) }));
jest.mock("@/components/ScreenBoundary", () => ({
  ScreenBoundary: ({ children }: any) => children
}));
jest.mock("@/theme/appTheme", () => ({
  useAppTheme: () => ({
    palette: {
      text: "#112211",
      textSoft: "#334433",
      textMuted: "#556655",
      surface: "#ffffff",
      border: "#cccccc",
      accent: "#226622",
      danger: "#bb0000",
      success: "#006600",
      link: "#224488"
    }
  })
}));
jest.mock("@/components/forms/CalendarDateField", () => {
  const React = require("react");
  const { TextInput } = require("react-native");
  return {
    __esModule: true,
    default: (props: any) =>
      React.createElement(TextInput, {
        accessibilityLabel: props.accessibilityLabel,
        value: props.value,
        onChangeText: props.onChange
      })
  };
});
let mockRows: GeneticsRecord[];
const copy = <T,>(value: T): T => JSON.parse(JSON.stringify(value));
const pack = (id: string, label: string): GeneticsRecord => ({
  id,
  title: label,
  payload: {
    kind: "genetics_catalog_entry",
    catalog: "cannabis",
    schemaVersion: 1,
    revision: 1,
    entryType: "pack",
    label
  }
});
const mount = () =>
  render(
    <GeneticsCatalogScreen
      catalog="cannabis"
      title="Cannabis Genetics Catalog and Cross Planner"
    />
  );

const browseFixtures = (): GeneticsRecord[] => {
  const a = pack("browse-a", "Garden Alpha");
  a.payload.species = "Tomato";
  a.payload.breeder = "Synthetic breeder";
  a.payload.sourceName = "North drawer";
  const b = pack("browse-b", "Garden Beta");
  const proposal: GeneticsRecord = {
    id: "browse-proposal",
    title: "Summer pairing",
    payload: {
      kind: "genetics_cross_plan",
      catalog: "cannabis",
      schemaVersion: 1,
      revision: 2,
      state: "proposed",
      parents: [
        { role: "seed_parent", recordId: a.id },
        { role: "pollen_parent", recordId: b.id }
      ]
    }
  };
  return [
    a,
    b,
    proposal,
    {
      id: "browse-future",
      title: "Later pairing",
      payload: {
        ...proposal.payload,
        parents: [
          {
            role: "seed_parent",
            referenceLabel: "Uncertain Gamma",
            referenceKind: "ambiguous"
          },
          {
            role: "pollen_parent",
            referenceLabel: "(Future Delta × Epsilon)",
            referenceKind: "future"
          }
        ]
      }
    },
    {
      id: "browse-event",
      title: "Recorded summer",
      payload: {
        ...proposal.payload,
        kind: "genetics_cross_event",
        state: "recorded",
        occurredAt: "2026-12-01",
        planId: proposal.id,
        offspringRecordIds: [],
        parents: proposal.payload.parents!.map((p) => ({
          ...p,
          sampleRef: "Synthetic sample"
        }))
      }
    },
    {
      id: "browse-claim",
      title: "A claim is not stock",
      payload: {
        kind: "genetics_catalog_claim",
        catalog: "cannabis",
        schemaVersion: 1,
        subjectRecordId: a.id,
        trait: "Synthetic",
        value: "Unverified"
      }
    }
  ];
};

test("library counts only saved entries and preserves all existing search fields", async () => {
  mockRows = browseFixtures();
  const screen = await mount();
  await screen.findByText("2 seed library entries");
  expect(screen.getByLabelText("Seed library").props.accessibilityState.selected).toBe(
    true
  );
  for (const query of ["Alpha", "Tomato", "Synthetic breeder", "North drawer"]) {
    await fireEvent.changeText(screen.getByLabelText("Search your seed library"), query);
    expect(screen.getByText("1 of 2 seed library entries")).toBeTruthy();
    expect(screen.getByLabelText("Open Garden Alpha")).toBeTruthy();
  }
  await fireEvent.changeText(screen.getByLabelText("Search your seed library"), "no match");
  expect(screen.getByText("0 of 2 seed library entries")).toBeTruthy();
  expect(screen.getByText(/No matching records/)).toBeTruthy();
  await fireEvent.press(screen.getByLabelText("Clear seed search"));
  expect(screen.getByText("2 seed library entries")).toBeTruthy();
  expect(saveGeneticsRecord).not.toHaveBeenCalled();
});

test("compact crosses search titles and ordered parent labels with counted groups and one-click charts", async () => {
  mockRows = browseFixtures();
  const original = copy(mockRows);
  const screen = await mount();
  await screen.findByText("2 seed library entries");
  await fireEvent.press(screen.getByLabelText("Crosses and flowcharts"));
  expect(
    screen.getByLabelText("Crosses and flowcharts").props.accessibilityState.selected
  ).toBe(true);
  expect(screen.getByLabelText("List view").props.accessibilityState.selected).toBe(true);
  expect(screen.getByText("3 saved pairings")).toBeTruthy();
  for (const title of [
    "Future plans (1)",
    "Linked proposals (1)",
    "Recorded crosses (1)"
  ])
    expect(screen.getByText(title)).toBeTruthy();
  expect(screen.queryByTestId("cross-flow-browse-future")).toBeNull();
  expect(
    screen.getByText("Seed parent: Uncertain Gamma (Identity unconfirmed)")
  ).toBeTruthy();
  for (const [query, count] of [
    ["SUMMER", 2],
    ["garden alpha", 2],
    ["epsilon", 1],
    ["later gamma", 1]
  ] as const) {
    await fireEvent.changeText(
      screen.getByLabelText("Search crosses by title or parent"),
      query
    );
    expect(screen.getByText(`${count} of 3 pairings`)).toBeTruthy();
  }
  expect(screen.getByText("Future plans (1 of 1)")).toBeTruthy();
  expect(screen.getByText("Linked proposals (0 of 1)")).toBeTruthy();
  await fireEvent.press(screen.getByLabelText("Flowchart view"));
  expect(screen.getByTestId("cross-flow-browse-future")).toBeTruthy();
  expect(screen.getByLabelText("Flowchart view").props.accessibilityState.selected).toBe(
    true
  );
  await fireEvent.press(screen.getByLabelText("List view"));
  await fireEvent.press(screen.getByLabelText("Open future plan: Later pairing"));
  await screen.findByLabelText("Edit this record");
  expect(screen.getByTestId("cross-flow-browse-future")).toBeTruthy();
  expect(
    screen.getByLabelText("Record a completed cross from this proposal").props
      .accessibilityState.disabled
  ).toBe(true);
  await fireEvent.press(screen.getByLabelText("Close record"));
  await fireEvent.changeText(
    screen.getByLabelText("Search crosses by title or parent"),
    "no match"
  );
  expect(screen.getByText("0 of 3 pairings")).toBeTruthy();
  expect(screen.getByText(/No matching pairings/)).toBeTruthy();
  await fireEvent.press(screen.getByLabelText("Clear cross search"));
  expect(screen.getByText("3 saved pairings")).toBeTruthy();
  expect(mockRows).toEqual(original);
  expect(saveGeneticsRecord).not.toHaveBeenCalled();
});

test("loading and failed reads never imply empty stock or pairings, and retry can prove empty", async () => {
  let rejectRead!: (reason: Error) => void;
  (listGeneticsCatalog as jest.Mock).mockImplementationOnce(
    () =>
      new Promise((_resolve, reject) => {
        rejectRead = reject;
      })
  );
  const screen = await mount();
  expect(screen.getByText("Loading saved records…")).toBeTruthy();
  expect(screen.queryByText("0 seed library entries")).toBeNull();
  expect(screen.queryByText(/No entries yet/)).toBeNull();
  await fireEvent.press(screen.getByLabelText("Crosses and flowcharts"));
  expect(screen.queryByText(/No pairings yet/)).toBeNull();
  rejectRead(new Error("Synthetic read failure"));
  await screen.findByText(
    "The library could not load. Your draft is still here. Retry loading."
  );
  expect(screen.queryByText(/No pairings yet/)).toBeNull();
  expect(screen.queryByText("0 saved pairings")).toBeNull();
  await fireEvent.press(screen.getByLabelText("Seed library"));
  expect(screen.queryByText(/No entries yet/)).toBeNull();
  await fireEvent.press(screen.getByLabelText("Refresh library"));
  await screen.findByText("0 seed library entries");
  expect(screen.getByText(/No entries yet/)).toBeTruthy();
  await fireEvent.press(screen.getByLabelText("Crosses and flowcharts"));
  expect(screen.getByText("0 saved pairings")).toBeTruthy();
  expect(screen.getByText(/No pairings yet.*Compare parents/)).toBeTruthy();
});

test("failed refresh retains labeled old results without presenting current counts", async () => {
  mockRows = browseFixtures();
  const screen = await mount();
  await screen.findByText("2 seed library entries");
  (listGeneticsCatalog as jest.Mock).mockRejectedValueOnce(
    new Error("Synthetic offline")
  );
  await fireEvent.press(screen.getByLabelText("Refresh library"));
  await screen.findByText("Showing previously loaded records. Refresh library to retry.");
  expect(screen.getByLabelText("Open Garden Alpha")).toBeTruthy();
  expect(screen.queryByText("2 seed library entries")).toBeNull();
  expect(screen.queryByText(/No entries yet/)).toBeNull();
});
beforeEach(() => {
  mockRows = [];
  jest.mocked(listPersonalGrows).mockResolvedValue([]);
  jest.mocked(listPersonalPlants).mockResolvedValue([]);
  (listGeneticsCatalog as jest.Mock).mockImplementation(async () => copy(mockRows));
  (getGeneticsRecord as jest.Mock).mockImplementation(async (_catalog, id) =>
    copy(mockRows.find((row) => row.id === id))
  );
  (saveGeneticsRecord as jest.Mock).mockImplementation(
    async (_catalog, draft, existing) => {
      const saved = {
        ...copy(draft),
        id: existing?.id || `saved-${mockRows.length + 1}`,
        title: draft.payload.label || draft.title,
        payload: {
          ...copy(draft.payload),
          revision: (existing?.payload.revision || 0) + 1
        }
      };
      mockRows = [saved, ...mockRows.filter((row) => row.id !== saved.id)];
      return copy(saved);
    }
  );
});

test("future plans save with empty stock and reopen separately with accessible missing statuses", async () => {
  let screen = await mount();
  await waitFor(() => expect(listGeneticsCatalog).toHaveBeenCalledWith("cannabis"));
  await fireEvent.press(screen.getByLabelText("Crosses and flowcharts"));
  await fireEvent.press(screen.getByLabelText("Flowchart view"));
  await fireEvent.press(screen.getByLabelText("Plan a future pairing"));
  await fireEvent.changeText(screen.getByLabelText("Record title"), "Synthetic future pairing");
  await fireEvent.changeText(screen.getByLabelText("Seed parent reference label"), "Missing A");
  await fireEvent(screen.getByLabelText("Pollen parent source"), "valueChange", "future");
  await fireEvent.changeText(
    screen.getByLabelText("Pollen parent reference label"),
    "(Future B × Future C)"
  );
  await fireEvent.changeText(
    screen.getByLabelText("Trait goals"),
    "Unconfirmed synthetic goal"
  );
  await fireEvent.press(screen.getByLabelText("Save proposed pairing"));
  await waitFor(() => expect(screen.getByText("Saved to Future plans.")).toBeTruthy());
  expect(mockRows).toHaveLength(1);
  expect(mockRows[0].payload.parents).toEqual([
    { role: "seed_parent", referenceLabel: "Missing A", referenceKind: "missing" },
    {
      role: "pollen_parent",
      referenceLabel: "(Future B × Future C)",
      referenceKind: "future"
    }
  ]);
  const saved = copy(mockRows[0]);
  await screen.unmount();
  screen = await mount();
  await waitFor(() =>
    expect(
      screen.getByText("No entries yet. Start with the label on one pack or seed lot.")
    ).toBeTruthy()
  );
  expect(screen.queryByLabelText("Open Missing A")).toBeNull();
  await fireEvent.press(screen.getByLabelText("Compare parents"));
  await fireEvent.changeText(screen.getByLabelText("Search seed parent"), "Missing A");
  expect(screen.queryByLabelText("Select seed parent: Missing A")).toBeNull();
  await fireEvent.press(screen.getByLabelText("Crosses and flowcharts"));
  await fireEvent.press(screen.getByLabelText("Flowchart view"));
  expect(screen.getByText("Future plans (1)")).toBeTruthy();
  expect(screen.getByLabelText(crossFlowText(saved, mockRows))).toBeTruthy();
  expect(crossFlowText(saved, mockRows)).toContain("Missing A (Not in seed library)");
  expect(crossFlowText(saved, mockRows)).toContain("Future cross — not yet recorded");
  await fireEvent.press(screen.getByLabelText("Open future plan: Synthetic future pairing"));
  await waitFor(() => expect(screen.getByLabelText("Edit this record")).toBeTruthy());
  expect(
    screen.getByLabelText("Record a completed cross from this proposal").props
      .accessibilityState.disabled
  ).toBe(true);
  expect(mockRows.filter((r) => r.payload.kind === "genetics_cross_event")).toHaveLength(
    0
  );
});

test("future plan edit links only the selected slot and preserves remaining reference through reopen", async () => {
  const saved: GeneticsRecord = {
    id: "future-plan",
    title: "Synthetic partial future",
    payload: {
      kind: "genetics_cross_plan",
      catalog: "cannabis",
      schemaVersion: 1,
      revision: 3,
      state: "proposed",
      traitGoals: "Preserve this goal",
      notes: "Preserve source context",
      parents: [
        {
          role: "seed_parent",
          referenceLabel: "Uncertain A",
          referenceKind: "ambiguous"
        },
        { role: "pollen_parent", referenceLabel: "Future B", referenceKind: "future" }
      ]
    }
  };
  mockRows = [saved, pack("arrived-a", "Synthetic arrived pack")];
  let screen = await mount();
  await waitFor(() =>
    expect(screen.getByLabelText("Open Synthetic arrived pack")).toBeTruthy()
  );
  await fireEvent.press(screen.getByLabelText("Crosses and flowcharts"));
  await fireEvent.press(screen.getByLabelText("Flowchart view"));
  await fireEvent.press(screen.getByLabelText("Open future plan: Synthetic partial future"));
  await waitFor(() => expect(screen.getByLabelText("Edit this record")).toBeTruthy());
  await fireEvent.press(screen.getByLabelText("Edit this record"));
  await fireEvent(screen.getByLabelText("Seed parent source"), "valueChange", "library");
  await fireEvent.changeText(screen.getByLabelText("Search seed parent"), "arrived");
  await fireEvent.press(screen.getByLabelText("Select seed parent: Synthetic arrived pack"));
  await fireEvent.press(screen.getByLabelText("Save proposed pairing"));
  await waitFor(() => expect(screen.getByText("Saved to Future plans.")).toBeTruthy());
  expect(saveGeneticsRecord).toHaveBeenLastCalledWith(
    "cannabis",
    expect.objectContaining({
      title: saved.title,
      payload: expect.objectContaining({
        traitGoals: saved.payload.traitGoals,
        notes: saved.payload.notes,
        parents: [
          { role: "seed_parent", recordId: "arrived-a" },
          saved.payload.parents![1]
        ]
      })
    }),
    expect.objectContaining({
      id: saved.id,
      payload: expect.objectContaining({ revision: 3 })
    })
  );
  expect(
    mockRows.filter((r) => r.payload.kind === "genetics_catalog_entry")
  ).toHaveLength(1);
  const changed = copy(mockRows.find((r) => r.id === saved.id)!);
  expect(changed.payload.revision).toBe(4);
  await screen.unmount();
  screen = await mount();
  await waitFor(() =>
    expect(screen.getByLabelText("Open Synthetic arrived pack")).toBeTruthy()
  );
  await fireEvent.press(screen.getByLabelText("Crosses and flowcharts"));
  await fireEvent.press(screen.getByLabelText("Flowchart view"));
  expect(screen.getByLabelText(crossFlowText(changed, mockRows))).toBeTruthy();
  expect(crossFlowText(changed, mockRows)).toContain("Synthetic arrived pack");
  expect(crossFlowText(changed, mockRows)).toContain(
    "Future B (Future cross — not yet recorded)"
  );
});

test("Plant catalog keeps its existing linked-parent workflow without future-plan controls", async () => {
  const screen = await render(<GeneticsCatalogScreen catalog="plant" title="Plant catalog" />);
  await waitFor(() => expect(listGeneticsCatalog).toHaveBeenCalledWith("plant"));
  await fireEvent.press(screen.getByLabelText("Crosses and flowcharts"));
  await fireEvent.press(screen.getByLabelText("Flowchart view"));
  expect(screen.queryByLabelText("Plan a future pairing")).toBeNull();
  await fireEvent.press(screen.getByLabelText("Compare parents"));
  expect(screen.getByLabelText("Create proposed pairing")).toBeTruthy();
  expect(screen.queryByLabelText("Seed parent source")).toBeNull();
});

test("linked proposal parents stay display-only with recorded events preserved", async () => {
  const plan: GeneticsRecord = {
    id: "linked-plan",
    title: "Synthetic linked plan",
    payload: {
      kind: "genetics_cross_plan",
      catalog: "cannabis",
      schemaVersion: 1,
      revision: 1,
      state: "proposed",
      traitGoals: "Existing goal",
      parents: [
        { role: "seed_parent", recordId: "a" },
        { role: "pollen_parent", recordId: "b" }
      ]
    }
  };
  const event: GeneticsRecord = {
    id: "recorded",
    title: "Synthetic recorded cross",
    payload: {
      kind: "genetics_cross_event",
      catalog: "cannabis",
      schemaVersion: 1,
      revision: 1,
      state: "recorded",
      planId: plan.id,
      occurredAt: "2026-12-01",
      parents: plan.payload.parents!.map((p) => ({
        ...p,
        sampleRef: `${p.recordId}-actual`
      })),
      offspringRecordIds: []
    }
  };
  mockRows = [pack("a", "Existing A"), pack("b", "Existing B"), plan, event];
  const screen = await mount();
  await waitFor(() => expect(screen.getByLabelText("Open Existing A")).toBeTruthy());
  await fireEvent.press(screen.getByLabelText("Crosses and flowcharts"));
  await fireEvent.press(screen.getByLabelText("Flowchart view"));
  await fireEvent.press(screen.getByLabelText("Open proposal: Synthetic linked plan"));
  await waitFor(() => expect(screen.getByLabelText("Edit this record")).toBeTruthy());
  await fireEvent.press(screen.getByLabelText("Edit this record"));
  expect(screen.queryByLabelText("Seed parent source")).toBeNull();
  expect(screen.queryByLabelText("Pollen parent source")).toBeNull();
  await fireEvent.changeText(screen.getByLabelText("Trait goals"), "Reviewed existing goal");
  await fireEvent.press(screen.getByLabelText("Save proposed pairing"));
  await waitFor(() => expect(screen.getByText("Saved to your library.")).toBeTruthy());
  expect(mockRows.find((r) => r.id === plan.id)!.payload.parents).toEqual(
    plan.payload.parents
  );
  expect(mockRows.find((r) => r.id === event.id)).toEqual(event);
});
test("save only a pack label, add provenance later and reopen the same record", async () => {
  const screen = await mount();
  await waitFor(() => expect(listGeneticsCatalog).toHaveBeenCalledWith("cannabis"));
  await fireEvent.press(screen.getByLabelText("Add purchased pack"));
  await fireEvent.changeText(
    screen.getByLabelText("Pack, seed lot or cultivar label"),
    "Synthetic packet"
  );
  await fireEvent.press(screen.getByLabelText("Save record"));
  await waitFor(() => expect(screen.getByText("Saved to your library.")).toBeTruthy());
  expect(mockRows[0].growId).toBeNull();
  expect(mockRows[0].plantId).toBeNull();
  expect(screen.getAllByText("Parentage: Unknown").length).toBeGreaterThan(0);
  const id = mockRows[0].id;
  await fireEvent.press(screen.getByLabelText("Edit this record"));
  await fireEvent.changeText(screen.getByLabelText("Breeder (optional)"), "Label attribution");
  await fireEvent.changeText(
    screen.getByLabelText("Source link (optional)"),
    "https://example.org/seed"
  );
  await fireEvent.press(screen.getByLabelText("Save record"));
  await waitFor(() => expect(mockRows[0].payload.breeder).toBe("Label attribution"));
  await fireEvent.press(screen.getByLabelText("Close record"));
  await fireEvent.press(screen.getByLabelText("Open Synthetic packet"));
  await waitFor(() => expect(getGeneticsRecord).toHaveBeenCalledWith("cannabis", id));
  expect(mockRows).toHaveLength(1);
  expect(screen.getByText("Breeder: Label attribution")).toBeTruthy();
});
test("search saved parents, save a proposal, record an event and reopen its offspring flowchart", async () => {
  mockRows = [pack("a", "Parent A"), pack("b", "Parent B"), pack("child", "Child lot")];
  let screen = await mount();
  await waitFor(() => expect(screen.getByLabelText("Open Parent A")).toBeTruthy());
  await fireEvent.press(screen.getByLabelText("Compare parents"));
  await fireEvent.changeText(screen.getByLabelText("Search seed parent"), "parent a");
  expect(screen.queryByLabelText("Select seed parent: Parent B")).toBeNull();
  await fireEvent.press(screen.getByLabelText("Select seed parent: Parent A"));
  await fireEvent.changeText(screen.getByLabelText("Search pollen parent"), "parent b");
  await fireEvent.press(screen.getByLabelText("Select pollen parent: Parent B"));
  await fireEvent.press(screen.getByLabelText("Create proposed pairing"));
  await fireEvent.changeText(
    screen.getByLabelText("Trait goals"),
    "Document observed variation"
  );
  await fireEvent.press(screen.getByLabelText("Save proposed pairing"));
  await waitFor(() => expect(screen.getByText("Saved to your library.")).toBeTruthy());
  const proposal = copy(
    mockRows.find((row) => row.payload.kind === "genetics_cross_plan")!
  );
  expect(proposal.payload.parents?.map((parent) => parent.recordId)).toEqual(["a", "b"]);
  await screen.unmount();
  screen = await mount();
  await waitFor(() => expect(screen.getByLabelText("Open Parent A")).toBeTruthy());
  await fireEvent.press(screen.getByLabelText("Crosses and flowcharts"));
  await fireEvent.press(screen.getByLabelText("Flowchart view"));
  expect(screen.getByTestId(`cross-flow-${proposal.id}`)).toBeTruthy();
  await fireEvent.press(screen.getByLabelText("Open proposal: Parent A × Parent B"));
  await waitFor(() =>
    expect(
      screen.getByLabelText("Record a completed cross from this proposal")
    ).toBeTruthy()
  );
  await fireEvent.press(screen.getByLabelText("Record a completed cross from this proposal"));
  await fireEvent.changeText(
    screen.getByLabelText("Seed parent actual plant tag or sample"),
    "A-actual"
  );
  await fireEvent.changeText(
    screen.getByLabelText("Pollen parent actual plant tag or sample"),
    "B-actual"
  );
  await fireEvent.changeText(screen.getByLabelText("Completed cross date"), "2026-11-30");
  await fireEvent.changeText(screen.getByLabelText("Search offspring"), "child");
  await fireEvent.press(screen.getByLabelText("Select offspring: Child lot"));
  await fireEvent.press(screen.getByLabelText("Save recorded cross"));
  await waitFor(() => expect(screen.getByText("Saved to your library.")).toBeTruthy());
  const event = copy(
    mockRows.find((record) => record.payload.kind === "genetics_cross_event")!
  );
  expect(event.payload.planId).toBe(proposal.id);
  expect(event.payload.offspringRecordIds).toEqual(["child"]);
  expect(mockRows.find((record) => record.id === proposal.id)?.payload.state).toBe(
    "proposed"
  );
  await screen.unmount();
  screen = await mount();
  await waitFor(() => expect(screen.getByLabelText("Open Parent A")).toBeTruthy());
  await fireEvent.press(screen.getByLabelText("Crosses and flowcharts"));
  await fireEvent.press(screen.getByLabelText("Flowchart view"));
  expect(screen.getByLabelText(crossFlowText(event, mockRows))).toBeTruthy();
  expect(screen.getByTestId(`cross-flow-${proposal.id}`)).toBeTruthy();
  expect(screen.getByTestId(`cross-flow-${event.id}`)).toBeTruthy();
});
test("duplicate labels distinguish provenance and retain the chosen stable ID", async () => {
  const one = pack("first-id", "Same label");
  one.payload.breeder = "Breeder One";
  const two = pack("second-id", "Same label");
  two.payload.breeder = "Breeder Two";
  mockRows = [
    one,
    two,
    pack("000000000000000000001001", "Unknown label"),
    pack("000000000000000000001002", "Unknown label")
  ];
  const screen = await mount();
  await waitFor(() =>
    expect(screen.getByLabelText("Open Same label — Breeder One")).toBeTruthy()
  );
  expect(screen.getByLabelText("Open Unknown label — ID 00001001")).toBeTruthy();
  expect(screen.getByLabelText("Open Unknown label — ID 00001002")).toBeTruthy();
  await fireEvent.press(screen.getByLabelText("Compare parents"));
  await fireEvent.press(screen.getByLabelText("Select seed parent: Same label — Breeder Two"));
  await fireEvent.press(
    screen.getByLabelText("Select pollen parent: Same label — Breeder One")
  );
  await fireEvent.press(screen.getByLabelText("Create proposed pairing"));
  await fireEvent.changeText(screen.getByLabelText("Trait goals"), "Compare actual plants");
  await fireEvent.press(screen.getByLabelText("Save proposed pairing"));
  await waitFor(() => expect(screen.getByText("Saved to your library.")).toBeTruthy());
  expect(
    mockRows
      .find((record) => record.payload.kind === "genetics_cross_plan")
      ?.payload.parents?.map((parent) => parent.recordId)
  ).toEqual(["second-id", "first-id"]);
});

test("more than eight duplicate labels remain reachable for parent and offspring selection", async () => {
  mockRows = Array.from({ length: 12 }, (_, index) =>
    pack((index + 1).toString(16).padStart(24, "0"), "Same label")
  );
  const ninthId = mockRows[8].id;
  const lastId = mockRows[11].id;
  const screen = await mount();
  await waitFor(() =>
    expect(screen.getByLabelText("Open Same label — ID 00000009")).toBeTruthy()
  );
  await fireEvent.press(screen.getByLabelText("Compare parents"));
  expect(
    screen.queryByLabelText("Select seed parent: Same label — ID 00000009")
  ).toBeNull();
  await fireEvent.press(screen.getByLabelText("Show more seed parent matches"));
  await fireEvent.press(screen.getByLabelText("Select seed parent: Same label — ID 00000009"));
  await fireEvent.press(
    screen.getByLabelText("Select pollen parent: Same label — ID 00000001")
  );
  await fireEvent.press(screen.getByLabelText("Create proposed pairing"));
  await fireEvent.changeText(screen.getByLabelText("Trait goals"), "Observe actual variation");
  await fireEvent.press(screen.getByLabelText("Save proposed pairing"));
  await waitFor(() => expect(screen.getByText("Saved to your library.")).toBeTruthy());
  const proposal = mockRows.find((row) => row.payload.kind === "genetics_cross_plan")!;
  expect(proposal.payload.parents?.[0].recordId).toBe(ninthId);
  await fireEvent.press(screen.getByLabelText("Record a completed cross from this proposal"));
  await fireEvent.changeText(
    screen.getByLabelText("Seed parent actual plant tag or sample"),
    "Seed-9"
  );
  await fireEvent.changeText(
    screen.getByLabelText("Pollen parent actual plant tag or sample"),
    "Pollen-1"
  );
  await fireEvent.changeText(screen.getByLabelText("Completed cross date"), "2026-11-30");
  expect(
    screen.queryByLabelText("Select offspring: Same label — ID 0000000c")
  ).toBeNull();
  await fireEvent.press(screen.getByLabelText("Show more offspring matches"));
  await fireEvent.press(screen.getByLabelText("Select offspring: Same label — ID 0000000c"));
  await fireEvent.press(screen.getByLabelText("Save recorded cross"));
  await waitFor(() => expect(screen.getByText("Saved to your library.")).toBeTruthy());
  expect(
    mockRows.find((row) => row.payload.kind === "genetics_cross_event")?.payload
      .offspringRecordIds
  ).toEqual([lastId]);
});

test("sourced claims and dated sample observations save separately and reopen", async () => {
  mockRows = [pack("subject", "Synthetic packet")];
  let screen = await mount();
  await waitFor(() =>
    expect(screen.getByLabelText("Open Synthetic packet")).toBeTruthy()
  );
  await fireEvent.press(screen.getByLabelText("Open Synthetic packet"));
  await waitFor(() => expect(screen.getByLabelText("Add sourced claim")).toBeTruthy());
  await fireEvent.press(screen.getByLabelText("Add sourced claim"));
  await fireEvent.changeText(screen.getByLabelText("Trait or topic"), "Aroma");
  await fireEvent.changeText(screen.getByLabelText("Claim as reported"), "Breeder description");
  await fireEvent.changeText(screen.getByLabelText("Source / publisher"), "Synthetic breeder");
  await fireEvent.changeText(
    screen.getByLabelText("Source link"),
    "https://example.org/description"
  );
  await fireEvent.press(screen.getByLabelText("Save record"));
  await waitFor(() => expect(screen.getByText("Saved to your library.")).toBeTruthy());
  await fireEvent.press(screen.getByLabelText("Close record"));
  await fireEvent.press(screen.getByLabelText("Open Synthetic packet"));
  await waitFor(() =>
    expect(screen.getByLabelText("Add direct observation")).toBeTruthy()
  );
  await fireEvent.press(screen.getByLabelText("Add direct observation"));
  await fireEvent.changeText(screen.getByLabelText("Trait or topic"), "Height");
  await fireEvent.changeText(screen.getByLabelText("What you directly observed"), "30 cm");
  await fireEvent.changeText(screen.getByLabelText("Observation date"), "2026-11-30");
  await fireEvent.changeText(
    screen.getByLabelText("Actual plant tag or sample reference"),
    "Plant P-1"
  );
  await fireEvent.press(screen.getByLabelText("Save record"));
  await waitFor(() => expect(screen.getByText("Saved to your library.")).toBeTruthy());
  expect(
    mockRows.find((row) => row.payload.kind === "genetics_catalog_claim")?.payload
  ).toMatchObject({
    subjectRecordId: "subject",
    sourceUrl: "https://example.org/description"
  });
  expect(
    mockRows.find((row) => row.payload.kind === "genetics_catalog_observation")?.payload
  ).toMatchObject({
    subjectRecordId: "subject",
    sampleRef: "Plant P-1",
    observedAt: "2026-11-30"
  });
  await screen.unmount();
  screen = await mount();
  await waitFor(() =>
    expect(screen.getByLabelText("Open Synthetic packet")).toBeTruthy()
  );
  await fireEvent.press(screen.getByLabelText("Open Synthetic packet"));
  await waitFor(() =>
    expect(screen.getByLabelText("Open sourced claims: Aroma")).toBeTruthy()
  );
  expect(screen.getByLabelText("Open direct observations: Height")).toBeTruthy();
  expect(screen.getByText("Aroma: Breeder description")).toBeTruthy();
  expect(screen.getByText("Height: 30 cm")).toBeTruthy();
});

test("failed load offers retry and failed save preserves the draft", async () => {
  (listGeneticsCatalog as jest.Mock).mockRejectedValueOnce(new Error("offline"));
  const screen = await mount();
  await waitFor(() =>
    expect(screen.getByText(/The library could not load/)).toBeTruthy()
  );
  await fireEvent.press(screen.getByLabelText("Refresh library"));
  await waitFor(() => expect(listGeneticsCatalog).toHaveBeenCalledTimes(2));
  await fireEvent.press(screen.getByLabelText("Add purchased pack"));
  await fireEvent.changeText(
    screen.getByLabelText("Pack, seed lot or cultivar label"),
    "Kept draft"
  );
  (saveGeneticsRecord as jest.Mock).mockRejectedValueOnce(new Error("offline"));
  await fireEvent.press(screen.getByLabelText("Save record"));
  await waitFor(() => expect(screen.getByText(/Your draft is kept/)).toBeTruthy());
  expect(screen.getByLabelText("Pack, seed lot or cultivar label").props.value).toBe(
    "Kept draft"
  );
  expect(screen.queryByText("Saved to your library.")).toBeNull();
});
