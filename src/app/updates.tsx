import React, { useEffect, useRef, useState } from "react";
import { Link, useLocalSearchParams } from "expo-router";
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import BackButton from "@/components/nav/BackButton";
import { PUBLIC_UPDATES_REVIEWED } from "@/config/publicUpdates";
import {
  PUBLIC_UPDATE_GROUPS,
  UPDATE_STATUS_LABELS,
  UPDATE_COUNTS,
  UPDATE_PROGRESS,
  latestGroupRelease,
  recentPublicReleases,
  updateGroupSections
} from "@/config/publicUpdateGroups";
import { useAppTheme, type ThemePalette } from "@/theme/appTheme";
import { radius } from "@/theme/theme";
import { personalMoreReturnHref } from "@/utils/personalMoreReturn";
import { releaseAgeLabel } from "@/utils/releaseAge";

type ProgressFilter = (typeof UPDATE_PROGRESS)[number]["id"];
const remaining = PUBLIC_UPDATE_GROUPS.filter((item) => item.status !== "complete").length;
const milestones = PUBLIC_UPDATE_GROUPS.map((item) => {
  const history = updateGroupSections(item);
  const sections = UPDATE_PROGRESS.flatMap(({ id }) =>
    history.filter((section) => section.id === id)
  );
  return { item, sections };
});

const activeWithoutWorkingNotes = milestones.filter(
  ({ item, sections }) =>
    (item.status === "partial" || item.status === "progress") &&
    !sections.some((section) => section.id === "working")
);

export default function UpdatesPage() {
  const { from } = useLocalSearchParams<{ from?: string | string[] }>();
  const moreReturn = personalMoreReturnHref(from);
  const { palette } = useAppTheme();
  const styles = createUpdatesStyles(palette);
  const [selected, setSelected] = useState("overview");
  const [filter, setFilter] = useState<ProgressFilter | null>(null);
  const [openNote, setOpenNote] = useState<string | null>(null);
  const groups = milestones
    .map(({ item, sections }) => ({
      item,
      sections,
      matches: sections.find((section) => section.id === filter)
    }))
    .filter(({ matches }) => !filter || matches);
  const matchingUpdates = groups.reduce(
    (count, { matches }) => count + (matches?.entries.length ?? 0),
    0
  );
  const [expanded, setExpanded] = useState(false);
  const [openRelease, setOpenRelease] = useState<string | null>(null);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);
  const releaseSummary = (item: (typeof PUBLIC_UPDATE_GROUPS)[number]) => {
    const date = latestGroupRelease(item, now);
    return date
      ? `Latest release: ${date} · ${releaseAgeLabel(date, now)}`
      : "Not released yet";
  };
  const tabs = [{ id: "overview", tab: "Overview" }, ...PUBLIC_UPDATE_GROUPS];
  const tabRefs = useRef<any[]>([]);
  const keyboardTarget = useRef<number | null>(null);
  useEffect(() => {
    // Overview inserts the latest releases above the tabs. Focus after that layout change.
    const index = keyboardTarget.current;
    if (index === null) return;
    keyboardTarget.current = null;
    const tab = tabRefs.current[index];
    tab?.focus?.({ preventScroll: true });
    tab?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }, [selected]);
  const group = PUBLIC_UPDATE_GROUPS.find((item) => item.id === selected);
  const recent = recentPublicReleases(now);
  const selectTab = (id: string) => {
    setSelected(id);
    setFilter(null);
    setOpenNote(null);
    setExpanded(false);
  };
  const selectAndFocus = (index: number) => {
    if (tabs[index].id === selected) return;
    keyboardTarget.current = index;
    selectTab(tabs[index].id);
  };
  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <View style={styles.backRow}>
        <BackButton
          fallbackHref={moreReturn ?? "/support"}
          preferFallback={Boolean(moreReturn)}
        />
      </View>
      <Text style={styles.brand}>GrowPathAI</Text>
      <Text accessibilityRole="header" aria-level={1} style={styles.title}>
        Updates
      </Text>
      <Text style={styles.intro}>
        See what’s live, what we’re working on and what’s planned.
      </Text>
      <Text style={styles.date}>Last updated {PUBLIC_UPDATES_REVIEWED}</Text>
      <View style={styles.actions}>
        <Link href="/demo" style={[styles.link, styles.actionLink]}>
          Try the sample grow journal
        </Link>
        <Link href="/" style={styles.link}>
          Open GrowPathAI
        </Link>
      </View>
      {!group && recent.length > 0 ? (
        <View style={styles.recent}>
          <Text accessibilityRole="header" aria-level={2} style={styles.sectionTitle}>
            What’s new
          </Text>
          {recent.map((entry) => {
            const isOpen = openRelease === entry.id;
            return (
              <View key={entry.id} style={styles.releaseCard}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={entry.title}
                  accessibilityState={{ expanded: isOpen }}
                  aria-expanded={isOpen}
                  onPress={() =>
                    setOpenRelease((current) => (current === entry.id ? null : entry.id))
                  }
                  style={styles.releaseButton}
                >
                  <View style={styles.releaseLabel}>
                    <Text style={styles.releaseTitle}>{entry.title}</Text>
                    <Text style={styles.releaseDate}>{entry.date}</Text>
                  </View>
                  <Text aria-hidden style={styles.releaseTitle}>
                    {isOpen ? "−" : "+"}
                  </Text>
                </Pressable>
                {isOpen ? <Text style={styles.releaseSummary}>{entry.summary}</Text> : null}
              </View>
            );
          })}
        </View>
      ) : null}
      <View
        accessibilityRole="tablist"
        accessibilityLabel="Update milestones"
        style={styles.tabs}
      >
        {tabs.map((tab, index) => (
          <Pressable
            key={tab.id}
            ref={(element) => {
              tabRefs.current[index] = element;
            }}
            nativeID={`updates-tab-${tab.id}`}
            accessibilityRole="tab"
            accessibilityLabel={tab.tab}
            accessibilityState={{ selected: selected === tab.id }}
            aria-selected={selected === tab.id}
            {...(Platform.OS === "web"
              ? {
                  tabIndex: selected === tab.id ? 0 : -1,
                  "aria-controls": "updates-panel",
                  onKeyDown: (event: any) => {
                    const delta =
                      event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
                    const next =
                      event.key === "Home"
                        ? 0
                        : event.key === "End"
                          ? tabs.length - 1
                          : delta
                            ? (index + delta + tabs.length) % tabs.length
                            : null;
                    if (next !== null) {
                      event.preventDefault();
                      selectAndFocus(next);
                    }
                  }
                }
              : {})}
            onPress={() => selectTab(tab.id)}
            style={[styles.tab, selected === tab.id && styles.selectedTab]}
          >
            <Text style={[styles.tabText, selected === tab.id && styles.selectedTabText]}>
              {tab.tab}
            </Text>
          </Pressable>
        ))}
      </View>
      <View
        nativeID="updates-panel"
        role="tabpanel"
        aria-labelledby={`updates-tab-${selected}`}
        style={styles.panel}
      >
        {!group ? (
          <>
            <Text accessibilityRole="header" aria-level={2} style={styles.sectionTitle}>
              Milestone overview
            </Text>
            <Text style={styles.body}>
              {PUBLIC_UPDATE_GROUPS.length} milestones · {remaining} in progress ·{" "}
              {PUBLIC_UPDATE_GROUPS.length - remaining} done
            </Text>
            <Text style={styles.body}>
              A milestone can have several updates. Plans carry no promise of a release date.
            </Text>
            <Text accessibilityRole="header" aria-level={3} style={styles.cardTitle}>
              Individual updates by status
            </Text>
            <View style={styles.progress}>
              {UPDATE_COUNTS.map(({ id, title, count }) => {
                const active = filter === id;
                return (
                  <Pressable
                    key={id}
                    accessibilityRole="button"
                    accessibilityLabel={`${title}, ${count} ${count === 1 ? "update" : "updates"}`}
                    accessibilityState={{ selected: active }}
                    onPress={() => {
                      setFilter(active ? null : id);
                      setOpenNote(null);
                    }}
                    style={[styles.progressButton, active && styles.selectedTab]}
                  >
                    <Text style={[styles.total, active && styles.selectedTabText]}>
                      {count}
                    </Text>
                    <Text style={[styles.tabText, active && styles.selectedTabText]}>
                      {title}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            {filter ? (
              <View style={styles.filterRow}>
                <Text accessibilityLiveRegion="polite" style={styles.filterText}>
                  {groups.length === 0
                    ? filter === "paused"
                      ? "No updates are on pause."
                      : "No updates in this group."
                    : `${matchingUpdates} ${matchingUpdates === 1 ? "update" : "updates"} across ${groups.length} ${groups.length === 1 ? "milestone" : "milestones"}`}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setFilter(null);
                    setOpenNote(null);
                  }}
                  style={styles.detailButton}
                >
                  <Text style={styles.link}>Show all</Text>
                </Pressable>
              </View>
            ) : null}
            {filter === "working" && activeWithoutWorkingNotes.length > 0 ? (
              <View style={styles.card}>
                <Text accessibilityRole="header" aria-level={3} style={styles.cardTitle}>
                  {activeWithoutWorkingNotes.length === 1
                    ? "1 other milestone in progress"
                    : `${activeWithoutWorkingNotes.length} other milestones in progress`}
                </Text>
                <Text style={styles.body}>
                  These milestones have no individual updates marked “Working on it”.
                </Text>
                <View style={styles.actions}>
                  {activeWithoutWorkingNotes.map(({ item }) => (
                    <Pressable
                      key={item.id}
                      accessibilityRole="button"
                      accessibilityLabel={`View ${item.tab} milestone`}
                      onPress={() =>
                        selectAndFocus(tabs.findIndex((tab) => tab.id === item.id))
                      }
                      style={styles.detailButton}
                    >
                      <Text style={styles.link}>{item.tab}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            ) : null}
            {groups.map(({ item, sections, matches }) => (
              <View key={item.id} style={styles.card}>
                <Text style={styles.status}>{item.tab}</Text>
                <Text accessibilityRole="header" aria-level={3} style={styles.cardTitle}>
                  {item.title}
                </Text>
                {matches ? (
                  matches.entries.map((entry) => {
                    const isOpen = openNote === entry.id;
                    return (
                      <View key={entry.id} style={styles.note}>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={entry.title}
                          accessibilityState={{ expanded: isOpen }}
                          aria-expanded={isOpen}
                          onPress={() => setOpenNote(isOpen ? null : entry.id)}
                          style={styles.noteButton}
                        >
                          <Text style={[styles.releaseTitle, styles.releaseLabel]}>
                            {entry.title}
                          </Text>
                          <Text aria-hidden style={styles.releaseTitle}>
                            {isOpen ? "−" : "+"}
                          </Text>
                        </Pressable>
                        {isOpen ? (
                          <View style={styles.noteBody}>
                            <Text style={styles.releaseDate}>
                              {entry.dateLabel} {entry.date}
                            </Text>
                            <Text style={styles.body}>{entry.summary}</Text>
                          </View>
                        ) : null}
                      </View>
                    );
                  })
                ) : (
                  <>
                    <Text style={styles.body}>{item.scope}</Text>
                    <Text style={styles.summaryLine}>
                      Milestone · {UPDATE_STATUS_LABELS[item.status]}
                    </Text>
                    <Text style={styles.releaseDate}>
                      {sections.map((section) =>
                        `${section.title} ${section.entries.length}`
                      ).join("   ·   ")}
                    </Text>
                    <Text style={styles.releaseDate}>{releaseSummary(item)}</Text>
                  </>
                )}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`View ${item.tab} milestone`}
                  onPress={() =>
                    selectAndFocus(tabs.findIndex((tab) => tab.id === item.id))
                  }
                  style={styles.detailButton}
                >
                  <Text style={styles.link}>View milestone →</Text>
                </Pressable>
              </View>
            ))}
          </>
        ) : (
          <>
            <Text accessibilityRole="header" aria-level={2} style={styles.sectionTitle}>
              {group.title}
            </Text>
            <Text style={styles.status}>{UPDATE_STATUS_LABELS[group.status]}</Text>
            <Text style={styles.date}>{releaseSummary(group)}</Text>
            <Text style={styles.body}>{group.scope}</Text>
            <View style={styles.card}>
              <Text accessibilityRole="header" aria-level={3} style={styles.cardTitle}>
                {group.status === "progress" || group.status === "planned"
                  ? "Current status"
                  : "What is live"}
              </Text>
              <Text style={styles.body}>{group.live}</Text>
              <Text accessibilityRole="header" aria-level={3} style={styles.cardTitle}>
                {group.status === "complete"
                  ? "Separate follow-ups and limits"
                  : "What remains"}
              </Text>
              <Text style={styles.body}>{group.next}</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${expanded ? "Hide" : "Show"} ${group.tab} detailed history`}
              accessibilityState={{ expanded }}
              aria-expanded={expanded}
              onPress={() => setExpanded((value) => !value)}
              style={styles.tab}
            >
              <Text style={styles.tabText}>
                {expanded ? "Hide" : "Show"} detailed history ({group.entryIds.length})
              </Text>
            </Pressable>
            {expanded
              ? milestones.find(({ item }) => item.id === group.id)?.sections.map((section) => (
                  <View key={section.id} style={styles.section}>
                    <Text
                      accessibilityRole="header"
                      aria-level={3}
                      style={styles.cardTitle}
                    >
                      {section.title}
                    </Text>
                    {section.entries.map((entry) => (
                      <View key={entry.id} style={styles.card}>
                        <Text
                          accessibilityRole="header"
                          aria-level={4}
                          style={styles.cardTitle}
                        >
                          {entry.title}
                        </Text>
                        <Text style={styles.date}>
                          {entry.dateLabel} {entry.date}
                          {section.id === "live" &&
                          entry.dateLabel === "Released" &&
                          releaseAgeLabel(entry.date, now)
                            ? ` · ${releaseAgeLabel(entry.date, now)}`
                            : ""}
                        </Text>
                        <Text style={styles.body}>{entry.summary}</Text>
                      </View>
                    ))}
                  </View>
                ))
              : null}
          </>
        )}
      </View>
      <Text style={styles.body}>Need help with an existing feature?</Text>
      <Link href="/support" style={styles.link}>
        Contact Support
      </Link>
    </ScrollView>
  );
}

export function createUpdatesStyles(palette: ThemePalette) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: palette.page },
    content: {
      alignSelf: "center",
      maxWidth: 920,
      width: "100%",
      paddingHorizontal: 24,
      paddingVertical: 40
    },
    backRow: { marginBottom: 18 },
    brand: { color: palette.accent, fontSize: 16, fontWeight: "800", marginBottom: 10 },
    title: { color: palette.text, fontSize: 34, fontWeight: "800", marginBottom: 10 },
    intro: { color: palette.textSoft, fontSize: 17, lineHeight: 26 },
    date: { color: palette.textMuted, fontSize: 14, lineHeight: 22, marginVertical: 8 },
    section: {
      borderTopWidth: 1,
      borderColor: palette.border,
      paddingTop: 24,
      marginTop: 24,
      gap: 12
    },
    sectionTitle: { color: palette.text, fontSize: 22, fontWeight: "800" },
    card: {
      backgroundColor: palette.surface,
      borderColor: palette.border,
      borderWidth: 1,
      borderRadius: radius.card,
      padding: 18,
      gap: 10
    },
    actions: { flexDirection: "row", flexWrap: "wrap", columnGap: 20 },
    actionLink: { fontWeight: "700" },
    recent: { gap: 8, marginTop: 16 },
    releaseCard: {
      backgroundColor: palette.surface,
      borderColor: palette.border,
      borderWidth: 1,
      borderRadius: radius.card
    },
    releaseButton: {
      minHeight: 48,
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      paddingHorizontal: 14,
      paddingVertical: 9
    },
    releaseLabel: { flex: 1, minWidth: 0 },
    releaseTitle: { color: palette.text, fontSize: 16, lineHeight: 22, fontWeight: "700" },
    releaseDate: { color: palette.textMuted, fontSize: 13, lineHeight: 18 },
    releaseSummary: {
      color: palette.textSoft,
      fontSize: 16,
      lineHeight: 25,
      paddingHorizontal: 14,
      paddingBottom: 14
    },
    progress: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    progressButton: {
      flexGrow: 1,
      flexBasis: 128,
      minHeight: 78,
      borderWidth: 1,
      borderColor: palette.border,
      borderRadius: radius.card,
      backgroundColor: palette.surface,
      paddingHorizontal: 12,
      paddingVertical: 10,
      justifyContent: "center",
      gap: 4
    },
    total: { color: palette.accent, fontWeight: "800", fontSize: 24 },
    filterRow: { flexDirection: "row", alignItems: "center", gap: 10 },
    filterText: { flex: 1, color: palette.textSoft, fontSize: 15, lineHeight: 21 },
    summaryLine: { color: palette.text, fontSize: 15, fontWeight: "700" },
    note: { borderTopWidth: 1, borderColor: palette.border },
    noteButton: {
      flexDirection: "row",
      alignItems: "center",
      minHeight: 48,
      paddingVertical: 8,
      gap: 12
    },
    noteBody: { gap: 6, paddingBottom: 12 },
    tabs: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginVertical: 24 },
    tab: {
      borderWidth: 1,
      borderColor: palette.border,
      backgroundColor: palette.surface,
      borderRadius: radius.card,
      paddingHorizontal: 14,
      paddingVertical: 12,
      minHeight: 44,
      justifyContent: "center"
    },
    selectedTab: { backgroundColor: palette.accent, borderColor: palette.accent },
    tabText: { color: palette.text, fontSize: 14, fontWeight: "700", flexShrink: 1 },
    selectedTabText: { color: palette.accentText },
    panel: { gap: 16, marginBottom: 28 },
    status: { color: palette.accent, fontSize: 14, fontWeight: "800" },
    detailButton: { alignSelf: "flex-start", minHeight: 44, justifyContent: "center" },
    cardTitle: { color: palette.text, fontSize: 19, fontWeight: "700" },
    body: { color: palette.textSoft, fontSize: 16, lineHeight: 25 },
    empty: { color: palette.textMuted, fontSize: 16, lineHeight: 25, paddingVertical: 8 },
    link: {
      color: palette.link,
      fontSize: 16,
      lineHeight: 25,
      paddingVertical: 12,
      textDecorationLine: "underline"
    }
  });
}
