import React from "react";
import { fireEvent, render } from "@testing-library/react-native";

import PlantGeneticsCatalogRoute from "@/app/home/personal/(tabs)/tools/plant-genetics";
import { displayCatalogDate } from "@/features/genetics/catalogContract";

const mockApiRequest = jest.fn();
const mockListGrows = jest.fn();
const mockListPlants = jest.fn();

jest.mock("@/api/apiRequest", () => ({ apiRequest: (...args: any[]) => mockApiRequest(...args) }));
jest.mock("@/api/grows", () => ({ listPersonalGrows: (...args: any[]) => mockListGrows(...args) }));
jest.mock("@/api/plants", () => ({ listPersonalPlants: (...args: any[]) => mockListPlants(...args) }));
jest.mock("@/components/ScreenBoundary", () => {
  const React = require("react");
  const { View } = require("react-native");
  return { ScreenBoundary: ({ children }: any) => React.createElement(View, null, children) };
});
jest.mock("@/components/forms/CalendarDateField", () => {
  const React = require("react");
  const { TextInput } = require("react-native");
  return ({ value, onChange, accessibilityLabel }: any) => React.createElement(TextInput, { value, onChangeText: onChange, accessibilityLabel });
});
jest.mock("@/theme/appTheme", () => ({
  useAppTheme: () => ({ palette: {
    text: "#152318", textSoft: "#405548", textMuted: "#405548", surface: "#ffffff",
    surfaceMuted: "#f0f5ef", accent: "#245b37", accentSoft: "#e6f4e8", border: "#b7c8bc",
    link: "#245b37", danger: "#a00000", success: "#245b37"
  } })
}));

// Synthetic transport fixture retained across remounts. This verifies the actual
// shared client and plant screen's save/reload requests, not MongoDB durability.
let stored: any[];
let failNextSave = false;
let failNextRead = false;
const copy = (value: any) => JSON.parse(JSON.stringify(value));
function entry(id: string, label: string, details: object = {}) {
  return { id, title: label, payload: { kind: "genetics_catalog_entry", catalog: "plant", schemaVersion: 1, revision: 1, entryType: "seed_lot", label, ...details } };
}
async function open(screen: Awaited<ReturnType<typeof render>>, label: string) {
  await fireEvent.press(await screen.findByLabelText(`Open ${label}`));
  await screen.findByLabelText("Add direct observation");
}
async function save(screen: Awaited<ReturnType<typeof render>>, button = "Save record") {
  await fireEvent.press(screen.getByLabelText(button));
  await screen.findByText("Saved to your library.");
}

beforeEach(() => {
  jest.clearAllMocks();
  stored = [entry("tomato-b", "Patio tomato B", { species: "Tomato", parentage: "Line B1; other parent unknown" })];
  failNextSave = false;
  failNextRead = false;
  mockListGrows.mockResolvedValue([]);
  mockListPlants.mockResolvedValue([]);
  mockApiRequest.mockImplementation(async (path: string, options: any) => {
    if (options.method === "GET") {
      if (failNextRead) { failNextRead = false; throw new Error("Synthetic read failure"); }
      if (path === "/api/growpath-modules") return { items: copy(stored.filter((item) => item.payload.catalog === options.params.catalog)) };
      const found = stored.find((item) => item.id === decodeURIComponent(path.split("/").pop() || ""));
      if (!found) throw new Error("Unavailable record");
      return { item: copy(found) };
    }
    if (failNextSave) { failNextSave = false; throw new Error("Synthetic save failure"); }
    const prior = options.method === "PATCH" ? stored.find((item) => path.endsWith(item.id)) : null;
    const saved = copy({ ...options.body, id: prior?.id || `saved-${stored.length + 1}`, payload: { ...options.body.payload, revision: (prior?.payload.revision || 0) + 1 } });
    stored = [...stored.filter((item) => item.id !== saved.id), saved];
    return { item: copy(saved) };
  });
});

it("saves a label-only plant lot, reloads it and adds optional species without inventing parents", async () => {
  let screen = await render(<PlantGeneticsCatalogRoute />);
  await screen.findByLabelText("Open Patio tomato B");
  await fireEvent.press(screen.getByLabelText("Add seed lot or cultivar"));
  await fireEvent.changeText(screen.getByLabelText("Pack, seed lot or cultivar label"), "Patio tomato A");
  await save(screen);
  const saved = stored.find((item) => item.title === "Patio tomato A");
  expect(saved.payload).toMatchObject({ catalog: "plant", entryType: "seed_lot", label: "Patio tomato A" });
  expect(saved.payload.parentage).toBeUndefined();
  expect(saved.payload.species).toBeUndefined();
  expect(saved.growId).toBeNull();
  expect(saved.plantId).toBeNull();
  await screen.unmount();
  screen = await render(<PlantGeneticsCatalogRoute />);
  await open(screen, "Patio tomato A");
  expect(screen.getByText("Species: Unknown")).toBeTruthy();
  expect(screen.getByText("Parentage: Unknown")).toBeTruthy();
  await fireEvent.press(screen.getByLabelText("Edit this record"));
  await fireEvent.changeText(screen.getByLabelText("Species (optional)"), "Tomato (Solanum lycopersicum)");
  await fireEvent.changeText(screen.getByLabelText("Source name (optional)"), "Synthetic packet A");
  await save(screen);
  expect(stored.find((item) => item.id === saved.id).payload.parentage).toBeUndefined();
  expect(mockApiRequest).toHaveBeenCalledWith(`/api/growpath-modules/${saved.id}`, expect.objectContaining({ method: "PATCH", body: expect.objectContaining({ expectedRevision: 1 }) }));
  await screen.unmount();
  screen = await render(<PlantGeneticsCatalogRoute />);
  await open(screen, "Patio tomato A");
  expect(screen.getByText("Species: Tomato (Solanum lycopersicum)")).toBeTruthy();
  expect(screen.getByText("Source: Synthetic packet A")).toBeTruthy();
});

it("retains distinct dated tomato observations and keeps a package claim separate after reload", async () => {
  let screen = await render(<PlantGeneticsCatalogRoute />);
  for (const [date, sample, trait, value] of [
    ["2026-08-20", "B-plant-01/fruit-01", "Fruit mass", "82 g, synthetic scale reading"],
    ["2026-08-27", "B-plant-01", "Growth habit", "Continued stem growth observed"]
  ]) {
    await open(screen, "Patio tomato B");
    await fireEvent.press(screen.getByLabelText("Add direct observation"));
    expect(screen.getByText(/Fruit mass \(g\)/)).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText("Trait or topic"), trait);
    await fireEvent.changeText(screen.getByLabelText("What you directly observed"), value);
    await fireEvent.changeText(screen.getByLabelText("Observation date"), date);
    await fireEvent.changeText(screen.getByLabelText("Actual plant tag or sample reference"), sample);
    await save(screen);
  }
  await open(screen, "Patio tomato B");
  await fireEvent.press(screen.getByLabelText("Add sourced claim"));
  await fireEvent.changeText(screen.getByLabelText("Trait or topic"), "Fruit color");
  await fireEvent.changeText(screen.getByLabelText("Claim as reported"), "Yellow (synthetic claim)");
  await fireEvent(screen.getByLabelText("Source type"), "valueChange", "package_label");
  await fireEvent.changeText(screen.getByLabelText("Source / publisher"), "Synthetic packet B");
  await save(screen);
  await screen.unmount();
  screen = await render(<PlantGeneticsCatalogRoute />);
  await open(screen, "Patio tomato B");
  expect(screen.getByText("Fruit mass: 82 g, synthetic scale reading")).toBeTruthy();
  expect(screen.getByText("Growth habit: Continued stem growth observed")).toBeTruthy();
  expect(screen.getByLabelText("Open sourced claims: Fruit color")).toBeTruthy();
  const observations = stored.filter((item) => item.payload.kind === "genetics_catalog_observation");
  expect(observations.map((item) => item.payload.observedAt)).toEqual(["2026-08-20", "2026-08-27"]);
  expect(observations.every((item) => item.payload.subjectRecordId === "tomato-b")).toBe(true);
  expect(stored.filter((item) => item.payload.kind === "genetics_catalog_claim")).toHaveLength(1);
});

it("searches saved parents, reloads a proposal, then separately records a cross and explicit offspring", async () => {
  stored.push(entry("tomato-a", "Patio tomato A", { species: "Tomato" }), entry("bean-c", "Garden bean"), entry("offspring-c", "Synthetic tomato offspring C"));
  let screen = await render(<PlantGeneticsCatalogRoute />);
  await screen.findByLabelText("Open Patio tomato A");
  await fireEvent.press(screen.getByLabelText("Compare parents"));
  await fireEvent.changeText(screen.getByLabelText("Search seed parent"), "Patio tomato A");
  expect(screen.queryByLabelText("Select seed parent: Garden bean")).toBeNull();
  await fireEvent.press(screen.getByLabelText("Select seed parent: Patio tomato A"));
  await fireEvent.changeText(screen.getByLabelText("Search pollen parent"), "Patio tomato B");
  await fireEvent.press(screen.getByLabelText("Select pollen parent: Patio tomato B"));
  await fireEvent.press(screen.getByLabelText("Create proposed pairing"));
  await fireEvent.changeText(screen.getByLabelText("Trait goals"), "Compare fruit color and measured fruit mass");
  await save(screen, "Save proposed pairing");
  const plan = stored.find((item) => item.payload.kind === "genetics_cross_plan");
  expect(plan.payload.parents.map((parent: any) => parent.recordId)).toEqual(["tomato-a", "tomato-b"]);
  expect(stored.filter((item) => item.payload.kind === "genetics_cross_event")).toHaveLength(0);
  expect(plan.payload.offspringRecordIds).toBeUndefined();
  await screen.unmount();
  screen = await render(<PlantGeneticsCatalogRoute />);
  await screen.findByLabelText("Open Patio tomato A");
  await fireEvent.press(screen.getByLabelText("Crosses and flowcharts"));
  await fireEvent.press(screen.getByLabelText("Flowchart view"));
  expect(screen.getByTestId(`cross-flow-${plan.id}`)).toBeTruthy();
  expect(screen.getByText("Proposed pairing")).toBeTruthy();
  expect(screen.getByText("None. A proposal does not record a completed cross or offspring.")).toBeTruthy();
  await fireEvent.press(screen.getByLabelText(`Open proposal: ${plan.title}`));
  await screen.findByLabelText("Record a completed cross from this proposal");
  await fireEvent.press(screen.getByLabelText("Record a completed cross from this proposal"));
  await fireEvent.changeText(screen.getByLabelText("Seed parent actual plant tag or sample"), "A-plant-01");
  await fireEvent.changeText(screen.getByLabelText("Pollen parent actual plant tag or sample"), "B-plant-02");
  await fireEvent.changeText(screen.getByLabelText("Completed cross date"), "2026-08-28");
  await fireEvent.changeText(screen.getByLabelText("Search offspring"), "offspring C");
  await fireEvent.press(screen.getByLabelText("Select offspring: Synthetic tomato offspring C"));
  await save(screen, "Save recorded cross");
  const event = stored.find((item) => item.payload.kind === "genetics_cross_event");
  expect(event.id).not.toBe(plan.id);
  expect(event.payload.planId).toBe(plan.id);
  expect(event.payload.occurredAt).toBe("2026-08-28");
  expect(event.payload.offspringRecordIds).toEqual(["offspring-c"]);
  expect(stored.find((item) => item.id === plan.id).payload.state).toBe("proposed");
  await screen.unmount();
  screen = await render(<PlantGeneticsCatalogRoute />);
  await screen.findByLabelText("Open Patio tomato A");
  await fireEvent.press(screen.getByLabelText("Crosses and flowcharts"));
  await fireEvent.press(screen.getByLabelText("Flowchart view"));
  expect(screen.getByTestId(`cross-flow-${event.id}`)).toBeTruthy();
  expect(screen.getByText(`Recorded date: ${displayCatalogDate("2026-08-28")}`)).toBeTruthy();
  expect(screen.getByText(/Seed parent: Patio tomato A\. Pollen parent: Patio tomato B\. Recorded cross:/)).toBeTruthy();
  expect(screen.getByText("Synthetic tomato offspring C")).toBeTruthy();
});

it("offers read retry and keeps a failed label-only save as an unsaved draft", async () => {
  failNextRead = true;
  const screen = await render(<PlantGeneticsCatalogRoute />);
  await screen.findByText("The library could not load. Your draft is still here. Retry loading.");
  await fireEvent.press(screen.getByLabelText("Refresh library"));
  await screen.findByLabelText("Open Patio tomato B");
  await fireEvent.press(screen.getByLabelText("Add seed lot or cultivar"));
  await fireEvent.changeText(screen.getByLabelText("Pack, seed lot or cultivar label"), "Unsaved tomato");
  failNextSave = true;
  await fireEvent.press(screen.getByLabelText("Save record"));
  await screen.findByText(/Synthetic save failure.*Your draft is kept\./);
  expect(screen.getByLabelText("Pack, seed lot or cultivar label").props.value).toBe("Unsaved tomato");
  expect(screen.queryByText("Saved to your library.")).toBeNull();
  expect(stored.some((item) => item.title === "Unsaved tomato")).toBe(false);
  await save(screen);
  expect(stored.filter((item) => item.title === "Unsaved tomato")).toHaveLength(1);
});

it("rejects an unexpected cannabis record response before rendering it in the plant library", async () => {
  const wrongDomain = entry("other-domain", "Must not appear");
  wrongDomain.payload.catalog = "cannabis";
  mockApiRequest.mockResolvedValueOnce({ items: [wrongDomain] });
  const screen = await render(<PlantGeneticsCatalogRoute />);
  await screen.findByText("The library could not load. Your draft is still here. Retry loading.");
  expect(screen.queryByText("Must not appear")).toBeNull();
});
