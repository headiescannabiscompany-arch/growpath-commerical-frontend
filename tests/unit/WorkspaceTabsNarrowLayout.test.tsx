import React from "react";
import { render } from "@testing-library/react-native";

import CommercialTabsLayout from "@/app/home/commercial/_layout";
import FacilityTabsLayout from "@/app/home/facility/(tabs)/_layout";

const mockTabs = jest.fn();
const mockUseWindowDimensions = jest.fn();
let mockMode: "commercial" | "facility" = "commercial";

jest.mock("react-native", () => {
  const actual = jest.requireActual("react-native");
  return new Proxy(actual, {
    get(target, property, receiver) {
      if (property === "useWindowDimensions") {
        return () => mockUseWindowDimensions();
      }
      return Reflect.get(target, property, receiver);
    }
  });
});

jest.mock("expo-router", () => {
  const React = require("react");
  const { Text, View } = require("react-native");

  const Screen = () => null;
  const Tabs = (props: any) => {
    mockTabs(props);
    const visibleScreens = React.Children.toArray(props.children).filter(
      (child: any) =>
        child.props.options?.tabBarButton?.() !== null &&
        child.props.options?.tabBarItemStyle?.display !== "none"
    );

    return React.createElement(
      View,
      { testID: "rendered-tab-bar" },
      visibleScreens.map((child: any) => {
        const options = child.props.options || {};
        const label = options.tabBarLabel || options.title || child.props.name;
        return React.createElement(
          Text,
          {
            key: child.props.name,
            accessibilityRole: "tab",
            accessibilityLabel: String(label),
            testID: `rendered-tab-${child.props.name}`
          },
          String(label)
        );
      })
    );
  };
  Tabs.Screen = Screen;

  return {
    Tabs,
    Redirect: ({ href }: { href: string }) =>
      React.createElement(Text, { testID: "redirect" }, href),
    usePathname: () =>
      mockMode === "commercial" ? "/home/commercial" : "/home/facility/dashboard"
  };
});

jest.mock("@/entitlements", () => ({
  useEntitlements: () => ({
    ready: true,
    mode: mockMode,
    facilityId: mockMode === "facility" ? "facility-1" : null
  })
}));

jest.mock("@/state/useFacility", () => ({
  useFacility: () => ({ selectedId: "facility-1" })
}));

jest.mock("@/theme/appTheme", () => ({
  useAppTheme: () => ({
    palette: {
      page: "#F1F7F2",
      accent: "#166534",
      surface: "#FFFFFF",
      text: "#122012",
      tabBar: "#FFFFFF",
      tabBarBorder: "#D7DDD2",
      tabActive: "#166534",
      tabInactive: "#5F6F5F"
    }
  })
}));

function renderedTabNames(screen: Awaited<ReturnType<typeof render>>) {
  return screen.getAllByRole("tab").map((tab) => tab.props.testID);
}

function offBarRouteNames(screens: React.ReactElement<any>[], screenOptions: any) {
  expect(screenOptions.hidden).not.toBe(true);
  expect(screenOptions.href).not.toBeNull();
  expect(screenOptions.tabBarButton).toBeUndefined();
  expect(screenOptions.tabBarItemStyle?.display).not.toBe("none");
  const names: string[] = [];
  for (const { props } of screens) {
    const { options } = props;
    expect(props.redirect).toBeFalsy();
    expect(props.hidden).not.toBe(true);
    expect(options.hidden).not.toBe(true);
    expect(options.href).not.toBeNull();
    if (options.tabBarButton === undefined) {
      expect(options.tabBarItemStyle?.display).not.toBe("none");
    } else {
      expect(options.tabBarButton()).toBeNull();
      expect(options.tabBarItemStyle?.display).toBe("none");
      names.push(props.name);
    }
  }
  return names;
}

describe("workspace bottom tabs at narrow widths", () => {
  beforeEach(() => {
    mockTabs.mockReset();
    mockUseWindowDimensions.mockReset();
  });

  it("renders exactly the six intended Commercial tabs at 375px", async () => {
    mockMode = "commercial";
    mockUseWindowDimensions.mockReturnValue({
      width: 375,
      height: 812,
      scale: 3,
      fontScale: 1
    });

    const screen = await render(<CommercialTabsLayout />);

    expect(renderedTabNames(screen)).toEqual([
      "rendered-tab-index",
      "rendered-tab-storefront/index",
      "rendered-tab-feed",
      "rendered-tab-community",
      "rendered-tab-more",
      "rendered-tab-profile"
    ]);
    expect(screen.getAllByRole("tab")).toHaveLength(6);
    expect(screen.getAllByRole("tab").map((tab) => tab.props.children)).toEqual([
      "Dashboard",
      "Storefront",
      "Feed",
      "Forum",
      "More",
      "Profile"
    ]);
    expect(screen.queryByTestId("rendered-tab-grows/index")).toBeNull();
    expect(screen.queryByTestId("rendered-tab-tools/index")).toBeNull();
    expect(screen.queryByTestId("rendered-tab-products/index")).toBeNull();
    expect(screen.queryByTestId("rendered-tab-tools/report")).toBeNull();
    expect(screen.queryByTestId("rendered-tab-regulated-commerce")).toBeNull();
    expect(screen.queryByTestId("redirect")).toBeNull();

    const { children, screenOptions } = mockTabs.mock.calls[0][0];
    const allScreens = React.Children.toArray(children) as React.ReactElement<any>[];
    const offBar = offBarRouteNames(allScreens, screenOptions);
    expect(offBar).toHaveLength(67);
    expect(offBar).toEqual([
      "grows/index",
      "tools/index",
      "discover",
      "courses",
      "courses/[courseId]",
      "products/index",
      "lives",
      "regulated-commerce",
      "orders",
      "inventory",
      "analytics",
      "business-desk/index",
      "business-desk/price-margin",
      "business-desk/quotes",
      "business-desk/leads",
      "business-desk/jobs",
      "business-desk/expenses",
      "business-desk/vendors",
      "business-desk/cash-flow",
      "business-desk/ask-ai",
      "business-desk/source",
      "horticulture",
      "storefront/edit",
      "storefront/preview",
      "storefront/offers",
      "tools/library",
      "batch-planner",
      "product-lines",
      "trials",
      "tasks",
      "tasks/[id]",
      "marketing",
      "social-tools",
      "links",
      "inventory-create",
      "inventory/new",
      "inventory-item/[id]",
      "inventory/[id]",
      "grows/new",
      "grows/[growId]",
      "logs/new",
      "evidence-runs/index",
      "evidence-runs/new",
      "evidence-runs/[id]",
      "products/new",
      "products/import",
      "products/[productId]",
      "batch-planner/[batchId]",
      "product-lines/[lineId]",
      "trials/[trialId]",
      "tools/ask-ai",
      "tools/diagnose",
      "tools/environment",
      "tools/recipe-builder",
      "tools/npk",
      "tools/soil-builder",
      "tools/dry-amendment-mix",
      "tools/ingredient-library",
      "tools/harvest-readiness",
      "tools/soil-nutrient-batch",
      "tools/report",
      "tools/integrations",
      "tools/auto-grow-calendar",
      "tools/history-import",
      "tools/ipm-scout",
      "tools/saved-runs",
      "tools/species-crop-id"
    ]);
    expect(
      allScreens.filter((child) => child.props.name === "courses/[courseId]")
    ).toHaveLength(1);
    expect(screenOptions.tabBarActiveTintColor).toBe("#166534");
    expect(screenOptions.tabBarInactiveTintColor).toBe("#5F6F5F");
    expect(screenOptions.tabBarLabelStyle.fontSize).toBe(9);
    expect(screenOptions.tabBarStyle).toEqual(
      expect.objectContaining({ height: 72, paddingBottom: 22, paddingTop: 4 })
    );
  });

  it.each([375, 1280])(
    "hides the duplicate collection detail header at %ipx",
    async (width) => {
      mockMode = "commercial";
      mockUseWindowDimensions.mockReturnValue({
        width,
        height: 812,
        scale: 1,
        fontScale: 1
      });

      await render(<CommercialTabsLayout />);

      const allScreens = React.Children.toArray(
        mockTabs.mock.calls[0][0].children
      ) as React.ReactElement<any>[];
      const detailScreens = allScreens.filter(
        (child) => child.props.name === "product-lines/[lineId]"
      );
      expect(detailScreens).toHaveLength(1);
      const { screenOptions } = mockTabs.mock.calls[0][0];
      expect(offBarRouteNames(detailScreens, screenOptions)).toEqual([
        "product-lines/[lineId]"
      ]);
      expect(detailScreens[0].props.options).toEqual({
        title: "Product Line",
        tabBarButton: expect.any(Function),
        tabBarItemStyle: expect.objectContaining({ display: "none" }),
        headerShown: false
      });
    }
  );

  it("renders exactly the six intended Facility tabs at 390px", async () => {
    mockMode = "facility";
    mockUseWindowDimensions.mockReturnValue({
      width: 390,
      height: 844,
      scale: 3,
      fontScale: 1
    });

    const screen = await render(<FacilityTabsLayout />);

    expect(renderedTabNames(screen)).toEqual([
      "rendered-tab-dashboard",
      "rendered-tab-grows",
      "rendered-tab-tasks",
      "rendered-tab-compliance",
      "rendered-tab-more",
      "rendered-tab-profile"
    ]);
    expect(screen.getAllByRole("tab")).toHaveLength(6);
    expect(screen.getAllByRole("tab").map((tab) => tab.props.children)).toEqual([
      "Dashboard",
      "Grows",
      "Tasks",
      "Compliance",
      "More",
      "Profile"
    ]);
    expect(screen.queryByTestId("rendered-tab-rooms")).toBeNull();
    expect(screen.queryByTestId("rendered-tab-logs")).toBeNull();
    expect(screen.queryByTestId("rendered-tab-ai-tools")).toBeNull();
    expect(screen.queryByTestId("rendered-tab-tools/harvest-readiness")).toBeNull();
    expect(screen.queryByTestId("rendered-tab-tools/ph-ec")).toBeNull();
    expect(screen.queryByTestId("rendered-tab-tools/auto-grow-calendar")).toBeNull();
    expect(screen.queryByTestId("redirect")).toBeNull();

    const { children, screenOptions } = mockTabs.mock.calls[0][0];
    const allScreens = React.Children.toArray(children) as React.ReactElement<any>[];
    expect(
      allScreens.find((child) => child.props.name === "sop-runs")?.props.options
        ?.headerShown
    ).toBe(false);
    expect(
      allScreens.find((child) => child.props.name === "audit-logs")?.props.options
        ?.headerShown
    ).toBe(false);
    const offBar = offBarRouteNames(allScreens, screenOptions);
    expect(offBar).toHaveLength(32);
    expect(offBar).toEqual([
      "rooms",
      "plants",
      "sop-runs",
      "logs",
      "audit-logs",
      "inventory",
      "transfers",
      "team",
      "reports",
      "courses",
      "analytics",
      "integrations",
      "ai-tools",
      "ai-ask",
      "ai-diagnosis-photo",
      "ai-template",
      "ai-validation",
      "tools/environment",
      "tools/ph-ec",
      "tools/pulse",
      "tools/history-import",
      "tools/recipe-builder",
      "tools/dry-amendment-mix",
      "tools/ingredient-library",
      "tools/npk",
      "tools/soil-builder",
      "tools/feeding-schedule",
      "tools/harvest-readiness",
      "tools/species-crop-id",
      "tools/auto-grow-calendar",
      "tools/ipm-scout",
      "tools/saved-runs"
    ]);
    expect(screenOptions.tabBarActiveTintColor).toBe("#166534");
    expect(screenOptions.tabBarInactiveTintColor).toBe("#5F6F5F");
    expect(screenOptions.tabBarLabelStyle.fontSize).toBe(9);
    expect(screenOptions.tabBarStyle).toEqual(
      expect.objectContaining({ height: 72, paddingBottom: 22, paddingTop: 4 })
    );
  });
});
