import React, { useEffect, useMemo, useState } from "react";
import { Href, Link, useLocalSearchParams } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import TokenBalanceWidget from "@/components/TokenBalanceWidget";
import { listPersonalGrows } from "@/api/grows";
import { useAuth } from "@/auth/AuthContext";
import FeedBanner from "@/components/feed/FeedBanner";
import BackButton from "@/components/nav/BackButton";
import {
  FeatureArea,
  FeatureDefinition,
  PREVIEW_TOOL_STATUS,
  getNavigablePersonalTools
} from "@/config/featureStatus";
import { useEntitlements } from "@/entitlements";
import { useAppTheme } from "@/theme/appTheme";
import { radius } from "@/theme/theme";
import { getFeedBannerPolicy } from "@/utils/feedPolicy";
import { hasLocalPaidPreviewOverride } from "@/utils/localPaidPreview";
import { flattenGrowInterests, normalizeInterestList } from "@/utils/growInterests";

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#FFFFFF" },
  content: { padding: 20, paddingBottom: 40 },
  header: { marginBottom: 16 },
  title: { fontSize: 24, fontWeight: "700", marginBottom: 6 },
  subtitle: { fontSize: 14, color: "#64748B" },
  context: {
    borderWidth: 1,
    borderColor: "#DCFCE7",
    borderRadius: radius.card,
    backgroundColor: "#F0FDF4",
    padding: 10,
    marginTop: 12
  },
  contextText: { color: "#166534", fontWeight: "700" },
  section: { marginTop: 24 },
  sectionTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: "#475569",
    textTransform: "uppercase"
  },
  grid: { gap: 10, marginTop: 10 },
  card: {
    padding: 16,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: radius.card,
    backgroundColor: "#F8FAFC"
  },
  cardLocked: { opacity: 0.65 },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12
  },
  cardTitle: { flex: 1, fontSize: 16, fontWeight: "700" },
  locked: { fontSize: 12, color: "#991B1B", fontWeight: "700" },
  cardDesc: { fontSize: 14, color: "#475569" },
  badgeRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 10 },
  badge: {
    borderRadius: 999,
    backgroundColor: "#E2E8F0",
    color: "#334155",
    fontSize: 11,
    fontWeight: "800",
    overflow: "hidden",
    paddingHorizontal: 8,
    paddingVertical: 4
  },
  detail: { marginTop: 8, color: "#475569", fontSize: 12, lineHeight: 18 },
  detailLabel: { fontWeight: "800", color: "#334155" },
  link: { marginTop: 10, fontSize: 14, fontWeight: "700", color: "#166534" },
  lockedText: { marginTop: 10, fontSize: 14, fontWeight: "700", color: "#991B1B" },
  utilityRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 14 },
  utilityButton: {
    borderWidth: 1,
    borderColor: "#166534",
    borderRadius: radius.card,
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 12,
    paddingVertical: 9
  },
  utilityText: { color: "#166534", fontWeight: "800" }
});

function coerceParam(value?: string | string[]) {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value[0] || "";
  return "";
}

function hrefWithGrow(path: string, growId: string) {
  if (!growId) return path;
  const glue = path.includes("?") ? "&" : "?";
  return `${path}${glue}growId=${encodeURIComponent(growId)}`;
}

const AREA_ORDER: FeatureArea[] = [
  "plant_health",
  "water_nutrients",
  "environment",
  "crop_management",
  "planning_records",
  "genetics",
  "lab_tc",
  "integrations",
  "business_production"
];

const AREA_LABELS: Record<FeatureArea, string> = {
  personal_navigation: "Navigation",
  environment: "Environment",
  water_nutrients: "Soil & Nutrient Science",
  plant_health: "Plant Health & AI",
  crop_management: "Crop Management",
  planning_records: "Planning & Records",
  genetics: "Genetics & Selection",
  lab_tc: "Lab / Tissue Culture",
  integrations: "Integrations",
  business_production: "Products & Production"
};

const PRIMARY_TOOL_KEYS = new Set(["tools.ai_assistant", "tools.ai_diagnosis"]);
const CORE_TOOL_KEYS = new Set(["tools.mix_builders", "tools.ppfd_dli"]);
const CANNABIS_FOCUSED_TOOL_KEYS = new Set([
  "tools.crop_steering_projects",
  "tools.pheno_hunting",
  "tools.pheno_matrix",
  "tools.dry_cure_guard",
  "tools.clone_rooting",
  "tools.genetics_inventory",
  "tools.cannabis_genetics_catalog",
  "tools.harvest_readiness_ai"
]);
const SOIL_FOCUSED_TOOL_KEYS = new Set([
  "tools.soil_builder",
  "tools.dry_amendment_mix",
  "tools.topdress_planner",
  "tools.soil_nutrient_batch_planner"
]);

function toolMatchesInterests(
  tool: FeatureDefinition,
  interests: string[],
  cannabisAccountContext = false
) {
  const selected = new Set(interests.map((item) => item.toLowerCase()));
  const growsCannabis =
    cannabisAccountContext || selected.has("cannabis") || selected.has("hemp");
  const soilMethod = Array.from(selected).some((item) =>
    /soil|no-till|organic|amended/.test(item)
  );
  const hydroOnly =
    (selected.has("hydroponics") || selected.has("aeroponics")) && !soilMethod;

  if (CANNABIS_FOCUSED_TOOL_KEYS.has(tool.key) && !growsCannabis) return false;
  if (SOIL_FOCUSED_TOOL_KEYS.has(tool.key) && hydroOnly) return false;
  return true;
}

function ToolCard({
  tool,
  growId,
  enabled
}: {
  tool: FeatureDefinition;
  growId: string;
  enabled: boolean;
}) {
  const { palette } = useAppTheme();
  const href = tool.acceptsGrowContext
    ? hrefWithGrow(tool.href || "", growId)
    : tool.href || "";
  const experience = tool.experience;
  const modeLabel = experience
    ? {
        ai: "AI analysis",
        ai_assisted: "AI-assisted + calculated",
        calculated: "Calculated",
        guided: "Guided workflow",
        library: "Reusable library"
      }[experience.mode]
    : "";
  const creditLabel = experience
    ? experience.aiCredits === "required"
      ? "Uses AI credits"
      : experience.aiCredits === "optional"
        ? "AI credits only when AI runs"
        : "No AI credits"
    : "";
  const growLabel = experience
    ? experience.grow === "required"
      ? "Grow required"
      : experience.grow === "optional"
        ? "Grow optional"
        : "No grow needed"
    : "";

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: palette.surface,
          borderColor: palette.border
        },
        !enabled && styles.cardLocked
      ]}
    >
      <View style={styles.cardHeader}>
        <Text style={[styles.cardTitle, { color: palette.text }]}>{tool.title}</Text>
        {!enabled ? (
          <Text style={[styles.locked, { color: palette.warning }]}>Locked</Text>
        ) : null}
      </View>
      <Text style={[styles.cardDesc, { color: palette.textMuted }]}>
        {tool.description}
      </Text>
      {experience ? (
        <>
          <View style={styles.badgeRow}>
            <Text
              style={[
                styles.badge,
                { backgroundColor: palette.accentSoft, color: palette.accent }
              ]}
            >
              {modeLabel}
            </Text>
            <Text
              style={[
                styles.badge,
                { backgroundColor: palette.accentSoft, color: palette.accent }
              ]}
            >
              {creditLabel}
            </Text>
            <Text
              style={[
                styles.badge,
                { backgroundColor: palette.accentSoft, color: palette.accent }
              ]}
            >
              {growLabel}
            </Text>
          </View>
          <Text style={[styles.detail, { color: palette.textMuted }]}>
            <Text style={[styles.detailLabel, { color: palette.text }]}>Bring: </Text>
            {experience.inputSummary}
          </Text>
          <Text style={[styles.detail, { color: palette.textMuted }]}>
            <Text style={[styles.detailLabel, { color: palette.text }]}>You get: </Text>
            {experience.outputSummary}
          </Text>
        </>
      ) : null}
      {enabled ? (
        <Link
          href={href as Href}
          style={StyleSheet.flatten([styles.link, { color: palette.link }])}
          asChild
        >
          <Text>Open</Text>
        </Link>
      ) : (
        <Text style={[styles.lockedText, { color: palette.warning }]}>
          Upgrade to unlock
        </Text>
      )}
    </View>
  );
}

export default function ToolsHubScreen() {
  const { palette } = useAppTheme();
  const { growId: rawGrowId, devPlan: rawDevPlan } = useLocalSearchParams<{
    growId?: string | string[];
    devPlan?: string | string[];
  }>();
  const growId = useMemo(() => coerceParam(rawGrowId), [rawGrowId]);
  const devPlan = useMemo(() => coerceParam(rawDevPlan).toLowerCase(), [rawDevPlan]);
  const entitlements = useEntitlements();
  const auth = useAuth();
  const devPaidOverride = hasLocalPaidPreviewOverride(devPlan);
  const plan = devPaidOverride ? "pro" : entitlements.plan || "free";
  const isFreePlan = !devPaidOverride && String(plan).toLowerCase() === "free";
  const [activeGrowInterests, setActiveGrowInterests] = useState<string[]>([]);
  const profileInterests = useMemo(
    () => flattenGrowInterests(auth.user?.growInterests || {}),
    [auth.user?.growInterests]
  );
  useEffect(() => {
    let alive = true;
    if (!growId) {
      setActiveGrowInterests([]);
      return () => {
        alive = false;
      };
    }
    listPersonalGrows()
      .then((grows) => {
        if (!alive) return;
        const grow = grows.find(
          (item: any) => String(item?.id || item?._id || "") === growId
        );
        const tags = [
          ...normalizeInterestList((grow as any)?.growTags),
          ...flattenGrowInterests((grow as any)?.growInterests || {})
        ];
        setActiveGrowInterests(Array.from(new Set(tags)));
      })
      .catch(() => {
        if (alive) setActiveGrowInterests([]);
      });
    return () => {
      alive = false;
    };
  }, [growId]);
  const selectedInterests = activeGrowInterests.length
    ? activeGrowInterests
    : profileInterests;
  const cannabisAccountContext =
    String(
      auth.user?.cannabisVisibility ||
        (auth.user as any)?.contentControls?.cannabisVisibility ||
        ""
    ).toLowerCase() === "show" ||
    /\b(cannabis|hemp)\b/i.test(String((auth.user as any)?.accountPurpose || ""));
  const tools = getNavigablePersonalTools({ allowBetaSurfaces: true }).filter((tool) =>
    toolMatchesInterests(tool, selectedInterests, cannabisAccountContext)
  );
  const primaryTools = tools.filter((tool) => PRIMARY_TOOL_KEYS.has(tool.key));
  const coreTools = tools.filter((tool) => CORE_TOOL_KEYS.has(tool.key));
  const libraryTools = tools.filter(
    (tool) => !PRIMARY_TOOL_KEYS.has(tool.key) && !CORE_TOOL_KEYS.has(tool.key)
  );
  const bannerPolicy = getFeedBannerPolicy({
    routeKey: "personal_tools_hub",
    plan,
    mode: entitlements.mode,
    longContent: true
  });

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: palette.page }]}
      contentContainerStyle={styles.content}
    >
      <BackButton fallbackHref="/home/personal" />
      <View style={styles.header}>
        <Text
          accessibilityRole="header"
          style={[styles.title, { color: palette.heroText }]}
        >
          AI Tools
        </Text>
        <Text style={[styles.subtitle, { color: palette.textMuted }]}>
          Ask AI, diagnose plants, analyze measured light, build soil and nutrient mixes,
          and save useful outputs back to a grow.
        </Text>
        <View
          style={[
            styles.context,
            { backgroundColor: palette.accentSoft, borderColor: palette.accent }
          ]}
        >
          <Text style={[styles.contextText, { color: palette.text }]}>
            {isFreePlan
              ? "Free plan: Ask AI, Plant Diagnose, and Plant ID include a limited weekly AI-credit allowance."
              : "AI-credit balance and usage are managed from Profile."}
          </Text>
        </View>
        {growId ? (
          <View
            style={[
              styles.context,
              { backgroundColor: palette.accentSoft, borderColor: palette.accent }
            ]}
          >
            <Text style={[styles.contextText, { color: palette.text }]}>
              Grow context active: {growId}
            </Text>
          </View>
        ) : null}
        {selectedInterests.length ? (
          <View
            style={[
              styles.context,
              { backgroundColor: palette.accentSoft, borderColor: palette.accent }
            ]}
          >
            <Text style={[styles.contextText, { color: palette.text }]}>
              Workflow interests: {selectedInterests.join(" | ")}
            </Text>
          </View>
        ) : null}
        <TokenBalanceWidget />
      </View>

      {bannerPolicy.top ? (
        <FeedBanner
          placement="top"
          slots={bannerPolicy.slotsByPlacement.top}
          mode={entitlements.mode}
          plan={plan}
          railMode={bannerPolicy.railMode}
        />
      ) : null}

      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: palette.accent }]}>Start Here</Text>
        <View style={styles.grid}>
          {primaryTools.map((tool) => (
            <ToolCard
              key={tool.key}
              tool={tool}
              growId={growId}
              enabled={
                devPaidOverride ||
                !tool.capabilityKey ||
                entitlements.can(tool.capabilityKey) ||
                PRIMARY_TOOL_KEYS.has(tool.key)
              }
            />
          ))}
        </View>
      </View>

      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: palette.accent }]}>
          Core Workflows
        </Text>
        <View style={styles.grid}>
          {coreTools.map((tool) => (
            <ToolCard
              key={tool.key}
              tool={tool}
              growId={growId}
              enabled={
                devPaidOverride ||
                !tool.capabilityKey ||
                entitlements.can(tool.capabilityKey)
              }
            />
          ))}
        </View>
      </View>

      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: palette.accent }]}>
          Saved AI & Tool Results
        </Text>
        <View style={styles.utilityRow}>
          <Link
            href={hrefWithGrow("/home/personal/tools/saved-runs", growId) as Href}
            asChild
          >
            <Pressable
              style={StyleSheet.flatten([
                styles.utilityButton,
                {
                  backgroundColor: palette.surface,
                  borderColor: palette.border
                }
              ])}
            >
              <Text style={[styles.utilityText, { color: palette.link }]}>
                Saved Runs
              </Text>
            </Pressable>
          </Link>
        </View>
      </View>

      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: palette.accent }]}>
          Garden and crop genetics
        </Text>
        <Text style={{ color: palette.textSoft }}>
          Save seed lots, add species and grow observations, and plan crosses from your
          plant library.
        </Text>
        <Link
          href="/home/personal/tools/plant-genetics"
          style={[styles.utilityText, { color: palette.link, paddingVertical: 12 }]}
        >
          Plant Genetics Catalog and Cross Planner
        </Link>
      </View>

      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: palette.accent }]}>
          Crop references
        </Text>
        <Link
          href="/home/personal/tools/genetics-inventory"
          style={[styles.utilityText, { color: palette.link, paddingVertical: 12 }]}
        >
          Bulgarian Pink Magic family tree
        </Link>
      </View>

      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: palette.accent }]}>Tool Library</Text>
      </View>
      {AREA_ORDER.map((area, index) => {
        const areaTools = libraryTools.filter((tool) => tool.area === area);
        if (!areaTools.length) return null;

        return (
          <React.Fragment key={area}>
            {bannerPolicy.middle && index === 3 ? (
              <FeedBanner
                placement="middle"
                slots={bannerPolicy.slotsByPlacement.middle}
                mode={entitlements.mode}
                plan={plan}
                railMode={bannerPolicy.railMode}
              />
            ) : null}
            <View style={styles.section}>
              <Text style={[styles.sectionTitle, { color: palette.accent }]}>
                {AREA_LABELS[area]}
              </Text>
              <View style={styles.grid}>
                {areaTools.map((tool) => (
                  <ToolCard
                    key={tool.key}
                    tool={tool}
                    growId={growId}
                    enabled={
                      devPaidOverride ||
                      (isFreePlan && tool.freePlanAccess === true) ||
                      (!(tool.status === PREVIEW_TOOL_STATUS && isFreePlan) &&
                        (!tool.capabilityKey || entitlements.can(tool.capabilityKey)))
                    }
                  />
                ))}
              </View>
            </View>
          </React.Fragment>
        );
      })}

      {bannerPolicy.bottom ? (
        <FeedBanner
          placement="bottom"
          slots={bannerPolicy.slotsByPlacement.bottom}
          mode={entitlements.mode}
          plan={plan}
          railMode={bannerPolicy.railMode}
        />
      ) : null}
    </ScrollView>
  );
}
