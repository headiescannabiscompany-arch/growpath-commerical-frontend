import fs from "node:fs";
import path from "node:path";

function read(relativePath: string) {
  return fs.readFileSync(path.join(process.cwd(), relativePath), "utf8");
}

describe("Commercial page header policy", () => {
  it.each(["evidence-runs/[id]", "trials/[trialId]"])(
    "keeps the %s detail page heading without a duplicate navigator header",
    (route) => {
      const layout = read("src/app/home/commercial/_layout.tsx");
      const screen = layout
        .match(/<Tabs\.Screen\s+name="[^"]+"[\s\S]*?\/>/g)
        ?.find((entry) => entry.includes(`name="${route}"`));

      expect(screen).toBeDefined();
      expect(screen).toMatch(/options=\{\{[^}]*headerShown: false/);
      expect(screen).toMatch(/options=\{\{[^}]*\.\.\.detailTabOptions\b/);
    }
  );

  it("uses page headings without duplicate tab headers", () => {
    const layout = read("src/app/home/commercial/_layout.tsx");
    const dashboard = read("src/app/home/commercial/index.tsx");
    const profile = read("src/app/home/commercial/profile.tsx");
    const feed = read("src/app/feed/index.tsx");
    const orders = read("src/screens/commercial/OrdersScreen.tsx");
    const productLines = read("src/app/home/commercial/product-lines.tsx");
    const batchPlanner = read("src/app/home/commercial/batch-planner.tsx");
    const productTrials = read("src/app/home/commercial/trials.tsx");
    const inventorySupport = read("src/app/home/commercial/inventory.tsx");
    const evidenceRuns = read(
      "src/features/commercial/screens/CommercialEvidenceRunsScreen.tsx"
    );

    expect(layout).toMatch(
      /name="index"\s+options=\{\{[\s\S]*?title: "Dashboard",[\s\S]*?tabBarLabel: "Dashboard",[\s\S]*?headerShown: false/
    );
    expect(layout).toMatch(
      /name="profile"\s+options=\{\{[\s\S]*?title: "Profile",[\s\S]*?tabBarLabel: "Profile",[\s\S]*?headerShown: false/
    );
    expect(layout).toMatch(
      /name="grows\/\[growId\]"\s+options=\{\{[\s\S]*?title: "Grow Workspace",[\s\S]*?headerShown: false/
    );
    expect(layout).toMatch(
      /name="feed"\s+options=\{\{[\s\S]*?title: "Feed \/ Campaigns",[\s\S]*?tabBarLabel: compactTabs \? "Feed" : "Feed \/ Campaigns",[\s\S]*?headerShown: false/
    );
    expect(layout).toMatch(
      /name="storefront\/index"\s+options=\{\{[\s\S]*?title: "Storefront",[\s\S]*?tabBarLabel: "Storefront",[\s\S]*?headerShown: false/
    );
    expect(layout).toMatch(
      /name="grows\/index"\s+options=\{\{[\s\S]*?title: "Grows",[\s\S]*?tabBarLabel: "Grows",[\s\S]*?headerShown: false/
    );
    expect(layout).toMatch(
      /name="discover"\s+options=\{\{[\s\S]*?title: "Discover",[\s\S]*?tabBarLabel: "Discover",[\s\S]*?headerShown: false/
    );
    expect(layout).toMatch(
      /name="courses\/\[courseId\]"\s+options=\{\{(?=[^}]*title: "Course")(?=[^}]*headerShown: false)(?=[^}]*\.\.\.detailTabOptions\b)[^}]*\}\}/
    );
    expect(layout).toMatch(
      /name="orders"\s+options=\{\{[\s\S]*?title: "Orders",[\s\S]*?headerShown: false/
    );
    expect(layout).toMatch(
      /name="product-lines"\s+options=\{\{[\s\S]*?title: "Product Lines",[\s\S]*?headerShown: false/
    );
    expect(layout).toMatch(
      /name="batch-planner"\s+options=\{\{[\s\S]*?title: "Product Batches",[\s\S]*?headerShown: false/
    );
    expect(layout).toMatch(
      /name="trials"\s+options=\{\{[\s\S]*?title: "Product Trials",[\s\S]*?headerShown: false/
    );
    expect(layout).toMatch(
      /name="inventory"\s+options=\{\{[\s\S]*?title: "Inventory Support",[\s\S]*?headerShown: false/
    );
    expect(layout).toMatch(
      /name="evidence-runs\/index"\s+options=\{\{[\s\S]*?title: "Product Trial Evidence Runs",[\s\S]*?headerShown: false/
    );
    expect(layout).toMatch(
      /name="evidence-runs\/new"\s+options=\{\{[\s\S]*?title: "Create Product Trial Evidence Run",[\s\S]*?headerShown: false/
    );
    expect(dashboard).toContain('accessibilityRole="header"');
    expect(dashboard).toContain("aria-level={1}");
    expect(profile).toContain('accessibilityRole="header"');
    expect(profile).toContain("aria-level={1}");
    expect(feed).toContain('accessibilityRole="header"');
    expect(orders).toContain('accessibilityRole="header"');
    expect(productLines).toContain('accessibilityRole="header"');
    expect(productLines).toContain("aria-level={1}");
    expect(productLines).toContain("aria-level={2}");
    expect(productLines).toContain("aria-level={3}");
    expect(batchPlanner).toContain('accessibilityRole="header"');
    expect(batchPlanner).toContain("aria-level={1}");
    expect(batchPlanner).toContain("aria-level={2}");
    expect(batchPlanner).toContain("aria-level={3}");
    expect(productTrials).toContain('accessibilityRole="header"');
    expect(productTrials).toContain("aria-level={1}");
    expect(productTrials).toContain("aria-level={2}");
    expect(productTrials).toContain("aria-level={3}");
    expect(inventorySupport).toContain('accessibilityRole="header"');
    expect(inventorySupport).toContain("aria-level={1}");
    expect(inventorySupport).toContain("aria-level={2}");
    expect(inventorySupport).toContain("aria-level={3}");
    expect(inventorySupport).toContain("Stock overview");
    expect(inventorySupport).toContain("Inventory support scope");
    expect(inventorySupport).toContain("Inventory records");
    expect(evidenceRuns).toContain('accessibilityRole="header"');
    expect(evidenceRuns).toContain("aria-level={1}");
    expect(evidenceRuns).toContain("aria-level={2}");
    expect(evidenceRuns).toContain("aria-level={3}");
    expect(evidenceRuns).toContain("Evidence run overview");
    expect(evidenceRuns).toContain("Evidence-to-claim guardrails");
  });
});
