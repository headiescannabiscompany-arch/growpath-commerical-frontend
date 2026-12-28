import React, { useState } from "react";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";

import { Platform } from "react-native";

import { ApiError, apiRequest } from "@/api/apiRequest";
import type { PersonalPlant, PersonalPlantLifecycleEvent, PersonalPlantLifecycleInput } from "@/api/plants";
import PersonalPlantLifecycleActions from "@/features/personal/plants/PersonalPlantLifecycleActions";

jest.mock("@/api/apiRequest", () => ({
  ...jest.requireActual("@/api/apiRequest"),
  apiRequest: jest.fn()
}));
jest.mock("@/features/personal/logs/journalSaveReceipt", () => ({
  journalSaveKey: () => "12345678-1234-4123-8123-123456789abc"
}));
jest.mock("@/components/forms/CalendarDateField", () => {
  const { TextInput } = require("react-native");
  return ({ value, onChange, accessibilityLabel }: any) => (
    <TextInput value={value} onChangeText={onChange} accessibilityLabel={accessibilityLabel} />
  );
});

const request = jest.mocked(apiRequest);
const initial: PersonalPlant = {
  id: "plant-1", growId: "grow-1", name: "Synthetic tomato", stage: "flowering",
  lifecycleStatus: "active", lifecycleEvents: [], isActive: true, terminalAt: null
};

function response(input: PersonalPlantLifecycleInput, overrides: Partial<PersonalPlant> = {}) {
  const event: PersonalPlantLifecycleEvent = {
    operationId: input.operationId, kind: input.kind, occurredAt: input.occurredAt,
    recordedAt: input.occurredAt, reason: input.reason || "", notes: input.notes || "",
    weight: input.weight || null
  };
  const status = input.kind === "manicure" ? "active" : input.kind === "harvest" ? "harvested" : "destroyed";
  return {
    success: true, event, replayed: false,
    plant: {
      ...initial, lifecycleStatus: status, lifecycleEvents: [event],
      isActive: status === "active", terminalAt: status === "active" ? null : input.occurredAt,
      ...overrides
    }
  };
}

function Harness({ plant = initial, growId = "grow-1" }: { plant?: PersonalPlant; growId?: string }) {
  const [saved, setSaved] = useState(plant);
  return <PersonalPlantLifecycleActions accountId="synthetic-owner" growId={growId} plant={saved} onVerifiedPlant={setSaved} />;
}

async function choose(view: Awaited<ReturnType<typeof render>>, label: string) {
  await fireEvent.press(view.getByRole("button", { name: "Manage lifecycle for Synthetic tomato" }));
  await fireEvent.press(view.getByRole("button", { name: label }));
}

describe("Personal plant lifecycle", () => {
  beforeEach(() => {
    jest.resetAllMocks();
    if (typeof window !== "undefined") {
      try {
        window.sessionStorage.removeItem('personal-plant-lifecycle-v1:["synthetic-owner","grow-1","plant-1"]');
      } catch { /* native test environment */ }
    }
  });

  it("saves a scoped manicure and keeps the flowering plant active", async () => {
    request.mockImplementation(async (_path, options) => response(options?.body as PersonalPlantLifecycleInput));
    const view = await render(<Harness />);
    await choose(view, "Manicure / partial harvest");
    await fireEvent.changeText(view.getByLabelText("Plant activity notes"), "Picked three leaves");
    await fireEvent.changeText(view.getByLabelText("Plant activity weight"), "12");
    expect(view.getByRole("button", { name: "Save Manicure / partial harvest" })).toBeDisabled();
    await fireEvent.press(view.getByRole("button", { name: "g" }));
    expect(request).not.toHaveBeenCalled();
    await fireEvent.press(view.getByRole("button", { name: "Save Manicure / partial harvest" }));
    await view.findByText("Manicure / partial harvest saved to this plant.");
    expect(view.getByText("Status: Active")).toBeTruthy();
    expect(view.getByRole("button", { name: "Manage lifecycle for Synthetic tomato" })).toBeTruthy();
    expect(request).toHaveBeenCalledWith("/api/personal/plants/plant-1/lifecycle", {
      method: "POST",
      body: {
        growId: "grow-1", operationId: "12345678-1234-4123-8123-123456789abc",
        kind: "manicure", occurredAt: expect.stringMatching(/T.*Z$/),
        notes: "Picked three leaves", weight: { value: 12, unit: "g" }
      }
    });
  });

  it("exposes and resets confirmation when switching terminal plant actions", async () => {
    const view = await render(<Harness />);
    await choose(view, "Whole-plant harvest");
    const check = () => view.getByRole("checkbox", { name: /I confirm/ });
    const save = (label: string) => view.getByRole("button", { name: "Save " + label });
    expect(check().props.accessibilityState.checked).toBe(false);
    expect(check()).toHaveTextContent(/\u2610/);
    await fireEvent.press(check());
    expect(check().props.accessibilityState.checked).toBe(true);
    expect(check()).toHaveTextContent(/\u2611/);
    expect(save("Whole-plant harvest")).toBeEnabled();
    await fireEvent.press(view.getByRole("button", { name: "Plant destruction" }));
    expect(check().props.accessibilityState.checked).toBe(false);
    expect(save("Plant destruction")).toBeDisabled();
    await fireEvent.press(check());
    expect(save("Plant destruction")).toBeEnabled();
    await fireEvent.press(check());
    expect(check().props.accessibilityState.checked).toBe(false);
    expect(save("Plant destruction")).toBeDisabled();
    await fireEvent.press(view.getByRole("button", { name: "Manicure / partial harvest" }));
    expect(view.queryByRole("checkbox")).toBeNull();
    expect(save("Manicure / partial harvest")).toBeEnabled();
    expect(request).not.toHaveBeenCalled();
  });

  it.each([
    ["Whole-plant harvest", "harvest", "Whole-plant harvested"],
    ["Plant destruction", "destruction", "Destroyed"]
  ] as const)("requires explicit confirmation before %s and keeps terminal history", async (label, kind, status) => {
    request.mockImplementation(async (_path, options) => response(options?.body as PersonalPlantLifecycleInput));
    const view = await render(<Harness />);
    await choose(view, label);
    const button = view.getByRole("button", { name: "Save " + label });
    expect(button).toBeDisabled();
    await fireEvent.press(button);
    expect(request).not.toHaveBeenCalled();
    await fireEvent.press(view.getByRole("checkbox", { name: /I confirm/ }));
    expect(view.getByText("Status: Active")).toBeTruthy();
    expect(request).not.toHaveBeenCalled();
    await fireEvent.press(view.getByRole("button", { name: "Save " + label }));
    await view.findByText("Status: " + status);
    expect(view.queryByRole("button", { name: "Manage lifecycle for Synthetic tomato" })).toBeNull();
    expect(request.mock.calls[0][1]?.body).toEqual(expect.objectContaining({ growId: "grow-1", kind, confirmTerminal: true }));
    expect(view.getByText(new RegExp("Last saved activity: " + label))).toBeTruthy();
  });

  it("retains the exact request across an unconfirmed save and retries without changing the key", async () => {
    request.mockRejectedValueOnce(new Error("connection interrupted"));
    request.mockImplementationOnce(async (_path, options) => response(options?.body as PersonalPlantLifecycleInput));
    const view = await render(<Harness />);
    await choose(view, "Manicure / partial harvest");
    await fireEvent.press(view.getByRole("button", { name: "Save Manicure / partial harvest" }));
    await view.findByText(/Save not confirmed/);
    expect(view.getByText("Status: Active")).toBeTruthy();
    await fireEvent.press(view.getByRole("button", { name: "Retry same plant activity" }));
    await view.findByText("Manicure / partial harvest saved to this plant.");
    expect(request).toHaveBeenCalledTimes(2);
    expect(request.mock.calls[0]).toEqual(request.mock.calls[1]);
  });

  it("reconciles a conflict through the verified plant list and does not resubmit", async () => {
    let submitted!: PersonalPlantLifecycleInput;
    request.mockImplementationOnce(async (_path, options) => {
      submitted = options?.body as PersonalPlantLifecycleInput;
      throw new ApiError("CONFLICT", 409);
    });
    request.mockImplementationOnce(async () => ({ plants: [response(submitted).plant] }));
    const view = await render(<Harness />);
    await choose(view, "Plant destruction");
    await fireEvent.press(view.getByRole("checkbox", { name: /I confirm/ }));
    await fireEvent.press(view.getByRole("button", { name: "Save Plant destruction" }));
    await view.findByText(/activity could not be saved/);
    expect(view.queryByRole("button", { name: "Retry same plant activity" })).toBeNull();
    expect(view.getByText("Status: Active")).toBeTruthy();
    await fireEvent.press(view.getByRole("button", { name: "Check saved plant activity" }));
    await view.findByText("Status: Destroyed");
    expect(request.mock.calls[1][0]).toBe("/api/personal/plants");
    expect(request.mock.calls[1][1]).toEqual(expect.objectContaining({ method: "GET", cache: "no-store", params: expect.objectContaining({ growId: "grow-1" }) }));
    expect(request).toHaveBeenCalledTimes(2);
  });

  it("does not claim success when a response identifies a different plant", async () => {
    request.mockImplementation(async (_path, options) => response(options?.body as PersonalPlantLifecycleInput, { id: "other-plant" }));
    const view = await render(<Harness />);
    await choose(view, "Whole-plant harvest");
    await fireEvent.press(view.getByRole("checkbox", { name: /I confirm/ }));
    await fireEvent.press(view.getByRole("button", { name: "Save Whole-plant harvest" }));
    await view.findByText(/Save not confirmed/);
    expect(view.getByText("Status: Active")).toBeTruthy();
    expect(view.queryByText("Status: Whole-plant harvested")).toBeNull();
  });

  it("withholds lifecycle actions for a different grow or inactive plant", async () => {
    const view = await render(<Harness growId="other-grow" />);
    expect(view.queryByText(/Plant lifecycle/)).toBeNull();
    await view.unmount();
    const inactive = await render(<Harness plant={{ ...initial, lifecycleStatus: "inactive", isActive: false }} />);
    expect(inactive.getByText("Status: Inactive")).toBeTruthy();
    expect(inactive.queryByRole("button", { name: "Manage lifecycle for Synthetic tomato" })).toBeNull();
    expect(request).not.toHaveBeenCalled();
  });

  it("keeps a pending terminal request active and blocks duplicate submissions", async () => {
    let settle!: (value: ReturnType<typeof response>) => void;
    let sent!: PersonalPlantLifecycleInput;
    request.mockImplementation((_path, options) => {
      sent = options?.body as PersonalPlantLifecycleInput;
      return new Promise(resolve => { settle = resolve; });
    });
    const view = await render(<Harness />);
    await choose(view, "Whole-plant harvest");
    await fireEvent.press(view.getByRole("checkbox", { name: /I confirm/ }));
    await fireEvent.press(view.getByRole("button", { name: "Save Whole-plant harvest" }));
    await waitFor(() => expect(request).toHaveBeenCalledTimes(1));
    expect(view.getByText("Status: Active")).toBeTruthy();
    const retry = view.getByRole("button", { name: "Retry same plant activity" });
    expect(retry).toBeDisabled();
    await fireEvent.press(retry);
    expect(request).toHaveBeenCalledTimes(1);
    await act(async () => settle(response(sent)));
    await view.findByText("Status: Whole-plant harvested");
  });

  it.each(["quota", "silent", "occupied"] as const)(
    "holds a manicure before dispatch when web retry storage is %s",
    async mode => {
      const platform = Object.getOwnPropertyDescriptor(Platform, "OS")!;
      const original = Object.getOwnPropertyDescriptor(window, "sessionStorage");
      const key = 'personal-plant-lifecycle-v1:["synthetic-owner","grow-1","plant-1"]';
      const entries = new Map<string, string>();
      let available = false;
      try {
        Object.defineProperty(Platform, "OS", { configurable: true, value: "web" });
        Object.defineProperty(window, "sessionStorage", {
          configurable: true,
          value: {
            getItem: (name: string) => entries.get(name) ?? null,
            removeItem: (name: string) => entries.delete(name),
            setItem: (name: string, value: string) => {
              if (!available && mode === "quota") throw new Error("Full");
              if (available || mode !== "silent") entries.set(name, value);
            }
          }
        });
        const view = await render(<Harness />);
        await choose(view, "Manicure / partial harvest");
        await fireEvent.changeText(view.getByLabelText("Plant activity notes"), "Keep these notes");
        if (mode === "occupied") entries.set(key, "another pending request");
        const save = () => view.getByRole("button", { name: "Save Manicure / partial harvest" });
        await fireEvent.press(save());
        expect(request).not.toHaveBeenCalled();
        expect(view.getByText(/No activity was sent/)).toBeTruthy();
        expect(view.getByDisplayValue("Keep these notes")).toBeTruthy();
        expect(save()).toBeEnabled();
        if (mode === "occupied") {
          expect(entries.get(key)).toBe("another pending request");
          return;
        }
        available = true;
        let receipt: string | undefined;
        request.mockImplementation(async (_path, options) => {
          receipt = entries.get(key);
          return response(options?.body as PersonalPlantLifecycleInput);
        });
        await fireEvent.press(save());
        await view.findByText("Manicure / partial harvest saved to this plant.");
        expect(request).toHaveBeenCalledTimes(1);
        expect(JSON.parse(receipt || "null")).toEqual({ input: request.mock.calls[0][1]?.body, conflict: false });
        expect(entries.has(key)).toBe(false);
      } finally {
        Object.defineProperty(Platform, "OS", platform);
        if (original) Object.defineProperty(window, "sessionStorage", original);
        else Reflect.deleteProperty(window, "sessionStorage");
      }
    }
  );
});
