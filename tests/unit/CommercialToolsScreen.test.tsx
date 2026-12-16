import React from "react";
import { fireEvent, render } from "@testing-library/react-native";

import CommercialToolsScreen from "@/screens/commercial/CommercialToolsScreen";

// SDK 58 ScreenContainer consumes the Expo Router navigation facade.
jest.mock("expo-router/react-navigation", () =>
  jest.requireMock("@react-navigation/native")
);

describe("CommercialToolsScreen", () => {
  it("routes marketing work to Marketing Planner instead of fake advertising", async () => {
    const navigate = jest.fn();
    const screen = await render(<CommercialToolsScreen navigation={{ navigate }} />);

    expect(screen.getByText("Marketing Planner")).toBeTruthy();
    expect(screen.getByText("Storefront")).toBeTruthy();
    expect(screen.getByText("Feed / Campaigns")).toBeTruthy();
    expect(screen.queryByText("Advertising")).toBeNull();
    expect(screen.queryByText("Marketplace")).toBeNull();
    expect(screen.queryByText("Marketplace Integrations")).toBeNull();

    await fireEvent.press(screen.getByText("Storefront"));
    await fireEvent.press(screen.getByText("Marketing Planner"));
    await fireEvent.press(screen.getByText("Feed / Campaigns"));

    expect(navigate).toHaveBeenCalledWith("Storefront");
    expect(navigate).toHaveBeenCalledWith("MarketingPlanner");
    expect(navigate).toHaveBeenCalledWith("Feed");
    expect(navigate).not.toHaveBeenCalledWith("Marketplace");
    expect(navigate).not.toHaveBeenCalledWith("MarketplaceIntegration");
  });
});
