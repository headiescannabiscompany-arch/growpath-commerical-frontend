import React from "react";
import { render, waitFor } from "@testing-library/react-native";

import ToolsHubScreen from "@/app/home/personal/(tabs)/tools";
import * as featureStatus from "@/config/featureStatus";
import { listPersonalGrows } from "@/api/grows";

const mockCan = jest.fn();
let mockPlan = "pro";
let mockSearchParams: Record<string, string> = {};
let mockGrowInterests: Record<string, string[]> = {};
let mockCannabisVisibility: "show" | "hide" | undefined;

jest.mock("@/auth/AuthContext", () => ({
  useAuth: () => ({
    user: {
      id: "tools-user",
      growInterests: mockGrowInterests,
      cannabisVisibility: mockCannabisVisibility
    }
  }),
  useOptionalAuth: () => ({
    user: {
      id: "tools-user",
      growInterests: mockGrowInterests,
      cannabisVisibility: mockCannabisVisibility
    }
  })
}));

jest.mock("@/api/grows", () => ({
  listPersonalGrows: jest.fn().mockResolvedValue([])
}));

jest.mock("expo-router", () => {
  const React = require("react");
  const { Text } = require("react-native");
  return {
    Link: ({ children, href }: any) =>
      React.createElement(Text, { accessibilityLabel: `link-${String(href)}` }, children),
    useLocalSearchParams: () => mockSearchParams,
    useRouter: () => ({
      back: jest.fn(),
      canGoBack: jest.fn(() => false),
      replace: jest.fn()
    })
  };
});

jest.mock("@/components/feed/FeedBanner", () => {
  const React = require("react");
  const { View } = require("react-native");
  return () => React.createElement(View, { accessibilityLabel: "feed-banner" });
});

jest.mock("@/components/TokenBalanceWidget", () => {
  const React = require("react");
  const { Text } = require("react-native");
  return () => React.createElement(Text, null, "AI Credits 10 / 10");
});

jest.mock("@/entitlements", () => ({
  useEntitlements: () => ({
    can: mockCan,
    mode: "personal",
    plan: mockPlan
  })
}));

describe("personal tools hub", () => {
  beforeEach(() => {
    mockCan.mockReturnValue(true);
    mockPlan = "pro";
    mockSearchParams = {};
    mockGrowInterests = {};
    mockCannabisVisibility = undefined;
    jest.mocked(listPersonalGrows).mockResolvedValue([]);
    Object.defineProperty(window, "location", {
      configurable: true,
      value: { hostname: "localhost", search: "" }
    });
  });

  it("does not classify the crop-neutral calendar as a cannabis-only workflow", async () => {
    mockGrowInterests = { crops: ["Herbs"] };
    mockCannabisVisibility = "hide";
    mockSearchParams = { growId: "basil-grow" };
    const calendar = featureStatus.personalToolFeatures.find(
      (tool) => tool.key === "tools.auto_grow_calendar"
    )!;
    const harvest = featureStatus.personalToolFeatures.find(
      (tool) => tool.key === "tools.harvest_readiness_ai"
    )!;
    // Exercise interest filtering independently of the unchanged hub-visibility policy.
    expect(calendar.hubVisible).toBe(false);
    jest
      .spyOn(featureStatus, "getNavigablePersonalTools")
      .mockReturnValue([calendar, harvest]);

    const screen = await render(<ToolsHubScreen />);

    await waitFor(() =>
      expect(
        screen.getByLabelText(
          "link-/home/personal/tools/auto-grow-calendar?growId=basil-grow"
        )
      ).toBeTruthy()
    );
    expect(screen.queryByText("Harvest Readiness Calculator")).toBeNull();
  });

  it("removes cannabis-focused workflows for a fruit-tree grower", async () => {
    mockGrowInterests = {
      crops: ["Fruit Trees & Bushes"],
      environment: ["Outdoor"],
      methods: ["Organic (Amended Soil)"]
    };

    const screen = await render(<ToolsHubScreen />);

    expect(screen.getByText(/Fruit Trees & Bushes/)).toBeTruthy();
    expect(screen.getByText("Soil & Nutrient Mix Builders")).toBeTruthy();
    expect(screen.getByText("IPM Scout / Pest & Organism Tool")).toBeTruthy();
    expect(screen.queryByText("Topdress Planner")).toBeNull();
    expect(screen.queryByText("Pheno Hunting")).toBeNull();
    expect(screen.queryByText("Dry / Cure Guard")).toBeNull();
  });

  it("shows a direct Ask AI entry point from Tools", async () => {
    const screen = await render(<ToolsHubScreen />);

    expect(screen.getAllByLabelText("link-/home/personal/ai").length).toBeGreaterThan(0);
    expect(screen.getByText("Start Here")).toBeTruthy();
    expect(screen.getByText("Soil & Nutrient Mix Builders")).toBeTruthy();
    expect(screen.getByText("PPFD / DLI Analyzer")).toBeTruthy();
    expect(screen.getByText("Environment Review")).toBeTruthy();
    expect(screen.queryByText("Soil Mix Builder")).toBeNull();
    expect(screen.queryByText("Nutrient Mix Builder")).toBeNull();
    expect(screen.getAllByText("No AI credits").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Grow optional").length).toBeGreaterThan(0);
    expect(screen.getAllByText(/^Bring: /).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/^You get: /).length).toBeGreaterThan(0);
    expect(
      screen.getByLabelText("link-/home/personal/tools/recipe-builder")
    ).toBeTruthy();
    expect(screen.queryByLabelText("link-/home/personal/tools/npk")).toBeNull();
    expect(screen.queryByLabelText("link-/home/personal/tools/soil-builder")).toBeNull();
    expect(screen.queryByText("Nutrient Chemistry")).toBeNull();
    expect(screen.queryByText("Nutrient Source Comparison")).toBeNull();
    expect(screen.queryByText("Dry Amendment Mix Builder")).toBeNull();
    expect(screen.queryByText("Topdress Planner")).toBeNull();
    expect(screen.queryByText("VPD Calculator")).toBeNull();
    expect(screen.queryByText("Environment Monitor")).toBeNull();
    expect(screen.queryByText("pH / EC Range Check")).toBeNull();
    expect(screen.queryByText("Data Integrations")).toBeNull();
    expect(screen.queryByText("Grow Reports & Export")).toBeNull();
    expect(screen.queryByText("Soil & Nutrient Batch Planner")).toBeNull();
    expect(screen.queryByText("Reports & Export")).toBeNull();
    expect(screen.queryByText("Bud Rot Risk")).toBeNull();
    expect(screen.queryByText("Harvest Readiness Calculator")).toBeNull();
  });

  it("keeps the harvest calculator in Tools for cannabis growers", async () => {
    mockGrowInterests = { crops: ["Cannabis"] };

    const screen = await render(<ToolsHubScreen />);

    expect(screen.getByText("Harvest Readiness Calculator")).toBeTruthy();
    expect(
      screen.getByLabelText("link-/home/personal/tools/harvest-readiness")
    ).toBeTruthy();
  });

  it("shows cannabis workflows when the canonical account setting enables them", async () => {
    mockCannabisVisibility = "show";

    const screen = await render(<ToolsHubScreen />);

    expect(screen.getByText("Harvest Readiness Calculator")).toBeTruthy();
    expect(
      screen.getByLabelText("link-/home/personal/tools/harvest-readiness")
    ).toBeTruthy();
  });

  it("keeps Ask AI and Plant Diagnose open for free users with token limits", async () => {
    mockPlan = "free";
    mockCan.mockReturnValue(false);

    const screen = await render(<ToolsHubScreen />);

    expect(screen.getByText(/Ask AI, Plant Diagnose, and Plant ID/)).toBeTruthy();
    expect(screen.getByText("AI Credits 10 / 10")).toBeTruthy();
    expect(screen.getAllByText("Ask AI").length).toBeGreaterThan(0);
    expect(screen.getByText("Plant Issue Diagnosis")).toBeTruthy();
    expect(screen.getByText("Species / Crop Identification")).toBeTruthy();
    expect(
      screen.getByLabelText("link-/home/personal/tools/species-crop-id")
    ).toBeTruthy();
    expect(screen.getByText("Soil & Nutrient Mix Builders")).toBeTruthy();
    expect(screen.getAllByText("Open").length).toBeGreaterThanOrEqual(2);
    expect(screen.queryAllByText("Upgrade to unlock").length).toBeGreaterThan(0);
  });

  it("unlocks the paid tools hub with the dev plan query override", async () => {
    mockPlan = "free";
    mockCan.mockReturnValue(false);
    mockSearchParams = { devPlan: "pro" };
    Object.defineProperty(window, "location", {
      configurable: true,
      value: { hostname: "localhost", search: "?paid=1" }
    });

    const screen = await render(<ToolsHubScreen />);

    expect(screen.getByText(/AI-credit balance and usage/)).toBeTruthy();
    expect(screen.getByText("Soil & Nutrient Mix Builders")).toBeTruthy();
    expect(screen.queryAllByText("Upgrade to unlock")).toHaveLength(0);
  });
});
