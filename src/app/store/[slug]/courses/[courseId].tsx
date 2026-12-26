import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View
} from "react-native";
import { Link, useLocalSearchParams, useRouter } from "expo-router";

import {
  recordCommercialAnalyticsEvent,
  type CommercialAnalyticsEvent
} from "@/api/commercialAnalytics";
import { pollCourseAccessStatus, startCourseCheckout } from "@/api/coursePayments";
import { fetchPublicStorefront, fetchPublicStorefrontCourse } from "@/api/storefront";
import { useAuth } from "@/auth/AuthContext";
import AppCard from "@/components/layout/AppCard";
import AppPage from "@/components/layout/AppPage";
import {
  extractPublicCommercialPayload,
  publicGrowInterests,
  publicItemId,
  publicItemSummary,
  publicItemTitle
} from "@/utils/publicCommerce";
import { sharePublicLink } from "@/utils/publicLinks";
import { parsePublicCourseReturnPath, safeLoginPath } from "@/utils/authReturnPath";
import { resolveImageUri } from "@/utils/photoUploads";
import { coursePriceLabel } from "@/utils/coursePriceLabel";
import { useAppTheme, type ThemePalette } from "@/theme/appTheme";
import { radius } from "@/theme/theme";
import {
  clearPendingBuyerCheckout,
  readPendingBuyerCheckout,
  rememberPendingBuyerCheckout
} from "@/utils/buyerCheckoutRecovery";

function normalize(value: string) {
  return String(value || "")
    .trim()
    .toLowerCase();
}

function normalizeCheckoutResult(value: unknown) {
  const normalized = String(Array.isArray(value) ? value[0] || "" : value || "")
    .trim()
    .toLowerCase();
  if (["cancel", "canceled", "cancelled"].includes(normalized)) return "canceled";
  return normalized === "success" ? "success" : "";
}

function courseKey(course: any) {
  return String(course?.id || course?._id || course?.courseId || course?.slug || "");
}

function courseRoutePart(value: unknown) {
  if (typeof value !== "string") return "";
  try {
    return decodeURIComponent(value).trim();
  } catch {
    return "";
  }
}

function campaignKey(campaign: any) {
  return String(
    campaign?.id ||
      campaign?._id ||
      campaign?.campaignId ||
      campaign?.feedCampaignId ||
      campaign?.feedPostId ||
      ""
  );
}

function campaignHref(campaign: any) {
  const id = campaignKey(campaign);
  return id ? `/feed?campaignId=${encodeURIComponent(id)}` : "/feed";
}

function isPaidCourse(course: any) {
  return (
    course?.access === "paid" ||
    course?.pricingType === "paid" ||
    Number(course?.priceCents || 0) > 0 ||
    Number(course?.price || 0) > 0 ||
    Boolean(course?.stripePriceId)
  );
}

function linkedIds(item: any, keys: string[]) {
  return keys
    .flatMap((key) => {
      const value = item?.[key];
      return Array.isArray(value) ? value : [value];
    })
    .map((value) => String(value || ""))
    .filter(Boolean);
}

function itemLinksCourse(item: any, id: string) {
  if (!id) return false;
  return linkedIds(item, [
    "linkedCourseId",
    "relatedCourseId",
    "courseId",
    "linkedCourseIds",
    "relatedCourseIds"
  ]).includes(id);
}

function itemLinksProduct(item: any, productId: string) {
  if (!productId) return false;
  return linkedIds(item, [
    "linkedProductId",
    "relatedProductId",
    "productId",
    "linkedProductIds",
    "relatedProductIds"
  ]).includes(productId);
}

async function openUrl(url: string) {
  if (Platform.OS === "web" && typeof window !== "undefined" && window.location) {
    window.location.href = url;
    return;
  }
  await Linking.openURL(url);
}

function trackCommercialClick(payload: CommercialAnalyticsEvent) {
  void recordCommercialAnalyticsEvent(payload).catch(() => {
    // Public storefront navigation should not depend on analytics delivery.
  });
}

export default function PublicStorefrontCourseRoute() {
  const params = useLocalSearchParams<{
    slug?: string;
    courseId?: string;
    checkout?: string;
    course?: string;
  }>();
  const auth = useAuth();
  const user = auth.user as (typeof auth.user & { userId?: string }) | null;
  const viewerId =
    auth.isAuthed && !auth.isHydrating
      ? [user?._id, user?.id, user?.userId].map((id) => String(id ?? "").trim()).find(Boolean) || ""
      : "";
  const slug = normalize(courseRoutePart(params.slug));
  const requestedCourseId = courseRoutePart(params.courseId ?? params.course);
  const result = normalizeCheckoutResult(params.checkout);
  const route = JSON.stringify([slug, requestedCourseId, result]);
  // A return link belongs to the first identified session on this route.
  // Rotate the child on account/token changes without putting credentials in a key.
  const [session, setSession] = useState({
    token: auth.token, viewerId, route, generation: 0, returnOwner: viewerId ? 0 : null
  });
  if (session.token !== auth.token || session.viewerId !== viewerId || session.route !== route) {
    const generation = session.generation + 1;
    const previousOwner = session.route === route ? session.returnOwner : null;
    setSession({
      token: auth.token, viewerId, route, generation,
      returnOwner: previousOwner ?? (viewerId ? generation : null)
    });
    return null;
  }
  return (
    <StorefrontCourseSession
      key={session.generation}
      auth={auth}
      viewerId={viewerId}
      slug={slug}
      requestedCourseId={requestedCourseId}
      checkoutResult={
        !auth.isHydrating &&
        (session.returnOwner === session.generation ||
          (session.returnOwner === null && auth.isAuthed === false))
          ? result
          : ""
      }
    />
  );
}

function StorefrontCourseSession({
  auth, viewerId, slug, requestedCourseId, checkoutResult
}: {
  auth: ReturnType<typeof useAuth>;
  viewerId: string;
  slug: string;
  requestedCourseId: string;
  checkoutResult: string;
}) {
  const { palette } = useAppTheme();
  const styles = useMemo(() => createStyles(palette), [palette]);
  const router = useRouter();
  const live = useRef(false);
  React.useLayoutEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [checkoutPending, setCheckoutPending] = useState(checkoutResult === "success");
  const [checkoutState, setCheckoutState] = useState<
    "confirmed" | "pending" | "terminal" | "unknown"
  >(checkoutResult === "success" ? "pending" : "unknown");
  const [storefront, setStorefront] = useState<any>(null);
  const [courses, setCourses] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [lives, setLives] = useState<any[]>([]);
  const [feedPosts, setFeedPosts] = useState<any[]>([]);
  const [forumThreads, setForumThreads] = useState<any[]>([]);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const checkoutHandledRef = useRef("");
  const checkoutStartRef = useRef(false);
  const scope = JSON.stringify([slug, requestedCourseId]);
  const currentScope = useRef(scope);
  currentScope.current = scope;
  const loadGeneration = useRef(0);
  const activeLoadScope = useRef<string | null>(null);
  const [loadedScope, setLoadedScope] = useState("");

  const load = useCallback(async () => {
    if (activeLoadScope.current === scope) return;
    const generation = ++loadGeneration.current;
    activeLoadScope.current = scope;
    const isCurrent = () =>
      currentScope.current === scope && loadGeneration.current === generation;
    setLoading(true);
    setError("");
    setCourses([]);
    setStorefront(null);
    setProducts([]);
    setLives([]);
    setFeedPosts([]);
    setForumThreads([]);
    try {
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || !requestedCourseId) {
        throw new Error("Invalid course link.");
      }
      const exactId = /^[a-f0-9]{24}$/i.test(requestedCourseId);
      const [res, direct]: any[] = await Promise.all([
        fetchPublicStorefront(slug),
        exactId ? fetchPublicStorefrontCourse(slug, requestedCourseId) : null
      ]);
      if (!isCurrent()) return;
      const payload = extractPublicCommercialPayload(res);
      const preview = direct?.course;
      if (exactId) {
        const previewIds = [preview?.id, preview?._id].filter((value) => value != null);
        if (
          !previewIds.length ||
          !previewIds.every(
            (value) =>
              typeof value === "string" &&
              normalize(value) === normalize(requestedCourseId)
          ) ||
          normalize(preview?.storefrontSlug) !== slug ||
          normalize(payload.storefront?.slug) !== slug ||
          preview?.status !== "published" ||
          !["public", "unlisted"].includes(preview?.visibility)
        )
          throw new Error("Course preview unavailable.");
      }
      setStorefront(payload.storefront);
      // Exact-ID reads are authoritative. A denied/stale direct response must
      // never be replaced by a directory entry. Legacy aliases remain public-only.
      setCourses(exactId ? [preview] : payload.courses);
      setProducts(payload.products);
      setLives((payload as any).lives || []);
      setFeedPosts(payload.feedPosts);
      setForumThreads(payload.forumThreads);
    } catch (err: any) {
      if (isCurrent()) setError(err?.message || "Unable to load course.");
    } finally {
      if (isCurrent()) {
        setLoadedScope(scope);
        setLoading(false);
      }
      if (loadGeneration.current === generation) activeLoadScope.current = null;
    }
  }, [slug, requestedCourseId, scope]);

  useEffect(() => {
    void load();
    return () => {
      loadGeneration.current++;
      activeLoadScope.current = null;
    };
  }, [load]);

  const course = useMemo(() => {
    if (loading || error || loadedScope !== scope) return undefined;
    const requested = normalize(requestedCourseId);
    return courses.find((item) => {
      const candidates = [
        courseKey(item),
        item?.slug,
        item?.title,
        item?.name,
        String(item?.title || item?.name || "").replace(/\s+/g, "-")
      ];
      return candidates.some((candidate) => normalize(String(candidate)) === requested);
    });
  }, [courses, requestedCourseId, loading, error, loadedScope, scope]);

  const id = courseKey(course);
  const brandName = storefront?.businessName || storefront?.name || "Brand";
  const relatedProductIds = linkedIds(course, [
    "linkedProductId",
    "relatedProductId",
    "productId",
    "linkedProductIds",
    "relatedProductIds"
  ]);
  const relatedProducts = products
    .filter((product) =>
      relatedProductIds.includes(
        String(product?.id || product?._id || product?.productId || "")
      )
    )
    .slice(0, 3);
  const relatedLives = lives.filter((live) => itemLinksCourse(live, id)).slice(0, 3);
  const relatedCampaigns = feedPosts
    .filter((post) => itemLinksCourse(post, id))
    .slice(0, 3);
  const relatedThreads = forumThreads
    .filter((thread) => itemLinksCourse(thread, id))
    .slice(0, 3);
  const relatedProductCampaigns = feedPosts
    .filter((post) =>
      relatedProductIds.some((productId) => itemLinksProduct(post, productId))
    )
    .slice(0, 2);
  const visibleCampaigns = [
    ...new Map(
      [...relatedCampaigns, ...relatedProductCampaigns].map((campaign) => [
        publicItemId(campaign) || publicItemTitle(campaign, "Campaign"),
        campaign
      ])
    ).values()
  ].slice(0, 4);
  const paid = isPaidCourse(course);
  const salesClosed = course?.salesClosed === true;
  const priceLabel = salesClosed ? "New sales are closed" : coursePriceLabel(course, paid);
  const awaitingBuyAuth =
    !salesClosed && paid && checkoutState !== "confirmed" && !checkoutPending && auth.isHydrating;
  const courseHeroImage = resolveImageUri(
    String(course?.bannerUrl || course?.thumbnailUrl || course?.imageUrl || "")
  );

  useEffect(() => {
    if (!slug || !id) return;
    trackCommercialClick({
      eventType: "course_view",
      objectType: "course",
      objectId: id,
      courseId: id,
      storefrontSlug: slug,
      source: "public_storefront_course",
      metadata: { growInterests: publicGrowInterests(course) }
    });
  }, [course, id, slug]);

  const reconcileCourseCheckout = useCallback(
    async (shouldContinue?: () => boolean) => {
      const current = () => live.current && (!shouldContinue || shouldContinue());
      if (!id || (!viewerId && !checkoutResult) || !current()) return null;
      setBusy(true);
      setCheckoutPending(true);
      setCheckoutState("pending");
      setFeedback("Checking server-confirmed payment and enrollment status...");
      try {
        const result = await pollCourseAccessStatus(id, { shouldContinue: current });
        if (!current()) return result;
        setCheckoutState(result.state);
        if (result.state === "confirmed") {
          if (viewerId) await clearPendingBuyerCheckout("course", id, viewerId).catch(() => false);
          if (!current()) return result;
          setCheckoutPending(false);
          setFeedback("Course access confirmed.");
        } else if (result.state === "terminal") {
          if (viewerId) await clearPendingBuyerCheckout("course", id, viewerId).catch(() => false);
          if (!current()) return result;
          setCheckoutPending(false);
          setFeedback("The server reports that this checkout did not create access.");
        } else {
          setFeedback(
            "Enrollment is still awaiting server confirmation. GrowPath did not create another Checkout."
          );
        }
        return result;
      } finally {
        if (current()) setBusy(false);
      }
    },
    [id, viewerId, checkoutResult]
  );

  useEffect(() => {
    if (!id || (!viewerId && !checkoutResult) || !live.current) return undefined;
    let active = true;
    void (async () => {
      const stored = viewerId
        ? await readPendingBuyerCheckout("course", viewerId).catch(() => null)
        : null;
      if (!active || !live.current) return;
      const recoveryKey = `${checkoutResult || "pending"}:${id}`;
      if (checkoutHandledRef.current === recoveryKey) return;
      if (checkoutResult === "canceled") {
        checkoutHandledRef.current = recoveryKey;
        if (viewerId) await clearPendingBuyerCheckout("course", id, viewerId).catch(() => false);
        if (!active || !live.current) return;
        setCheckoutPending(false);
        setCheckoutState("terminal");
        setFeedback("Checkout was canceled. Course access was not changed.");
        return;
      }
      if (checkoutResult !== "success" && stored?.itemId !== id) return;
      checkoutHandledRef.current = recoveryKey;
      setCheckoutPending(true);
      if (viewerId && checkoutResult === "success" && stored?.itemId !== id) {
        await rememberPendingBuyerCheckout("course", id, "", viewerId).catch(() => null);
      }
      if (active && live.current) await reconcileCourseCheckout(() => active);
    })();
    return () => {
      active = false;
    };
  }, [checkoutResult, id, reconcileCourseCheckout, viewerId]);

  async function startCheckout() {
    if (!live.current || !id || checkoutStartRef.current) return;
    if (salesClosed && checkoutPending) {
      await reconcileCourseCheckout();
      return;
    }
    if (salesClosed || (paid && checkoutState === "confirmed")) {
      await openUrl(`/courses?courseId=${encodeURIComponent(id)}`);
      return;
    }
    if (paid && checkoutPending) {
      await reconcileCourseCheckout();
      return;
    }
    if (paid && auth.isHydrating) return;
    if (paid && !viewerId) {
      const savedId = course?.id || course?._id || course?.courseId;
      const savedSlug = storefront?.slug;
      const next =
        typeof savedId === "string" && typeof savedSlug === "string"
          ? parsePublicCourseReturnPath(`/store/${savedSlug}/courses/${savedId}`)
          : "";
      router.push(safeLoginPath(undefined, next) as any);
      return;
    }
    checkoutStartRef.current = true;
    setBusy(true);
    setFeedback("");
    trackCommercialClick({
      eventType: paid ? "course_checkout_click" : "course_open_click",
      objectType: "course",
      objectId: id,
      courseId: id,
      storefrontSlug: slug,
      source: "public_storefront_course",
      metadata: { growInterests: publicGrowInterests(course), paid }
    });
    try {
      if (!paid) {
        await openUrl(`/courses?courseId=${encodeURIComponent(id)}`);
        return;
      }
      const checkout: any = await startCourseCheckout(id, {
        returnPath: `/store/${encodeURIComponent(slug)}/courses/${encodeURIComponent(
          requestedCourseId || id
        )}`
      });
      if (!live.current) return;
      const url = checkout?.url || checkout?.checkoutUrl || checkout?.data?.url;
      if (!url) {
        setFeedback("Checkout unavailable. The backend did not return a checkout URL.");
        Alert.alert("Checkout unavailable", "The backend did not return a checkout URL.");
        return;
      }
      setCheckoutPending(true);
      setCheckoutState("pending");
      await rememberPendingBuyerCheckout(
        "course",
        id,
        `/store/${encodeURIComponent(slug)}/courses/${encodeURIComponent(
          requestedCourseId || id
        )}`,
        viewerId
      ).catch(() => null);
      if (!live.current) return;
      await openUrl(url);
      if (!live.current) return;
      setFeedback(
        "Checkout opened. Course access remains locked until the server confirms enrollment."
      );
    } catch (err: any) {
      if (!live.current) return;
      setFeedback(err?.message || "Unable to start course checkout.");
      Alert.alert("Checkout failed", err?.message || "Unable to start course checkout.");
    } finally {
      checkoutStartRef.current = false;
      if (live.current) setBusy(false);
    }
  }

  async function shareCourse() {
    try {
      const result = await sharePublicLink(
        publicItemTitle(course, "GrowPath course"),
        `/store/${slug}/courses/${requestedCourseId}`,
        {
          description: publicItemSummary(course),
          socialPreviewUrl: course?.socialPreviewUrl
        }
      );
      setFeedback(
        result.method === "web-clipboard"
          ? "Course link copied."
          : "Course link ready to share."
      );
    } catch (err: any) {
      setFeedback(err?.message || "Unable to share course.");
    }
  }

  return (
    <AppPage
      routeKey="public-storefront-course"
      backFallbackHref={`/store/${encodeURIComponent(slug)}`}
      header={
        <View>
          <Text accessibilityRole="header" aria-level={1} style={styles.title}>
            {publicItemTitle(course, "Course")}
          </Text>
          <Text style={styles.subtitle}>{brandName}</Text>
        </View>
      }
    >
      {loading || loadedScope !== scope ? (
        <View style={styles.center}>
          <ActivityIndicator color={palette.accent} />
          <Text style={styles.meta}>Loading course...</Text>
        </View>
      ) : error ? (
        <View>
          <Text accessibilityRole="alert" style={styles.error}>
            {error}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Retry course preview"
            style={styles.secondaryButton}
            onPress={() => void load()}
          >
            <Text style={styles.secondaryButtonText}>Retry</Text>
          </Pressable>
        </View>
      ) : !course ? (
        <AppCard>
          <Text accessibilityRole="header" aria-level={2} style={styles.cardTitle}>
            Course not found
          </Text>
          <Text style={styles.meta}>
            This course may be unpublished or no longer available.
          </Text>
        </AppCard>
      ) : (
        <>
          {checkoutResult === "success" ? (
            <AppCard>
              <Text style={styles.successTitle}>
                {checkoutState === "confirmed"
                  ? "Enrollment confirmed"
                  : "Confirming enrollment"}
              </Text>
              <Text style={styles.bodyText}>
                {checkoutState === "confirmed"
                  ? "GrowPath confirmed active enrollment. You can open the course."
                  : "The return link does not grant access. GrowPath is verifying payment and enrollment with the server."}
              </Text>
              <Link
                href={
                  `/home/personal/courses?courseId=${encodeURIComponent(
                    id
                  )}&checkout=success` as any
                }
                asChild
              >
                <Pressable
                  style={styles.primaryButton}
                  accessibilityRole="link"
                  accessibilityLabel="Open course enrollment status"
                >
                  <Text style={styles.primaryButtonText}>
                    {checkoutState === "confirmed" ? "Open Course" : "Open Course Status"}
                  </Text>
                </Pressable>
              </Link>
            </AppCard>
          ) : checkoutResult === "canceled" ? (
            <AppCard>
              <Text style={styles.canceledTitle}>Checkout canceled</Text>
              <Text style={styles.bodyText}>
                No course access was changed. You can review the course and try again.
              </Text>
            </AppCard>
          ) : checkoutPending ? (
            <AppCard>
              <Text style={styles.successTitle}>Checkout status pending</Text>
              <Text style={styles.bodyText}>
                GrowPath recovered this course Checkout and is waiting for
                server-confirmed enrollment before creating another payment.
              </Text>
            </AppCard>
          ) : null}
          {feedback ? <Text style={styles.feedback}>{feedback}</Text> : null}
          <AppCard>
            {courseHeroImage ? (
              <Image
                accessibilityLabel={`${publicItemTitle(course, "Course")} course image`}
                resizeMode="cover"
                source={{ uri: courseHeroImage }}
                style={styles.courseHeroImage}
              />
            ) : null}
            <Text style={styles.cardTitle}>{publicItemTitle(course, "Course")}</Text>
            {publicItemSummary(course) ? (
              <Text style={styles.bodyText}>{publicItemSummary(course)}</Text>
            ) : null}
            {course?.fullDescription ? (
              <Text style={styles.bodyText}>{course.fullDescription}</Text>
            ) : null}
            {publicGrowInterests(course).length ? (
              <Text style={styles.interests}>
                Interests: {publicGrowInterests(course).join(", ")}
              </Text>
            ) : null}
            <Text style={styles.price}>{priceLabel}</Text>
            <View style={styles.badgeRow}>
              {course?.skillLevel ? (
                <Text style={styles.statusPill}>{course.skillLevel}</Text>
              ) : null}
              {course?.category ? (
                <Text style={styles.statusPill}>{course.category}</Text>
              ) : null}
              <Text style={styles.statusPill}>
                {salesClosed ? "Existing access only" : paid ? "Paid course" : "Free course"}
              </Text>
            </View>
            <View style={styles.actionRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  (paid || salesClosed) && checkoutState === "confirmed"
                    ? "Open enrolled storefront course"
                    : (paid || salesClosed) && checkoutPending
                      ? "Check storefront course payment status"
                      : !salesClosed && paid
                        ? "Buy storefront course"
                        : "Open storefront course"
                }
                accessibilityState={{ disabled: busy || awaitingBuyAuth, busy }}
                style={[
                  styles.primaryButton,
                  (busy || awaitingBuyAuth) && styles.disabled
                ]}
                disabled={busy || awaitingBuyAuth}
                onPress={startCheckout}
              >
                <Text style={styles.primaryButtonText}>
                  {busy
                    ? "Checking..."
                    : checkoutPending
                      ? "Check Payment Status"
                      : !salesClosed && paid && checkoutState !== "confirmed"
                        ? "Buy Course"
                        : "Open Course"}
                </Text>
              </Pressable>
              <Pressable style={styles.secondaryButton} onPress={shareCourse}>
                <Text style={styles.secondaryButtonText}>Share Course</Text>
              </Pressable>
            </View>
          </AppCard>

          <AppCard>
            <Text style={styles.cardTitle}>Course Includes</Text>
            <View style={styles.specGrid}>
              <SpecRow
                label="Modules"
                value={course?.moduleCount || course?.modules?.length}
              />
              <SpecRow
                label="Lessons"
                value={course?.lessonCount || course?.lessons?.length}
              />
              <SpecRow
                label="Documents"
                value={course?.documentCount || course?.documents?.length}
              />
              <SpecRow
                label="Videos"
                value={course?.videoCount || course?.videos?.length}
              />
              <SpecRow label="Related lives" value={relatedLives.length} />
              <SpecRow label="Related products" value={relatedProducts.length} />
            </View>
          </AppCard>

          {relatedProducts.length ? (
            <AppCard>
              <Text style={styles.cardTitle}>Related Products</Text>
              {relatedProducts.map((product) => {
                const productId = publicItemId(product);
                return (
                  <View
                    key={productId || publicItemTitle(product, "Product")}
                    style={styles.linkedRow}
                  >
                    <View style={styles.linkedCopy}>
                      <Text style={styles.relatedName}>
                        {publicItemTitle(product, "Product")}
                      </Text>
                      {publicItemSummary(product) ? (
                        <Text style={styles.meta}>{publicItemSummary(product)}</Text>
                      ) : null}
                      {publicGrowInterests(product).length ? (
                        <Text style={styles.interests}>
                          Interests: {publicGrowInterests(product).join(", ")}
                        </Text>
                      ) : null}
                    </View>
                    <Link
                      href={
                        `/store/${encodeURIComponent(slug)}/products/${encodeURIComponent(
                          productId || "product"
                        )}` as any
                      }
                      asChild
                    >
                      <Pressable style={styles.secondaryButton}>
                        <Text style={styles.secondaryButtonText}>View Product</Text>
                      </Pressable>
                    </Link>
                  </View>
                );
              })}
            </AppCard>
          ) : null}

          {relatedLives.length ? (
            <AppCard>
              <Text style={styles.cardTitle}>Related Lives</Text>
              {relatedLives.map((live) => {
                const liveId = publicItemId(live);
                return (
                  <View
                    key={liveId || publicItemTitle(live, "Live")}
                    style={styles.linkedRow}
                  >
                    <View style={styles.linkedCopy}>
                      <Text style={styles.relatedName}>
                        {publicItemTitle(live, "Live")}
                      </Text>
                      {publicItemSummary(live) ? (
                        <Text style={styles.meta}>{publicItemSummary(live)}</Text>
                      ) : null}
                      {live?.scheduledStart ? (
                        <Text style={styles.meta}>
                          Starts: {String(live.scheduledStart)}
                        </Text>
                      ) : null}
                    </View>
                    <Link
                      href={
                        `/live-session?sessionId=${encodeURIComponent(liveId)}` as any
                      }
                      asChild
                    >
                      <Pressable style={styles.secondaryButton}>
                        <Text style={styles.secondaryButtonText}>Open Live</Text>
                      </Pressable>
                    </Link>
                  </View>
                );
              })}
            </AppCard>
          ) : null}

          {visibleCampaigns.length ? (
            <AppCard>
              <Text style={styles.cardTitle}>Promoted Course Campaigns</Text>
              <Text style={styles.meta}>
                Campaigns are advertising and outreach. Discussion stays in Forum/Q&A.
              </Text>
              {visibleCampaigns.map((campaign) => (
                <View
                  key={publicItemId(campaign) || publicItemTitle(campaign, "Campaign")}
                  style={styles.linkedRow}
                >
                  <View style={styles.linkedCopy}>
                    <Text style={styles.relatedName}>
                      {publicItemTitle(campaign, "Campaign")}
                    </Text>
                    {publicItemSummary(campaign) ? (
                      <Text style={styles.meta}>{publicItemSummary(campaign)}</Text>
                    ) : null}
                  </View>
                  <Link href={campaignHref(campaign) as any} asChild>
                    <Pressable style={styles.secondaryButton}>
                      <Text style={styles.secondaryButtonText}>Open Campaign</Text>
                    </Pressable>
                  </Link>
                </View>
              ))}
            </AppCard>
          ) : null}

          {relatedThreads.length ? (
            <AppCard>
              <Text style={styles.cardTitle}>Course Forum / Q&A</Text>
              <Text style={styles.meta}>
                Ask lesson, product, assignment, and replay questions in Forum/Q&A.
              </Text>
              {relatedThreads.map((thread) => {
                const threadId = publicItemId(thread);
                return (
                  <View
                    key={threadId || publicItemTitle(thread, "Discussion")}
                    style={styles.linkedRow}
                  >
                    <View style={styles.linkedCopy}>
                      <Text style={styles.relatedName}>
                        {publicItemTitle(thread, "Discussion")}
                      </Text>
                      {publicItemSummary(thread) ? (
                        <Text style={styles.meta}>{publicItemSummary(thread)}</Text>
                      ) : null}
                    </View>
                    <Link
                      href={
                        threadId
                          ? (`/forum/post?id=${encodeURIComponent(threadId)}` as any)
                          : ("/forum" as any)
                      }
                      asChild
                    >
                      <Pressable style={styles.secondaryButton}>
                        <Text style={styles.secondaryButtonText}>Open Q&A</Text>
                      </Pressable>
                    </Link>
                  </View>
                );
              })}
            </AppCard>
          ) : null}

          <AppCard>
            <Text style={styles.cardTitle}>More Options</Text>
            <View style={styles.actionRow}>
              <Link href={`/brands/${encodeURIComponent(slug)}` as any} asChild>
                <Pressable style={styles.secondaryButton}>
                  <Text style={styles.secondaryButtonText}>Legacy Profile</Text>
                </Pressable>
              </Link>
              <Link href="/courses" asChild>
                <Pressable style={styles.secondaryButton}>
                  <Text style={styles.secondaryButtonText}>Course Directory</Text>
                </Pressable>
              </Link>
            </View>
          </AppCard>
        </>
      )}
    </AppPage>
  );
}

function SpecRow({ label, value }: { label: string; value?: unknown }) {
  const { palette } = useAppTheme();
  const styles = useMemo(() => createStyles(palette), [palette]);
  if (value === null || value === undefined || value === "" || value === 0) return null;
  const display = Array.isArray(value) ? value.filter(Boolean).join(", ") : String(value);
  if (!display) return null;
  return (
    <View style={styles.specRow}>
      <Text style={styles.specLabel}>{label}</Text>
      <Text style={styles.specValue}>{display}</Text>
    </View>
  );
}

export function createStyles(palette: ThemePalette) {
  return StyleSheet.create({
    title: { color: palette.text, fontSize: 26, fontWeight: "800" },
    subtitle: { color: palette.textMuted, lineHeight: 20, marginTop: 4 },
    center: { alignItems: "center", gap: 8, justifyContent: "center", minHeight: 180 },
    error: { color: palette.danger, fontWeight: "800" },
    successTitle: { color: palette.success, fontSize: 18, fontWeight: "900" },
    canceledTitle: { color: palette.warning, fontSize: 18, fontWeight: "900" },
    feedback: {
      backgroundColor: palette.surfaceMuted,
      borderRadius: radius.card,
      color: palette.textSoft,
      marginBottom: 10,
      padding: 8
    },
    cardTitle: { color: palette.text, fontSize: 18, fontWeight: "800", marginBottom: 8 },
    courseHeroImage: {
      aspectRatio: 16 / 7,
      backgroundColor: palette.surfaceMuted,
      borderRadius: radius.card,
      marginBottom: 14,
      width: "100%"
    },
    bodyText: { color: palette.textSoft, lineHeight: 20, marginBottom: 10 },
    meta: { color: palette.textMuted, lineHeight: 19 },
    interests: { color: palette.link, fontSize: 12, fontWeight: "800" },
    price: { color: palette.success, fontSize: 18, fontWeight: "800", marginTop: 4 },
    badgeRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 },
    statusPill: {
      backgroundColor: palette.accentSoft,
      borderRadius: 999,
      color: palette.link,
      fontSize: 12,
      fontWeight: "800",
      paddingHorizontal: 10,
      paddingVertical: 5
    },
    actionRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 },
    primaryButton: {
      alignItems: "center",
      backgroundColor: palette.info,
      borderRadius: radius.card,
      paddingHorizontal: 14,
      paddingVertical: 10
    },
    primaryButtonText: { color: palette.accentText, fontWeight: "800" },
    secondaryButton: {
      alignItems: "center",
      backgroundColor: palette.surfaceMuted,
      borderColor: palette.border,
      borderRadius: radius.card,
      borderWidth: 1,
      paddingHorizontal: 12,
      paddingVertical: 9
    },
    secondaryButtonText: { color: palette.link, fontWeight: "800" },
    disabled: { opacity: 0.6 },
    specGrid: { gap: 8 },
    specRow: {
      borderColor: palette.border,
      borderRadius: radius.card,
      borderWidth: 1,
      gap: 4,
      padding: 10
    },
    specLabel: { color: palette.textMuted, fontSize: 12, fontWeight: "800" },
    specValue: { color: palette.text, lineHeight: 19 },
    linkedRow: {
      alignItems: "center",
      borderColor: palette.border,
      borderRadius: radius.card,
      borderWidth: 1,
      flexDirection: "row",
      gap: 12,
      justifyContent: "space-between",
      marginTop: 10,
      padding: 12
    },
    linkedCopy: { flex: 1, gap: 4 },
    relatedName: { color: palette.text, fontWeight: "800" }
  });
}
