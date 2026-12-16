import React from "react";
import { Tabs, Redirect, usePathname } from "expo-router";
import { ActivityIndicator, useWindowDimensions, View } from "react-native";

import { useEntitlements } from "@/entitlements";
import { useAppTheme } from "@/theme/appTheme";

// Expo Router 58 redirects hidden screens. Hide only the button and its layout slot
// so links and deep links still reach these screens after the workspace access check.
const detailTabOptions = {
  tabBarButton: () => null,
  tabBarItemStyle: { display: "none" }
} as const;

export default function CommercialTabsLayout() {
  const ent = useEntitlements();
  const pathname = usePathname();
  const { width } = useWindowDimensions();
  const { palette } = useAppTheme();
  const compactTabs = width < 760;
  const hideTabBar =
    pathname.includes("/inventory-create") ||
    pathname.includes("/inventory/new") ||
    pathname.includes("/inventory/") ||
    pathname.includes("/inventory-item/") ||
    pathname.includes("/storefront/") ||
    pathname.includes("/products/new") ||
    pathname.includes("/products/") ||
    pathname.includes("/evidence-runs/new") ||
    pathname.includes("/evidence-runs/") ||
    pathname.includes("/grows/new") ||
    pathname.includes("/grows/") ||
    pathname.includes("/courses/") ||
    pathname.includes("/batch-planner/") ||
    pathname.includes("/product-lines/") ||
    pathname.includes("/trials/") ||
    pathname.includes("/business-desk") ||
    pathname.includes("/tools/");

  if (!ent?.ready) {
    return (
      <View
        style={{
          flex: 1,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: palette.page
        }}
      >
        <ActivityIndicator color={palette.accent} />
      </View>
    );
  }

  if (ent.mode !== "commercial") {
    return <Redirect href="/home" />;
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
          fontSize: compactTabs ? 9 : 12,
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
        name="index"
        options={{
          title: "Dashboard",
          tabBarLabel: "Dashboard",
          headerShown: false
        }}
      />
      <Tabs.Screen
        name="storefront/index"
        options={{
          title: "Storefront",
          tabBarLabel: "Storefront",
          headerShown: false
        }}
      />
      <Tabs.Screen
        name="grows/index"
        options={{
          title: "Grows",
          tabBarLabel: "Grows",
          headerShown: false,
          ...detailTabOptions
        }}
      />
      <Tabs.Screen
        name="tools/index"
        options={{ title: "AI Tools", tabBarLabel: "AI Tools", ...detailTabOptions }}
      />
      <Tabs.Screen
        name="discover"
        options={{
          title: "Discover",
          tabBarLabel: "Discover",
          headerShown: false,
          ...detailTabOptions
        }}
      />
      <Tabs.Screen
        name="courses"
        options={{ title: "Courses", tabBarLabel: "Courses", ...detailTabOptions }}
      />
      <Tabs.Screen
        name="courses/[courseId]"
        options={{ title: "Course", headerShown: false, ...detailTabOptions }}
      />
      <Tabs.Screen
        name="products/index"
        options={{ title: "Products", ...detailTabOptions }}
      />
      <Tabs.Screen
        name="feed"
        options={{
          title: "Feed / Campaigns",
          tabBarLabel: compactTabs ? "Feed" : "Feed / Campaigns",
          headerShown: false
        }}
      />
      <Tabs.Screen
        name="community"
        options={{
          title: "Forum / Q&A",
          tabBarLabel: "Forum",
          headerShown: false
        }}
      />
      <Tabs.Screen name="lives" options={{ title: "Lives", ...detailTabOptions }} />
      <Tabs.Screen
        name="regulated-commerce"
        options={{
          title: "Regulated Commerce Permissions",
          ...detailTabOptions,
          headerShown: false
        }}
      />
      <Tabs.Screen
        name="orders"
        options={{
          title: "Orders",
          ...detailTabOptions,
          headerShown: false
        }}
      />
      <Tabs.Screen
        name="inventory"
        options={{
          title: "Inventory Support",
          ...detailTabOptions,
          headerShown: false
        }}
      />
      {/* prettier-ignore */}
      <Tabs.Screen
        name="analytics"
        options={{
          title: "Analytics",
          ...detailTabOptions,
          headerShown: false
        }}
      />
      <Tabs.Screen
        name="business-desk/index"
        options={{ title: "Business Desk", ...detailTabOptions, headerShown: false }}
      />
      <Tabs.Screen
        name="business-desk/price-margin"
        options={{ title: "Price & Margin", ...detailTabOptions, headerShown: false }}
      />
      <Tabs.Screen
        name="business-desk/quotes"
        options={{ title: "Quote / Estimate", ...detailTabOptions, headerShown: false }}
      />
      <Tabs.Screen
        name="business-desk/leads"
        options={{ title: "Lead Follow-up", ...detailTabOptions, headerShown: false }}
      />
      <Tabs.Screen
        name="business-desk/jobs"
        options={{ title: "Job Notes", ...detailTabOptions, headerShown: false }}
      />
      <Tabs.Screen
        name="business-desk/expenses"
        options={{
          title: "Expense / Receipt Helper",
          ...detailTabOptions,
          headerShown: false
        }}
      />
      <Tabs.Screen
        name="business-desk/vendors"
        options={{ title: "Vendor Compare", ...detailTabOptions, headerShown: false }}
      />
      <Tabs.Screen
        name="business-desk/cash-flow"
        options={{ title: "Cash-Flow Snapshot", ...detailTabOptions, headerShown: false }}
      />
      <Tabs.Screen
        name="business-desk/ask-ai"
        options={{ title: "Business Ask AI", ...detailTabOptions, headerShown: false }}
      />
      <Tabs.Screen
        name="business-desk/source"
        options={{
          title: "Business Ask AI Source",
          ...detailTabOptions,
          headerShown: false
        }}
      />
      <Tabs.Screen
        name="horticulture"
        options={{ title: "Horticulture", ...detailTabOptions, headerShown: false }}
      />
      <Tabs.Screen
        name="more"
        options={{
          title: "More",
          tabBarLabel: "More",
          headerShown: false
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{ title: "Profile", tabBarLabel: "Profile", headerShown: false }}
      />
      <Tabs.Screen
        name="storefront/edit"
        options={{
          title: "Edit Storefront",
          ...detailTabOptions,
          headerShown: false
        }}
      />
      <Tabs.Screen
        name="storefront/preview"
        options={{
          title: "Preview Storefront",
          ...detailTabOptions,
          headerShown: false
        }}
      />
      <Tabs.Screen
        name="storefront/offers"
        options={{
          title: "My Storefront Offers",
          ...detailTabOptions,
          headerShown: false
        }}
      />
      <Tabs.Screen
        name="tools/library"
        options={{ title: "Tool Library", ...detailTabOptions }}
      />
      <Tabs.Screen
        name="batch-planner"
        options={{
          title: "Product Batches",
          ...detailTabOptions,
          headerShown: false
        }}
      />
      <Tabs.Screen
        name="product-lines"
        options={{
          title: "Product Lines",
          ...detailTabOptions,
          headerShown: false
        }}
      />
      <Tabs.Screen
        name="trials"
        options={{
          title: "Product Trials",
          ...detailTabOptions,
          headerShown: false
        }}
      />
      <Tabs.Screen name="tasks" options={{ title: "Tasks", ...detailTabOptions }} />
      <Tabs.Screen
        name="tasks/[id]"
        options={{ title: "Task Detail", ...detailTabOptions }}
      />
      <Tabs.Screen
        name="marketing"
        options={{ title: "Marketing", ...detailTabOptions }}
      />
      <Tabs.Screen
        name="social-tools"
        options={{ title: "External Channels", ...detailTabOptions, headerShown: false }}
      />
      <Tabs.Screen
        name="links"
        options={{ title: "Public Links", ...detailTabOptions, headerShown: false }}
      />
      <Tabs.Screen
        name="inventory-create"
        options={{
          title: "Add Inventory Support Record",
          ...detailTabOptions
        }}
      />
      <Tabs.Screen
        name="inventory/new"
        options={{
          title: "Add Inventory Support Record",
          ...detailTabOptions
        }}
      />
      <Tabs.Screen name="inventory-item/[id]" options={detailTabOptions} />
      <Tabs.Screen name="inventory/[id]" options={detailTabOptions} />
      <Tabs.Screen
        name="grows/new"
        options={{
          ...detailTabOptions,
          title: "Create Grow",
          headerShown: false
        }}
      />
      <Tabs.Screen
        name="grows/[growId]"
        options={{
          ...detailTabOptions,
          title: "Grow Workspace",
          headerShown: false
        }}
      />
      <Tabs.Screen
        name="logs/new"
        options={{ ...detailTabOptions, title: "New Journal Entry", headerShown: false }}
      />
      <Tabs.Screen
        name="evidence-runs/index"
        options={{
          ...detailTabOptions,
          title: "Product Trial Evidence Runs",
          headerShown: false
        }}
      />
      <Tabs.Screen
        name="evidence-runs/new"
        options={{
          ...detailTabOptions,
          title: "Create Product Trial Evidence Run",
          headerShown: false
        }}
      />
      <Tabs.Screen
        name="evidence-runs/[id]"
        options={{
          ...detailTabOptions,
          title: "Product Trial Evidence Run Detail",
          headerShown: false
        }}
      />
      <Tabs.Screen
        name="products/new"
        options={{ title: "Create Product", ...detailTabOptions }}
      />
      <Tabs.Screen
        name="products/import"
        options={{
          title: "Import Storefront Items",
          ...detailTabOptions
        }}
      />
      <Tabs.Screen
        name="products/[productId]"
        options={{ title: "Product Detail", ...detailTabOptions }}
      />
      <Tabs.Screen name="batch-planner/[batchId]" options={detailTabOptions} />
      <Tabs.Screen
        name="product-lines/[lineId]"
        options={{ title: "Product Line", ...detailTabOptions, headerShown: false }}
      />
      <Tabs.Screen
        name="trials/[trialId]"
        options={{ ...detailTabOptions, headerShown: false }}
      />
      <Tabs.Screen
        name="tools/ask-ai"
        options={{ title: "Ask AI", ...detailTabOptions }}
      />
      <Tabs.Screen
        name="tools/diagnose"
        options={{ title: "Diagnose", headerShown: false, ...detailTabOptions }}
      />
      <Tabs.Screen
        name="tools/environment"
        options={{ title: "Environment Review", headerShown: false, ...detailTabOptions }}
      />
      <Tabs.Screen
        name="tools/recipe-builder"
        options={{
          title: "Soil & Nutrient Mix Builders",
          ...detailTabOptions
        }}
      />
      <Tabs.Screen
        name="tools/npk"
        options={{
          title: "Nutrient Mix Builder",
          headerShown: false,
          ...detailTabOptions
        }}
      />
      <Tabs.Screen
        name="tools/soil-builder"
        options={{
          title: "Soil Mix Builder",
          headerShown: false,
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
          headerShown: false,
          ...detailTabOptions
        }}
      />
      <Tabs.Screen
        name="tools/harvest-readiness"
        options={{ title: "Harvest Readiness", ...detailTabOptions }}
      />
      <Tabs.Screen
        name="tools/soil-nutrient-batch"
        options={{
          title: "Soil & Nutrient Batch Planner",
          ...detailTabOptions
        }}
      />
      <Tabs.Screen
        name="tools/report"
        options={{ title: "Export Report", ...detailTabOptions }}
      />
      <Tabs.Screen
        name="tools/integrations"
        options={{ title: "Data Integrations", ...detailTabOptions, headerShown: false }}
      />
      <Tabs.Screen
        name="tools/auto-grow-calendar"
        options={{ title: "Auto Grow Calendar", ...detailTabOptions, headerShown: true }}
      />
      <Tabs.Screen
        name="tools/history-import"
        options={{ title: "Import Grow History", ...detailTabOptions }}
      />
      <Tabs.Screen
        name="tools/ipm-scout"
        options={{ title: "IPM Scout", ...detailTabOptions, headerShown: true }}
      />
      <Tabs.Screen
        name="tools/saved-runs"
        options={{ title: "Saved AI Runs", ...detailTabOptions, headerShown: false }}
      />
      <Tabs.Screen
        name="tools/species-crop-id"
        options={{
          title: "Plant & Crop Identification",
          ...detailTabOptions,
          headerShown: true
        }}
      />
    </Tabs>
  );
}
