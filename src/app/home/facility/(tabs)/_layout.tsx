import React from "react";
import { Tabs, Redirect, usePathname } from "expo-router";
import { ActivityIndicator, useWindowDimensions, View } from "react-native";

import { useEntitlements } from "@/entitlements";
import { useFacility } from "@/state/useFacility";
import { useAppTheme } from "@/theme/appTheme";

// Expo Router 58 redirects hidden screens. Hide only the button and its layout slot
// so links and deep links still reach these screens after the workspace access check.
const detailTabOptions = {
  tabBarButton: () => null,
  tabBarItemStyle: { display: "none" }
} as const;

export const FACILITY_TASKS_TAB_LABEL = "Tasks";
export const FACILITY_COMPLIANCE_TAB_LABEL = "Compliance";
export const FACILITY_GROWS_TAB_LABEL = "Grows";
export const FACILITY_INVENTORY_ROUTE_TITLE = "Facility Inventory";
export const FACILITY_PLANTS_ROUTE_TITLE = "Facility Plants";
export const FACILITY_LOGS_ROUTE_TITLE = "Facility Grow Journal";

export function shouldHideFacilityTabBar(pathname = "") {
  return (
    pathname.includes("/ai-diagnosis-photo") ||
    pathname.includes("/ai-template") ||
    pathname.includes("/inventory/new") ||
    pathname.includes("/inventory/") ||
    pathname.includes("/tools/")
  );
}

export function shouldShowFacilityRouteHeader(routeName = "") {
  return ![
    "more",
    "ai-template",
    "ai-validation",
    "ai-diagnosis-photo",
    "ai-tools",
    "reports",
    "analytics",
    "integrations",
    "team",
    "transfers",
    "rooms",
    "courses",
    "tasks",
    "compliance",
    "grows",
    "inventory",
    "plants",
    "logs",
    "tools/environment",
    "tools/ingredient-library",
    "tools/npk",
    "tools/soil-builder"
  ].includes(routeName);
}

export default function FacilityTabsLayout() {
  const ent = useEntitlements();
  const { selectedId } = useFacility();
  const pathname = usePathname();
  const { width } = useWindowDimensions();
  const { palette } = useAppTheme();
  const compactTabs = width < 700;
  const hideTabBar = shouldHideFacilityTabBar(pathname);

  if (!ent?.ready) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
        <ActivityIndicator color={palette.accent} />
      </View>
    );
  }

  if (ent.mode !== "facility") {
    return <Redirect href="/home/personal" />;
  }

  if (!selectedId && !ent.facilityId) {
    return <Redirect href="/home/facility/select" />;
  }

  return (
    <Tabs
      screenOptions={{
        headerShown: true,
        tabBarHideOnKeyboard: true,
        tabBarIcon: () => null,
        tabBarIconStyle: { display: "none" },
        tabBarLabelPosition: "beside-icon",
        tabBarActiveTintColor: palette.tabActive,
        tabBarInactiveTintColor: palette.tabInactive,
        headerStyle: { backgroundColor: palette.surface },
        headerTintColor: palette.text,
        headerTitleStyle: { color: palette.text },
        tabBarShowLabel: true,
        tabBarLabelStyle: {
          fontSize: compactTabs ? 9 : 10,
          fontWeight: "700",
          textAlign: "center",
          marginStart: 0,
          marginEnd: 0
        },
        tabBarItemStyle: { flex: 1, minWidth: 0 },
        tabBarStyle: hideTabBar
          ? { display: "none" as const }
          : {
              backgroundColor: palette.tabBar,
              borderTopColor: palette.tabBarBorder,
              ...(compactTabs ? { height: 72, paddingBottom: 22, paddingTop: 4 } : {})
            }
      }}
    >
      <Tabs.Screen
        name="dashboard"
        options={{ title: "Dashboard", tabBarLabel: "Dashboard" }}
      />
      <Tabs.Screen
        name="rooms"
        options={{
          title: "Facility Rooms & Workspaces",
          headerShown: shouldShowFacilityRouteHeader("rooms"),
          ...detailTabOptions
        }}
      />
      <Tabs.Screen
        name="grows"
        options={{
          title: "Facility Grows",
          tabBarLabel: FACILITY_GROWS_TAB_LABEL,
          headerShown: shouldShowFacilityRouteHeader("grows")
        }}
      />
      <Tabs.Screen
        name="plants"
        options={{
          title: FACILITY_PLANTS_ROUTE_TITLE,
          headerShown: shouldShowFacilityRouteHeader("plants"),
          ...detailTabOptions
        }}
      />
      <Tabs.Screen
        name="tasks"
        options={{
          title: "Facility Tasks",
          tabBarLabel: FACILITY_TASKS_TAB_LABEL,
          headerShown: shouldShowFacilityRouteHeader("tasks")
        }}
      />
      <Tabs.Screen
        name="sop-runs"
        options={{ title: "SOPs", headerShown: false, ...detailTabOptions }}
      />
      <Tabs.Screen
        name="compliance"
        options={{
          title: "Facility Compliance",
          tabBarLabel: FACILITY_COMPLIANCE_TAB_LABEL,
          headerShown: shouldShowFacilityRouteHeader("compliance")
        }}
      />
      <Tabs.Screen
        name="logs"
        options={{
          title: FACILITY_LOGS_ROUTE_TITLE,
          headerShown: shouldShowFacilityRouteHeader("logs"),
          ...detailTabOptions
        }}
      />
      <Tabs.Screen
        name="audit-logs"
        options={{ title: "Audit", headerShown: false, ...detailTabOptions }}
      />
      <Tabs.Screen
        name="inventory"
        options={{
          title: FACILITY_INVENTORY_ROUTE_TITLE,
          headerShown: shouldShowFacilityRouteHeader("inventory"),
          ...detailTabOptions
        }}
      />
      <Tabs.Screen
        name="transfers"
        options={{
          title: "Licensed Sales & Transfers",
          headerShown: shouldShowFacilityRouteHeader("transfers"),
          ...detailTabOptions
        }}
      />
      <Tabs.Screen
        name="team"
        options={{
          title: "Facility Team",
          headerShown: shouldShowFacilityRouteHeader("team"),
          ...detailTabOptions
        }}
      />
      <Tabs.Screen
        name="reports"
        options={{
          title: "Facility Reports",
          headerShown: shouldShowFacilityRouteHeader("reports"),
          ...detailTabOptions
        }}
      />
      <Tabs.Screen
        name="courses"
        options={{
          title: "Facility Courses",
          headerShown: shouldShowFacilityRouteHeader("courses"),
          ...detailTabOptions
        }}
      />
      <Tabs.Screen
        name="analytics"
        options={{
          title: "Facility Analytics",
          headerShown: shouldShowFacilityRouteHeader("analytics"),
          ...detailTabOptions
        }}
      />
      <Tabs.Screen
        name="integrations"
        options={{
          title: "Connect rooms and sensor data",
          headerShown: shouldShowFacilityRouteHeader("integrations"),
          ...detailTabOptions
        }}
      />
      <Tabs.Screen
        name="ai-tools"
        options={{
          title: "Facility Grow Intelligence",
          headerShown: shouldShowFacilityRouteHeader("ai-tools"),
          ...detailTabOptions
        }}
      />
      <Tabs.Screen
        name="ai-ask"
        options={{ title: "AI", tabBarLabel: "AI", ...detailTabOptions }}
      />
      <Tabs.Screen
        name="more"
        options={{ title: "More", headerShown: shouldShowFacilityRouteHeader("more") }}
      />
      <Tabs.Screen
        name="profile"
        options={{ title: "Profile", tabBarLabel: "Profile" }}
      />
      <Tabs.Screen
        name="ai-diagnosis-photo"
        options={{
          title: "Plant Issue Diagnosis",
          headerShown: shouldShowFacilityRouteHeader("ai-diagnosis-photo"),
          ...detailTabOptions
        }}
      />
      <Tabs.Screen
        name="ai-template"
        options={{
          title: "AI Templates",
          headerShown: shouldShowFacilityRouteHeader("ai-template"),
          ...detailTabOptions
        }}
      />
      <Tabs.Screen
        name="ai-validation"
        options={{
          title: "AI Validation Lab",
          headerShown: shouldShowFacilityRouteHeader("ai-validation"),
          ...detailTabOptions
        }}
      />
      <Tabs.Screen
        name="tools/environment"
        options={{
          title: "Environment Review",
          headerShown: shouldShowFacilityRouteHeader("tools/environment"),
          ...detailTabOptions
        }}
      />
      <Tabs.Screen
        name="tools/ph-ec"
        options={{ title: "pH / EC Range Check", ...detailTabOptions }}
      />
      <Tabs.Screen
        name="tools/pulse"
        options={{ title: "Connect Pulse", ...detailTabOptions }}
      />
      <Tabs.Screen
        name="tools/history-import"
        options={{ title: "Import Grow History", ...detailTabOptions }}
      />
      <Tabs.Screen
        name="tools/recipe-builder"
        options={{
          title: "Soil & Nutrient Mix Builders",
          ...detailTabOptions
        }}
      />
      <Tabs.Screen
        name="tools/dry-amendment-mix"
        options={{ title: "Dry Amendment Mix", ...detailTabOptions }}
      />
      <Tabs.Screen
        name="tools/ingredient-library"
        options={{
          title: "Products & Label Library",
          headerShown: shouldShowFacilityRouteHeader("tools/ingredient-library"),
          ...detailTabOptions
        }}
      />
      <Tabs.Screen
        name="tools/npk"
        options={{
          title: "Nutrient Mix Builder",
          headerShown: shouldShowFacilityRouteHeader("tools/npk"),
          ...detailTabOptions
        }}
      />
      <Tabs.Screen
        name="tools/soil-builder"
        options={{
          title: "Soil Mix Builder",
          headerShown: shouldShowFacilityRouteHeader("tools/soil-builder"),
          ...detailTabOptions
        }}
      />
      <Tabs.Screen
        name="tools/feeding-schedule"
        options={{ title: "Feeding Schedule", ...detailTabOptions }}
      />
      <Tabs.Screen
        name="tools/harvest-readiness"
        options={{ title: "Harvest Readiness", ...detailTabOptions }}
      />
      <Tabs.Screen
        name="tools/species-crop-id"
        options={{ title: "Plant & Crop Identification", ...detailTabOptions }}
      />
      <Tabs.Screen
        name="tools/auto-grow-calendar"
        options={{ title: "Auto Grow Calendar", ...detailTabOptions }}
      />
      <Tabs.Screen
        name="tools/ipm-scout"
        options={{ title: "IPM Scout", ...detailTabOptions }}
      />
      <Tabs.Screen
        name="tools/saved-runs"
        options={{ title: "Saved AI Runs", ...detailTabOptions }}
      />
    </Tabs>
  );
}
