import React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import { Text } from "react-native";

import {
  ToolPlantContextPicker,
  useToolPlantContext
} from "@/features/personal/tools/ToolPlantContextPicker";

const mockListPersonalPlants = jest.fn();

jest.mock("@/api/plants", () => ({
  listPersonalPlants: (...args: any[]) => mockListPersonalPlants(...args)
}));

function ContextProbe({ enabled }: { enabled: boolean }) {
  const context = useToolPlantContext(
    "personal-grow-secret",
    "personal-plant-secret",
    enabled
  );
  return (
    <Text>{`${context.plants.length}|${context.plantId || "none"}|${
      context.toolRunContext.plantId || "none"
    }`}</Text>
  );
}

function PickerProbe() {
  const context = useToolPlantContext("grow-1", "unavailable-plant");
  return (
    <ToolPlantContextPicker
      {...context}
      showWhenEmpty
      onSelect={context.setPlantId}
      onRetry={context.retry}
    />
  );
}

describe("useToolPlantContext workspace isolation", () => {
  beforeEach(() => {
    jest.resetAllMocks();
    mockListPersonalPlants.mockResolvedValue([
      { id: "personal-plant-secret", name: "Private plant" }
    ]);
  });

  it("does not load or expose Personal plants when the caller disables Personal context", async () => {
    const screen = await render(<ContextProbe enabled={false} />);

    await waitFor(() => expect(screen.getByText("0|none|none")).toBeTruthy());
    expect(mockListPersonalPlants).not.toHaveBeenCalled();
  });

  it("still loads Personal plant context for an explicitly Personal workflow", async () => {
    const screen = await render(<ContextProbe enabled />);

    await waitFor(() =>
      expect(mockListPersonalPlants).toHaveBeenCalledWith({
        growId: "personal-grow-secret",
        throwOnError: true
      })
    );
    expect(
      await screen.findByText("1|personal-plant-secret|personal-plant-secret")
    ).toBeTruthy();
  });

  it("offers Whole grow and retries a failed plant read without inventing a plant", async () => {
    mockListPersonalPlants.mockRejectedValueOnce(new Error("offline"));
    const screen = await render(<PickerProbe />);
    await screen.findByLabelText("Retry plant list");
    await fireEvent.press(screen.getByLabelText("Run tool for whole grow"));
    expect(
      screen.getByLabelText("Run tool for whole grow").props.accessibilityState.selected
    ).toBe(true);
    await fireEvent.press(screen.getByLabelText("Retry plant list"));
    await fireEvent.press(await screen.findByLabelText("Run tool for Private plant"));
    expect(
      screen.getByLabelText("Run tool for Private plant").props.accessibilityState
        .selected
    ).toBe(true);
  });
});
