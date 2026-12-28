import { Link, useLocalSearchParams, useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View
} from "react-native";

import { discoverPublicProductsAndTrials } from "@/api/storefront";
import AppCard from "@/components/layout/AppCard";
import AppPage from "@/components/layout/AppPage";
import { purchaseIntentConceptById } from "@/config/commerceConceptTrials";
import { useAppTheme, type ThemePalette } from "@/theme/appTheme";
import { radius } from "@/theme/theme";
import { resolveImageUri } from "@/utils/photoUploads";

const SEARCH_LIMIT = 50;
const PAGE_CURSOR = /^[A-Za-z0-9_-]{1,512}$/;

type CatalogRow = {
  id: string;
  storefrontSlug: string;
  discoveryType: "product" | "trial";
  [field: string]: any;
};

type Catalog = {
  depth: number;
  search: string;
  items: CatalogRow[];
  nextCursor: string | null;
  phase: "loading" | "ready" | "more" | "failed" | "restart";
};

function firstPage(search: string): Catalog {
  return { depth: 0, search, items: [], nextCursor: null, phase: "loading" };
}

// The mixed Discover rail deliberately reserves trial slots. Page the separate lists.
export function publicCatalogRows(payload: any, previous: CatalogRow[] = []): CatalogRow[] {
  const seen = new Set(previous.map((item) => item.discoveryType + ":" + item.id));
  const rows = previous.slice();
  for (const kind of ["product", "trial"] as const) {
    const list = kind === "product" ? payload?.products : payload?.trials;
    if (!Array.isArray(list) || list.length > SEARCH_LIMIT) throw new Error("Invalid catalog page");
    for (const row of list) {
      if (row?.discoveryType !== kind || typeof row.id !== "string" ||
          !/^[a-f0-9]{24}$/.test(row.id) || typeof row.storefrontSlug !== "string" ||
          !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(row.storefrontSlug)) {
        throw new Error("Invalid catalog entry");
      }
      const key = kind + ":" + row.id;
      if (!seen.has(key)) {
        seen.add(key);
        rows.push(row);
      }
    }
  }
  return rows;
}

// The web router can remount the list on Back. Remember only how far to
// re-read, never the listing contents or cursors. A reload starts fresh.
type ReturnPoint = { depth: number; anchor: string; url: string; entry?: string };
let returning: ReturnPoint | null = null;

function historyEntry() {
  const browser = window as Window & { navigation?: { currentEntry?: { key?: string } } };
  return browser.navigation?.currentEntry?.key;
}

export default function ProductCatalog() {
  const router = useRouter();
  const params = useLocalSearchParams<{ q?: string }>();
  const initialQuery = typeof params.q === "string" ? params.q.trim() : "";
  const { palette } = useAppTheme();
  const styles = useMemo(() => createStyles(palette), [palette]);
  const [query, setQuery] = useState(initialQuery);
  const [page, setPage] = useState(() => firstPage(initialQuery));
  const current = useRef<Catalog | null>(null);
  const restore = useRef<ReturnPoint | null>(null);
  const cursors = useRef(new Set<string>());
  const { search, items, nextCursor, phase } = page;

  const load = useCallback(async (term: string, previous?: Catalog) => {
    const cursor = previous?.nextCursor;
    const pending: Catalog = previous ? { ...previous, phase: "more" } : firstPage(term);
    if (!previous) cursors.current.clear();
    // A request owns exactly one snapshot, even if the user searches A, B, then A again.
    current.current = pending;
    setPage(pending);
    let result: Catalog;
    try {
      const response = await discoverPublicProductsAndTrials({
        q: term || undefined,
        limit: SEARCH_LIMIT,
        view: "paged",
        ...(cursor ? { cursor } : {})
      });
      if (current.current !== pending) return;
      if (response?.success !== true) throw new Error("Incomplete catalog response");
      const rows = publicCatalogRows(response, pending.items);
      const next = response.nextCursor;
      if (next !== null && (typeof next !== "string" || !PAGE_CURSOR.test(next) ||
          (!response.products.length && !response.trials.length))) {
        throw new Error("Incomplete catalog cursor");
      }
      if (next && cursors.current.has(next)) {
        result = { ...pending, phase: "restart" };
      } else {
        if (next) cursors.current.add(next);
        result = { ...pending, depth: pending.depth + 1, items: rows, nextCursor: next, phase: "ready" };
      }
    } catch (error: any) {
      if (current.current !== pending) return;
      const invalidCursor = cursor && (error?.code === "CATALOG_CURSOR_INVALID" ||
        error?.code === "CATALOG_CURSOR_STALE");
      result = { ...pending, phase: invalidCursor ? "restart" : "failed" };
    }
    current.current = result;
    setPage(result);
  }, []);

  useEffect(() => () => { current.current = null; }, []);
  useEffect(() => {
    if (returning && typeof window !== "undefined" &&
        returning.url === window.location.href && returning.entry === historyEntry()) {
      restore.current = returning;
    }
    returning = null;
    if (current.current?.search !== initialQuery) {
      if (current.current) restore.current = null;
      setQuery(initialQuery);
      void load(initialQuery);
    }
  }, [initialQuery, load]);

  useEffect(() => {
    const point = restore.current;
    if (!point || current.current !== page || phase === "loading" || phase === "more") return;
    if (phase === "ready" && page.depth < point.depth && nextCursor) {
      void load(search, page);
      return;
    }
    restore.current = null;
    if (typeof document !== "undefined") {
      document.getElementById(point.anchor)?.scrollIntoView?.({ block: "center" });
    }
  }, [page, phase, nextCursor, search, load]);

  // Observe normal browser activation without replacing Expo Link's own press handler.
  useEffect(() => {
    if (!page.depth || typeof window === "undefined" || !window.addEventListener) return;
    const capture = (event: MouseEvent) => {
      if (event.button !== 0 || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
      const target = event.target as Element | null;
      const card = target?.closest?.("a")?.closest('[id^="catalog-"]');
      if (card && /^catalog-(product|trial)-[a-f0-9]{24}$/.test(card.id)) {
        returning = { depth: page.depth, anchor: card.id, url: window.location.href, entry: historyEntry() };
      }
    };
    window.addEventListener("click", capture, true);
    return () => window.removeEventListener("click", capture, true);
  }, [page.depth]);

  const submitSearch = (term: string) => {
    restore.current = null;
    const trimmed = term.trim();
    setQuery(trimmed);
    void load(trimmed);
    router.setParams({ q: trimmed });
  };
  const submit = () => submitSearch(query);
  const more = () => {
    if (current.current !== page || !nextCursor || phase === "more") return;
    if (phase === "restart") {
      setQuery(search);
      void load(search);
    } else {
      void load(search, page);
    }
  };
  return (
    <AppPage
      routeKey="products"
      railOverride={null}
      backFallbackHref="/discover"
      header={
        <View>
          <Text accessibilityRole="header" aria-level={1} style={styles.title}>
            Products, Offers & Trials
          </Text>
          <Text style={styles.muted}>
            Browse published products and explore their stores. Interest checks and
            concept trials are not purchases.
          </Text>
        </View>
      }
    >
      <AppCard>
        <TextInput
          accessibilityLabel="Search products"
          placeholder="Search products or store names"
          placeholderTextColor={palette.textMuted}
          style={styles.input}
          value={query}
          onChangeText={setQuery}
          onSubmitEditing={submit}
          returnKeyType="search"
        />
        <View style={styles.actions}>
          <Pressable accessibilityRole="button" onPress={submit} style={styles.button}>
            <Text style={styles.link}>Search products</Text>
          </Pressable>
          {query || search ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => submitSearch("")}
              style={styles.button}
            >
              <Text style={styles.link}>Clear search</Text>
            </Pressable>
          ) : null}
          <Link href="/store" asChild>
            <Pressable accessibilityRole="link" style={styles.button}>
              <Text style={styles.link}>Find stores</Text>
            </Pressable>
          </Link>
        </View>
        <Text style={styles.muted}>
          Search public products and trials by name or store. Choose Load more when
          there are more matches.
        </Text>
      </AppCard>
      {phase === "loading" ? (
        <ActivityIndicator accessibilityLabel="Loading products" color={palette.accent} />
      ) : phase === "failed" && !nextCursor ? (
        <AppCard>
          <Text accessibilityRole="alert" style={{ color: palette.danger }}>
            Products could not load. Please try again.
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => { if (current.current === page) void load(search); }}
            style={styles.button}
          >
            <Text style={styles.link}>Retry products</Text>
          </Pressable>
        </AppCard>
      ) : (
        <>
          <Text accessibilityLiveRegion="polite" style={styles.muted}>
            {items.length} {items.length === 1 ? "result" : "results"}
            {nextCursor ? " shown" : ""}
            {search ? ` for “${search}”` : ""}
          </Text>
          {!items.length ? (
            <Text style={styles.muted}>
              {search
                ? "No matching products or trials. Try another product or store name."
                : "There are no public products or trials to show right now."}
            </Text>
          ) : null}
          <View style={styles.grid}>
            {items.map((item) => {
              const { id, storefrontSlug: slug } = item;
              const trial = item.discoveryType === "trial";
              const title = String(
                item.name ||
                  item.title ||
                  item.conceptTitle ||
                  (trial ? "Concept trial" : "Product")
              );
              const anchor = "catalog-" + item.discoveryType + "-" + id;
              const href = trial
                ? `/store/${encodeURIComponent(slug)}?trialId=${encodeURIComponent(id)}`
                : `/store/${encodeURIComponent(slug)}/products/${encodeURIComponent(id)}`;
              const uri = resolveImageUri(
                item.imageUrl || item.coverImageUrl || item.thumbnailUrl || ""
              );
              const artwork = trial
                ? purchaseIntentConceptById(item.conceptAssetId)?.image
                : null;
              return (
                <View key={`${trial ? "trial" : "product"}:${id}`} nativeID={anchor} style={styles.card}>
                  <Link href={href as any} asChild>
                    <Pressable
                      accessibilityRole="link"
                      accessibilityLabel={`Open ${title}`}
                      style={styles.open}
                    >
                      {artwork || uri ? (
                        <Image
                          source={artwork || { uri }}
                          style={styles.image}
                          resizeMode="contain"
                          accessibilityLabel={`${title} image`}
                        />
                      ) : null}
                      <Text accessibilityRole="header" aria-level={2} style={styles.name}>
                        {title}
                      </Text>
                      <Text style={styles.muted}>
                        {trial
                          ? "Concept trial · Not for sale"
                          : item.purchaseIntentEnabled
                            ? "Interest only · Not for sale"
                            : "View product details"}
                      </Text>
                      {item.shortDescription ? (
                        <Text numberOfLines={3} style={styles.muted}>
                          {item.shortDescription}
                        </Text>
                      ) : null}
                    </Pressable>
                  </Link>
                  {slug ? (
                    <Link href={`/store/${encodeURIComponent(slug)}` as any} asChild>
                      <Pressable accessibilityRole="link" style={styles.store}>
                        <Text style={styles.link}>
                          All products from {item.storefrontName || "this store"}
                        </Text>
                      </Pressable>
                    </Link>
                  ) : null}
                </View>
              );
            })}
          </View>
          {nextCursor ? (
            <View style={styles.paging}>
              {phase === "failed" || phase === "restart" ? (
                <Text accessibilityRole="alert" style={{ color: palette.danger }}>
                  {phase === "restart"
                    ? "The catalog changed. Start again to see the latest results."
                    : "More results could not load. Your earlier results are still here."}
                </Text>
              ) : null}
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ disabled: phase === "more", busy: phase === "more" }}
                disabled={phase === "more"}
                onPress={more}
                style={styles.button}
              >
                <Text style={styles.link}>
                  {phase === "more"
                    ? "Loading more…"
                    : phase === "restart"
                      ? "Start again"
                      : phase === "failed"
                        ? "Retry loading more"
                        : "Load more"}
                </Text>
              </Pressable>
            </View>
          ) : null}
        </>
      )}
    </AppPage>
  );
}

const createStyles = (palette: ThemePalette) =>
  StyleSheet.create({
    title: { fontSize: 26, fontWeight: "800", color: palette.heroText },
    muted: { color: palette.textMuted, lineHeight: 20, marginVertical: 6 },
    input: {
      color: palette.text,
      backgroundColor: palette.surface,
      borderColor: palette.border,
      borderWidth: 1,
      borderRadius: radius.card,
      padding: 12,
      minHeight: 44
    },
    actions: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 },
    button: {
      borderColor: palette.border,
      borderWidth: 1,
      borderRadius: radius.card,
      paddingHorizontal: 14,
      minHeight: 44,
      justifyContent: "center"
    },
    link: { color: palette.link, fontWeight: "700" },
    paging: { alignItems: "center", gap: 8, marginVertical: 16 },
    grid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
    card: {
      flexGrow: 1,
      flexBasis: 260,
      maxWidth: "100%",
      borderColor: palette.border,
      borderWidth: 1,
      borderRadius: radius.card,
      backgroundColor: palette.surface,
      overflow: "hidden"
    },
    open: { padding: 14 },
    name: { color: palette.text, fontWeight: "800", fontSize: 16 },
    image: { height: 180, width: "100%", marginBottom: 10 },
    store: {
      borderTopWidth: 1,
      borderTopColor: palette.border,
      padding: 14,
      minHeight: 44
    }
  });
