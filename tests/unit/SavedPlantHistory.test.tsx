import React from "react";
import { fireEvent, render } from "@testing-library/react-native";
import { apiRequest } from "@/api/apiRequest";
import type { PersonalPlant, PersonalPlantLifecycleEvent } from "@/api/plants";
import PersonalPlantLifecycleActions from "@/features/personal/plants/PersonalPlantLifecycleActions";

jest.mock("@/api/apiRequest", () => ({
  ...jest.requireActual("@/api/apiRequest"),
  apiRequest: jest.fn()
}));
jest.mock("@/components/forms/CalendarDateField", () => () => null);

const onVerified = jest.fn();
function activity(n: number, kind: PersonalPlantLifecycleEvent["kind"] = "manicure"): PersonalPlantLifecycleEvent {
  return {
    operationId: "12345678-1234-4123-8123-" + String(n).padStart(12, "0"),
    kind, occurredAt: "2026-01-02T12:00:00.000Z", recordedAt: "2026-01-03T12:00:00.000Z",
    weight: n === 1 ? { value: 3.25, unit: "oz" } : null, reason: n === 1 ? "Lower branches" : "", notes: "Entry " + n
  };
}
const base: PersonalPlant = {
  id: "p1", growId: "g1", name: "Tomato", stage: "flowering", isActive: true,
  lifecycleStatus: "active", lifecycleEvents: [activity(1)]
};
function card(plant: PersonalPlant = base, accountId = "owner") {
  return <PersonalPlantLifecycleActions plant={plant} accountId={accountId} growId="g1" onVerifiedPlant={onVerified} />;
}

describe("Saved plant history", () => {
  afterEach(() => {
    expect(apiRequest).not.toHaveBeenCalled();
    expect(onVerified).not.toHaveBeenCalled();
  });
  it("reopens the partial weight and notes after a later whole harvest", async () => {
    const harvest = {...activity(2, "harvest"), occurredAt:"2026-01-01T12:00:00.000Z"};
    const plant: PersonalPlant = {...base, lifecycleStatus:"harvested",isActive:false,
      terminalAt:harvest.occurredAt,lifecycleEvents:[activity(1),harvest]};
    const ui = await render(card(plant));
    expect(ui.getByText(/Last saved activity: Whole-plant harvest/)).toBeTruthy();
    expect(ui.queryByText("Notes: Entry 1")).toBeNull();
    expect(ui.queryByText("Manage lifecycle")).toBeNull();
    await fireEvent.press(ui.getByRole("button",{name:"View history for Tomato"}));
    expect(ui.getAllByText(/^Notes: Entry/).map(row => [row.props.children].flat().join(""))).toEqual(["Notes: Entry 2","Notes: Entry 1"]);
    expect(ui.getByText("Manicure / partial harvest")).toBeTruthy();
    expect(ui.getByText("Weight: 3.25 oz")).toBeTruthy();
    expect(ui.getByText("Reason: Lower branches")).toBeTruthy();
    expect(ui.getByText(new Date(plant.lifecycleEvents![0].occurredAt).toLocaleString())).toBeTruthy();
    await fireEvent.press(ui.getByRole("button",{name:"Hide history for Tomato"}));
    expect(ui.queryByText("Weight: 3.25 oz")).toBeNull();
  });
  it("bounds a long history and returns to the newest records without reordering saved events", async () => {
    const events=Array.from({length:11},(_,i)=>activity(i+1));
    const ui=await render(card({...base,lifecycleEvents:events}));
    await fireEvent.press(ui.getByText("View history (11)"));
    expect(ui.getAllByText(/^Notes: Entry/)).toHaveLength(5);
    expect(ui.getByText("Notes: Entry 11")).toBeTruthy();
    expect(ui.queryByText("Notes: Entry 6")).toBeNull();
    await fireEvent.press(ui.getByText("Older activities"));
    expect(ui.getByText("Notes: Entry 6")).toBeTruthy();
    await fireEvent.press(ui.getByText("Older activities"));
    expect(ui.getByText("Notes: Entry 1")).toBeTruthy();
    expect(ui.queryByText("Older activities")).toBeNull();
    await fireEvent.press(ui.getByText("Newer activities"));
    expect(ui.getByText("Notes: Entry 2")).toBeTruthy();
    expect(events[0].notes).toBe("Entry 1");
    expect(ui.getByText("Manage lifecycle")).toBeTruthy();
  });
  it("closes details when the plant or account changes and hides them outside the grow", async () => {
    const ui=await render(card());
    await fireEvent.press(ui.getByText("View history (1)"));
    expect(ui.getByText("Notes: Entry 1")).toBeTruthy();
    const other={...base,id:"p2",lifecycleEvents:[activity(2)]};
    await ui.rerender(card(other));
    expect(ui.queryByText(/^Notes:/)).toBeNull();
    await fireEvent.press(ui.getByText("View history (1)"));
    expect(ui.getByText("Notes: Entry 2")).toBeTruthy();
    await ui.rerender(card(other,"another-owner"));
    expect(ui.queryByText(/^Notes:/)).toBeNull();
    await ui.rerender(card({...base,growId:"g2"}));
    expect(ui.queryByText(/View history/)).toBeNull();
  });
  it("shows destruction history without offering a new action or invented weight", async () => {
    const event=activity(3,"destruction");
    const ui=await render(card({...base,isActive:false,lifecycleStatus:"destroyed",terminalAt:event.occurredAt,lifecycleEvents:[event]}));
    await fireEvent.press(ui.getByText("View history (1)"));
    expect(ui.getByText("Plant destruction")).toBeTruthy();
    expect(ui.getByText("Notes: Entry 3")).toBeTruthy();
    expect(ui.queryByText(/^Weight:/)).toBeNull();
    expect(ui.queryByText("Manage lifecycle")).toBeNull();
  });
  it("withholds empty and unverified history and isolates a malformed entry", async () => {
    const ui=await render(card({...base,lifecycleEvents:[]}));
    expect(ui.queryByText(/View history/)).toBeNull();
    await ui.rerender(card({...base,isActive:false}));
    expect(ui.queryByText(/View history/)).toBeNull();
    await ui.rerender(card({...base,lifecycleEvents:[activity(1),{...activity(2),occurredAt:"invalid"}]}));
    await fireEvent.press(ui.getByText("View history (2)"));
    expect(ui.getByText("Activity details unavailable")).toBeTruthy();
    expect(ui.queryByText("Notes: Entry 2")).toBeNull();
    expect(ui.getByText("Notes: Entry 1")).toBeTruthy();
  });
});
