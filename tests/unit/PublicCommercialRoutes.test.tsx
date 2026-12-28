import React from "react";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import { Alert, Linking } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";

import PublicBrandProfileRoute, {
  createStyles as createBrandProfileStyles
} from "@/app/brands/[slug]";
import PublicStorefrontRoute, {
  createStyles as createStorefrontStyles
} from "@/app/store/[slug]";
import PublicStorefrontAliasRoute from "@/app/storefront/[slug]";
import PublicProductRoute, {
  createStyles as createProductStyles
} from "@/app/store/[slug]/products/[productId]";
import PublicStorefrontProductAliasRoute from "@/app/storefront/[slug]/products/[productId]";
import PublicStorefrontCourseRoute, {
  createStyles as createCourseStyles
} from "@/app/store/[slug]/courses/[courseId]";
import PublicStorefrontCourseAliasRoute from "@/app/storefront/[slug]/courses/[courseId]";
import { getThemePalette } from "@/theme/appTheme";
import { currentPublicUrl } from "@/utils/publicLinks";

const mockFetchPublicStorefront = jest.fn();
const mockCheckPublicProductAccess = jest.fn();
const mockRecordCommercialAnalyticsEvent = jest.fn();
const mockStartCourseCheckout = jest.fn();
const mockPollCourseAccessStatus = jest.fn();
const mockSubmitProductPurchaseIntent = jest.fn();
const mockCheckoutView = jest.fn();
const mockGetProductPurchaseStatus = jest.fn();
const mockRequestProductRefund = jest.fn();
const mockReportProductPaymentIssue = jest.fn();
const mockUseAuth = jest.fn();
const mockRouterPush = jest.fn();
const mockLinkHrefs: string[] = [];
let mockRouteParams: Record<string, string> = {
  slug: "living-soil-labs",
  productId: "product-1",
  courseId: "course-1"
};

jest.mock("expo-router", () => {
  const React = require("react");
  return {
    Link: ({ children, href }: any) => {
      mockLinkHrefs.push(String(href));
      return React.createElement(React.Fragment, null, children);
    },
    useLocalSearchParams: () => mockRouteParams,
    useRouter: () => ({ push: mockRouterPush })
  };
});

jest.mock("@/components/layout/AppPage", () => {
  const React = require("react");
  const { Text, View } = require("react-native");
  return function MockAppPage({
    children,
    header,
    showBack = true,
    backFallbackHref
  }: any) {
    return React.createElement(
      View,
      null,
      showBack
        ? React.createElement(
            Text,
            { accessibilityRole: "link" },
            `Shared Back ${backFallbackHref}`
          )
        : null,
      header,
      children
    );
  };
});

jest.mock("@/components/layout/AppCard", () => {
  const React = require("react");
  const { View } = require("react-native");
  return function MockAppCard({ children }: any) {
    return React.createElement(View, null, children);
  };
});

jest.mock("@/api/storefront", () => ({
  fetchPublicStorefront: (...args: any[]) => mockFetchPublicStorefront(...args),
  checkPublicProductAccess: (...args: any[]) => mockCheckPublicProductAccess(...args)
}));

jest.mock("@/api/apiRequest", () => ({
  apiRequest: (...args: any[]) => mockCheckoutView(...args)
}));

jest.mock("@/api/products", () => ({
  getLatestProductCheckoutStatus: jest.requireActual("@/api/products").getLatestProductCheckoutStatus,
  checkoutProduct: jest.fn(),
  getProductPurchaseStatus: (...args: any[]) => mockGetProductPurchaseStatus(...args),
  reportProductPaymentIssue: (...args: any[]) => mockReportProductPaymentIssue(...args),
  requestProductRefund: (...args: any[]) => mockRequestProductRefund(...args),
  submitProductPurchaseIntent: (...args: any[]) =>
    mockSubmitProductPurchaseIntent(...args)
}));

jest.mock("@/api/coursePayments", () => ({
  pollCourseAccessStatus: (...args: any[]) => mockPollCourseAccessStatus(...args),
  startCourseCheckout: (...args: any[]) => mockStartCourseCheckout(...args)
}));

jest.mock("@/api/commercialAnalytics", () => ({
  recordCommercialAnalyticsEvent: (...args: any[]) =>
    mockRecordCommercialAnalyticsEvent(...args)
}));

jest.mock("@/auth/AuthContext", () => ({
  useAuth: () => mockUseAuth(),
  useOptionalAuth: () => mockUseAuth()
}));

jest.mock("@/components/ReportModal", () => () => null);

jest.mock("@/entitlements", () => ({
  useEntitlements: () => ({
    mode: "personal",
    ready: true
  })
}));

const publicPayload = {
  storefront: {
    name: "Living Soil Labs",
    description: "Purpose-built soil and nutrient products.",
    bannerUrl: "https://example.com/living-soil-banner.jpg",
    websiteUrl: "https://example.com",
    supportEmail: "support@example.com",
    growInterests: ["living soil", "dry amendments"],
    socialLinks: [{ label: "Instagram", url: "https://instagram.com/example" }]
  },
  products: [
    {
      id: "product-1",
      name: "Veg Mix",
      description: "Nitrogen-forward veg support.",
      imageUrl: "https://example.com/veg-mix.jpg",
      socialPreviewUrl:
        "https://api.growpathai.com/api/commercial/storefront/public/living-soil-labs/products/product-1/share?v=abc123",
      priceCents: 2500,
      productLineId: "line-1",
      unitSize: "5 lb bag",
      growInterests: ["living soil", "veg"],
      usageInstructions: "Topdress during veg and water in.",
      externalPurchaseUrl: "https://example.com/veg-mix",
      stripePriceId: "price_product_1",
      specs: {
        sourceTool: "dry-amendment-mix",
        npk: "3-1-1",
        guaranteedAnalysis: "N 3 / P2O5 1 / K2O 1",
        guaranteedAnalysisEstimate: { N: 3, P2O5: 1, K2O: 1 },
        elementalEstimate: { N: 3, P: 0.4364, K: 0.8301 },
        ingredients: ["Alfalfa meal", "Fish bone meal"],
        directions: "Topdress and water in.",
        applicationRate: "1 cup per cubic foot",
        releaseCurve: { summary: "fast nitrogen with slower phosphorus" },
        warnings: ["Estimated analysis; confirm final label and batch lot."]
      }
    },
    {
      id: "product-2",
      name: "Bloom Mix",
      description: "Flower support.",
      priceCents: 3200,
      productLineId: "line-2"
    },
    {
      id: "product-3",
      name: "External Clone Pack",
      description: "External preorder listing.",
      priceCents: 4200,
      productLineId: "line-2",
      externalPurchaseUrl: "https://example.com/clones"
    }
  ],
  productLines: [
    {
      id: "line-1",
      name: "Living Soil Line",
      publicSummary: "Base soils and dry amendments by stage.",
      growInterests: ["living soil", "dry amendments"]
    }
  ],
  courses: [
    {
      id: "course-1",
      title: "Using Veg Mix",
      summary: "A short setup course for the veg blend.",
      thumbnailUrl: "https://example.com/using-veg-mix-thumbnail.jpg",
      bannerUrl: "https://example.com/using-veg-mix-banner.jpg",
      growInterests: ["living soil", "product education"],
      linkedProductIds: ["product-1"],
      access: "paid",
      price: 29,
      stripePriceId: "price_course_1",
      skillLevel: "Beginner",
      moduleCount: 2,
      lessonCount: 5,
      documentCount: 1,
      videoCount: 3
    }
  ],
  videos: [
    {
      id: "video-1",
      title: "Build a soil bed",
      description: "A public storefront video.",
      thumbnailUrl: "https://example.com/soil-bed.jpg",
      durationSeconds: 305,
      visibility: "public"
    }
  ],
  lives: [
    {
      id: "live-1",
      title: "Veg Mix Live Demo",
      description: "Walk through the course recipe and product application.",
      relatedCourseId: "course-1",
      relatedProductId: "product-1",
      scheduledStart: "2026-08-01T18:00:00.000Z"
    }
  ],
  liveEvents: [
    {
      id: "live-1",
      title: "Veg Mix Live Demo",
      description: "Walk through the course recipe and product application.",
      relatedCourseId: "course-1",
      relatedProductId: "product-1",
      scheduledStart: "2026-08-01T18:00:00.000Z"
    }
  ],
  feedPosts: [
    {
      id: "post-1",
      title: "Trial update",
      summary: "Week three plants are pushing clean growth.",
      growInterests: ["living soil", "product trials"],
      linkedProductId: "product-1",
      linkedCourseId: "course-1"
    }
  ],
  trials: [
    {
      id: "trial-1",
      title: "Veg Mix Trial",
      summary: "Tracked vigor, pH stability, and response.",
      status: "active"
    }
  ],
  forumThreads: [
    {
      id: "thread-1",
      title: "Veg Mix Support",
      summary: "Ask use-rate and topdress questions.",
      linkedProductId: "product-1",
      linkedCourseId: "course-1"
    }
  ]
};

const paidProductPurchaseStatus = {
  productId: "product-1",
  recordId: "507f191e810c19729de86001",
  amountCents: 2500,
  currency: "usd",
  paymentStatus: "paid",
  checkoutStatus: "completed",
  fulfillmentStatus: "unfulfilled",
  refundStatus: "none",
  refundLifecycleStatus: "none",
  refundRequestStatus: "none",
  refundedAmountCents: 0,
  disputeStatus: "none",
  providerDisputeStatus: "none",
  disputeReportStatus: "none",
  connectRecoveryStatus: "not_attempted",
  inventoryStatus: "applied",
  accountingStatus: "applied"
};

describe("public commercial routes", () => {
  beforeEach(() => {
    mockFetchPublicStorefront.mockReset();
    mockCheckPublicProductAccess.mockReset();
    mockRecordCommercialAnalyticsEvent.mockReset();
    mockStartCourseCheckout.mockReset();
    mockPollCourseAccessStatus.mockReset();
    mockSubmitProductPurchaseIntent.mockReset();
    mockCheckoutView.mockReset();
    mockGetProductPurchaseStatus.mockReset();
    mockRequestProductRefund.mockReset();
    mockReportProductPaymentIssue.mockReset();
    mockUseAuth.mockReset();
    mockUseAuth.mockReturnValue({
      isAuthed: true,
      isHydrating: false,
      user: { id: "viewer-1" }
    });
    mockRouterPush.mockReset();
    jest.requireMock("@/api/products").checkoutProduct.mockReset();
    mockLinkHrefs.length = 0;
    mockRouteParams = {
      slug: "living-soil-labs",
      productId: "product-1",
      courseId: "course-1"
    };
    mockRecordCommercialAnalyticsEvent.mockResolvedValue({ success: true });
    mockStartCourseCheckout.mockResolvedValue({});
    mockPollCourseAccessStatus.mockResolvedValue({
      attempts: 1,
      snapshot: { enrolled: true, paymentStatus: "paid" },
      state: "confirmed"
    });
    mockSubmitProductPurchaseIntent.mockResolvedValue({
      response: "yes",
      summary: { yes: 5, maybe: 2, no: 1, total: 8 }
    });
    mockGetProductPurchaseStatus.mockImplementation(() => new Promise(() => {}));
    mockRequestProductRefund.mockResolvedValue({
      accepted: true,
      message: "Refund request recorded for GrowPath payment review."
    });
    mockReportProductPaymentIssue.mockResolvedValue({ accepted: true });
    mockFetchPublicStorefront.mockResolvedValue(publicPayload);
    mockCheckPublicProductAccess.mockResolvedValue({
      allowed: false,
      decision: "review_required",
      message: "No approved handoff is available for this route."
    });
  });

  describe("exact public trial destination", () => {
    const slug = "living-soil-labs";
    const first = "6123456789abcdef01234567";
    const second = "7123456789abcdef01234567";
    const reply = (id: string, title = "Selected older concept") => ({
      storefrontSlug: slug,
      trial: {
        id,
        conceptTitle: title,
        conceptAssetId: "growpathai-hat-circuit-leaf-midnight-purchase-intent-trial",
        trialType: "purchase_intent_concept",
        status: "active",
        candidatePrice: 34,
        publicTrial: true,
        itemForSale: false,
        saleEnabled: false,
        inventoryAvailable: 0,
        responseCreatesOrder: false,
        checkoutEnabled: false
      }
    });

    it("opens only the requested trial without a preview list, login or checkout", async () => {
      mockRouteParams = { slug, trialId: first };
      mockUseAuth.mockReturnValue({ isAuthed: false, isHydrating: false, user: null });
      mockCheckoutView.mockResolvedValue(reply(first));
      const ui = render(<PublicStorefrontRoute />);
      expect(await ui.findByText("Selected older concept")).toBeTruthy();
      expect(ui.getByText("Sign in to answer")).toBeTruthy();
      expect(mockCheckoutView).toHaveBeenCalledTimes(1);
      expect(mockCheckoutView).toHaveBeenCalledWith(
        "/api/commercial/storefront/public/" + slug + "/trials/" + first,
        expect.objectContaining({
          method: "GET",
          auth: false,
          notifyTokenBalance: false,
          invalidateOn401: false,
          retries: 0,
          cache: "no-store"
        })
      );
      expect(mockFetchPublicStorefront).not.toHaveBeenCalled();
      expect(mockRecordCommercialAnalyticsEvent).not.toHaveBeenCalled();
      expect(jest.requireMock("@/api/products").checkoutProduct).not.toHaveBeenCalled();
    });

    it("ignores the earlier trial reply when the requested trial changes", async () => {
      let finish!: (value: unknown) => void;
      mockRouteParams = { slug, trialId: first };
      mockCheckoutView
        .mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }))
        .mockResolvedValueOnce(reply(second, "Another concept"));
      const ui = render(<PublicStorefrontRoute />);
      mockRouteParams = { slug, trialId: second };
      ui.rerender(<PublicStorefrontRoute />);
      expect(await ui.findByText("Another concept")).toBeTruthy();
      await act(async () => { finish(reply(first)); });
      expect(ui.queryByText("Selected older concept")).toBeNull();
      expect(ui.getByText("Another concept")).toBeTruthy();
      expect(mockFetchPublicStorefront).not.toHaveBeenCalled();
    });

    it("never substitutes a different, unavailable or nonpublic trial", async () => {
      const good = reply(first);
      mockRouteParams = { slug, trialId: first };
      for (const result of [
        reply(second),
        { ...good, storefrontSlug: "another-store" },
        { ...good, trial: { ...good.trial, publicTrial: false } },
        { ...good, trial: { ...good.trial, checkoutEnabled: true } },
        { ...good, trial: { ...good.trial, conceptAssetId: "unknown" } },
        { ...good, trial: { ...good.trial, status: "archived" } }
      ]) {
        mockCheckoutView.mockResolvedValueOnce(result);
        const ui = render(<PublicStorefrontRoute />);
        expect(await ui.findByText("This trial is no longer available.")).toBeTruthy();
        expect(ui.queryByText("Selected older concept")).toBeNull();
        ui.unmount();
      }
      mockCheckoutView.mockRejectedValueOnce({ status: 404 });
      const page = render(<PublicStorefrontRoute />);
      expect(await page.findByText("This trial is no longer available.")).toBeTruthy();
      expect(page.queryByText("Retry trial")).toBeNull();
      expect(mockFetchPublicStorefront).not.toHaveBeenCalled();
    });

    it("refuses empty, repeated or malformed trial links before any request", async () => {
      for (const trialId of ["", "not-an-id", [first, second]]) {
        mockRouteParams = { slug, trialId: trialId as string };
        const ui = render(<PublicStorefrontRoute />);
        expect(await ui.findByText("This trial is no longer available.")).toBeTruthy();
        ui.unmount();
      }
      expect(mockCheckoutView).not.toHaveBeenCalled();
      expect(mockFetchPublicStorefront).not.toHaveBeenCalled();
    });

    it("retries a failed read against the same trial only on request", async () => {
      mockRouteParams = { slug, trialId: first };
      mockCheckoutView.mockRejectedValueOnce(new Error("private diagnostics"))
        .mockResolvedValueOnce(reply(first));
      const ui = render(<PublicStorefrontRoute />);
      expect(await ui.findByText("Unable to load this trial.")).toBeTruthy();
      expect(ui.queryByText(/private diagnostics/)).toBeNull();
      expect(mockCheckoutView).toHaveBeenCalledTimes(1);
      fireEvent.press(ui.getByText("Retry trial"));
      expect(await ui.findByText("Selected older concept")).toBeTruthy();
      expect(mockCheckoutView).toHaveBeenCalledTimes(2);
      expect(mockCheckoutView.mock.calls[1][0]).toBe(mockCheckoutView.mock.calls[0][0]);
      expect(mockFetchPublicStorefront).not.toHaveBeenCalled();
    });
  });

  describe("public store read recovery", () => {
    it("offers a read-only retry and directory return after failure without claiming an empty store", async () => {
      mockFetchPublicStorefront.mockRejectedValueOnce(
        new Error("Unable to reach the server.")
      );
      const screen = render(<PublicStorefrontRoute />);
      await screen.findByText("Unable to reach the server.");
      expect(screen.getByText("Browse all stores")).toBeTruthy();
      expect(mockLinkHrefs).toContain("/store");
      expect(screen.queryByText("Veg Mix")).toBeNull();
      expect(screen.queryByRole("button", { name: "Copy Store Link" })).toBeNull();
      expect(screen.getByText(/does not mean the store has no products/)).toBeTruthy();
      let resolveRead!: (value: any) => void;
      mockFetchPublicStorefront.mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveRead = resolve;
          })
      );
      const retry = screen.getByRole("button", { name: "Retry storefront" });
      act(() => {
        fireEvent.press(retry);
        fireEvent.press(retry);
      });
      expect(mockFetchPublicStorefront).toHaveBeenCalledTimes(2);
      expect(screen.getByText("Loading storefront...")).toBeTruthy();
      await act(async () => resolveRead(publicPayload));
      expect(screen.getByText("Veg Mix")).toBeTruthy();
      expect(screen.queryByText("Unable to reach the server.")).toBeNull();
      expect(jest.requireMock("@/api/products").checkoutProduct).not.toHaveBeenCalled();
      expect(mockSubmitProductPurchaseIntent).not.toHaveBeenCalled();
      expect(mockRequestProductRefund).not.toHaveBeenCalled();
    });

    it.each([null, {}, { storefront: [] }, { storefront: "not a store" }])(
      "keeps unavailable payload %p out of the public catalog",
      async (payload) => {
        mockFetchPublicStorefront.mockResolvedValue(payload);
        const screen = render(<PublicStorefrontRoute />);
        await screen.findByRole("button", { name: "Retry storefront" });
        expect(screen.queryByText("Storefront profile")).toBeNull();
        expect(mockRecordCommercialAnalyticsEvent).not.toHaveBeenCalled();
      }
    );

    it("finishes a missing-slug load with safe return guidance instead of spinning forever", async () => {
      mockRouteParams = {};
      const screen = render(<PublicStorefrontRoute />);
      await screen.findByText("This store link is missing its address.");
      expect(screen.getByText("Browse all stores")).toBeTruthy();
      expect(mockFetchPublicStorefront).not.toHaveBeenCalled();
      expect(screen.queryByText("Loading storefront...")).toBeNull();
    });

    it("discards the previous store's late response when the route changes", async () => {
      let finishOld!: (value: any) => void;
      mockFetchPublicStorefront.mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finishOld = resolve;
          })
      );
      const screen = render(<PublicStorefrontRoute />);
      mockRouteParams = { slug: "new-store" };
      mockFetchPublicStorefront.mockResolvedValue({
        storefront: { name: "New Store" },
        products: []
      });
      screen.rerender(<PublicStorefrontRoute />);
      await screen.findByText("New Store");
      await act(async () => finishOld(publicPayload));
      expect(screen.queryByText("Living Soil Labs")).toBeNull();
      expect(screen.queryByText("Veg Mix")).toBeNull();
      expect(mockRecordCommercialAnalyticsEvent).not.toHaveBeenCalledWith(
        expect.objectContaining({ storefrontSlug: "living-soil-labs" })
      );
    });

    it("removes the old store immediately while a new route is loading", async () => {
      const screen = render(<PublicStorefrontRoute />);
      await screen.findByText("Veg Mix");
      mockRouteParams = { slug: "new-store" };
      mockFetchPublicStorefront.mockImplementation(() => new Promise(() => {}));
      screen.rerender(<PublicStorefrontRoute />);
      expect(screen.queryByText("Living Soil Labs")).toBeNull();
      expect(screen.queryByText("Veg Mix")).toBeNull();
      expect(screen.getByText("Loading storefront...")).toBeTruthy();
    });

    it("does not reuse or accept late catalog data after an account/session change", async () => {
      let finishOld!: (value: any) => void;
      mockFetchPublicStorefront.mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finishOld = resolve;
          })
      );
      const screen = render(<PublicStorefrontRoute />);
      mockUseAuth.mockReturnValue({
        isAuthed: false,
        isHydrating: false,
        user: null,
        token: null
      });
      mockFetchPublicStorefront.mockRejectedValue(
        new Error("Current public read failed")
      );
      screen.rerender(<PublicStorefrontRoute />);
      await screen.findByText("Current public read failed");
      await act(async () => finishOld(publicPayload));
      expect(screen.queryByText("Veg Mix")).toBeNull();
      expect(screen.getByRole("button", { name: "Retry storefront" })).toBeTruthy();
    });

    it("ignores a late read after leaving the screen", async () => {
      let finishRead!: (value: any) => void;
      mockFetchPublicStorefront.mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finishRead = resolve;
          })
      );
      const screen = render(<PublicStorefrontRoute />);
      screen.unmount();
      await act(async () => finishRead(publicPayload));
      expect(mockRecordCommercialAnalyticsEvent).not.toHaveBeenCalled();
    });
  });


  describe("recipient product links", () => {
    const target = "507f191e810c19729de86001";
    const other = "507f191e810c19729de86002";
    const item = {
      ...publicPayload.products[0],
      id: target,
      socialPreviewUrl: undefined
    };
    const decoy = { ...item, id: other, name: "Different Mix", sku: target };

    function open(id: string, products: unknown[]) {
      mockRouteParams = { slug: "living-soil-labs", productId: id };
      mockFetchPublicStorefront.mockResolvedValue({
        ...publicPayload,
        storefront: { ...publicPayload.storefront, slug: "living-soil-labs" },
        products
      });
      return render(<PublicProductRoute />);
    }

    afterEach(() => {
      expect(jest.requireMock("@/api/products").checkoutProduct).not.toHaveBeenCalled();
      expect(mockSubmitProductPurchaseIntent).not.toHaveBeenCalled();
      expect(mockRouterPush).not.toHaveBeenCalled();
    });

    it("uses the exact product ID even when an earlier SKU matches it", async () => {
      const screen = open(target, [decoy, item]);
      expect(await screen.findByRole("header", { name: "Veg Mix" })).toBeTruthy();
      expect(mockGetProductPurchaseStatus).toHaveBeenCalledWith(target);
      expect(mockGetProductPurchaseStatus).not.toHaveBeenCalledWith(other);
    });

    it("does not substitute another SKU for a removed product link", async () => {
      const screen = open(target, [decoy]);
      expect(await screen.findByText("Product not found")).toBeTruthy();
      expect(mockGetProductPurchaseStatus).not.toHaveBeenCalled();
      expect(screen.queryByText("Share this product")).toBeNull();
    });

    it("leaves ambiguous names unresolved without loading a purchase", async () => {
      const screen = open("veg-mix", [item, { ...decoy, name: item.name }]);
      expect(await screen.findByText("Product not found")).toBeTruthy();
      expect(mockGetProductPurchaseStatus).not.toHaveBeenCalled();
    });

    it("does not resolve a missing field as the text undefined", async () => {
      const screen = open("undefined", [item]);
      expect(await screen.findByText("Product not found")).toBeTruthy();
      expect(mockGetProductPurchaseStatus).not.toHaveBeenCalled();
    });

    it("opens a unique name containing a literal percent sign", async () => {
      const screen = open("50% mix", [{ ...item, name: "50% Mix" }]);
      expect(await screen.findByRole("header", { name: "50% Mix" })).toBeTruthy();
      expect(mockGetProductPurchaseStatus).toHaveBeenCalledWith(target);
    });

    it("shares the resolved product ID from an old SKU link", async () => {
      const openUrl = jest.spyOn(Linking, "openURL").mockResolvedValue(true as any);
      try {
        const screen = open("old-sku", [{ ...item, sku: "old-sku" }]);
        fireEvent.press(await screen.findByRole("link", { name: "Share Veg Mix to Facebook" }));
        expect(openUrl).toHaveBeenCalledTimes(1);
        const link = decodeURIComponent(String(openUrl.mock.calls[0][0]));
        expect(link).toContain("/living-soil-labs/products/" + target + "/share");
        expect(link).not.toContain("old-sku");
      } finally {
        openUrl.mockRestore();
      }
    });
  });

  describe("public product read recovery", () => {
    it("retries one read and retains the store return without checkout or interest writes", async () => {
      mockFetchPublicStorefront.mockRejectedValueOnce(new Error("Product read failed"));
      const screen = render(<PublicProductRoute />);
      await screen.findByText("Product read failed");
      expect(screen.queryByText("Product not found")).toBeNull();
      expect(screen.getByText("All products from this store")).toBeTruthy();
      expect(mockLinkHrefs).toContain("/store/living-soil-labs");
      expect(screen.queryByRole("button", { name: "Buy Veg Mix" })).toBeNull();
      let finish!: (value: any) => void;
      mockFetchPublicStorefront.mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finish = resolve;
          })
      );
      const retry = screen.getByRole("button", { name: "Retry product" });
      act(() => {
        fireEvent.press(retry);
        fireEvent.press(retry);
      });
      expect(mockFetchPublicStorefront).toHaveBeenCalledTimes(2);
      expect(screen.getByText("Loading product...")).toBeTruthy();
      await act(async () => finish(publicPayload));
      expect(screen.getByRole("button", { name: "Buy Veg Mix" })).toBeTruthy();
      expect(jest.requireMock("@/api/products").checkoutProduct).not.toHaveBeenCalled();
      expect(mockSubmitProductPurchaseIntent).not.toHaveBeenCalled();
      expect(mockRequestProductRefund).not.toHaveBeenCalled();
    });

    it.each([null, {}, { storefront: [] }, { storefront: {}, products: {} }])(
      "does not call an unreadable catalog missing product: %p",
      async (payload) => {
        mockFetchPublicStorefront.mockResolvedValue(payload);
        const screen = render(<PublicProductRoute />);
        await screen.findByRole("button", { name: "Retry product" });
        expect(screen.queryByText("Product not found")).toBeNull();
        expect(mockRecordCommercialAnalyticsEvent).not.toHaveBeenCalled();
      }
    );

    it.each<Record<string, string>>([
      { productId: "product-1" },
      { slug: "living-soil-labs" }
    ])(
      "settles incomplete route %p without a request or endless loading",
      async (params) => {
        mockRouteParams = params;
        const screen = render(<PublicProductRoute />);
        await screen.findByRole("button", { name: "Retry product" });
        expect(screen.queryByText("Loading product...")).toBeNull();
        expect(mockFetchPublicStorefront).not.toHaveBeenCalled();
        expect(mockLinkHrefs).toContain(
          params.slug ? "/store/living-soil-labs" : "/store"
        );
      }
    );

    it("reserves not-found for a successfully loaded catalog", async () => {
      mockFetchPublicStorefront.mockResolvedValue({ storefront: {}, products: [] });
      const screen = render(<PublicProductRoute />);
      await screen.findByText("Product not found");
      expect(screen.queryByRole("button", { name: "Retry product" })).toBeNull();
    });

    it("discards late product reads after route changes", async () => {
      let finish!: (value: any) => void;
      mockFetchPublicStorefront.mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finish = resolve;
          })
      );
      const screen = render(<PublicProductRoute />);
      mockRouteParams = { slug: "new-store", productId: "new-product" };
      mockFetchPublicStorefront.mockRejectedValue(new Error("New read failed"));
      screen.rerender(<PublicProductRoute />);
      await screen.findByText("New read failed");
      await act(async () => finish(publicPayload));
      expect(screen.queryByText("Veg Mix")).toBeNull();
      expect(screen.getByText("New read failed")).toBeTruthy();
      expect(mockRecordCommercialAnalyticsEvent).not.toHaveBeenCalled();
    });

    it("hides the prior catalog immediately after a viewer session changes", async () => {
      const screen = render(<PublicProductRoute />);
      await screen.findByRole("button", { name: "Buy Veg Mix" });
      mockUseAuth.mockReturnValue({
        isAuthed: false,
        isHydrating: false,
        user: null,
        token: null
      });
      mockFetchPublicStorefront.mockImplementation(() => new Promise(() => {}));
      screen.rerender(<PublicProductRoute />);
      expect(screen.queryByRole("button", { name: "Buy Veg Mix" })).toBeNull();
      expect(screen.queryByText("Living Soil Labs")).toBeNull();
      expect(screen.getByText("Loading product...")).toBeTruthy();
    });

    it("ignores a read completed after leaving the product screen", async () => {
      let finish!: (value: any) => void;
      mockFetchPublicStorefront.mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finish = resolve;
          })
      );
      const screen = render(<PublicProductRoute />);
      screen.unmount();
      await act(async () => finish(publicPayload));
      expect(mockRecordCommercialAnalyticsEvent).not.toHaveBeenCalled();
    });
  });

  describe("public store copy fallback", () => {
    const originalNavigator = Object.getOwnPropertyDescriptor(globalThis, "navigator");
    const writeText = jest.fn();
    const share = jest.fn();
    beforeEach(() => {
      writeText.mockReset().mockResolvedValue(undefined);
      share.mockReset();
      Object.defineProperty(globalThis, "navigator", {
        configurable: true,
        value: { clipboard: { writeText }, share }
      });
    });
    afterEach(() => {
      if (originalNavigator)
        Object.defineProperty(globalThis, "navigator", originalNavigator);
      else delete (globalThis as any).navigator;
    });

    it("exposes named buttons and copies only the public store route after a click", async () => {
      mockRouteParams.line = "private-filter";
      mockRouteParams.product = "product-1";
      const screen = render(<PublicStorefrontRoute />);
      await screen.findByRole("button", { name: "Share Store" });
      expect(writeText).not.toHaveBeenCalled();
      fireEvent.press(screen.getByRole("button", { name: "Copy Store Link" }));
      await screen.findByText("Store link copied.");
      expect(writeText).toHaveBeenCalledWith(currentPublicUrl("/store/living-soil-labs"));
      expect(share).not.toHaveBeenCalled();
      expect(jest.requireMock("@/api/products").checkoutProduct).not.toHaveBeenCalled();
    });

    it.each(["missing", "denied"])(
      "offers a selectable URL when clipboard is %s",
      async (mode) => {
        if (mode === "missing") delete (globalThis as any).navigator.clipboard;
        else writeText.mockRejectedValue(new Error("denied"));
        const screen = render(<PublicStorefrontRoute />);
        fireEvent.press(await screen.findByRole("button", { name: "Copy Store Link" }));
        await screen.findByText(
          "Automatic copy is unavailable. Select and copy this store link:"
        );
        expect(screen.getByLabelText("Public store link").props.selectable).toBe(true);
        expect(
          screen.getByText(currentPublicUrl("/store/living-soil-labs"))
        ).toBeTruthy();
        expect(screen.queryByText("Store link copied.")).toBeNull();
        expect(share).not.toHaveBeenCalled();
      }
    );

    it("ignores an old copy completion after changing stores", async () => {
      let finish!: () => void;
      writeText.mockImplementationOnce(
        () =>
          new Promise<void>((resolve) => {
            finish = resolve;
          })
      );
      const screen = render(<PublicStorefrontRoute />);
      fireEvent.press(await screen.findByRole("button", { name: "Copy Store Link" }));
      expect(screen.getByText("Copying store link…")).toBeTruthy();
      mockRouteParams.slug = "another-store";
      screen.rerender(<PublicStorefrontRoute />);
      await screen.findByRole("button", { name: "Copy Store Link" });
      await act(async () => {
        finish();
      });
      expect(screen.queryByText("Store link copied.")).toBeNull();
      expect(screen.queryByLabelText("Public store link")).toBeNull();
    });
  });

  it("uses the active Night palette across public storefront routes", () => {
    const palette = getThemePalette("night", "light");
    const brandStyles = createBrandProfileStyles(palette);
    const storefrontStyles = createStorefrontStyles(palette);
    const productStyles = createProductStyles(palette);
    const courseStyles = createCourseStyles(palette);

    expect(brandStyles.title.color).toBe(palette.text);
    expect(brandStyles.feedback.backgroundColor).toBe(palette.surfaceMuted);
    expect(brandStyles.secondaryButton).toEqual(
      expect.objectContaining({
        backgroundColor: palette.surfaceMuted,
        borderColor: palette.border
      })
    );
    expect(brandStyles.primaryButton.backgroundColor).toBe(palette.accent);
    expect(brandStyles.statusPill.backgroundColor).toBe(palette.accentSoft);

    expect(storefrontStyles.product).toEqual(
      expect.objectContaining({
        backgroundColor: palette.surface,
        borderColor: palette.border
      })
    );
    expect(storefrontStyles.profilePanel).toEqual(
      expect.objectContaining({
        backgroundColor: palette.surfaceMuted,
        borderColor: palette.border
      })
    );
    expect(storefrontStyles.button.backgroundColor).toBe(palette.accent);
    expect(storefrontStyles.warning.color).toBe(palette.warning);

    expect(productStyles.cardTitle.color).toBe(palette.text);
    expect(productStyles.feedback.backgroundColor).toBe(palette.surfaceMuted);
    expect(productStyles.specRow.borderColor).toBe(palette.border);
    expect(productStyles.primaryButton.backgroundColor).toBe(palette.accent);
    expect(productStyles.secondaryButton.backgroundColor).toBe(palette.surfaceMuted);
    expect(productStyles.linePanel.borderColor).toBe(palette.border);

    expect(courseStyles.error.color).toBe(palette.danger);
    expect(courseStyles.successTitle.color).toBe(palette.success);
    expect(courseStyles.canceledTitle.color).toBe(palette.warning);
    expect(courseStyles.statusPill.backgroundColor).toBe(palette.accentSoft);
    expect(courseStyles.primaryButton.backgroundColor).toBe(palette.info);
    expect(courseStyles.secondaryButton.backgroundColor).toBe(palette.surfaceMuted);
    expect(courseStyles.linkedRow.borderColor).toBe(palette.border);
  });

  it("loads a public brand profile with a store link", async () => {
    const screen = render(<PublicBrandProfileRoute />);

    await waitFor(() =>
      expect(mockFetchPublicStorefront).toHaveBeenCalledWith("living-soil-labs")
    );
    expect(screen.getByText("Living Soil Labs")).toBeTruthy();
    expect(screen.getByText("Go to Store")).toBeTruthy();
    expect(screen.getByText("Share Profile")).toBeTruthy();
    expect(screen.getByText("View Similar Brands")).toBeTruthy();
    expect(screen.getByText("Return to Campaigns")).toBeTruthy();
    expect(mockLinkHrefs).toContain("/feed");
    expect(mockLinkHrefs).toContain("/forum/post?id=thread-1");
    expect(mockLinkHrefs).not.toContain("/home/personal/community");
    expect(mockLinkHrefs).not.toContain("/home/personal/forum");
    expect(screen.getByText("Website")).toBeTruthy();
    expect(screen.getByText("Support Email")).toBeTruthy();
    expect(screen.getByText("Instagram")).toBeTruthy();
    expect(screen.getByText("Product Lines")).toBeTruthy();
    expect(screen.getByText("Living Soil Line")).toBeTruthy();
    expect(screen.getByText("Interests: living soil, dry amendments")).toBeTruthy();
    expect(screen.getByText("Browse Line")).toBeTruthy();
    expect(screen.getAllByText("Veg Mix").length).toBeGreaterThan(0);
    expect(screen.getByText("Interests: living soil, veg")).toBeTruthy();
    expect(screen.getAllByText("Details").length).toBeGreaterThan(0);
    expect(screen.getByText("Using Veg Mix")).toBeTruthy();
    expect(screen.getByText("Interests: living soil, product education")).toBeTruthy();
    expect(mockLinkHrefs).toContain("/store/living-soil-labs/courses/course-1");
    expect(screen.getByText("Trial update")).toBeTruthy();
    expect(screen.getByText("Interests: living soil, product trials")).toBeTruthy();
    expect(screen.getByText("Promoted Campaigns")).toBeTruthy();
    expect(screen.getByText("Open Campaign")).toBeTruthy();
    expect(mockLinkHrefs).toContain("/feed?campaignId=post-1");
    expect(screen.getByText("Veg Mix Trial")).toBeTruthy();
    expect(screen.getByText("Veg Mix Support")).toBeTruthy();
    await waitFor(() =>
      expect(mockRecordCommercialAnalyticsEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          eventType: "brand_profile_view",
          storefrontSlug: "living-soil-labs",
          source: "public_brand_profile",
          metadata: { growInterests: ["living soil", "dry amendments"] }
        })
      )
    );
  });

  it("loads a public storefront with storefront-first profile copy", async () => {
    const screen = render(<PublicStorefrontRoute />);

    await waitFor(() =>
      expect(mockFetchPublicStorefront).toHaveBeenCalledWith("living-soil-labs")
    );
    expect(screen.getByRole("header", { name: "Living Soil Labs" })).toHaveProp(
      "aria-level",
      1
    );
    expect(
      screen.getByLabelText("Living Soil Labs storefront image").props.source
    ).toEqual({ uri: "https://example.com/living-soil-banner.jpg" });
    expect(screen.getByText("Purpose-built soil and nutrient products.")).toBeTruthy();
    expect(screen.getByText("Storefront profile")).toBeTruthy();
    expect(screen.getByText("Open Legacy Profile")).toBeTruthy();
    expect(screen.getByText("Share Store")).toBeTruthy();
    expect(screen.getByText("View Similar Storefronts")).toBeTruthy();
    expect(screen.getByText("Return to Campaigns")).toBeTruthy();
    expect(screen.getByText("Website")).toBeTruthy();
    expect(screen.getByText("Support Email")).toBeTruthy();
    expect(screen.getByText("Instagram")).toBeTruthy();
    expect(screen.getByText("Product Lines")).toBeTruthy();
    expect(screen.getByText("Living Soil Line")).toBeTruthy();
    expect(screen.getByText("Browse Line")).toBeTruthy();
    expect(screen.getAllByText("Veg Mix").length).toBeGreaterThan(0);
    expect(screen.getByText("Interests: living soil, veg")).toBeTruthy();
    expect(screen.getByText("$25.00")).toBeTruthy();
    expect(screen.getByLabelText("Veg Mix image").props.source).toEqual({
      uri: "https://example.com/veg-mix.jpg"
    });
    expect(screen.getAllByText("Details").length).toBeGreaterThan(0);
    expect(screen.getByLabelText("Buy Veg Mix")).toBeTruthy();
    expect(screen.queryByLabelText("Buy Bloom Mix")).toBeNull();
    expect(
      screen.getByLabelText("Open external product External Clone Pack")
    ).toBeTruthy();
    expect(screen.getByText("Using Veg Mix")).toBeTruthy();
    expect(screen.getByLabelText("Using Veg Mix thumbnail").props.source).toEqual({
      uri: "https://example.com/using-veg-mix-thumbnail.jpg"
    });
    expect(screen.getByText("Interests: living soil, product education")).toBeTruthy();
    expect(mockLinkHrefs).toContain("/store/living-soil-labs/courses/course-1");
    expect(screen.getByText("Videos")).toBeTruthy();
    expect(screen.getByText("Build a soil bed")).toBeTruthy();
    expect(screen.getByText("5 min")).toBeTruthy();
    expect(screen.getByLabelText("Build a soil bed thumbnail").props.source).toEqual({
      uri: "https://example.com/soil-bed.jpg"
    });
    expect(screen.getByText("Watch Video")).toBeTruthy();
    expect(mockLinkHrefs).toContain("/videos/video-1");
    expect(screen.getByText("Upcoming Lives")).toBeTruthy();
    expect(screen.getByText("Veg Mix Live Demo")).toBeTruthy();
    expect(screen.getByText("Open Live")).toBeTruthy();
    expect(mockLinkHrefs).toContain("/live-session?sessionId=live-1");
    expect(screen.getByText("Promoted Campaigns")).toBeTruthy();
    expect(screen.getByText("Trial update")).toBeTruthy();
    expect(screen.getByText("Interests: living soil, product trials")).toBeTruthy();
    expect(screen.getByText("Open Campaign")).toBeTruthy();
    expect(mockLinkHrefs).toContain("/feed?campaignId=post-1");
    expect(screen.getByText("Veg Mix Trial")).toBeTruthy();
    expect(screen.getByText("Forum / Q&A")).toBeTruthy();
    expect(screen.getByText("Veg Mix Support")).toBeTruthy();
    expect(screen.getByText("Open Q&A")).toBeTruthy();
    expect(mockLinkHrefs).toContain("/forum/post?id=thread-1");
    expect(mockLinkHrefs).not.toContain("/home/personal/forum");
    await waitFor(() =>
      expect(mockRecordCommercialAnalyticsEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          eventType: "storefront_view",
          storefrontSlug: "living-soil-labs",
          source: "public_storefront",
          metadata: { growInterests: ["living soil", "dry amendments"] }
        })
      )
    );
  });

  describe("ordinary storefront card Buy sign-in return", () => {
    const savedProductId = "507f191e810c19729de86001";
    const savedStorefront = { ...publicPayload.storefront, slug: "living-soil-labs" };
    const savedProduct = { ...publicPayload.products[0], id: savedProductId };
    const loginPath = `/login?next=${encodeURIComponent(
      `/store/living-soil-labs/products/${savedProductId}`
    )}`;

    function expectNoCheckout() {
      expect(jest.requireMock("@/api/products").checkoutProduct).not.toHaveBeenCalled();
      expect(mockRecordCommercialAnalyticsEvent).not.toHaveBeenCalledWith(
        expect.objectContaining({ eventType: "product_checkout_click" })
      );
      expect(mockSubmitProductPurchaseIntent).not.toHaveBeenCalled();
    }

    beforeEach(() => {
      mockUseAuth.mockReturnValue({ isAuthed: false, isHydrating: false, user: null });
      mockRouteParams = { slug: "requested-store-alias" };
      mockFetchPublicStorefront.mockResolvedValue({
        ...publicPayload,
        storefront: savedStorefront,
        products: [savedProduct]
      });
    });

    it.each(["id", "_id", "productId"])(
      "returns signed-out Buy to the canonical detail using stored %s, not aliases",
      async (field: string) => {
        mockFetchPublicStorefront.mockResolvedValue({
          ...publicPayload,
          storefront: savedStorefront,
          products: [
            { ...savedProduct, id: undefined, [field]: savedProductId, slug: "veg-mix" }
          ]
        });
        const screen = render(<PublicStorefrontRoute />);
        const buy = await screen.findByRole("button", { name: "Buy Veg Mix" });
        expectNoCheckout();
        expect(mockRouterPush).not.toHaveBeenCalled();
        fireEvent.press(buy);

        expect(mockRouterPush).toHaveBeenCalledTimes(1);
        expect(mockRouterPush).toHaveBeenCalledWith(loginPath);
        expectNoCheckout();
      }
    );

    it.each([
      ["missing stored slug", undefined, savedProductId],
      ["array product id", "living-soil-labs", [savedProductId]]
    ])(
      "uses plain sign-in for %s without making a checkout",
      async (_case: unknown, savedSlug: unknown, savedId: unknown) => {
        mockFetchPublicStorefront.mockResolvedValue({
          ...publicPayload,
          storefront: { ...savedStorefront, slug: savedSlug },
          products: [{ ...savedProduct, id: savedId }]
        });
        const screen = render(<PublicStorefrontRoute />);
        fireEvent.press(await screen.findByRole("button", { name: "Buy Veg Mix" }));

        expect(mockRouterPush).toHaveBeenCalledWith("/login");
        expectNoCheckout();
      }
    );

    it.each([false, true])(
      "blocks the card Buy handler during hydration when isAuthed is %s",
      async (isAuthed: boolean) => {
        mockUseAuth.mockReturnValue({ isAuthed, isHydrating: true, user: null });
        const screen = render(<PublicStorefrontRoute />);
        const buy = await screen.findByRole("button", { name: "Buy Veg Mix" });
        expect(buy).toBeDisabled();
        expect(buy).toHaveProp("accessibilityState", { disabled: true, busy: false });
        fireEvent.press(buy);
        const handler = screen.UNSAFE_root.findAll(
          (node: { props: { accessibilityLabel?: string; onPress?: unknown } }) =>
            node.props.accessibilityLabel === "Buy Veg Mix" &&
            typeof node.props.onPress === "function"
        )[0].props.onPress;
        await act(async () => handler());

        expect(mockRouterPush).not.toHaveBeenCalled();
        expectNoCheckout();
      }
    );

    it("requires a fresh card Buy after login and keeps the signed-in storefront return", async () => {
      const checkout = jest.requireMock("@/api/products").checkoutProduct;
      checkout.mockResolvedValue({ url: "https://checkout.example.com/session" });
      const openUrlSpy = jest.spyOn(Linking, "openURL").mockResolvedValue(true as any);
      const screen = render(<PublicStorefrontRoute />);
      fireEvent.press(await screen.findByRole("button", { name: "Buy Veg Mix" }));
      expect(mockRouterPush).toHaveBeenCalledWith(loginPath);

      mockUseAuth.mockReturnValue({
        isAuthed: true,
        isHydrating: false,
        user: { id: "viewer-1" }
      });
      screen.rerender(<PublicStorefrontRoute />);
      expectNoCheckout();
      expect(mockRouterPush).toHaveBeenCalledTimes(1);
      fireEvent.press(await screen.findByRole("button", { name: "Buy Veg Mix" }));
      await waitFor(() =>
        expect(openUrlSpy).toHaveBeenCalledWith("https://checkout.example.com/session")
      );

      expect(checkout).toHaveBeenCalledTimes(1);
      expect(checkout).toHaveBeenCalledWith(savedProductId, {
        returnPath: "/store/requested-store-alias"
      });
      expect(mockRecordCommercialAnalyticsEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          eventType: "product_checkout_click",
          productId: savedProductId,
          storefrontSlug: "requested-store-alias",
          source: "public_storefront"
        })
      );
      expect(mockRouterPush).toHaveBeenCalledTimes(1);
      expect(screen.getByText("Checkout started.")).toBeTruthy();
    });

    it.each(["purchaseIntentEnabled", "regulatedCannabis"])(
      "does not expose card Buy for %s products while signed out",
      async (flag: string) => {
        mockFetchPublicStorefront.mockResolvedValue({
          ...publicPayload,
          storefront: savedStorefront,
          products: [{ ...savedProduct, [flag]: true }]
        });
        const screen = render(<PublicStorefrontRoute />);
        await screen.findByText("Veg Mix");

        expect(screen.queryByRole("button", { name: "Buy Veg Mix" })).toBeNull();
        expect(mockRouterPush).not.toHaveBeenCalled();
        expectNoCheckout();
      }
    );
  });

  describe("storefront checkout return", () => {
    // Synthetic responses captured from the signed, mounted API.
    const pending = {"view":"latest_checkout","productId":"6b2b85ae71177489a15c8f78","paymentStatus":"pending","fulfillmentStatus":null};
    const previous = {"productId":"6b2b85ae71177489a15c8f78","recordId":"6b2b85ae71177489a15c8f79","amountCents":2500,"currency":"usd","paymentStatus":"paid","checkoutStatus":"completed","fulfillmentStatus":"fulfilled","refundStatus":"none","refundLifecycleStatus":"none","refundedAmountCents":0,"refundRequestStatus":"none","disputeStatus":"none","providerDisputeStatus":"none","disputeReportStatus":"none","connectRecoveryStatus":"not_attempted","inventoryStatus":"not_required","accountingStatus":"applied"};
    const failed = {"view":"latest_checkout","productId":"6b2b85ae71177489a15c8f78","paymentStatus":"failed","fulfillmentStatus":null};
    const expired = {"view":"latest_checkout","productId":"6b2b85ae71177489a15c8f78","paymentStatus":"expired","fulfillmentStatus":null};
    const unmatched = {"view":"latest_checkout","productId":"6b2b85ae71177489a15c8f78","paymentStatus":"unverified","fulfillmentStatus":null};
    const paid = {"view":"latest_checkout","productId":"6b2b85ae71177489a15c8f78","paymentStatus":"paid","fulfillmentStatus":"unfulfilled"};
    const unavailable = "We couldn't verify your latest checkout. Check your orders before paying again.";
    const paidMessage = "Your latest checkout for this product is paid. Check your order for fulfillment details.";

    beforeEach(() => {
      mockRouteParams = {
        ...mockRouteParams,
        productId: pending.productId,
        product: pending.productId,
        checkout: "success"
      };
      mockFetchPublicStorefront.mockResolvedValue({
        ...publicPayload,
        products: [{ ...publicPayload.products[0], id: pending.productId }]
      });
      mockGetProductPurchaseStatus.mockResolvedValue(previous);
    });

    afterEach(() => {
      expect(jest.requireMock("@/api/products").checkoutProduct).not.toHaveBeenCalled();
    });

    it.each(["store", "product"])("offers payment status login without a purchase on %s", async (surface) => {
      const detail = surface === "product";
      const id = pending.productId;
      mockRouteParams = {
        slug: "living-soil-labs",
        checkout: "success",
        product: id,
        ...(detail ? { productId: id } : {})
      };
      mockFetchPublicStorefront.mockResolvedValue({
        ...publicPayload,
        storefront: { ...publicPayload.storefront, slug: "living-soil-labs" },
        products: [{ ...publicPayload.products[0], id }]
      });
      mockUseAuth.mockReturnValue({ isAuthed: false, isHydrating: false, user: null });
      const Route = detail ? PublicProductRoute : PublicStorefrontRoute;
      const screen = render(<Route />);
      const name = "Sign in to check payment";
      fireEvent.press(await screen.findByRole("button", { name }));
      const next = "/store/living-soil-labs" + (detail ? "/products/" + id : "") +
        "?checkout=success&product=" + id;
      expect(mockRouterPush.mock.calls).toEqual([["/login?next=" + encodeURIComponent(next)]]);
      expect(mockCheckoutView).not.toHaveBeenCalled();
      expect(mockGetProductPurchaseStatus).not.toHaveBeenCalled();
      mockCheckoutView.mockResolvedValue(pending);
      mockUseAuth.mockReturnValue({ isAuthed: true, isHydrating: false, user: { id: "viewer-1" } });
      screen.rerender(<Route />);
      expect(await screen.findByText(/Your latest checkout for this product is pending/)).toBeTruthy();
      expect(mockCheckoutView).toHaveBeenCalledTimes(1);
      expect(mockCheckoutView).toHaveBeenCalledWith(
        "/api/commercial/products/" + id + "/purchase-status?view=latest_checkout",
        { method: "GET" }
      );
      expect(screen.queryByRole("button", { name })).toBeNull();
      expect(mockSubmitProductPurchaseIntent).not.toHaveBeenCalled();
    });

    it("withholds payment status login on unrelated or ambiguous returns", async () => {
      const id = pending.productId;
      mockUseAuth.mockReturnValue({ isAuthed: false, isHydrating: false, user: null });
      mockFetchPublicStorefront.mockResolvedValue({
        ...publicPayload,
        storefront: { ...publicPayload.storefront, slug: "living-soil-labs" },
        products: [{ ...publicPayload.products[0], id }]
      });
      const params = { slug: "living-soil-labs", checkout: "success", product: id };
      for (const change of [
        { slug: "another-store" },
        { checkout: "canceled" },
        { product: "6b2b85ae71177489a15c8f79" },
        { next: "/home" },
        { product: [id, id] }
      ]) {
        mockRouteParams = { ...params, ...change } as unknown as Record<string, string>;
        const screen = render(<PublicStorefrontRoute />);
        await screen.findByText("Veg Mix");
        expect(screen.queryByRole("button", { name: "Sign in to check payment" })).toBeNull();
        screen.unmount();
      }
      expect(mockRouterPush).not.toHaveBeenCalled();
      expect(mockCheckoutView).not.toHaveBeenCalled();
    });

    it.each(["product", "store"])("keeps an older order separate on %s", async (route) => {
      mockCheckoutView.mockResolvedValue(pending);
      const screen = render(route === "product" ? <PublicProductRoute /> : <PublicStorefrontRoute />);
      expect(await screen.findByText("Your latest checkout for this product is pending. Wait for confirmation before paying again.")).toBeTruthy();
      expect(mockCheckoutView).toHaveBeenCalledTimes(1);
      expect(mockCheckoutView).toHaveBeenCalledWith(
        "/api/commercial/products/6b2b85ae71177489a15c8f78/purchase-status?view=latest_checkout",
        { method: "GET" }
      );
      expect(screen.queryByText(/paid and fulfilled|Payment and fulfillment are confirmed/)).toBeNull();
      if (route === "product") {
        expect(mockGetProductPurchaseStatus).toHaveBeenCalledWith(pending.productId);
        expect(await screen.findByLabelText("Open payment support")).toBeTruthy();
        expect(screen.getByText("Order history for this product may include an earlier payment.")).toBeTruthy();
      }
    });

    it("verifies a storefront Checkout return without starting another Checkout", async () => {
      mockCheckoutView.mockResolvedValue(paid);
      const screen = render(<PublicProductRoute />);
      expect(await screen.findByText(paidMessage)).toBeTruthy();
      expect(mockGetProductPurchaseStatus).toHaveBeenCalledWith(pending.productId);
    });

    it.each([
      ["older API", previous, unavailable],
      ["wrong product", { ...paid, productId: "foreign" }, unavailable],
      ["unmatched order", unmatched, unavailable],
      ["failed", failed, "Your latest checkout attempt for this product didn't complete. Check your orders before paying again."],
      ["expired", expired, "Your latest checkout for this product expired."],
      ["fulfilled", { ...paid, fulfillmentStatus: "fulfilled" }, "Your latest checkout for this product is paid and fulfilled."]
    ] as const)("handles %s safely", async (_name, body, message) => {
      mockCheckoutView.mockResolvedValue(body);
      const screen = render(<PublicStorefrontRoute />);
      expect(await screen.findByText(message)).toBeTruthy();
      expect(mockCheckoutView).toHaveBeenCalledTimes(1);
    });

    it("does not claim a declined payment when the latest attempt failed before a session", async () => {
      mockCheckoutView.mockResolvedValue(failed);
      const screen = render(<PublicProductRoute />);
      expect(await screen.findByText("Your latest checkout attempt for this product didn't complete. Check your orders before paying again.")).toBeTruthy();
      expect(screen.queryByText(/payment failed|payment was declined/i)).toBeNull();
      expect(screen.getByText("Order history for this product may include an earlier payment.")).toBeTruthy();
      expect(mockCheckoutView).toHaveBeenCalledTimes(1);
    });

    it("discards delayed paid feedback after a session change", async () => {
      let finish!: (value: typeof paid) => void;
      mockCheckoutView.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
      const screen = render(<PublicProductRoute />);
      await waitFor(() => expect(mockCheckoutView).toHaveBeenCalledTimes(1));
      mockUseAuth.mockReturnValue({ isAuthed: false, isHydrating: false, user: null });
      screen.rerender(<PublicProductRoute />);
      expect(await screen.findByText("Sign in to check your latest checkout for this product.")).toBeTruthy();
      await act(async () => { finish(paid); });
      expect(screen.queryByText(paidMessage)).toBeNull();
      expect(mockCheckoutView).toHaveBeenCalledTimes(1);
    });

    it("withholds an unrelated product lookup and ignores an untrusted URL", async () => {
      mockRouteParams = { ...mockRouteParams, product: "different-item" };
      const screen = render(<PublicProductRoute />);
      await waitFor(() => expect(mockGetProductPurchaseStatus).toHaveBeenCalledWith(pending.productId));
      expect(mockCheckoutView).not.toHaveBeenCalled();
      expect(screen.queryByText(paidMessage)).toBeNull();
    });

    it("drops paid history and return feedback when the buyer changes", async () => {
      mockCheckoutView.mockResolvedValueOnce(paid).mockResolvedValueOnce(pending);
      mockGetProductPurchaseStatus.mockResolvedValueOnce(previous).mockResolvedValueOnce(null);
      const screen = render(<PublicProductRoute />);
      expect(await screen.findByText(paidMessage)).toBeTruthy();
      expect(await screen.findByLabelText("Open payment support")).toBeTruthy();
      mockUseAuth.mockReturnValue({ isAuthed: true, isHydrating: false, user: { id: "viewer-2" } });
      screen.rerender(<PublicProductRoute />);
      expect(screen.queryByText(paidMessage)).toBeNull();
      expect(screen.queryByLabelText("Open payment support")).toBeNull();
      expect(await screen.findByText(/Your latest checkout for this product is pending/)).toBeTruthy();
      expect(screen.queryByLabelText("Open payment support")).toBeNull();
      expect(mockCheckoutView).toHaveBeenCalledTimes(2);
    });

    it("keeps a failed lookup private", async () => {
      mockCheckoutView.mockRejectedValue(new Error("private diagnostics"));
      const screen = render(<PublicProductRoute />);
      expect(await screen.findByText(unavailable)).toBeTruthy();
      expect(screen.queryByText("private diagnostics")).toBeNull();
    });
  });

  it("shows reusable purchase-interest answers on every enabled storefront product", async () => {
    mockFetchPublicStorefront.mockResolvedValue({
      ...publicPayload,
      products: [
        {
          ...publicPayload.products[1],
          purchaseIntentEnabled: true,
          purchaseIntentTarget: 25,
          purchaseIntentSummary: { yes: 4, maybe: 2, no: 1, total: 7 }
        }
      ]
    });
    const screen = render(<PublicStorefrontRoute />);

    await waitFor(() => expect(screen.getByText("Bloom Mix")).toBeTruthy());
    expect(screen.getByText("25-customer production goal")).toBeTruthy();
    expect(screen.getByText("4 yes · goal 25")).toBeTruthy();
    expect(screen.getByLabelText("yes — purchase interest for Bloom Mix")).toBeTruthy();
    expect(screen.getByLabelText("maybe — purchase interest for Bloom Mix")).toBeTruthy();
    expect(screen.getByLabelText("no — purchase interest for Bloom Mix")).toBeTruthy();

    fireEvent.press(screen.getByLabelText("yes — purchase interest for Bloom Mix"));
    await waitFor(() =>
      expect(mockSubmitProductPurchaseIntent).toHaveBeenCalledWith("product-2", "yes")
    );
    expect(screen.getByText("5 yes · goal 25")).toBeTruthy();
  });

  describe.each([
    ["storefront card", PublicStorefrontRoute],
    ["product detail", PublicProductRoute]
  ] as const)("%s purchase-interest sign-in return", (_caller, Route) => {
    const savedProductId = "507f191e810c19729de86001";
    const savedStorefront = { ...publicPayload.storefront, slug: "living-soil-labs" };
    const savedProduct = {
      ...publicPayload.products[0],
      id: savedProductId,
      slug: "requested-product-alias",
      externalPurchaseUrl: undefined,
      purchaseIntentEnabled: true,
      purchaseIntentTarget: 25,
      purchaseIntentSummary: { yes: 4, maybe: 2, no: 1, total: 7 }
    };
    const loginPath = `/login?next=${encodeURIComponent(
      `/store/living-soil-labs/products/${savedProductId}`
    )}`;

    function expectNoCommerceOrClick() {
      expect(jest.requireMock("@/api/products").checkoutProduct).not.toHaveBeenCalled();
      expect(mockStartCourseCheckout).not.toHaveBeenCalled();
      expect(
        mockRecordCommercialAnalyticsEvent.mock.calls.filter(([event]) =>
          String(event?.eventType).includes("click")
        )
      ).toEqual([]);
    }

    function expectNoAction() {
      expect(mockSubmitProductPurchaseIntent).not.toHaveBeenCalled();
      expect(mockRouterPush).not.toHaveBeenCalled();
      expectNoCommerceOrClick();
    }

    function expectOnlyLoginLink(expected: string) {
      expect([
        ...new Set(mockLinkHrefs.filter((href) => href.startsWith("/login")))
      ]).toEqual([expected]);
    }

    beforeEach(() => {
      mockUseAuth.mockReturnValue({ isAuthed: false, isHydrating: false, user: null });
      mockRouteParams = {
        slug: "requested-store-alias",
        productId: "requested-product-alias"
      };
      mockFetchPublicStorefront.mockResolvedValue({
        ...publicPayload,
        storefront: savedStorefront,
        products: [savedProduct]
      });
    });

    it.each(["id", "_id", "productId"])(
      "offers the canonical saved %s return instead of requested aliases without an action",
      async (field: string) => {
        mockFetchPublicStorefront.mockResolvedValue({
          ...publicPayload,
          storefront: savedStorefront,
          products: [
            {
              ...savedProduct,
              id: undefined,
              _id: undefined,
              productId: undefined,
              [field]: savedProductId
            }
          ]
        });
        const screen = render(<Route />);
        await screen.findByText("Sign in to opt in");

        expectOnlyLoginLink(loginPath);
        expect(screen.queryByRole("button", { name: "Buy Veg Mix" })).toBeNull();
        expect(screen.queryByLabelText("yes — purchase interest for Veg Mix")).toBeNull();
        expectNoAction();
      }
    );

    it.each([
      ["missing saved slug", undefined, savedProductId],
      ["array saved slug", ["living-soil-labs"], savedProductId],
      ["unsafe saved slug", "../admin", savedProductId],
      ["array saved id", "living-soil-labs", [savedProductId]],
      ["object saved id", "living-soil-labs", { value: savedProductId }],
      ["non-24hex saved id", "living-soil-labs", "product-1"],
      [
        "missing id despite a canonical-looking product slug",
        "living-soil-labs",
        undefined
      ]
    ])(
      "offers only plain sign-in for %s and does not invent an identity",
      async (_case: unknown, savedSlug: unknown, savedId: unknown) => {
        mockRouteParams = { slug: "requested-store-alias", productId: savedProductId };
        mockFetchPublicStorefront.mockResolvedValue({
          ...publicPayload,
          storefront: { ...savedStorefront, slug: savedSlug },
          products: [
            {
              ...savedProduct,
              id: savedId,
              _id: undefined,
              productId: undefined,
              slug: savedProductId
            }
          ]
        });
        const screen = render(<Route />);
        await screen.findByText("Sign in to opt in");

        expectOnlyLoginLink("/login");
        expect(screen.queryByRole("button", { name: "Buy Veg Mix" })).toBeNull();
        expectNoAction();
      }
    );

    it("does not replay interest after sign-in and keeps deliberate Yes on the existing API", async () => {
      const screen = render(<Route />);
      await screen.findByText("Sign in to opt in");
      expectOnlyLoginLink(loginPath);
      expect(screen.queryByRole("button", { name: "Buy Veg Mix" })).toBeNull();
      expectNoAction();

      mockUseAuth.mockReturnValue({
        isAuthed: true,
        isHydrating: false,
        user: { id: "viewer-1" }
      });
      screen.rerender(<Route />);
      const yes = await screen.findByLabelText("yes — purchase interest for Veg Mix");
      expect(screen.queryByText("Sign in to opt in")).toBeNull();
      expect(screen.queryByRole("button", { name: "Buy Veg Mix" })).toBeNull();
      expectNoAction();

      fireEvent.press(yes);
      await waitFor(() =>
        expect(mockSubmitProductPurchaseIntent).toHaveBeenCalledWith(
          savedProductId,
          "yes"
        )
      );
      expect(mockSubmitProductPurchaseIntent).toHaveBeenCalledTimes(1);
      expect(await screen.findByText("5 yes · goal 25")).toBeTruthy();
      expect(mockRouterPush).not.toHaveBeenCalled();
      expectNoCommerceOrClick();
    });
  });

  describe.each([
    ["storefront card", PublicStorefrontRoute],
    ["product detail", PublicProductRoute]
  ])("explicit transaction restrictions on %s", (_label, Route) => {
    it.each([
      { checkoutEnabled: false },
      { transactionAccess: "purchase_intent_only" },
      { transactionAccess: "requires_exact_route_review" }
    ])(
      "does not offer Buy despite conflicting legacy checkout hints: %j",
      async (restriction) => {
        mockRouteParams = { slug: "living-soil-labs", productId: "product-1" };
        mockFetchPublicStorefront.mockResolvedValue({
          ...publicPayload,
          products: [
            {
              ...publicPayload.products[0],
              checkoutEnabled: true,
              checkoutUrl: "https://checkout.example.test/existing",
              stripePriceId: "price_existing",
              externalPurchaseUrl: "https://example.com/buy",
              ...restriction
            }
          ]
        });
        const screen = render(<Route />);
        await screen.findAllByText("Veg Mix");
        expect(screen.queryByLabelText("Buy Veg Mix")).toBeNull();
        if ("transactionAccess" in restriction) {
          expect(screen.queryByLabelText("Open external product Veg Mix")).toBeNull();
        }
        expect(jest.requireMock("@/api/products").checkoutProduct).not.toHaveBeenCalled();
        expect(mockSubmitProductPurchaseIntent).not.toHaveBeenCalled();
      }
    );
  });

  it("shows dispensary inventory with website and pickup handoff but no checkout", async () => {
    mockFetchPublicStorefront.mockResolvedValue({
      ...publicPayload,
      storefront: {
        name: "Example Dispensary",
        description: "Licensed adult-use dispensary.",
        storefrontType: "dispensary",
        city: "Boston",
        stateCode: "MA",
        websiteUrl: "https://dispensary.example.com/menu",
        pickupAvailable: true,
        pickupInstructions: "Bring a valid government-issued ID."
      },
      products: [
        {
          id: "flower-1",
          name: "Licensed Flower",
          category: "cannabis",
          regulatedCannabis: true,
          stripePriceId: "price_must_not_be_used",
          inventoryItem: { quantity: 8, unit: "jars" },
          externalPurchaseUrl: "https://dispensary.example.com/menu/flower",
          pickupAvailable: true
        }
      ]
    });
    const screen = render(<PublicStorefrontRoute />);

    await waitFor(() => expect(screen.getByText("Example Dispensary")).toBeTruthy());
    expect(screen.getByText("Boston, MA")).toBeTruthy();
    expect(screen.getByText("8 jars available")).toBeTruthy();
    expect(
      screen.getByText("In-store pickup available · Bring a valid government-issued ID.")
    ).toBeTruthy();
    expect(screen.queryByText("Dispensary Website")).toBeNull();
    expect(screen.getByText("Website")).toBeTruthy();
    expect(screen.queryByLabelText("Buy Licensed Flower")).toBeNull();
    expect(
      screen.getByText(/No GrowPath checkout .* open Details to check/)
    ).toBeTruthy();
  });

  it("loads the /storefront/:slug public alias through the same storefront route", async () => {
    const screen = render(<PublicStorefrontAliasRoute />);

    await waitFor(() =>
      expect(mockFetchPublicStorefront).toHaveBeenCalledWith("living-soil-labs")
    );
    expect(screen.getByText("Living Soil Labs")).toBeTruthy();
    expect(screen.getByText("Open Legacy Profile")).toBeTruthy();
    expect(screen.getByText("Promoted Campaigns")).toBeTruthy();
    expect(screen.getByText("Upcoming Lives")).toBeTruthy();
    expect(screen.getByText("Forum / Q&A")).toBeTruthy();
  });

  it("filters public storefront products by product line query", async () => {
    mockRouteParams = {
      slug: "living-soil-labs",
      productId: "product-1",
      line: "line-1"
    };
    const screen = render(<PublicStorefrontRoute />);

    await waitFor(() => expect(screen.getByText("Filtered Product Line")).toBeTruthy());

    expect(screen.getByText("Showing products linked to line-1.")).toBeTruthy();
    expect(screen.getByText("View All Products")).toBeTruthy();
    expect(screen.getAllByText("Veg Mix").length).toBeGreaterThan(0);
    expect(screen.queryByText("Bloom Mix")).toBeNull();
  });

  it.each([
    ["productLineId", "line-1"],
    ["linkedProductLineId", "line-1"],
    ["productLineIds", ["line-other", "line-1"]],
    ["linkedProductLineIds", ["line-other", "line-1"]]
  ])("includes only matching public products linked by %s", async (field, value) => {
    mockRouteParams = { slug: "living-soil-labs", line: "line-1" };
    mockFetchPublicStorefront.mockResolvedValue({
      ...publicPayload,
      products: [
        {
          id: "family-product",
          name: "Linked family item",
          [field as string]: value
        },
        {
          id: "unrelated-product",
          name: "Unrelated family item",
          productLineIds: ["line-other"]
        }
      ]
    });
    const screen = render(<PublicStorefrontRoute />);
    await waitFor(() => expect(screen.getByText("Linked family item")).toBeTruthy());
    expect(screen.queryByText("Unrelated family item")).toBeNull();
    expect(screen.getByText("View All Products")).toBeTruthy();
    expect(mockLinkHrefs).toContain("/store/living-soil-labs");
  });

  describe("ordinary product Buy sign-in return", () => {
    const savedProductId = "507f191e810c19729de86001";
    const savedStorefront = { ...publicPayload.storefront, slug: "living-soil-labs" };
    const savedProduct = {
      ...publicPayload.products[0],
      id: savedProductId,
      slug: "veg-mix"
    };
    const returnPath = `/store/living-soil-labs/products/${savedProductId}`;
    const loginPath = `/login?next=${encodeURIComponent(returnPath)}`;

    function expectNoCheckout() {
      expect(jest.requireMock("@/api/products").checkoutProduct).not.toHaveBeenCalled();
      expect(mockRecordCommercialAnalyticsEvent).not.toHaveBeenCalledWith(
        expect.objectContaining({ eventType: "product_checkout_click" })
      );
      expect(mockSubmitProductPurchaseIntent).not.toHaveBeenCalled();
    }

    beforeEach(() => {
      mockUseAuth.mockReturnValue({ isAuthed: false, isHydrating: false, user: null });
      mockRouteParams = { slug: "living-soil-labs", productId: savedProductId };
      mockFetchPublicStorefront.mockResolvedValue({
        ...publicPayload,
        storefront: savedStorefront,
        products: [savedProduct]
      });
    });

    it("sends signed-out Buy to login with only the canonical product detail return", async () => {
      const screen = render(<PublicProductRoute />);
      const buy = await screen.findByRole("button", { name: "Buy Veg Mix" });

      expect(mockRouterPush).not.toHaveBeenCalled();
      expectNoCheckout();
      fireEvent.press(buy);

      expect(mockRouterPush).toHaveBeenCalledTimes(1);
      expect(mockRouterPush).toHaveBeenCalledWith(loginPath);
      expectNoCheckout();
    });

    it.each(["id", "_id", "productId"])(
      "uses the resolved %s and storefront slug instead of requested aliases",
      async (field: string) => {
        mockRouteParams = { slug: "requested-store-alias", productId: "veg-mix" };
        mockFetchPublicStorefront.mockResolvedValue({
          ...publicPayload,
          storefront: savedStorefront,
          products: [{ ...savedProduct, id: undefined, [field]: savedProductId }]
        });
        const screen = render(<PublicProductRoute />);
        fireEvent.press(await screen.findByRole("button", { name: "Buy Veg Mix" }));

        expect(mockRouterPush).toHaveBeenCalledWith(loginPath);
        expectNoCheckout();
      }
    );

    it.each([
      ["missing stored slug", undefined, savedProductId],
      ["unsafe stored slug", "../admin", savedProductId],
      ["noncanonical product id", "living-soil-labs", "product-1"],
      ["array product id", "living-soil-labs", [savedProductId]],
      ["product slug without record id", "living-soil-labs", undefined]
    ])(
      "falls back to plain login for %s without inventing a return identity",
      async (_case: unknown, savedSlug: unknown, savedId: unknown) => {
        mockRouteParams = { slug: "living-soil-labs", productId: savedProductId };
        mockFetchPublicStorefront.mockResolvedValue({
          ...publicPayload,
          storefront: { ...savedStorefront, slug: savedSlug },
          products: [{ ...savedProduct, id: savedId, slug: savedProductId }]
        });
        const screen = render(<PublicProductRoute />);
        fireEvent.press(await screen.findByRole("button", { name: "Buy Veg Mix" }));

        expect(mockRouterPush).toHaveBeenCalledWith("/login");
        expectNoCheckout();
      }
    );

    it.each([false, true])(
      "blocks the Buy handler during auth hydration even when isAuthed is %s",
      async (isAuthed: boolean) => {
        mockUseAuth.mockReturnValue({ isAuthed, isHydrating: true, user: null });
        const screen = render(<PublicProductRoute />);
        const buy = await screen.findByRole("button", { name: "Buy Veg Mix" });

        expect(buy).toBeDisabled();
        expect(buy).toHaveProp("accessibilityState", { disabled: true, busy: false });
        fireEvent.press(buy);
        const handler = screen.UNSAFE_root.findAll(
          (node: { props: { accessibilityLabel?: string; onPress?: unknown } }) =>
            node.props.accessibilityLabel === "Buy Veg Mix" &&
            typeof node.props.onPress === "function"
        )[0].props.onPress;
        await act(async () => handler());

        expect(mockRouterPush).not.toHaveBeenCalled();
        expectNoCheckout();
      }
    );

    it("requires a fresh Buy after login and preserves the signed-in checkout flow", async () => {
      const checkout = jest.requireMock("@/api/products").checkoutProduct;
      checkout.mockResolvedValue({ url: "https://checkout.example.com/session" });
      const openUrlSpy = jest.spyOn(Linking, "openURL").mockResolvedValue(true as any);
      const screen = render(<PublicProductRoute />);
      fireEvent.press(await screen.findByRole("button", { name: "Buy Veg Mix" }));
      expect(mockRouterPush).toHaveBeenCalledWith(loginPath);

      mockUseAuth.mockReturnValue({
        isAuthed: true,
        isHydrating: false,
        user: { id: "viewer-1" }
      });
      screen.rerender(<PublicProductRoute />);
      expectNoCheckout();
      expect(mockRouterPush).toHaveBeenCalledTimes(1);

      fireEvent.press(await screen.findByRole("button", { name: "Buy Veg Mix" }));
      await waitFor(() =>
        expect(openUrlSpy).toHaveBeenCalledWith("https://checkout.example.com/session")
      );

      expect(checkout).toHaveBeenCalledTimes(1);
      expect(checkout).toHaveBeenCalledWith(savedProductId, { returnPath });
      expect(mockRecordCommercialAnalyticsEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          eventType: "product_checkout_click",
          objectId: savedProductId,
          productId: savedProductId,
          storefrontSlug: "living-soil-labs",
          source: "public_product"
        })
      );
      expect(mockRouterPush).toHaveBeenCalledTimes(1);
      expect(screen.getByText("Checkout started.")).toBeTruthy();
    });
  });

  describe.each([
    {
      surface: "storefront card",
      Route: PublicStorefrontRoute,
      returnPath: "/store/living-soil-labs"
    },
    {
      surface: "product detail",
      Route: PublicProductRoute,
      returnPath: "/store/living-soil-labs/products/product-1"
    }
  ])(
    "ordinary product checkout recovery on $surface",
    ({ surface, Route, returnPath }) => {
      let openUrlSpy: jest.SpyInstance;
      let alertSpy: jest.SpyInstance;
      const checkout = jest.requireMock("@/api/products").checkoutProduct as jest.Mock;

      function deferredCheckout() {
        let resolve!: (value: unknown) => void;
        let reject!: (error: Error) => void;
        const promise = new Promise((accept, fail) => {
          resolve = accept;
          reject = fail;
        });
        return { promise, resolve, reject };
      }

      function pressHandler(screen: ReturnType<typeof render>, label = "Buy Veg Mix") {
        return screen.UNSAFE_root.findAll(
          (node: { props: { accessibilityLabel?: string; onPress?: unknown } }) =>
            node.props.accessibilityLabel === label &&
            typeof node.props.onPress === "function"
        )[0].props.onPress as () => Promise<void>;
      }

      function expectNoHandoff(screen: ReturnType<typeof render>) {
        expect(screen.queryByText("Checkout started.")).toBeNull();
        expect(openUrlSpy).not.toHaveBeenCalled();
        expect(mockRouterPush).not.toHaveBeenCalled();
        expect(mockSubmitProductPurchaseIntent).not.toHaveBeenCalled();
        expect(screen.getAllByText("Veg Mix").length).toBeGreaterThan(0);
      }

      beforeEach(() => {
        openUrlSpy = jest
          .spyOn(Linking, "openURL")
          .mockReset()
          .mockResolvedValue(true as any);
        alertSpy = jest.spyOn(Alert, "alert").mockImplementation(() => {});
        mockFetchPublicStorefront.mockResolvedValue({
          ...publicPayload,
          products: [
            {
              ...publicPayload.products[0],
              status: "published",
              inventoryItemId: "inventory-1",
              inventoryItem: {
                id: "inventory-1",
                quantity: 3,
                unit: "bags",
                status: "active"
              }
            }
          ]
        });
      });

      afterEach(() => {
        openUrlSpy.mockRestore();
        alertSpy.mockRestore();
      });

      it.each([
        { failure: "stock unavailable", message: "Product is out of stock", status: 400 },
        {
          failure: "reserved-stock conflict 409",
          message:
            "This product is out of stock or its remaining stock is held by another checkout.",
          status: 409,
          code: "STOREFRONT_STOCK_UNAVAILABLE"
        },
        {
          failure: "linked-stock rollout 503",
          message: "Linked-inventory checkout is temporarily unavailable. Retry later.",
          status: 503
        },
        {
          failure: "missing checkout URL",
          message: "Checkout unavailable. The backend did not return a checkout URL.",
          status: null
        }
      ])(
        "retains the product and allows a deliberate retry after $failure",
        async ({ message, status, code }) => {
          if (status === null) checkout.mockResolvedValueOnce({ success: true });
          else
            checkout.mockRejectedValueOnce(
              Object.assign(new Error(message), { status, code })
            );
          const screen = render(<Route />);
          fireEvent.press(await screen.findByRole("button", { name: "Buy Veg Mix" }));
          expect(await screen.findByText(message)).toBeTruthy();
          expect(screen.getByRole("button", { name: "Buy Veg Mix" })).not.toBeDisabled();
          expect(checkout).toHaveBeenCalledTimes(1);
          expect(checkout).toHaveBeenLastCalledWith("product-1", { returnPath });
          expectNoHandoff(screen);

          const retryMessage = "Checkout is still temporarily unavailable. Retry later.";
          checkout.mockRejectedValueOnce(
            Object.assign(new Error(retryMessage), { status: 503 })
          );
          fireEvent.press(screen.getByRole("button", { name: "Buy Veg Mix" }));
          expect(await screen.findByText(retryMessage)).toBeTruthy();
          expect(screen.queryByText(message)).toBeNull();
          expect(checkout).toHaveBeenCalledTimes(2);
          expect(checkout).toHaveBeenLastCalledWith("product-1", { returnPath });
          expectNoHandoff(screen);
        }
      );

      it("keeps a delayed rejected attempt busy, then restores a deliberate retry", async () => {
        const pending = deferredCheckout();
        checkout.mockReturnValueOnce(pending.promise);
        const screen = render(<Route />);
        fireEvent.press(await screen.findByRole("button", { name: "Buy Veg Mix" }));
        expect(screen.getByRole("button", { name: "Buy Veg Mix" })).toBeDisabled();
        expect(screen.getByText("Opening...")).toBeTruthy();
        expect(checkout).toHaveBeenCalledTimes(1);
        expectNoHandoff(screen);
        await act(async () =>
          pending.reject(new Error("Delayed product service failure"))
        );
        expect(screen.getByText("Delayed product service failure")).toBeTruthy();
        expect(screen.getByRole("button", { name: "Buy Veg Mix" })).not.toBeDisabled();
        expectNoHandoff(screen);
        checkout.mockResolvedValueOnce({});
        fireEvent.press(screen.getByRole("button", { name: "Buy Veg Mix" }));
        expect(
          await screen.findByText(
            "Checkout unavailable. The backend did not return a checkout URL."
          )
        ).toBeTruthy();
        expect(checkout).toHaveBeenCalledTimes(2);
        expectNoHandoff(screen);
      });

      it("does not report success if the checkout URL cannot be opened", async () => {
        checkout.mockResolvedValueOnce({ url: "https://checkout.example.com/session" });
        openUrlSpy.mockRejectedValueOnce(new Error("Unable to open checkout link"));
        const screen = render(<Route />);
        fireEvent.press(await screen.findByRole("button", { name: "Buy Veg Mix" }));
        expect(await screen.findByText("Unable to open checkout link")).toBeTruthy();
        expect(screen.queryByText("Checkout started.")).toBeNull();
        expect(screen.getAllByText("Veg Mix").length).toBeGreaterThan(0);
        expect(screen.getByRole("button", { name: "Buy Veg Mix" })).not.toBeDisabled();
        expect(openUrlSpy).toHaveBeenCalledTimes(1);
        expect(mockRouterPush).not.toHaveBeenCalled();
        expect(checkout).toHaveBeenCalledTimes(1);

        checkout.mockResolvedValueOnce({});
        fireEvent.press(screen.getByRole("button", { name: "Buy Veg Mix" }));
        expect(
          await screen.findByText(
            "Checkout unavailable. The backend did not return a checkout URL."
          )
        ).toBeTruthy();
        expect(screen.queryByText("Unable to open checkout link")).toBeNull();
        expect(screen.queryByText("Checkout started.")).toBeNull();
        expect(screen.getAllByText("Veg Mix").length).toBeGreaterThan(0);
        expect(screen.getByRole("button", { name: "Buy Veg Mix" })).not.toBeDisabled();
        expect(checkout).toHaveBeenCalledTimes(2);
        expect(checkout).toHaveBeenLastCalledWith("product-1", { returnPath });
        expect(openUrlSpy).toHaveBeenCalledTimes(1);
        expect(mockRouterPush).not.toHaveBeenCalled();
        expect(mockSubmitProductPurchaseIntent).not.toHaveBeenCalled();
      });

      it("single-flights simultaneous Buy handler invocations before a rerender", async () => {
        const pending = deferredCheckout();
        checkout.mockReturnValue(pending.promise);
        const screen = render(<Route />);
        await screen.findByRole("button", { name: "Buy Veg Mix" });
        const handler = pressHandler(screen);
        let first!: Promise<void>;
        let repeated!: Promise<void>;
        act(() => {
          first = handler();
          repeated = handler();
        });
        const callsWhilePending = checkout.mock.calls.length;
        const clickEventsWhilePending =
          mockRecordCommercialAnalyticsEvent.mock.calls.filter(
            ([event]) => event.eventType === "product_checkout_click"
          ).length;
        await act(async () => {
          pending.reject(new Error("Checkout rejected"));
          await Promise.all([first, repeated]);
        });
        expect({ callsWhilePending, clickEventsWhilePending }).toEqual({
          callsWhilePending: 1,
          clickEventsWhilePending: 1
        });
        expectNoHandoff(screen);
      });

      it.each([
        { transition: "token", outcome: "success" },
        { transition: "account", outcome: "missing URL" },
        { transition: "hydration A-to-B-to-A", outcome: "error" }
      ])(
        "ignores stale $outcome after a $transition change",
        async ({ transition, outcome }) => {
          const session = {
            token: "session-a",
            isAuthed: true,
            isHydrating: false,
            user: { id: "viewer-1" }
          };
          mockUseAuth.mockReturnValue(session);
          const pending = deferredCheckout();
          checkout.mockReturnValueOnce(pending.promise);
          const screen = render(<Route />);
          await screen.findByRole("button", { name: "Buy Veg Mix" });
          let attempt!: Promise<void>;
          act(() => {
            attempt = pressHandler(screen)();
          });
          mockUseAuth.mockReturnValue({
            ...session,
            ...(transition === "token"
              ? { token: "session-b" }
              : transition === "account"
                ? { user: { id: "viewer-2" } }
                : { isHydrating: true })
          });
          screen.rerender(<Route />);
          if (transition === "hydration A-to-B-to-A") {
            mockUseAuth.mockReturnValue(session);
            screen.rerender(<Route />);
          }
          await screen.findByRole("button", { name: "Buy Veg Mix" });
          expect(screen.getByRole("button", { name: "Buy Veg Mix" })).toBeDisabled();
          await act(async () => pressHandler(screen)());
          expect(checkout).toHaveBeenCalledTimes(1);
          await act(async () => {
            if (outcome === "error") pending.reject(new Error("Stale checkout failed"));
            else
              pending.resolve(
                outcome === "success" ? { url: "https://checkout.example.com/stale" } : {}
              );
            await attempt;
          });
          expectNoHandoff(screen);
          expect(alertSpy).not.toHaveBeenCalled();
          expect(screen.queryByText("Stale checkout failed")).toBeNull();
          expect(
            screen.queryByText(
              "Checkout unavailable. The backend did not return a checkout URL."
            )
          ).toBeNull();
          expect(screen.getByRole("button", { name: "Buy Veg Mix" })).not.toBeDisabled();
          expect(checkout).toHaveBeenCalledTimes(1);

          checkout.mockRejectedValueOnce(new Error("Fresh deliberate attempt failed"));
          fireEvent.press(screen.getByRole("button", { name: "Buy Veg Mix" }));
          expect(await screen.findByText("Fresh deliberate attempt failed")).toBeTruthy();
          expect(checkout).toHaveBeenCalledTimes(2);
          expect(checkout).toHaveBeenLastCalledWith("product-1", { returnPath });
          expectNoHandoff(screen);
        }
      );

      it.each(["success", "missing URL", "error"])(
        "ignores pending %s after unmount",
        async (outcome) => {
          const pending = deferredCheckout();
          checkout.mockReturnValueOnce(pending.promise);
          const screen = render(<Route />);
          await screen.findByRole("button", { name: "Buy Veg Mix" });
          let attempt!: Promise<void>;
          act(() => {
            attempt = pressHandler(screen)();
          });
          screen.unmount();
          await act(async () => {
            if (outcome === "error")
              pending.reject(new Error("Unmounted checkout failed"));
            else
              pending.resolve(
                outcome === "success"
                  ? { url: "https://checkout.example.com/unmounted" }
                  : {}
              );
            await attempt;
          });
          expect(openUrlSpy).not.toHaveBeenCalled();
          expect(alertSpy).not.toHaveBeenCalled();
          expect(mockRouterPush).not.toHaveBeenCalled();
          expect(checkout).toHaveBeenCalledTimes(1);
        }
      );

      it.each(["resolve", "reject"])(
        "preserves current feedback when stale native openURL awaits %s",
        async (outcome) => {
          const pendingOpen = deferredCheckout();
          checkout.mockResolvedValueOnce({ url: "https://checkout.example.com/started" });
          openUrlSpy.mockReturnValueOnce(pendingOpen.promise);
          const screen = render(<Route />);
          await screen.findByRole("button", { name: "Buy Veg Mix" });
          let attempt!: Promise<void>;
          act(() => {
            attempt = pressHandler(screen)();
          });
          await waitFor(() => expect(openUrlSpy).toHaveBeenCalledTimes(1));
          mockUseAuth.mockReturnValue({
            token: "new-session",
            isAuthed: true,
            isHydrating: false,
            user: { id: "viewer-2" }
          });
          mockRouteParams = {
            ...mockRouteParams,
            checkout: "canceled",
            product: "product-1"
          };
          screen.rerender(<Route />);
          const currentFeedback = "Checkout canceled. No new payment was confirmed.";
          expect(await screen.findByText(currentFeedback)).toBeTruthy();
          expect(screen.getByRole("button", { name: "Buy Veg Mix" })).toBeDisabled();
          await act(async () => pressHandler(screen)());
          expect(checkout).toHaveBeenCalledTimes(1);
          await act(async () => {
            if (outcome === "reject")
              pendingOpen.reject(new Error("Stale native open failed"));
            else pendingOpen.resolve(true);
            await attempt;
          });
          expect(screen.getByText(currentFeedback)).toBeTruthy();
          expect(screen.queryByText("Stale native open failed")).toBeNull();
          expect(screen.queryByText("Checkout started.")).toBeNull();
          expect(alertSpy).not.toHaveBeenCalled();
          expect(screen.getByRole("button", { name: "Buy Veg Mix" })).not.toBeDisabled();
          checkout.mockRejectedValueOnce(new Error("Current checkout failed"));
          fireEvent.press(screen.getByRole("button", { name: "Buy Veg Mix" }));
          expect(await screen.findByText("Current checkout failed")).toBeTruthy();
          expect(checkout).toHaveBeenCalledTimes(2);
          expect(openUrlSpy).toHaveBeenCalledTimes(1);
          expect(mockRouterPush).not.toHaveBeenCalled();
        }
      );

      it("invalidates an old attempt when the displayed product or storefront catalog changes", async () => {
        const products = publicPayload.products.slice(0, 2).map((product) => ({
          ...product,
          status: "published",
          checkoutEnabled: true
        }));
        mockFetchPublicStorefront.mockResolvedValue({ ...publicPayload, products });
        const pending = deferredCheckout();
        checkout.mockReturnValueOnce(pending.promise);
        const screen = render(<Route />);
        await screen.findByRole("button", { name: "Buy Veg Mix" });
        let attempt!: Promise<void>;
        act(() => {
          attempt = pressHandler(screen)();
        });
        const isStore = surface === "storefront card";
        if (isStore) {
          mockFetchPublicStorefront.mockResolvedValue({
            ...publicPayload,
            storefront: { ...publicPayload.storefront, id: "store-2", slug: "new-store" },
            products: [{ ...products[1], name: "New Store Bloom Mix" }]
          });
          mockRouteParams = { ...mockRouteParams, slug: "new-store" };
        } else mockRouteParams = { ...mockRouteParams, productId: "product-2" };
        screen.rerender(<Route />);
        const label = isStore ? "Buy New Store Bloom Mix" : "Buy Bloom Mix";
        const currentButton = await screen.findByRole("button", { name: label });
        expect(currentButton).toBeDisabled();
        await act(async () => pressHandler(screen, label)());
        expect(checkout).toHaveBeenCalledTimes(1);
        await act(async () => {
          pending.resolve({ url: "https://checkout.example.com/old-product" });
          await attempt;
        });
        expect(openUrlSpy).not.toHaveBeenCalled();
        expect(alertSpy).not.toHaveBeenCalled();
        expect(screen.queryByText("Checkout started.")).toBeNull();
        expect(screen.getByRole("button", { name: label })).not.toBeDisabled();
        checkout.mockRejectedValueOnce(new Error("New product checkout failed"));
        fireEvent.press(screen.getByRole("button", { name: label }));
        expect(await screen.findByText("New product checkout failed")).toBeTruthy();
        expect(checkout).toHaveBeenCalledTimes(2);
        expect(checkout).toHaveBeenLastCalledWith("product-2", {
          returnPath: isStore
            ? "/store/new-store"
            : "/store/living-soil-labs/products/product-2"
        });
        expect(mockRouterPush).not.toHaveBeenCalled();
      });
    }
  );

  it("blocks another storefront card while the first checkout is pending", async () => {
    const checkout = jest.requireMock("@/api/products").checkoutProduct as jest.Mock;
    let reject!: (error: Error) => void;
    const pending = new Promise((_resolve, fail) => {
      reject = fail;
    });
    checkout.mockReturnValue(pending);
    const openUrlSpy = jest
      .spyOn(Linking, "openURL")
      .mockReset()
      .mockResolvedValue(true as any);
    const alertSpy = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    mockFetchPublicStorefront.mockResolvedValue({
      ...publicPayload,
      products: publicPayload.products
        .slice(0, 2)
        .map((product) => ({ ...product, status: "published", checkoutEnabled: true }))
    });
    const screen = render(<PublicStorefrontRoute />);
    fireEvent.press(await screen.findByRole("button", { name: "Buy Veg Mix" }));
    const secondButton = screen.getByRole("button", { name: "Buy Bloom Mix" });
    const secondWasDisabled = secondButton.props.accessibilityState?.disabled;
    fireEvent.press(secondButton);
    const handler = screen.UNSAFE_root.findAll(
      (node: { props: { accessibilityLabel?: string; onPress?: unknown } }) =>
        node.props.accessibilityLabel === "Buy Bloom Mix" &&
        typeof node.props.onPress === "function"
    )[0].props.onPress;
    let directAttempt!: Promise<void>;
    act(() => {
      directAttempt = handler();
    });
    const callsWhilePending = checkout.mock.calls.length;
    await act(async () => {
      reject(new Error("First checkout failed"));
      await directAttempt;
    });
    openUrlSpy.mockRestore();
    alertSpy.mockRestore();
    expect({ secondWasDisabled, callsWhilePending }).toEqual({
      secondWasDisabled: true,
      callsWhilePending: 1
    });
    expect(screen.getByRole("button", { name: "Buy Veg Mix" })).not.toBeDisabled();
    expect(screen.getByRole("button", { name: "Buy Bloom Mix" })).not.toBeDisabled();
    expect(screen.queryByText("Checkout started.")).toBeNull();
    expect(mockRouterPush).not.toHaveBeenCalled();
  });

  describe("public product description display", () => {
    const description = "Product copy: Soft cotton with an adjustable fit.";
    const distinctShort = "Product copy: Hand-finished details.";

    it.each([
      ["identical descriptions once", description, description, [description]],
      [
        "distinct descriptions in their existing order",
        description,
        distinctShort,
        [description, distinctShort]
      ],
      ["description only", description, undefined, [description]],
      ["short description only", undefined, distinctShort, [distinctShort]],
      ["neither description", undefined, undefined, []],
      [
        "whitespace-different descriptions",
        description,
        `${description} `,
        [description, `${description} `]
      ],
      [
        "case-different descriptions",
        description,
        description.toUpperCase(),
        [description, description.toUpperCase()]
      ]
    ] as const)("renders %s", async (_case, full, short, expected) => {
      mockFetchPublicStorefront.mockResolvedValue({
        ...publicPayload,
        products: [
          { ...publicPayload.products[0], description: full, shortDescription: short }
        ]
      });
      const screen = render(<PublicProductRoute />);
      await screen.findByRole("header", { name: "Veg Mix" });

      // Inspect the real rendered text in order without normalizing whitespace or case.
      // Share-post payloads are deliberately outside this display-only assertion.
      const visibleCopy = screen
        .queryAllByText(/product copy:/i, {
          normalizer: (value) => value
        })
        .map((node) => node.props.children);
      expect(visibleCopy).toEqual(expected);
      expect(screen.getByText("Share this product")).toBeTruthy();
      expect(screen.getByRole("button", { name: "Buy Veg Mix" })).toBeTruthy();
      expect(jest.requireMock("@/api/products").checkoutProduct).not.toHaveBeenCalled();
      expect(mockSubmitProductPurchaseIntent).not.toHaveBeenCalled();
    });
  });

  it("loads a public product detail page with storefront navigation", async () => {
    const openUrlSpy = jest.spyOn(Linking, "openURL").mockResolvedValue(true as any);
    const screen = render(<PublicProductRoute />);

    await waitFor(() =>
      expect(mockFetchPublicStorefront).toHaveBeenCalledWith("living-soil-labs")
    );
    expect(screen.getByRole("header", { name: "Veg Mix" })).toHaveProp("aria-level", 1);
    expect(screen.getAllByText("Shared Back /store/living-soil-labs")).toHaveLength(1);
    expect(screen.getByText("All products from this store")).toBeTruthy();
    expect(mockLinkHrefs).toContain("/store/living-soil-labs");
    expect(screen.getAllByText("Veg Mix").length).toBeGreaterThan(0);
    expect(screen.getByText("Interests: living soil, veg")).toBeTruthy();
    expect(screen.getByText("Living Soil Labs")).toBeTruthy();
    expect(screen.getByText("Topdress during veg and water in.")).toBeTruthy();
    expect(screen.getByText("Label / Use Information")).toBeTruthy();
    expect(screen.getByText("dry-amendment-mix")).toBeTruthy();
    expect(screen.getByText("5 lb bag")).toBeTruthy();
    expect(screen.getByText("3-1-1")).toBeTruthy();
    expect(screen.getByText("N 3 / P2O5 1 / K2O 1")).toBeTruthy();
    expect(screen.getByText("N: 3, P2O5: 1, K2O: 1")).toBeTruthy();
    expect(screen.getByText("N: 3, P: 0.4364, K: 0.8301")).toBeTruthy();
    expect(screen.getByText("Alfalfa meal, Fish bone meal")).toBeTruthy();
    expect(screen.getAllByText("Topdress and water in.").length).toBeGreaterThan(0);
    expect(screen.getByText("Product Line")).toBeTruthy();
    expect(screen.getByText("Living Soil Line")).toBeTruthy();
    expect(screen.getByText("Base soils and dry amendments by stage.")).toBeTruthy();
    expect(
      screen.getAllByText("Interests: living soil, dry amendments").length
    ).toBeGreaterThan(0);
    expect(screen.getByText("Browse Line")).toBeTruthy();
    expect(mockLinkHrefs).toContain("/store/living-soil-labs?line=line-1");
    expect(screen.getByText("1 cup per cubic foot")).toBeTruthy();
    expect(screen.getByText("fast nitrogen with slower phosphorus")).toBeTruthy();
    expect(
      screen.getByText("Estimated analysis; confirm final label and batch lot.")
    ).toBeTruthy();
    expect(screen.getByText("Related Courses")).toBeTruthy();
    expect(screen.getByText("Using Veg Mix")).toBeTruthy();
    expect(screen.getByText("Interests: living soil, product education")).toBeTruthy();
    expect(screen.getAllByText("Open Course").length).toBeGreaterThan(0);
    expect(mockLinkHrefs).toContain("/store/living-soil-labs/courses/course-1");
    expect(screen.getByText("Product Lives")).toBeTruthy();
    expect(screen.getByText("Veg Mix Live Demo")).toBeTruthy();
    expect(screen.getByText("Open Live")).toBeTruthy();
    expect(mockLinkHrefs).toContain("/live-session?sessionId=live-1");
    expect(screen.getByText("Promoted Product Campaigns")).toBeTruthy();
    expect(screen.getByText("Trial update")).toBeTruthy();
    expect(screen.getByText("Interests: living soil, product trials")).toBeTruthy();
    expect(screen.getAllByText("Open Campaign").length).toBeGreaterThan(0);
    expect(mockLinkHrefs).toContain("/feed?campaignId=post-1");
    expect(screen.getByText("Product Forum / Q&A")).toBeTruthy();
    expect(screen.getByText("Veg Mix Support")).toBeTruthy();
    expect(screen.getAllByText("Open Q&A").length).toBeGreaterThan(0);
    expect(mockLinkHrefs).toContain("/forum/post?id=thread-1");
    expect(mockLinkHrefs).not.toContain("/home/personal/forum");
    expect(screen.getByText("Buy")).toBeTruthy();
    expect(screen.getByText("External Link")).toBeTruthy();
    expect(screen.getByText("Share this product")).toBeTruthy();
    expect(screen.getByText("Copy Link")).toBeTruthy();
    expect(screen.getByText("Copy Post")).toBeTruthy();
    expect(screen.getByText("Facebook")).toBeTruthy();
    fireEvent.press(screen.getByRole("link", { name: "Share Veg Mix to Facebook" }));
    expect(decodeURIComponent(String(openUrlSpy.mock.calls[0]?.[0] || ""))).toContain(
      "https://api.growpathai.com/api/commercial/storefront/public/living-soil-labs/products/product-1/share?v=abc123"
    );
    expect(screen.getByRole("button", { name: "Share Veg Mix" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Copy link for Veg Mix" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Copy post for Veg Mix" })).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "View full image for Veg Mix" })
    ).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: "View full image for Veg Mix" }));
    expect(screen.getByLabelText("Full image for Veg Mix")).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: "Close full product image" }));
    expect(screen.getByText("Report Product")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Report Veg Mix" })).toBeTruthy();
    expect(screen.queryByText("Back to Store")).toBeNull();
    expect(screen.getByText("Legacy Profile")).toBeTruthy();
    expect(screen.getByText("Similar Storefronts")).toBeTruthy();
    expect(screen.getByText("Return to Campaigns")).toBeTruthy();
    expect(screen.getByText("Website")).toBeTruthy();
    expect(screen.getByText("Support Email")).toBeTruthy();
    expect(screen.getByText("Instagram")).toBeTruthy();
    expect(screen.getByText("Bloom Mix")).toBeTruthy();
    await waitFor(() =>
      expect(mockRecordCommercialAnalyticsEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          eventType: "product_view",
          productId: "product-1",
          storefrontSlug: "living-soil-labs",
          source: "public_product",
          metadata: { growInterests: ["living soil", "veg"] }
        })
      )
    );
    openUrlSpy.mockRestore();
  });

  it("binds product refund support to the exact recorded Storefront order", async () => {
    mockGetProductPurchaseStatus.mockResolvedValue(paidProductPurchaseStatus);
    const screen = render(<PublicProductRoute />);

    await waitFor(() =>
      expect(mockGetProductPurchaseStatus).toHaveBeenCalledWith("product-1")
    );
    fireEvent.press(screen.getByLabelText("Open payment support"));
    fireEvent.changeText(
      screen.getByLabelText("Refund request reason"),
      "The delivered product did not match the listing."
    );
    fireEvent.press(screen.getByText("Request refund review"));

    await waitFor(() =>
      expect(mockRequestProductRefund).toHaveBeenCalledWith("product-1", {
        recordId: "507f191e810c19729de86001",
        expectedRefundedAmountCents: 0,
        reason: "The delivered product did not match the listing."
      })
    );
  });

  it("retains the buyer's fully refunded order history on a plain product link", async () => {
    mockGetProductPurchaseStatus.mockResolvedValue({
      ...paidProductPurchaseStatus,
      paymentStatus: "refunded",
      refundedAmountCents: 2500,
      refundStatus: "full",
      refundLifecycleStatus: "full"
    });
    const screen = render(<PublicProductRoute />);

    fireEvent.press(await screen.findByLabelText("Open payment support"));
    expect(screen.getByText(/provider refund: full/)).toBeTruthy();
    expect(screen.getByText(/This payment is fully refunded/)).toBeTruthy();
    expect(screen.getByLabelText("Submit refund review request")).toBeDisabled();
    expect(screen.getByLabelText("Submit payment issue report")).toBeDisabled();
    expect(mockGetProductPurchaseStatus).toHaveBeenCalledWith("product-1");
    expect(mockRequestProductRefund).not.toHaveBeenCalled();
    expect(mockReportProductPaymentIssue).not.toHaveBeenCalled();
    expect(jest.requireMock("@/api/products").checkoutProduct).not.toHaveBeenCalled();
  });

  it("keeps a semantic product heading and shared recovery path on load failure", async () => {
    mockFetchPublicStorefront.mockRejectedValueOnce(
      new Error("Product service unavailable")
    );

    const screen = render(<PublicProductRoute />);

    await waitFor(() =>
      expect(screen.getByText("Product service unavailable")).toBeTruthy()
    );
    expect(screen.getByRole("header", { name: "Product" })).toHaveProp("aria-level", 1);
    expect(screen.getAllByText("Shared Back /store/living-soil-labs")).toHaveLength(1);
    expect(screen.queryByText("Back to Store")).toBeNull();
  });

  it("loads the /storefront/:slug/products/:productId alias through the same product route", async () => {
    const screen = render(<PublicStorefrontProductAliasRoute />);

    await waitFor(() =>
      expect(mockFetchPublicStorefront).toHaveBeenCalledWith("living-soil-labs")
    );
    expect(screen.getAllByText("Veg Mix").length).toBeGreaterThan(0);
    expect(screen.getByText("Label / Use Information")).toBeTruthy();
    expect(screen.getByText("Label N-P2O5-K2O")).toBeTruthy();
    expect(screen.getByText("Product Forum / Q&A")).toBeTruthy();
    expect(screen.getByText("Buy")).toBeTruthy();
  });

  it("does not show a fake product checkout when no Stripe or external link exists", async () => {
    mockRouteParams = {
      slug: "living-soil-labs",
      productId: "product-2",
      courseId: "course-1"
    };
    const screen = render(<PublicProductRoute />);

    await waitFor(() =>
      expect(mockFetchPublicStorefront).toHaveBeenCalledWith("living-soil-labs")
    );
    expect(screen.getAllByText("Bloom Mix").length).toBeGreaterThan(0);
    expect(screen.queryByLabelText("Buy Bloom Mix")).toBeNull();
    expect(screen.queryByLabelText("Open external product Bloom Mix")).toBeNull();
    expect(screen.getByText("Checkout is not available for this product.")).toBeTruthy();
  });

  it("shows external product CTA instead of Stripe checkout for external-only products", async () => {
    mockRouteParams = {
      slug: "living-soil-labs",
      productId: "product-3",
      courseId: "course-1"
    };
    const screen = render(<PublicProductRoute />);

    await waitFor(() =>
      expect(mockFetchPublicStorefront).toHaveBeenCalledWith("living-soil-labs")
    );
    expect(screen.getAllByText("External Clone Pack").length).toBeGreaterThan(0);
    expect(screen.queryByLabelText("Buy External Clone Pack")).toBeNull();
    expect(
      screen.getByLabelText("Open external product External Clone Pack")
    ).toBeTruthy();
    expect(screen.getByText("External Link")).toBeTruthy();
  });

  it("keeps dispensary product detail external and inventory-only", async () => {
    mockRouteParams = {
      slug: "example-dispensary",
      productId: "flower-1",
      courseId: "course-1"
    };
    mockFetchPublicStorefront.mockResolvedValue({
      storefront: {
        name: "Example Dispensary",
        storefrontType: "dispensary",
        websiteUrl: "https://dispensary.example.com/menu",
        pickupAvailable: true,
        pickupInstructions: "Pickup during posted store hours."
      },
      products: [
        {
          id: "flower-1",
          name: "Licensed Flower",
          category: "cannabis",
          regulatedCannabis: true,
          stripePriceId: "price_must_not_be_used",
          inventoryCount: 4
        }
      ]
    });
    const screen = render(<PublicProductRoute />);

    await waitFor(() =>
      expect(mockFetchPublicStorefront).toHaveBeenCalledWith("example-dispensary")
    );
    expect(screen.getByText("4 units available")).toBeTruthy();
    expect(screen.getByText("Check legal purchase options")).toBeTruthy();
    expect(screen.queryByText("Dispensary Website")).toBeNull();
    expect(
      screen.getByText("In-store pickup available · Pickup during posted store hours.")
    ).toBeTruthy();
    expect(screen.queryByText("Buy")).toBeNull();
    expect(screen.getByText(/GrowPath does not verify licensing/)).toBeTruthy();
  });

  it("releases a regulated product handoff only after an exact reviewed route", async () => {
    mockRouteParams = {
      slug: "example-dispensary",
      productId: "flower-1",
      courseId: "course-1"
    };
    mockFetchPublicStorefront.mockResolvedValue({
      storefront: {
        name: "Example Dispensary",
        storefrontType: "dispensary",
        countryCode: "US"
      },
      products: [
        {
          id: "flower-1",
          name: "Licensed Flower",
          regulatedCannabis: true,
          regulatedProductClass: "regulated_cannabis_product",
          transactionAccess: "requires_exact_route_review"
        }
      ]
    });
    mockCheckPublicProductAccess.mockResolvedValueOnce({
      allowed: true,
      decision: "allowed",
      policyVersion: "2026-08-15",
      externalPurchaseUrl: "https://licensed.example.com/flower"
    });

    const screen = render(<PublicProductRoute />);
    await waitFor(() =>
      expect(screen.getAllByText("Licensed Flower").length).toBeGreaterThan(0)
    );
    expect(screen.queryByText("Continue to licensed provider")).toBeNull();

    fireEvent.changeText(screen.getByLabelText("Destination country code"), "us");
    fireEvent.changeText(
      screen.getByLabelText("Destination state or province code"),
      "ma"
    );
    fireEvent.press(screen.getByLabelText("Check approved product handoff"));

    await waitFor(() =>
      expect(mockCheckPublicProductAccess).toHaveBeenCalledWith("flower-1", {
        capability: "external_product_handoff",
        destination: { countryCode: "US", subdivisionCode: "MA" },
        buyerEligibility: "external_provider_verification_required",
        fulfillmentMethod: "external_handoff"
      })
    );
    expect(screen.getByText("Continue to licensed provider")).toBeTruthy();
    expect(
      screen.getByText(/licensed provider must still verify eligibility/i)
    ).toBeTruthy();
  });

  it("does not expose a regulated product URL when the route is not approved", async () => {
    mockRouteParams = {
      slug: "example-dispensary",
      productId: "flower-1",
      courseId: "course-1"
    };
    mockFetchPublicStorefront.mockResolvedValue({
      storefront: { name: "Example Dispensary", storefrontType: "dispensary" },
      products: [
        {
          id: "flower-1",
          name: "Licensed Flower",
          regulatedCannabis: true,
          transactionAccess: "requires_exact_route_review"
        }
      ]
    });

    const screen = render(<PublicProductRoute />);
    await waitFor(() =>
      expect(screen.getAllByText("Licensed Flower").length).toBeGreaterThan(0)
    );
    fireEvent.changeText(screen.getByLabelText("Destination country code"), "US");
    fireEvent.press(screen.getByLabelText("Check approved product handoff"));

    await waitFor(() =>
      expect(
        screen.getByText("No approved handoff is available for this route.")
      ).toBeTruthy()
    );
    expect(screen.queryByText("Continue to licensed provider")).toBeNull();
  });

  describe("storefront course Buy sign-in return", () => {
    const savedCourseId = "507f191e810c19729de86002";
    const savedStorefront = { ...publicPayload.storefront, slug: "living-soil-labs" };
    const savedCourse = {
      ...publicPayload.courses[0],
      id: savedCourseId,
      slug: "using-veg-mix"
    };
    const loginPath = `/login?next=${encodeURIComponent(
      `/store/living-soil-labs/courses/${savedCourseId}`
    )}`;

    function expectNoCheckout() {
      expect(mockStartCourseCheckout).not.toHaveBeenCalled();
      expect(mockRecordCommercialAnalyticsEvent).not.toHaveBeenCalledWith(
        expect.objectContaining({ eventType: "course_checkout_click" })
      );
    }

    beforeEach(() => {
      mockUseAuth.mockReturnValue({ isAuthed: false, isHydrating: false, user: null });
      mockRouteParams = { slug: "requested-store-alias", courseId: "using-veg-mix" };
      mockFetchPublicStorefront.mockResolvedValue({
        ...publicPayload,
        storefront: savedStorefront,
        courses: [savedCourse]
      });
    });

    it.each(["id", "_id", "courseId"])(
      "returns signed-out Buy to the stored %s detail instead of requested aliases",
      async (field: string) => {
        mockFetchPublicStorefront.mockResolvedValue({
          ...publicPayload,
          storefront: savedStorefront,
          courses: [{ ...savedCourse, id: undefined, [field]: savedCourseId }]
        });
        const screen = render(<PublicStorefrontCourseAliasRoute />);
        const buy = await screen.findByRole("button", { name: "Buy storefront course" });
        expect(mockRouterPush).not.toHaveBeenCalled();
        fireEvent.press(buy);

        expect(mockRouterPush).toHaveBeenCalledTimes(1);
        expect(mockRouterPush).toHaveBeenCalledWith(loginPath);
        expectNoCheckout();
        expect(mockPollCourseAccessStatus).not.toHaveBeenCalled();
        expect(AsyncStorage.setItem).not.toHaveBeenCalled();
      }
    );

    it.each([
      ["missing stored slug", undefined, savedCourseId],
      ["unsafe stored slug", "../admin", savedCourseId],
      ["noncanonical course id", "living-soil-labs", "course-1"],
      ["array course id", "living-soil-labs", [savedCourseId]],
      ["course slug without record id", "living-soil-labs", undefined]
    ])(
      "falls back to plain sign-in for %s without creating checkout",
      async (_case: unknown, savedSlug: unknown, savedId: unknown) => {
        mockFetchPublicStorefront.mockResolvedValue({
          ...publicPayload,
          storefront: { ...savedStorefront, slug: savedSlug },
          courses: [{ ...savedCourse, id: savedId }]
        });
        const screen = render(<PublicStorefrontCourseRoute />);
        fireEvent.press(
          await screen.findByRole("button", { name: "Buy storefront course" })
        );

        expect(mockRouterPush).toHaveBeenCalledWith("/login");
        expectNoCheckout();
        expect(AsyncStorage.setItem).not.toHaveBeenCalled();
      }
    );

    it.each([false, true])(
      "blocks new paid Buy during auth hydration when isAuthed is %s",
      async (isAuthed: boolean) => {
        mockUseAuth.mockReturnValue({ isAuthed, isHydrating: true, user: null });
        const screen = render(<PublicStorefrontCourseRoute />);
        const buy = await screen.findByRole("button", { name: "Buy storefront course" });
        expect(buy).toBeDisabled();
        expect(buy).toHaveProp("accessibilityState", { disabled: true, busy: false });
        fireEvent.press(buy);
        const handler = screen.UNSAFE_root.findAll(
          (node: { props: { accessibilityLabel?: string; onPress?: unknown } }) =>
            node.props.accessibilityLabel === "Buy storefront course" &&
            typeof node.props.onPress === "function"
        )[0].props.onPress;
        await act(async () => handler());

        expect(mockRouterPush).not.toHaveBeenCalled();
        expectNoCheckout();
        expect(mockPollCourseAccessStatus).not.toHaveBeenCalled();
        expect(AsyncStorage.setItem).not.toHaveBeenCalled();
      }
    );

    it("does not auto-buy after login and retains signed-in checkout and recovery arguments", async () => {
      mockStartCourseCheckout.mockResolvedValue({
        url: "https://checkout.example.com/course"
      });
      const openUrlSpy = jest.spyOn(Linking, "openURL").mockResolvedValue(true as any);
      const screen = render(<PublicStorefrontCourseRoute />);
      fireEvent.press(
        await screen.findByRole("button", { name: "Buy storefront course" })
      );
      expect(mockRouterPush).toHaveBeenCalledWith(loginPath);

      mockUseAuth.mockReturnValue({
        isAuthed: true,
        isHydrating: false,
        user: { id: "viewer-1" }
      });
      screen.rerender(<PublicStorefrontCourseRoute />);
      expectNoCheckout();
      expect(AsyncStorage.setItem).not.toHaveBeenCalled();
      fireEvent.press(screen.getByRole("button", { name: "Buy storefront course" }));

      await waitFor(() =>
        expect(openUrlSpy).toHaveBeenCalledWith("https://checkout.example.com/course")
      );
      expect(mockStartCourseCheckout).toHaveBeenCalledTimes(1);
      expect(mockStartCourseCheckout).toHaveBeenCalledWith(savedCourseId, {
        returnPath: "/store/requested-store-alias/courses/using-veg-mix"
      });
      expect(AsyncStorage.setItem).toHaveBeenCalledWith(
        "@growpath/buyer-checkout-recovery/v1/course",
        expect.any(String)
      );
      const stored = JSON.parse((AsyncStorage.setItem as jest.Mock).mock.calls[0][1]);
      expect(stored).toEqual(
        expect.objectContaining({
          kind: "course",
          itemId: savedCourseId,
          returnPath: "/store/requested-store-alias/courses/using-veg-mix"
        })
      );
      expect(mockRecordCommercialAnalyticsEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          eventType: "course_checkout_click",
          courseId: savedCourseId,
          storefrontSlug: "requested-store-alias",
          source: "public_storefront_course"
        })
      );
      expect(mockRouterPush).toHaveBeenCalledTimes(1);
    });

    it("keeps signed-out free Open as an explicit course-detail handoff", async () => {
      mockFetchPublicStorefront.mockResolvedValue({
        ...publicPayload,
        storefront: savedStorefront,
        courses: [{ ...savedCourse, access: "free", price: 0, stripePriceId: undefined }]
      });
      const openUrlSpy = jest.spyOn(Linking, "openURL").mockResolvedValue(true as any);
      const screen = render(<PublicStorefrontCourseRoute />);
      fireEvent.press(
        await screen.findByRole("button", { name: "Open storefront course" })
      );

      await waitFor(() =>
        expect(openUrlSpy).toHaveBeenCalledWith(`/courses?courseId=${savedCourseId}`)
      );
      expect(mockRouterPush).not.toHaveBeenCalled();
      expectNoCheckout();
    });

    it.each(["confirmed", "pending"])(
      "preserves signed-out %s recovery before the new-Buy sign-in guard",
      async (state: string) => {
        mockRouteParams = { ...mockRouteParams, checkout: "success" };
        mockPollCourseAccessStatus.mockResolvedValue({
          attempts: 1,
          snapshot: { enrolled: state === "confirmed", paymentStatus: "paid" },
          state
        });
        const openUrlSpy = jest.spyOn(Linking, "openURL").mockResolvedValue(true as any);
        const screen = render(<PublicStorefrontCourseRoute />);
        const label =
          state === "confirmed"
            ? "Open enrolled storefront course"
            : "Check storefront course payment status";
        await waitFor(() =>
          expect(screen.getByRole("button", { name: label })).not.toBeDisabled()
        );
        fireEvent.press(screen.getByRole("button", { name: label }));

        await waitFor(() => {
          if (state === "confirmed") {
            expect(openUrlSpy).toHaveBeenCalledWith(`/courses?courseId=${savedCourseId}`);
          } else {
            expect(mockPollCourseAccessStatus).toHaveBeenCalledTimes(2);
          }
        });
        expect(mockRouterPush).not.toHaveBeenCalled();
        expectNoCheckout();
      }
    );

    it("preserves canceled recovery and requires sign-in only for a new paid Buy", async () => {
      mockRouteParams = { ...mockRouteParams, checkout: "canceled" };
      const screen = render(<PublicStorefrontCourseRoute />);
      await screen.findByText("Checkout was canceled. Course access was not changed.");
      expect(mockRouterPush).not.toHaveBeenCalled();
      expectNoCheckout();
      fireEvent.press(screen.getByRole("button", { name: "Buy storefront course" }));

      expect(mockRouterPush).toHaveBeenCalledWith(loginPath);
      expectNoCheckout();
    });
  });

  it.each([
    ["paid access with no amount", { access: "paid" }, "Paid — price unavailable", true],
    ["legacy paid pricing", { pricingType: "paid" }, "Paid — price unavailable", true],
    [
      "legacy provider price",
      { stripePriceId: "price_synthetic" },
      "Paid — price unavailable",
      true
    ],
    ["saved cents", { priceCents: 1250 }, "$12.50", true],
    ["ordinary free", { access: "free" }, "Free", false]
  ] as const)(
    "R09-04P storefront detail label: %s",
    async (_name, pricing, label, paid) => {
      mockFetchPublicStorefront.mockResolvedValue({
        ...publicPayload,
        courses: [
          {
            ...publicPayload.courses[0],
            access: "free",
            pricingType: "free",
            stripePriceId: "",
            priceCents: 0,
            price: 0,
            ...pricing
          }
        ]
      });
      const screen = render(<PublicStorefrontCourseRoute />);
      expect(await screen.findByText(String(label))).toBeTruthy();
      expect(screen.getByText(paid ? "Paid course" : "Free course")).toBeTruthy();
      expect(
        screen.getByLabelText(paid ? "Buy storefront course" : "Open storefront course")
      ).toBeTruthy();
      if (paid) expect(screen.queryByText("Free")).toBeNull();
      expect(mockStartCourseCheckout).not.toHaveBeenCalled();
      expect(mockPollCourseAccessStatus).not.toHaveBeenCalled();
      expect(
        mockRecordCommercialAnalyticsEvent.mock.calls.some(
          ([event]) => event.eventType === "course_checkout_click"
        )
      ).toBe(false);
    }
  );

  it("loads a public storefront course detail with checkout and connected context", async () => {
    const screen = render(<PublicStorefrontCourseRoute />);

    await waitFor(() =>
      expect(mockFetchPublicStorefront).toHaveBeenCalledWith("living-soil-labs")
    );
    expect(screen.getByRole("header", { name: "Using Veg Mix" })).toHaveProp(
      "aria-level",
      1
    );
    expect(screen.getAllByText("Shared Back /store/living-soil-labs")).toHaveLength(1);
    expect(screen.getAllByText("Using Veg Mix").length).toBeGreaterThan(0);
    expect(screen.getByLabelText("Using Veg Mix course image").props.source).toEqual({
      uri: "https://example.com/using-veg-mix-banner.jpg"
    });
    expect(screen.getByText("Living Soil Labs")).toBeTruthy();
    expect(screen.getByText("A short setup course for the veg blend.")).toBeTruthy();
    expect(screen.getByText("Interests: living soil, product education")).toBeTruthy();
    expect(screen.getByText("$29.00")).toBeTruthy();
    expect(screen.getByText("Beginner")).toBeTruthy();
    expect(screen.getByText("Paid course")).toBeTruthy();
    expect(screen.getByText("Course Includes")).toBeTruthy();
    expect(screen.getByText("Modules")).toBeTruthy();
    expect(screen.getByText("Lessons")).toBeTruthy();
    expect(screen.getByText("Related Products")).toBeTruthy();
    expect(screen.getByText("Veg Mix")).toBeTruthy();
    expect(screen.getByText("View Product")).toBeTruthy();
    expect(screen.getByText("Related Lives")).toBeTruthy();
    expect(screen.getByText("Veg Mix Live Demo")).toBeTruthy();
    expect(screen.getByText("Open Live")).toBeTruthy();
    expect(mockLinkHrefs).toContain("/live-session?sessionId=live-1");
    expect(screen.getByText("Promoted Course Campaigns")).toBeTruthy();
    expect(screen.getAllByText("Trial update").length).toBeGreaterThan(0);
    expect(screen.getByText("Open Campaign")).toBeTruthy();
    expect(mockLinkHrefs).toContain("/feed?campaignId=post-1");
    expect(screen.getByText("Course Forum / Q&A")).toBeTruthy();
    expect(screen.getByText("Veg Mix Support")).toBeTruthy();
    expect(screen.getByText("Open Q&A")).toBeTruthy();
    expect(mockLinkHrefs).toContain("/forum/post?id=thread-1");
    expect(screen.queryByText("Back to Store")).toBeNull();
    expect(screen.getByText("Legacy Profile")).toBeTruthy();
    expect(screen.getByText("Course Directory")).toBeTruthy();

    fireEvent.press(screen.getByLabelText("Buy storefront course"));

    await waitFor(() =>
      expect(mockStartCourseCheckout).toHaveBeenCalledWith("course-1", {
        returnPath: "/store/living-soil-labs/courses/course-1"
      })
    );
    await waitFor(() =>
      expect(mockRecordCommercialAnalyticsEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          eventType: "course_view",
          courseId: "course-1",
          storefrontSlug: "living-soil-labs",
          source: "public_storefront_course"
        })
      )
    );
    expect(mockRecordCommercialAnalyticsEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: "course_checkout_click",
        courseId: "course-1",
        storefrontSlug: "living-soil-labs",
        source: "public_storefront_course"
      })
    );
  });

  it("keeps a semantic course heading and shared recovery path on load failure", async () => {
    mockFetchPublicStorefront.mockRejectedValueOnce(
      new Error("Course service unavailable")
    );

    const screen = render(<PublicStorefrontCourseRoute />);

    await waitFor(() =>
      expect(screen.getByText("Course service unavailable")).toBeTruthy()
    );
    expect(screen.getByRole("header", { name: "Course" })).toHaveProp("aria-level", 1);
    expect(screen.getAllByText("Shared Back /store/living-soil-labs")).toHaveLength(1);
    expect(screen.queryByText("Back to Store")).toBeNull();
  });

  it("turns a successful Stripe return into a clear course-unlock handoff", async () => {
    mockRouteParams = {
      slug: "living-soil-labs",
      courseId: "course-1",
      checkout: "success",
      course: "course-1"
    };
    const screen = render(<PublicStorefrontCourseRoute />);

    await waitFor(() =>
      expect(mockPollCourseAccessStatus).toHaveBeenCalledWith(
        "course-1",
        expect.objectContaining({ shouldContinue: expect.any(Function) })
      )
    );
    expect(await screen.findByText("Enrollment confirmed")).toBeTruthy();
    expect(screen.getByLabelText("Open course enrollment status")).toBeTruthy();
    expect(screen.getAllByText("Open Course").length).toBeGreaterThan(0);
    expect(mockLinkHrefs).toContain(
      "/home/personal/courses?courseId=course-1&checkout=success"
    );
  });

  it("keeps a pending course return on status recovery instead of starting another Checkout", async () => {
    mockPollCourseAccessStatus.mockResolvedValue({
      attempts: 5,
      snapshot: { enrolled: false, paymentStatus: "paid" },
      state: "pending"
    });
    mockRouteParams = {
      slug: "living-soil-labs",
      courseId: "course-1",
      checkout: "success",
      course: "course-1"
    };
    const screen = render(<PublicStorefrontCourseRoute />);

    await waitFor(() => expect(mockPollCourseAccessStatus).toHaveBeenCalledTimes(1));
    expect(await screen.findByText("Confirming enrollment")).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Check storefront course payment status"));

    await waitFor(() => expect(mockPollCourseAccessStatus).toHaveBeenCalledTimes(2));
    expect(mockStartCourseCheckout).not.toHaveBeenCalled();
  });

  it("loads the /storefront/:slug/courses/:courseId alias through the same course route", async () => {
    const screen = render(<PublicStorefrontCourseAliasRoute />);

    await waitFor(() =>
      expect(mockFetchPublicStorefront).toHaveBeenCalledWith("living-soil-labs")
    );
    expect(screen.getAllByText("Using Veg Mix").length).toBeGreaterThan(0);
    expect(screen.getByText("Buy Course")).toBeTruthy();
    expect(screen.getByText("Related Products")).toBeTruthy();
    expect(screen.getByText("Course Forum / Q&A")).toBeTruthy();
  });
});
