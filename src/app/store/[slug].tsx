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

import { apiRequest } from "@/api/apiRequest";
import { purchaseIntentConceptById } from "@/config/commerceConceptTrials";
import { checkoutProduct } from "@/api/products";
import { fetchPublicStorefront } from "@/api/storefront";
import {
  recordCommercialAnalyticsEvent,
  type CommercialAnalyticsEvent
} from "@/api/commercialAnalytics";
import { useAuth } from "@/auth/AuthContext";
import { useStorefrontCheckoutReturn } from "@/hooks/useStorefrontCheckoutReturn";
import { useCheckoutAttempt } from "@/hooks/useCheckoutAttempt";
import AppPage from "@/components/layout/AppPage";
import ProductPurchaseIntentControl from "@/components/commercial/ProductPurchaseIntentControl";
import PurchaseIntentTrialCard from "@/components/commercial/PurchaseIntentTrialCard";
import {
  extractPublicCommercialPayload,
  publicGrowInterests,
  publicItemId,
  publicItemSummary,
  publicItemTitle,
  publicLinks
} from "@/utils/publicCommerce";
import { currentPublicUrl, sharePublicLink } from "@/utils/publicLinks";
import {
  parsePublicProductReturnPath,
  paymentStatusLoginPath,
  safeLoginPath
} from "@/utils/authReturnPath";
import { useAppTheme, type ThemePalette } from "@/theme/appTheme";
import { radius } from "@/theme/theme";
import { resolveImageUri } from "@/utils/photoUploads";
import {
  isDispensaryStorefront,
  isRegulatedCannabisProduct,
  publicInventorySummary,
  publicProductCanCheckout,
  publicProductExternalUrl,
  publicProductPickupAvailable,
  publicProductPickupInstructions
} from "@/utils/regulatedCommerce";

function money(product: any, storefront?: any) {
  const cents = Number(product?.priceCents || 0);
  if (cents > 0) return `$${(cents / 100).toFixed(2)}`;
  const price = Number(product?.price || 0);
  if (price > 0) return `$${price.toFixed(2)}`;
  return isDispensaryStorefront(storefront) || isRegulatedCannabisProduct(product)
    ? "Check dispensary for price"
    : "Free";
}

function productId(product: any) {
  return String(product?.id || product?._id || product?.productId || "");
}

async function openCheckoutUrl(url: string) {
  if (Platform.OS === "web" && typeof window !== "undefined" && window.location) {
    window.location.href = url;
    return;
  }
  await Linking.openURL(url);
}

function trackCommercialClick(payload: CommercialAnalyticsEvent) {
  void recordCommercialAnalyticsEvent(payload).catch(() => {
    // Click tracking should never block public storefront navigation.
  });
}

function campaignHref(campaign: any) {
  const id = publicItemId(campaign);
  return id ? `/feed?campaignId=${encodeURIComponent(id)}` : "/feed";
}

export default function PublicStorefrontRoute() {
  const params = useLocalSearchParams();
  if (Object.prototype.hasOwnProperty.call(params, "trialId")) {
    const slug = typeof params.slug === "string" ? params.slug : "";
    const trialId = typeof params.trialId === "string" ? params.trialId : "";
    return (
      <PublicTrialDestination
        key={JSON.stringify([slug, trialId])}
        slug={slug}
        trialId={trialId}
      />
    );
  }
  return <StorefrontOverview />;
}

function PublicTrialDestination({ slug, trialId }: { slug: string; trialId: string }) {
  const { palette } = useAppTheme();
  const styles = useMemo(() => createStyles(palette), [palette]);
  const [retry, setRetry] = useState(0);
  const [trial, setTrial] = useState<Record<string, unknown> | null>(null);
  const [status, setStatus] = useState<"loading" | "missing" | "failed">("loading");
  useEffect(() => {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || !/^[a-f0-9]{24}$/.test(trialId)) {
      setStatus("missing");
      return;
    }
    let current = true;
    void apiRequest(
      `/api/commercial/storefront/public/${encodeURIComponent(slug)}/trials/${trialId}`,
      {
        method: "GET",
        auth: false,
        retries: 0,
        timeoutMs: 15000,
        notifyTokenBalance: false,
        invalidateOn401: false,
        cache: "no-store"
      }
    ).then(
      (result) => {
        if (!current) return;
        const item = result?.trial;
        const concept = purchaseIntentConceptById(item?.conceptAssetId);
        if (
          result?.storefrontSlug !== slug ||
          item?.id !== trialId ||
          item?.trialType !== "purchase_intent_concept" ||
          item.status !== "active" ||
          item.publicTrial !== true ||
          item.itemForSale !== false ||
          item.saleEnabled !== false ||
          item.checkoutEnabled !== false ||
          item.responseCreatesOrder !== false ||
          item.inventoryAvailable !== 0 ||
          !Number.isFinite(item.candidatePrice) ||
          item.candidatePrice <= 0 ||
          typeof item.conceptTitle !== "string" ||
          !item.conceptTitle.trim() ||
          !concept ||
          concept.id !== item.conceptAssetId ||
          concept.artworkApprovalStatus !== "owner_approved" ||
          concept.rightsReviewStatus === "pending"
        ) {
          setStatus("missing");
          return;
        }
        setTrial(item);
      },
      (error) => {
        if (current) setStatus(error?.status === 404 ? "missing" : "failed");
      }
    );
    return () => {
      current = false;
    };
  }, [slug, trialId, retry]);

  return (
    <AppPage routeKey="store-public">
      {trial ? (
        <PurchaseIntentTrialCard trial={trial} />
      ) : status === "loading" ? (
        <ActivityIndicator accessibilityLabel="Loading trial" color={palette.accent} />
      ) : (
        <View style={styles.center}>
          <Text accessibilityRole="alert" style={styles.error}>
            {status === "missing"
              ? "This trial is no longer available."
              : "Unable to load this trial."}
          </Text>
          {status === "failed" && (
            <Pressable
              accessibilityRole="button"
              style={styles.secondaryButton}
              onPress={() => {
                setStatus("loading");
                setRetry((n) => n + 1);
              }}
            >
              <Text style={styles.secondaryButtonText}>Retry trial</Text>
            </Pressable>
          )}
        </View>
      )}
      <Link href="/products" asChild>
        <Pressable accessibilityRole="link" style={styles.secondaryButton}>
          <Text style={styles.secondaryButtonText}>Browse products and trials</Text>
        </Pressable>
      </Link>
    </AppPage>
  );
}

function StorefrontOverview() {
  const { palette } = useAppTheme();
  const styles = useMemo(() => createStyles(palette), [palette]);
  const params = useLocalSearchParams<{
    slug?: string;
    line?: string;
    checkout?: string;
    product?: string;
  }>();
  const auth = useAuth();
  const router = useRouter();
  const slug = useMemo(() => String(params.slug || "").trim(), [params.slug]);
  const selectedLineId = useMemo(() => String(params.line || "").trim(), [params.line]);
  const returnFeedHref = "/feed";
  const [busyId, setBusyId] = useState("");
  const readScope = useMemo(
    () => ({ slug, token: auth.token, userId: auth.user?.id, isAuthed: auth.isAuthed }),
    [slug, auth.token, auth.user?.id, auth.isAuthed]
  );
  const currentReadScope = useRef(readScope);
  currentReadScope.current = readScope;
  const readAttempt = useRef(0);
  const pendingRead = useRef<typeof readScope | null>(null);
  const [readState, setReadState] = useState({
    scope: readScope,
    loading: true,
    error: ""
  });
  const [snapshot, setSnapshot] = useState<{
    scope: typeof readScope;
    payload: ReturnType<typeof extractPublicCommercialPayload>;
  } | null>(null);
  const {
    storefront,
    products,
    productLines,
    courses,
    videos,
    lives,
    feedPosts,
    trials,
    forumThreads
  } = useMemo(
    () =>
      snapshot?.scope === readScope
        ? snapshot.payload
        : extractPublicCommercialPayload(null),
    [snapshot, readScope]
  );
  const loading = readState.scope !== readScope || readState.loading;
  const error = readState.scope === readScope ? readState.error : "";
  const [feedback, setFeedback] = useState("");
  const [storeCopy, setStoreCopy] = useState({ slug: "", message: "", fallback: "" });
  const copyAttempt = useRef(0);
  useEffect(() => {
    setStoreCopy({ slug: "", message: "", fallback: "" });
    return () => {
      copyAttempt.current += 1;
    };
  }, [slug]);
  const checkoutResult = String(params.checkout || "")
    .trim()
    .toLowerCase();
  const checkoutProductId = String(params.product || "").trim();
  const returnProduct = products.find((item) => productId(item) === checkoutProductId);
  const checkoutFeedback = useStorefrontCheckoutReturn(
    readScope,
    auth.isHydrating,
    checkoutResult,
    returnProduct ? checkoutProductId : ""
  );
  const paymentLogin =
    !auth.isAuthed && !auth.isHydrating && checkoutFeedback
      ? paymentStatusLoginPath(
          params,
          storefront?.slug,
          returnProduct?.id || returnProduct?._id || returnProduct?.productId,
          false
        )
      : "";
  const checkoutAttempt = useCheckoutAttempt([
    auth.token,
    auth.user?.id,
    auth.isAuthed,
    auth.isHydrating,
    slug,
    selectedLineId,
    storefront?.id || storefront?._id,
    storefront?.slug,
    products
  ]);

  const load = useCallback(async () => {
    if (currentReadScope.current !== readScope || pendingRead.current === readScope)
      return;
    const attempt = ++readAttempt.current;
    pendingRead.current = readScope;
    const isCurrent = () =>
      currentReadScope.current === readScope && readAttempt.current === attempt;
    setReadState({ scope: readScope, loading: true, error: "" });
    try {
      if (!slug) throw new Error("This store link is missing its address.");
      const res: any = await fetchPublicStorefront(slug);
      if (!isCurrent()) return;
      const payload = extractPublicCommercialPayload(res);
      if (
        !payload.storefront ||
        typeof payload.storefront !== "object" ||
        Array.isArray(payload.storefront)
      ) {
        throw new Error(
          "This storefront is unavailable. Try again or browse other stores."
        );
      }
      setSnapshot({ scope: readScope, payload });
      setReadState({ scope: readScope, loading: false, error: "" });
    } catch (err: any) {
      if (isCurrent())
        setReadState({
          scope: readScope,
          loading: false,
          error: err?.message || "Unable to load storefront."
        });
    } finally {
      if (isCurrent()) pendingRead.current = null;
    }
  }, [slug, readScope]);

  useEffect(() => {
    void load();
    return () => {
      readAttempt.current += 1;
      pendingRead.current = null;
    };
  }, [load]);

  useEffect(() => {
    if (!slug || !storefront) return;
    trackCommercialClick({
      eventType: "storefront_view",
      objectType: "storefront",
      objectId: storefront?.id || storefront?._id || slug,
      storefrontSlug: slug,
      source: "public_storefront",
      metadata: { growInterests: publicGrowInterests(storefront) }
    });
  }, [slug, storefront]);

  function productReturnPath(product: any) {
    const savedId = product?.id || product?._id || product?.productId;
    const savedSlug = storefront?.slug;
    return typeof savedId === "string" && typeof savedSlug === "string"
      ? parsePublicProductReturnPath(`/store/${savedSlug}/products/${savedId}`)
      : "";
  }

  async function buy(product: any) {
    if (auth.isHydrating) return;
    if (isRegulatedCannabisProduct(product)) {
      Alert.alert(
        "Licensed transfer required",
        "Cannabis products cannot be purchased through public checkout."
      );
      return;
    }
    if (!publicProductCanCheckout(product, storefront)) return;
    const id = productId(product);
    if (!id) return;
    if (!auth.isAuthed) {
      router.push(safeLoginPath(undefined, productReturnPath(product)) as any);
      return;
    }
    const attempt = checkoutAttempt.begin();
    if (!attempt) return;
    setBusyId(id);
    setFeedback("");
    trackCommercialClick({
      eventType: "product_checkout_click",
      objectType: "product",
      objectId: id,
      productId: id,
      storefrontSlug: slug,
      source: "public_storefront",
      metadata: { growInterests: publicGrowInterests(product) }
    });
    try {
      const checkout: any = await checkoutProduct(id, {
        returnPath: `/store/${encodeURIComponent(slug)}`
      });
      if (!checkoutAttempt.isCurrent(attempt)) return;
      const url = checkout?.url || checkout?.checkoutUrl || checkout?.data?.url;
      if (!url) {
        setFeedback("Checkout unavailable. The backend did not return a checkout URL.");
        Alert.alert("Checkout unavailable", "The backend did not return a checkout URL.");
        return;
      }
      await openCheckoutUrl(url);
      if (!checkoutAttempt.isCurrent(attempt)) return;
      setFeedback("Checkout started.");
    } catch (err: any) {
      if (!checkoutAttempt.isCurrent(attempt)) return;
      setFeedback(err?.message || "Unable to start checkout.");
      Alert.alert("Checkout failed", err?.message || "Unable to start checkout.");
    } finally {
      if (checkoutAttempt.finish(attempt)) setBusyId("");
    }
  }

  async function openExternalProduct(product: any) {
    const id = productId(product);
    const url = publicProductExternalUrl(product, storefront);
    if (!url) return;
    trackCommercialClick({
      eventType: "product_external_link_click",
      objectType: "product",
      objectId: id,
      productId: id,
      storefrontSlug: slug,
      targetUrl: String(url),
      source: "public_storefront",
      metadata: { growInterests: publicGrowInterests(product) }
    });
    await openCheckoutUrl(String(url));
  }

  async function shareStorefront() {
    try {
      const result = await sharePublicLink(
        storefront?.name || "GrowPath storefront",
        `/store/${slug}`,
        {
          description: storefront?.description,
          socialPreviewUrl: storefront?.socialPreviewUrl
        }
      );
      setFeedback(
        result.method === "web-clipboard"
          ? "Store link copied."
          : "Store link ready to share."
      );
    } catch (err: any) {
      setFeedback(err?.message || "Unable to share store link.");
    }
  }

  async function copyStoreLink() {
    const attempt = ++copyAttempt.current;
    // Rebuild the public store route, never the current checkout/filter query.
    const url = currentPublicUrl(`/store/${encodeURIComponent(slug)}`);
    setStoreCopy({ slug, message: "Copying store link…", fallback: url });
    try {
      const clipboard = (globalThis as any)?.navigator?.clipboard;
      if (typeof clipboard?.writeText !== "function") throw new Error("unavailable");
      await clipboard.writeText(url);
      if (attempt === copyAttempt.current) {
        setStoreCopy({ slug, message: "Store link copied.", fallback: "" });
      }
    } catch {
      if (attempt === copyAttempt.current) {
        setStoreCopy({
          slug,
          message: "Automatic copy is unavailable. Select and copy this store link:",
          fallback: url
        });
      }
    }
  }

  const links = publicLinks(storefront);
  const dispensaryStorefront = isDispensaryStorefront(storefront);
  const storefrontLocation = [
    storefront?.city,
    storefront?.stateCode || storefront?.state
  ]
    .map((value) => String(value || "").trim())
    .filter(Boolean)
    .join(", ");
  const storefrontImage = resolveImageUri(
    String(storefront?.bannerUrl || storefront?.logoUrl || "")
  );
  const visibleProducts = useMemo(() => {
    if (!selectedLineId) return products;
    return products.filter((product) => {
      const lineIds = [
        product?.productLineId,
        product?.linkedProductLineId,
        ...(Array.isArray(product?.productLineIds) ? product.productLineIds : []),
        ...(Array.isArray(product?.linkedProductLineIds)
          ? product.linkedProductLineIds
          : [])
      ]
        .filter(Boolean)
        .map((value) => String(value));
      return lineIds.includes(selectedLineId);
    });
  }, [products, selectedLineId]);

  return (
    <AppPage
      routeKey="store-public"
      header={
        <View>
          <Text accessibilityRole="header" aria-level={1} style={styles.title}>
            {storefront?.name || "Storefront"}
          </Text>
          {storefrontImage ? (
            <Image
              accessibilityLabel={`${storefront?.name || "Storefront"} storefront image`}
              resizeMode={storefront?.bannerUrl ? "cover" : "contain"}
              source={{ uri: storefrontImage }}
              style={styles.storefrontImage}
            />
          ) : null}
          <Text style={styles.subtitle}>
            {storefront?.description || "Published products"}
          </Text>
        </View>
      }
    >
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={palette.accent} />
          <Text style={styles.meta}>Loading storefront...</Text>
        </View>
      ) : error ? (
        <View style={styles.profilePanel}>
          <Text accessibilityRole="alert" style={styles.error}>
            {error}
          </Text>
          <Text style={styles.meta}>
            Store details could not be loaded. This does not mean the store has no
            products.
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Retry storefront"
            style={styles.secondaryButton}
            onPress={() => void load()}
          >
            <Text style={styles.secondaryButtonText}>Retry storefront</Text>
          </Pressable>
          <Link href="/store" asChild>
            <Pressable accessibilityRole="link" style={styles.secondaryButton}>
              <Text style={styles.secondaryButtonText}>Browse all stores</Text>
            </Pressable>
          </Link>
        </View>
      ) : (
        <>
          <View style={styles.profilePanel}>
            <Text style={styles.profileTitle}>Storefront profile</Text>
            <Text style={styles.meta}>
              This storefront is the public brand home base for products, courses, lives,
              campaigns, and Q&A. The legacy profile view remains available for extra
              public links.
            </Text>
            {dispensaryStorefront ? (
              <>
                {storefrontLocation ? (
                  <Text style={styles.location}>{storefrontLocation}</Text>
                ) : null}
                <Text style={styles.warning}>
                  Dispensary inventory is informational. GrowPath does not verify
                  licensing or process cannabis checkout; confirm eligibility on the
                  dispensary website or follow its in-store pickup instructions.
                </Text>
              </>
            ) : null}
            <Link href={`/brands/${encodeURIComponent(slug)}` as any} asChild>
              <Pressable style={styles.secondaryButton}>
                <Text style={styles.secondaryButtonText}>Open Legacy Profile</Text>
              </Pressable>
            </Link>
            <View style={styles.actionRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Share Store"
                style={styles.secondaryButton}
                onPress={shareStorefront}
              >
                <Text style={styles.secondaryButtonText}>Share Store</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Copy Store Link"
                style={styles.secondaryButton}
                onPress={copyStoreLink}
              >
                <Text style={styles.secondaryButtonText}>Copy Store Link</Text>
              </Pressable>
              <Link href={`/store?similarTo=${encodeURIComponent(slug)}` as any} asChild>
                <Pressable style={styles.secondaryButton}>
                  <Text style={styles.secondaryButtonText}>View Similar Storefronts</Text>
                </Pressable>
              </Link>
              <Link href={returnFeedHref as any} asChild>
                <Pressable style={styles.secondaryButton}>
                  <Text style={styles.secondaryButtonText}>Return to Campaigns</Text>
                </Pressable>
              </Link>
            </View>
            {storeCopy.slug === slug && storeCopy.message ? (
              <View>
                <Text accessibilityLiveRegion="polite" style={styles.feedback}>
                  {storeCopy.message}
                </Text>
                {storeCopy.fallback ? (
                  <Text
                    selectable
                    accessibilityLabel="Public store link"
                    style={styles.meta}
                  >
                    {storeCopy.fallback}
                  </Text>
                ) : null}
              </View>
            ) : null}
          </View>
          {links.length ? (
            <View style={styles.profilePanel}>
              <Text style={styles.profileTitle}>Public Links</Text>
              <View style={styles.actionRow}>
                {links.map((link) => (
                  <Pressable
                    key={`${link.label}-${link.url}`}
                    style={styles.secondaryButton}
                    onPress={() => {
                      trackCommercialClick({
                        eventType: "storefront_public_link_click",
                        objectType: "storefront",
                        storefrontSlug: slug,
                        targetUrl: link.url,
                        source: "public_storefront",
                        metadata: { label: link.label }
                      });
                      void openCheckoutUrl(link.url);
                    }}
                  >
                    <Text style={styles.secondaryButtonText}>{link.label}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ) : null}
          {checkoutFeedback ? <Text style={styles.feedback}>{checkoutFeedback}</Text> : null}
          {paymentLogin ? (
            <Pressable
              accessibilityRole="button"
              style={styles.secondaryButton}
              onPress={() => router.push(paymentLogin as any)}
            >
              <Text style={styles.secondaryButtonText}>Sign in to check payment</Text>
            </Pressable>
          ) : null}
          {feedback ? <Text style={styles.feedback}>{feedback}</Text> : null}
          {selectedLineId ? (
            <View style={styles.profilePanel}>
              <Text style={styles.profileTitle}>Filtered Product Line</Text>
              <Text style={styles.meta}>
                Showing products linked to {selectedLineId}.
              </Text>
              <Link href={`/store/${encodeURIComponent(slug)}` as any} asChild>
                <Pressable style={styles.secondaryButton}>
                  <Text style={styles.secondaryButtonText}>View All Products</Text>
                </Pressable>
              </Link>
            </View>
          ) : null}
          {productLines.length ? (
            <View style={styles.profilePanel}>
              <Text style={styles.profileTitle}>Product Lines</Text>
              <Text style={styles.meta}>
                Browse product families by use case, release timing, and grow interest.
              </Text>
              {productLines.slice(0, 4).map((line) => {
                const id = publicItemId(line);
                return (
                  <View
                    key={id || publicItemTitle(line, "Product line")}
                    style={styles.linkRow}
                  >
                    <View style={styles.productBody}>
                      <Text style={styles.productName}>
                        {publicItemTitle(line, "Product line")}
                      </Text>
                      {publicItemSummary(line) ? (
                        <Text style={styles.meta}>{publicItemSummary(line)}</Text>
                      ) : null}
                      {publicGrowInterests(line).length ? (
                        <Text style={styles.interests}>
                          Interests: {publicGrowInterests(line).join(", ")}
                        </Text>
                      ) : null}
                    </View>
                    <Link
                      href={
                        `/store/${encodeURIComponent(slug)}${
                          id ? `?line=${encodeURIComponent(id)}` : ""
                        }` as any
                      }
                      asChild
                    >
                      <Pressable style={styles.secondaryButton}>
                        <Text style={styles.secondaryButtonText}>Browse Line</Text>
                      </Pressable>
                    </Link>
                  </View>
                );
              })}
            </View>
          ) : null}
          {visibleProducts.length ? (
            visibleProducts.map((product) => {
              const id = productId(product);
              const regulatedCannabis = isRegulatedCannabisProduct(product);
              const canCheckout = publicProductCanCheckout(product, storefront);
              const externalUrl = publicProductExternalUrl(product, storefront);
              const pickupAvailable = publicProductPickupAvailable(product, storefront);
              const pickupInstructions = publicProductPickupInstructions(
                product,
                storefront
              );
              const productImage = resolveImageUri(
                String(product?.imageUrl || product?.images?.[0] || "")
              );
              return (
                <View key={id || product?.name} style={styles.product}>
                  {productImage ? (
                    <Image
                      accessibilityLabel={`${product?.name || "Product"} image`}
                      resizeMode="cover"
                      source={{ uri: productImage }}
                      style={styles.productImage}
                    />
                  ) : null}
                  <View style={styles.productMainRow}>
                    <View style={styles.productBody}>
                      <Text style={styles.productName}>{product?.name || "Product"}</Text>
                      {product?.description ? (
                        <Text style={styles.meta}>{product.description}</Text>
                      ) : null}
                      {publicGrowInterests(product).length ? (
                        <Text style={styles.interests}>
                          Interests: {publicGrowInterests(product).join(", ")}
                        </Text>
                      ) : null}
                      <Text style={styles.price}>{money(product, storefront)}</Text>
                      {dispensaryStorefront ? (
                        <Text style={styles.inventory}>
                          {publicInventorySummary(product)}
                        </Text>
                      ) : null}
                      {regulatedCannabis && dispensaryStorefront ? (
                        <Text style={styles.warning}>
                          No GrowPath checkout · open Details to check an approved legal
                          handoff or review in-store pickup information
                        </Text>
                      ) : regulatedCannabis ? (
                        <Text style={styles.warning}>
                          Catalog only · licensed commercial transfer required
                        </Text>
                      ) : null}
                      {pickupAvailable ? (
                        <Text style={styles.pickup}>
                          In-store pickup available
                          {pickupInstructions ? ` · ${pickupInstructions}` : ""}
                        </Text>
                      ) : null}
                    </View>
                    <View style={styles.productActions}>
                      <Link
                        href={
                          `/store/${encodeURIComponent(slug)}/products/${encodeURIComponent(
                            id || product?.slug || product?.name || "product"
                          )}` as any
                        }
                        asChild
                      >
                        <Pressable style={styles.secondaryButton}>
                          <Text style={styles.secondaryButtonText}>Details</Text>
                        </Pressable>
                      </Link>
                      {canCheckout ? (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Buy ${product?.name || "product"}`}
                          accessibilityState={{
                            disabled: Boolean(busyId) || auth.isHydrating,
                            busy: busyId === id
                          }}
                          style={[
                            styles.button,
                            (Boolean(busyId) || auth.isHydrating) && styles.disabled
                          ]}
                          disabled={Boolean(busyId) || auth.isHydrating}
                          onPress={() => buy(product)}
                        >
                          <Text style={styles.buttonText}>
                            {busyId === id ? "Opening..." : "Buy"}
                          </Text>
                        </Pressable>
                      ) : externalUrl ? (
                        <Pressable
                          accessibilityLabel={`Open external product ${product?.name || "product"}`}
                          style={styles.secondaryButton}
                          onPress={() => {
                            void openExternalProduct(product);
                          }}
                        >
                          <Text style={styles.secondaryButtonText}>
                            {dispensaryStorefront
                              ? "Dispensary Website"
                              : "External Link"}
                          </Text>
                        </Pressable>
                      ) : null}
                    </View>
                  </View>
                  {product?.purchaseIntentEnabled ? (
                    <ProductPurchaseIntentControl
                      compact
                      product={product}
                      returnPath={productReturnPath(product)}
                    />
                  ) : null}
                </View>
              );
            })
          ) : (
            <Text style={styles.meta}>
              {selectedLineId
                ? "No published products for this product line."
                : "No published products."}
            </Text>
          )}

          {courses.length ? (
            <View style={styles.profilePanel}>
              <Text style={styles.profileTitle}>Courses</Text>
              {courses.slice(0, 3).map((course) => {
                const id = publicItemId(course);
                const courseThumbnail = resolveImageUri(
                  String(
                    course?.thumbnailUrl || course?.bannerUrl || course?.imageUrl || ""
                  )
                );
                return (
                  <View
                    key={id || publicItemTitle(course, "Course")}
                    style={styles.linkRow}
                  >
                    {courseThumbnail ? (
                      <Image
                        accessibilityLabel={`${publicItemTitle(course, "Course")} thumbnail`}
                        resizeMode="cover"
                        source={{ uri: courseThumbnail }}
                        style={styles.courseThumbnail}
                      />
                    ) : null}
                    <View style={styles.productBody}>
                      <Text style={styles.productName}>
                        {publicItemTitle(course, "Course")}
                      </Text>
                      {publicItemSummary(course) ? (
                        <Text style={styles.meta}>{publicItemSummary(course)}</Text>
                      ) : null}
                      {publicGrowInterests(course).length ? (
                        <Text style={styles.interests}>
                          Interests: {publicGrowInterests(course).join(", ")}
                        </Text>
                      ) : null}
                    </View>
                    <Link
                      href={
                        `/store/${encodeURIComponent(slug)}/courses/${encodeURIComponent(
                          id || publicItemTitle(course, "course")
                        )}` as any
                      }
                      asChild
                    >
                      <Pressable style={styles.secondaryButton}>
                        <Text style={styles.secondaryButtonText}>Open Course</Text>
                      </Pressable>
                    </Link>
                  </View>
                );
              })}
            </View>
          ) : null}

          {videos.length ? (
            <View style={styles.profilePanel}>
              <Text style={styles.profileTitle}>Videos</Text>
              <Text style={styles.meta}>
                Watch published GrowPath videos from this brand, then follow or join the
                discussion from the video page.
              </Text>
              {videos.slice(0, 3).map((video) => {
                const id = publicItemId(video);
                const thumbnail = resolveImageUri(
                  String(video?.thumbnailUrl || video?.mediaSource?.thumbnailUrl || "")
                );
                return (
                  <View
                    key={id || publicItemTitle(video, "Video")}
                    style={styles.videoRow}
                  >
                    {thumbnail ? (
                      <Image
                        accessibilityLabel={`${publicItemTitle(video, "Video")} thumbnail`}
                        resizeMode="cover"
                        source={{ uri: thumbnail }}
                        style={styles.videoThumbnail}
                      />
                    ) : null}
                    <View style={styles.productBody}>
                      <Text style={styles.productName}>
                        {publicItemTitle(video, "Video")}
                      </Text>
                      {publicItemSummary(video) ? (
                        <Text style={styles.meta}>{publicItemSummary(video)}</Text>
                      ) : null}
                      {Number(video?.durationSeconds || 0) > 0 ? (
                        <Text style={styles.meta}>
                          {Math.max(1, Math.round(Number(video.durationSeconds) / 60))}{" "}
                          min
                        </Text>
                      ) : null}
                    </View>
                    <Link href={`/videos/${encodeURIComponent(id)}` as any} asChild>
                      <Pressable style={styles.secondaryButton}>
                        <Text style={styles.secondaryButtonText}>Watch Video</Text>
                      </Pressable>
                    </Link>
                  </View>
                );
              })}
            </View>
          ) : null}

          {lives.length ? (
            <View style={styles.profilePanel}>
              <Text style={styles.profileTitle}>Upcoming Lives</Text>
              <Text style={styles.meta}>
                RSVP, watch, or open replays from the public live-session surface.
              </Text>
              {lives.slice(0, 3).map((live) => {
                const id = publicItemId(live);
                return (
                  <View key={id || publicItemTitle(live, "Live")} style={styles.linkRow}>
                    <View style={styles.productBody}>
                      <Text style={styles.productName}>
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
                      {publicGrowInterests(live).length ? (
                        <Text style={styles.interests}>
                          Interests: {publicGrowInterests(live).join(", ")}
                        </Text>
                      ) : null}
                    </View>
                    <Link
                      href={`/live-session?sessionId=${encodeURIComponent(id)}` as any}
                      asChild
                    >
                      <Pressable style={styles.secondaryButton}>
                        <Text style={styles.secondaryButtonText}>Open Live</Text>
                      </Pressable>
                    </Link>
                  </View>
                );
              })}
            </View>
          ) : null}

          {feedPosts.length ? (
            <View style={styles.profilePanel}>
              <Text style={styles.profileTitle}>Promoted Campaigns</Text>
              <Text style={styles.meta}>
                Storefront campaigns are advertising and outreach. Open the linked
                Forum/Q&A when you want discussion or product support.
              </Text>
              {feedPosts.slice(0, 3).map((post) => (
                <View
                  key={publicItemId(post) || publicItemTitle(post, "Campaign")}
                  style={styles.linkRow}
                >
                  <View style={styles.productBody}>
                    <Text style={styles.productName}>
                      {publicItemTitle(post, "Campaign")}
                    </Text>
                    {publicItemSummary(post) ? (
                      <Text style={styles.meta}>{publicItemSummary(post)}</Text>
                    ) : null}
                    {publicGrowInterests(post).length ? (
                      <Text style={styles.interests}>
                        Interests: {publicGrowInterests(post).join(", ")}
                      </Text>
                    ) : null}
                  </View>
                  <Link href={campaignHref(post) as any} asChild>
                    <Pressable style={styles.secondaryButton}>
                      <Text style={styles.secondaryButtonText}>Open Campaign</Text>
                    </Pressable>
                  </Link>
                </View>
              ))}
            </View>
          ) : null}

          {trials.length ? (
            <View nativeID="product-trials" style={styles.profilePanel}>
              <Text style={styles.profileTitle}>Product Trial Proof</Text>
              {trials.slice(0, 3).map((trial) =>
                trial?.trialType === "purchase_intent_concept" ? (
                  <PurchaseIntentTrialCard
                    key={publicItemId(trial) || publicItemTitle(trial, "Trial")}
                    trial={trial}
                  />
                ) : (
                  <View
                    key={publicItemId(trial) || publicItemTitle(trial, "Trial")}
                    style={styles.linkRow}
                  >
                    <View style={styles.productBody}>
                      <Text style={styles.productName}>
                        {publicItemTitle(trial, "Trial")}
                      </Text>
                      {publicItemSummary(trial) ? (
                        <Text style={styles.meta}>{publicItemSummary(trial)}</Text>
                      ) : null}
                    </View>
                    <Text style={styles.statusPill}>{trial?.status || "trial"}</Text>
                  </View>
                )
              )}
            </View>
          ) : null}

          {forumThreads.length ? (
            <View style={styles.profilePanel}>
              <Text style={styles.profileTitle}>Forum / Q&A</Text>
              <Text style={styles.meta}>
                Discussion, support, and product questions live in Forum/Q&A instead of
                inside feed campaign placements.
              </Text>
              {forumThreads.slice(0, 3).map((thread) => {
                const threadId = publicItemId(thread);
                const threadHref = threadId
                  ? `/forum/post?id=${encodeURIComponent(threadId)}`
                  : "/forum";
                return (
                  <View
                    key={threadId || publicItemTitle(thread, "Discussion")}
                    style={styles.linkRow}
                  >
                    <View style={styles.productBody}>
                      <Text style={styles.productName}>
                        {publicItemTitle(thread, "Discussion")}
                      </Text>
                      {publicItemSummary(thread) ? (
                        <Text style={styles.meta}>{publicItemSummary(thread)}</Text>
                      ) : null}
                    </View>
                    <Link href={threadHref as any} asChild>
                      <Pressable style={styles.secondaryButton}>
                        <Text style={styles.secondaryButtonText}>Open Q&A</Text>
                      </Pressable>
                    </Link>
                  </View>
                );
              })}
            </View>
          ) : null}
        </>
      )}
    </AppPage>
  );
}

export function createStyles(palette: ThemePalette) {
  return StyleSheet.create({
    title: { color: palette.text, fontSize: 24, fontWeight: "800" },
    storefrontImage: {
      aspectRatio: 3,
      backgroundColor: palette.surfaceMuted,
      borderColor: palette.border,
      borderRadius: radius.card,
      borderWidth: 1,
      marginTop: 10,
      width: "100%"
    },
    subtitle: { color: palette.textMuted, marginTop: 4 },
    center: { alignItems: "center", gap: 8, justifyContent: "center", minHeight: 180 },
    error: { color: palette.danger, fontWeight: "700" },
    actionRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8
    },
    feedback: {
      backgroundColor: palette.surfaceMuted,
      borderRadius: radius.card,
      color: palette.textSoft,
      marginBottom: 10,
      padding: 8
    },
    meta: { color: palette.textMuted },
    interests: { color: palette.link, fontSize: 12, fontWeight: "800" },
    inventory: { color: palette.success, fontSize: 13, fontWeight: "900" },
    location: { color: palette.text, fontWeight: "900" },
    pickup: { color: palette.success, fontSize: 12, fontWeight: "800" },
    product: {
      backgroundColor: palette.surface,
      borderColor: palette.border,
      borderRadius: radius.card,
      borderWidth: 1,
      gap: 12,
      marginBottom: 10,
      padding: 12
    },
    productImage: {
      aspectRatio: 16 / 7,
      backgroundColor: palette.surfaceMuted,
      borderRadius: radius.card,
      width: "100%"
    },
    productMainRow: {
      alignItems: "center",
      flexDirection: "row",
      gap: 12,
      justifyContent: "space-between"
    },
    productBody: { flex: 1, gap: 4 },
    productActions: {
      alignItems: "flex-end",
      gap: 8
    },
    linkRow: {
      alignItems: "center",
      borderTopColor: palette.border,
      borderTopWidth: 1,
      flexDirection: "row",
      gap: 8,
      justifyContent: "space-between",
      paddingVertical: 10
    },
    productName: { color: palette.text, fontSize: 16, fontWeight: "800" },
    courseThumbnail: {
      backgroundColor: palette.surface,
      borderRadius: radius.card,
      height: 88,
      width: 118
    },
    videoRow: {
      alignItems: "center",
      borderTopColor: palette.border,
      borderTopWidth: 1,
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 10,
      paddingVertical: 10
    },
    videoThumbnail: {
      backgroundColor: palette.surface,
      borderRadius: radius.card,
      height: 88,
      width: 118
    },
    price: { color: palette.success, fontWeight: "800" },
    warning: { color: palette.warning, fontSize: 12, fontWeight: "800" },
    profilePanel: {
      backgroundColor: palette.surfaceMuted,
      borderColor: palette.border,
      borderRadius: radius.card,
      borderWidth: 1,
      gap: 8,
      marginBottom: 12,
      padding: 12
    },
    profileTitle: { color: palette.text, fontSize: 16, fontWeight: "800" },
    secondaryButton: {
      alignItems: "center",
      alignSelf: "flex-start",
      backgroundColor: palette.surfaceMuted,
      borderColor: palette.border,
      borderRadius: radius.card,
      borderWidth: 1,
      paddingHorizontal: 14,
      paddingVertical: 10
    },
    secondaryButtonText: { color: palette.link, fontWeight: "800" },
    statusPill: {
      backgroundColor: palette.accentSoft,
      borderRadius: 999,
      color: palette.link,
      fontSize: 12,
      fontWeight: "800",
      overflow: "hidden",
      paddingHorizontal: 10,
      paddingVertical: 5,
      textTransform: "capitalize"
    },
    button: {
      backgroundColor: palette.accent,
      borderRadius: radius.card,
      paddingHorizontal: 16,
      paddingVertical: 10
    },
    disabled: { opacity: 0.6 },
    buttonText: { color: palette.accentText, fontWeight: "800" }
  });
}
