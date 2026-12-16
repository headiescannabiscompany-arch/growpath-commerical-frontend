import React from "react";
import { render } from "@testing-library/react-native";

import UnifiedRecipeBuilderRoute, {
  createMixBuilderChooserStyles
} from "@/app/home/personal/(tabs)/tools/recipe-builder";
import { getThemePalette } from "@/theme/appTheme";

let mockParams: Record<string, string> = { growId: "grow-1" };

jest.mock("expo-router", () => {
  const React = require("react");
  const { View } = require("react-native");
  return {
    Link: ({ children, href }: any) =>
      React.createElement(View, { accessibilityLabel: `link-${String(href)}` }, children),
    useLocalSearchParams: () => mockParams
  };
});

jest.mock("@/components/ScreenBoundary", () => {
  const React = require("react");
  const { Text, View } = require("react-native");
  return {
    ScreenBoundary: ({ children, backFallbackHref }: any) =>
      React.createElement(
        View,
        null,
        React.createElement(Text, null, `Shared Back ${backFallbackHref}`),
        children
      )
  };
});

describe("mix builder chooser", () => {
  it("uses the active Night palette in every workspace wrapper", () => {
    const palette = getThemePalette("night", "dark");
    const styles = createMixBuilderChooserStyles(palette);

    expect(styles.body.backgroundColor).toBe(palette.page);
    expect(styles.card.backgroundColor).toBe(palette.card);
    expect(styles.heading.color).toBe(palette.text);
    expect(styles.description.color).toBe(palette.textMuted);
    expect(styles.supportLink.borderColor).toBe(palette.accent);
  });

  beforeEach(() => {
    mockParams = { growId: "grow-1" };
  });

  it("offers only the two canonical science-backed builders and keeps grow context", async () => {
    const screen = await render(<UnifiedRecipeBuilderRoute />);

    expect(screen.getByText("Nutrient Mix Builder")).toBeTruthy();
    expect(screen.getByText("Soil Mix Builder")).toBeTruthy();
    expect(screen.getByRole("header", { name: "What are you building?" })).toHaveProp(
      "aria-level",
      2
    );
    expect(
      screen.getByRole("header", { name: "Reusable products and labels" })
    ).toHaveProp("aria-level", 2);
    ["Nutrient Mix Builder", "Soil Mix Builder"].forEach((name) => {
      expect(screen.getByRole("header", { name })).toHaveProp("aria-level", 3);
    });
    expect(screen.getByText(/only two primary mix builders/)).toBeTruthy();
    expect(
      screen.getByLabelText("link-/home/personal/tools/npk?growId=grow-1")
    ).toBeTruthy();
    expect(
      screen.getByLabelText("link-/home/personal/tools/soil-builder?growId=grow-1")
    ).toBeTruthy();
    expect(
      screen.getByLabelText("link-/home/personal/tools/ingredient-library?growId=grow-1")
    ).toBeTruthy();
    expect(screen.getByText(/not a third mix builder/)).toBeTruthy();
    expect(screen.queryByText("Nutrient Chemistry")).toBeNull();
    expect(screen.queryByText("Dry Amendment / Topdress")).toBeNull();
    expect(screen.queryByText("Ingredient Catalog")).toBeNull();
  });

  it("preserves facility and commercial record context for either builder", async () => {
    mockParams = {
      growId: "grow-1",
      facilityId: "facility-1",
      batchId: "batch-1",
      source: "batch"
    };

    const screen = await render(
      <UnifiedRecipeBuilderRoute
        basePath="/home/facility/tools"
        backFallbackHref="/home/facility/ai-tools"
      />
    );
    const query = "growId=grow-1&facilityId=facility-1&batchId=batch-1&source=batch";

    expect(screen.getByLabelText(`link-/home/facility/tools/npk?${query}`)).toBeTruthy();
    expect(
      screen.getByLabelText(`link-/home/facility/tools/soil-builder?${query}`)
    ).toBeTruthy();
    expect(screen.getByText("Shared Back /home/facility/ai-tools")).toBeTruthy();
  });
});
