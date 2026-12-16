import React from "react";
import { render } from "@testing-library/react-native";

import PersonalTabsLayout from "@/app/home/personal/(tabs)/_layout";
import { getThemePalette } from "@/theme/appTheme";

const mockTabs = jest.fn();

jest.mock("expo-router", () => {
  const React = require("react");
  const Tabs = (props: any) => {
    mockTabs(props);
    return React.createElement(React.Fragment, null, props.children);
  };
  Tabs.Screen = () => null;
  return {
    Tabs,
    Redirect: () => null,
    usePathname: () => "/home/personal"
  };
});

jest.mock("@/entitlements", () => ({
  useEntitlements: () => ({ ready: true, mode: "personal" })
}));

describe("PersonalTabsLayout", () => {
  it("uses readable active and inactive tab labels and hides field study routes", async () => {
    await render(<PersonalTabsLayout />);
    const palette = getThemePalette("auto", "light");

    expect(mockTabs).toHaveBeenCalledWith(
      expect.objectContaining({
        screenOptions: expect.objectContaining({
          tabBarActiveTintColor: palette.tabActive,
          tabBarInactiveTintColor: palette.tabInactive,
          tabBarIconStyle: { display: "none" },
          tabBarLabelPosition: "beside-icon",
          tabBarStyle: expect.objectContaining({
            backgroundColor: palette.tabBar,
            borderTopColor: palette.tabBarBorder
          }),
          tabBarLabelStyle: expect.objectContaining({
            fontWeight: "700",
            textAlign: "center"
          })
        })
      })
    );

    const props = mockTabs.mock.calls[0][0];
    expect(props.screenOptions.tabBarLabelStyle.fontSize).toBeGreaterThanOrEqual(10);
    const screens = React.Children.toArray(props.children) as React.ReactElement<any>[];
    const names = screens.map((child) => child.props.name);

    expect(names).toEqual(
      expect.arrayContaining(["field-studies/index", "field-studies/[studyId]"])
    );

    expect(props.screenOptions.hidden).not.toBe(true);
    expect(props.screenOptions.href).not.toBeNull();
    expect(props.screenOptions.tabBarButton).toBeUndefined();
    expect(props.screenOptions.tabBarItemStyle?.display).not.toBe("none");
    const visibleNames = screens
      .filter(({ props }) => props.options.tabBarButton === undefined)
      .map(({ props }) => props.name);
    expect(visibleNames).toEqual([
      "index",
      "grows",
      "community",
      "discover",
      "more",
      "profile"
    ]);
    const discoverScreen = screens.find((child) => child.props.name === "discover");
    expect(discoverScreen?.props.options.tabBarLabel).toBe("Discover");
    expect(discoverScreen?.props.options.title).toBe("Discover");
    const offBar: string[] = [];
    for (const { props: route } of screens) {
      const { options } = route;
      expect(route.redirect).toBeFalsy();
      expect(route.hidden).not.toBe(true);
      expect(options.hidden).not.toBe(true);
      expect(options.href).not.toBeNull();
      if (options.tabBarButton === undefined) {
        expect(options.tabBarItemStyle?.display).not.toBe("none");
      } else {
        expect(options.tabBarButton()).toBeNull();
        expect(options.tabBarItemStyle?.display).toBe("none");
        offBar.push(route.name);
      }
    }
    expect(offBar).toHaveLength(9);
    expect(offBar).toEqual([
      "tools",
      "courses",
      "field-studies/index",
      "field-studies/[studyId]",
      "ai",
      "forum",
      "diagnose",
      "logs",
      "tasks"
    ]);

    const fieldStudiesScreen = screens.find(
      (child) => child.props.name === "field-studies/index"
    );
    const fieldStudyDetailScreen = screens.find(
      (child) => child.props.name === "field-studies/[studyId]"
    );

    expect(fieldStudiesScreen?.props.options).toEqual({
      tabBarButton: expect.any(Function),
      tabBarItemStyle: expect.objectContaining({ display: "none" }),
      title: "Field Studies"
    });
    expect(fieldStudyDetailScreen?.props.options).toEqual({
      tabBarButton: expect.any(Function),
      tabBarItemStyle: expect.objectContaining({ display: "none" }),
      title: "Field Study"
    });
  });
});
