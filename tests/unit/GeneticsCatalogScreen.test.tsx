import React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import GeneticsCatalogScreen from "@/features/genetics/GeneticsCatalogScreen";
import { crossFlowText, type GeneticsRecord } from "@/features/genetics/catalogContract";
import {
  getGeneticsRecord,
  listGeneticsCatalog,
  saveGeneticsRecord
} from "@/api/geneticsCatalog";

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
beforeEach(() => {
  mockRows = [];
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
test("save only a pack label, add provenance later and reopen the same record", async () => {
  const screen = mount();
  await waitFor(() => expect(listGeneticsCatalog).toHaveBeenCalledWith("cannabis"));
  fireEvent.press(screen.getByLabelText("Add purchased pack"));
  fireEvent.changeText(
    screen.getByLabelText("Pack, seed lot or cultivar label"),
    "Synthetic packet"
  );
  fireEvent.press(screen.getByLabelText("Save record"));
  await waitFor(() => expect(screen.getByText("Saved to your library.")).toBeTruthy());
  expect(mockRows[0].growId).toBeNull();
  expect(mockRows[0].plantId).toBeNull();
  expect(screen.getAllByText("Parentage: Unknown").length).toBeGreaterThan(0);
  const id = mockRows[0].id;
  fireEvent.press(screen.getByLabelText("Edit this record"));
  fireEvent.changeText(screen.getByLabelText("Breeder (optional)"), "Label attribution");
  fireEvent.changeText(
    screen.getByLabelText("Source link (optional)"),
    "https://example.org/seed"
  );
  fireEvent.press(screen.getByLabelText("Save record"));
  await waitFor(() => expect(mockRows[0].payload.breeder).toBe("Label attribution"));
  fireEvent.press(screen.getByLabelText("Close record"));
  fireEvent.press(screen.getByLabelText("Open Synthetic packet"));
  await waitFor(() => expect(getGeneticsRecord).toHaveBeenCalledWith("cannabis", id));
  expect(mockRows).toHaveLength(1);
  expect(screen.getByText("Breeder: Label attribution")).toBeTruthy();
});
test("search saved parents, save a proposal, record an event and reopen its offspring flowchart", async () => {
  mockRows = [pack("a", "Parent A"), pack("b", "Parent B"), pack("child", "Child lot")];
  let screen = mount();
  await waitFor(() => expect(screen.getByLabelText("Open Parent A")).toBeTruthy());
  fireEvent.press(screen.getByLabelText("Compare parents"));
  fireEvent.changeText(screen.getByLabelText("Search seed parent"), "parent a");
  expect(screen.queryByLabelText("Select seed parent: Parent B")).toBeNull();
  fireEvent.press(screen.getByLabelText("Select seed parent: Parent A"));
  fireEvent.changeText(screen.getByLabelText("Search pollen parent"), "parent b");
  fireEvent.press(screen.getByLabelText("Select pollen parent: Parent B"));
  fireEvent.press(screen.getByLabelText("Create proposed pairing"));
  fireEvent.changeText(
    screen.getByLabelText("Trait goals"),
    "Document observed variation"
  );
  fireEvent.press(screen.getByLabelText("Save proposed pairing"));
  await waitFor(() => expect(screen.getByText("Saved to your library.")).toBeTruthy());
  const proposal = copy(
    mockRows.find((row) => row.payload.kind === "genetics_cross_plan")!
  );
  expect(proposal.payload.parents?.map((parent) => parent.recordId)).toEqual(["a", "b"]);
  screen.unmount();
  screen = mount();
  await waitFor(() => expect(screen.getByLabelText("Open Parent A")).toBeTruthy());
  fireEvent.press(screen.getByLabelText("Crosses and flowcharts"));
  expect(screen.getByTestId(`cross-flow-${proposal.id}`)).toBeTruthy();
  fireEvent.press(screen.getByLabelText("Open proposal: Parent A × Parent B"));
  await waitFor(() =>
    expect(
      screen.getByLabelText("Record a completed cross from this proposal")
    ).toBeTruthy()
  );
  fireEvent.press(screen.getByLabelText("Record a completed cross from this proposal"));
  fireEvent.changeText(
    screen.getByLabelText("Seed parent actual plant tag or sample"),
    "A-actual"
  );
  fireEvent.changeText(
    screen.getByLabelText("Pollen parent actual plant tag or sample"),
    "B-actual"
  );
  fireEvent.changeText(screen.getByLabelText("Completed cross date"), "2026-11-30");
  fireEvent.changeText(screen.getByLabelText("Search offspring"), "child");
  fireEvent.press(screen.getByLabelText("Select offspring: Child lot"));
  fireEvent.press(screen.getByLabelText("Save recorded cross"));
  await waitFor(() => expect(screen.getByText("Saved to your library.")).toBeTruthy());
  const event = copy(
    mockRows.find((record) => record.payload.kind === "genetics_cross_event")!
  );
  expect(event.payload.planId).toBe(proposal.id);
  expect(event.payload.offspringRecordIds).toEqual(["child"]);
  expect(mockRows.find((record) => record.id === proposal.id)?.payload.state).toBe(
    "proposed"
  );
  screen.unmount();
  screen = mount();
  await waitFor(() => expect(screen.getByLabelText("Open Parent A")).toBeTruthy());
  fireEvent.press(screen.getByLabelText("Crosses and flowcharts"));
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
  const screen = mount();
  await waitFor(() =>
    expect(screen.getByLabelText("Open Same label — Breeder One")).toBeTruthy()
  );
  expect(screen.getByLabelText("Open Unknown label — ID 00001001")).toBeTruthy();
  expect(screen.getByLabelText("Open Unknown label — ID 00001002")).toBeTruthy();
  fireEvent.press(screen.getByLabelText("Compare parents"));
  fireEvent.press(screen.getByLabelText("Select seed parent: Same label — Breeder Two"));
  fireEvent.press(
    screen.getByLabelText("Select pollen parent: Same label — Breeder One")
  );
  fireEvent.press(screen.getByLabelText("Create proposed pairing"));
  fireEvent.changeText(screen.getByLabelText("Trait goals"), "Compare actual plants");
  fireEvent.press(screen.getByLabelText("Save proposed pairing"));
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
  const screen = mount();
  await waitFor(() =>
    expect(screen.getByLabelText("Open Same label — ID 00000009")).toBeTruthy()
  );
  fireEvent.press(screen.getByLabelText("Compare parents"));
  expect(
    screen.queryByLabelText("Select seed parent: Same label — ID 00000009")
  ).toBeNull();
  fireEvent.press(screen.getByLabelText("Show more seed parent matches"));
  fireEvent.press(screen.getByLabelText("Select seed parent: Same label — ID 00000009"));
  fireEvent.press(
    screen.getByLabelText("Select pollen parent: Same label — ID 00000001")
  );
  fireEvent.press(screen.getByLabelText("Create proposed pairing"));
  fireEvent.changeText(screen.getByLabelText("Trait goals"), "Observe actual variation");
  fireEvent.press(screen.getByLabelText("Save proposed pairing"));
  await waitFor(() => expect(screen.getByText("Saved to your library.")).toBeTruthy());
  const proposal = mockRows.find((row) => row.payload.kind === "genetics_cross_plan")!;
  expect(proposal.payload.parents?.[0].recordId).toBe(ninthId);
  fireEvent.press(screen.getByLabelText("Record a completed cross from this proposal"));
  fireEvent.changeText(
    screen.getByLabelText("Seed parent actual plant tag or sample"),
    "Seed-9"
  );
  fireEvent.changeText(
    screen.getByLabelText("Pollen parent actual plant tag or sample"),
    "Pollen-1"
  );
  fireEvent.changeText(screen.getByLabelText("Completed cross date"), "2026-11-30");
  expect(
    screen.queryByLabelText("Select offspring: Same label — ID 0000000c")
  ).toBeNull();
  fireEvent.press(screen.getByLabelText("Show more offspring matches"));
  fireEvent.press(screen.getByLabelText("Select offspring: Same label — ID 0000000c"));
  fireEvent.press(screen.getByLabelText("Save recorded cross"));
  await waitFor(() => expect(screen.getByText("Saved to your library.")).toBeTruthy());
  expect(
    mockRows.find((row) => row.payload.kind === "genetics_cross_event")?.payload
      .offspringRecordIds
  ).toEqual([lastId]);
});

test("sourced claims and dated sample observations save separately and reopen", async () => {
  mockRows = [pack("subject", "Synthetic packet")];
  let screen = mount();
  await waitFor(() =>
    expect(screen.getByLabelText("Open Synthetic packet")).toBeTruthy()
  );
  fireEvent.press(screen.getByLabelText("Open Synthetic packet"));
  await waitFor(() => expect(screen.getByLabelText("Add sourced claim")).toBeTruthy());
  fireEvent.press(screen.getByLabelText("Add sourced claim"));
  fireEvent.changeText(screen.getByLabelText("Trait or topic"), "Aroma");
  fireEvent.changeText(screen.getByLabelText("Claim as reported"), "Breeder description");
  fireEvent.changeText(screen.getByLabelText("Source / publisher"), "Synthetic breeder");
  fireEvent.changeText(
    screen.getByLabelText("Source link"),
    "https://example.org/description"
  );
  fireEvent.press(screen.getByLabelText("Save record"));
  await waitFor(() => expect(screen.getByText("Saved to your library.")).toBeTruthy());
  fireEvent.press(screen.getByLabelText("Close record"));
  fireEvent.press(screen.getByLabelText("Open Synthetic packet"));
  await waitFor(() =>
    expect(screen.getByLabelText("Add direct observation")).toBeTruthy()
  );
  fireEvent.press(screen.getByLabelText("Add direct observation"));
  fireEvent.changeText(screen.getByLabelText("Trait or topic"), "Height");
  fireEvent.changeText(screen.getByLabelText("What you directly observed"), "30 cm");
  fireEvent.changeText(screen.getByLabelText("Observation date"), "2026-11-30");
  fireEvent.changeText(
    screen.getByLabelText("Actual plant tag or sample reference"),
    "Plant P-1"
  );
  fireEvent.press(screen.getByLabelText("Save record"));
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
  screen.unmount();
  screen = mount();
  await waitFor(() =>
    expect(screen.getByLabelText("Open Synthetic packet")).toBeTruthy()
  );
  fireEvent.press(screen.getByLabelText("Open Synthetic packet"));
  await waitFor(() =>
    expect(screen.getByLabelText("Open sourced claims: Aroma")).toBeTruthy()
  );
  expect(screen.getByLabelText("Open direct observations: Height")).toBeTruthy();
  expect(screen.getByText("Aroma: Breeder description")).toBeTruthy();
  expect(screen.getByText("Height: 30 cm")).toBeTruthy();
});

test("failed load offers retry and failed save preserves the draft", async () => {
  (listGeneticsCatalog as jest.Mock).mockRejectedValueOnce(new Error("offline"));
  const screen = mount();
  await waitFor(() =>
    expect(screen.getByText(/The library could not load/)).toBeTruthy()
  );
  fireEvent.press(screen.getByLabelText("Refresh library"));
  await waitFor(() => expect(listGeneticsCatalog).toHaveBeenCalledTimes(2));
  fireEvent.press(screen.getByLabelText("Add purchased pack"));
  fireEvent.changeText(
    screen.getByLabelText("Pack, seed lot or cultivar label"),
    "Kept draft"
  );
  (saveGeneticsRecord as jest.Mock).mockRejectedValueOnce(new Error("offline"));
  fireEvent.press(screen.getByLabelText("Save record"));
  await waitFor(() => expect(screen.getByText(/Your draft is kept/)).toBeTruthy());
  expect(screen.getByLabelText("Pack, seed lot or cultivar label").props.value).toBe(
    "Kept draft"
  );
  expect(screen.queryByText("Saved to your library.")).toBeNull();
});
