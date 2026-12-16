import React from "react";
import { act, fireEvent, render, userEvent, waitFor } from "@testing-library/react-native";

import Storefront from "@/app/home/commercial/storefront";
import StorefrontEdit from "@/app/home/commercial/storefront/edit";
import StorefrontPreview from "@/app/home/commercial/storefront/preview";
import LegacyStorefrontRoute from "@/app/storefront";

const mockApiRequest = jest.fn();
const mockGetConnectStatus = jest.fn();
const mockUseAuth = jest.fn();
const mockPersistImageUri = jest.fn();
const mockAttachPhotos = jest.fn();
const mockRequestPermissions = jest.fn();
const mockLaunchLibrary = jest.fn();
const mockMapApiError = jest.fn((error: any) => ({
  message: error?.message || String(error)
}));

jest.mock("@/components/layout/AppPage", () => {
  const React = require("react");
  const { Text, View } = require("react-native");
  return function MockAppPage({ children, header, showBack, backFallbackHref }: any) {
    return React.createElement(
      View,
      null,
      showBack
        ? React.createElement(Text, null, `Shared Back ${backFallbackHref}`)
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

jest.mock("@/components/InlineError", () => ({
  InlineError: ({ error }: any) => {
    const React = require("react");
    const { Text } = require("react-native");
    return React.createElement(Text, null, error?.message || String(error || ""));
  }
}));

jest.mock("@/entitlements", () => ({
  CAPABILITY_KEYS: { STORE_FRONT_VIEW: "storefront.view" },
  useEntitlements: () => ({
    ready: true,
    can: (capability: string) => capability === "storefront.view"
  })
}));

jest.mock("@/hooks/useApiErrorHandler", () => ({
  useApiErrorHandler: () => mockMapApiError
}));

jest.mock("@/api/apiRequest", () => ({
  apiRequest: (...args: any[]) => mockApiRequest(...args)
}));

jest.mock("@/api/stripeConnect", () => ({
  getConnectPayoutStatus: (...args: any[]) => mockGetConnectStatus(...args)
}));

jest.mock("@/auth/AuthContext", () => ({ useAuth: () => mockUseAuth() }));

jest.mock("@/utils/photoUploads", () => ({
  persistImageUri: (...args: any[]) => mockPersistImageUri(...args),
  resolveImageUri: (uri: string | null | undefined) => String(uri || "")
}));

jest.mock("@/utils/growPhotoAttachment", () => ({
  maybePromptAttachPhotosToGrow: (...args: any[]) => mockAttachPhotos(...args)
}));

jest.mock("expo-image-picker", () => ({
  MediaTypeOptions: { Images: "Images" },
  requestMediaLibraryPermissionsAsync: (...args: any[]) =>
    mockRequestPermissions(...args),
  launchImageLibraryAsync: (...args: any[]) => mockLaunchLibrary(...args)
}));

jest.mock("expo-router", () => {
  const React = require("react");
  const { Text } = require("react-native");
  return {
    Link: ({ href, children }: any) =>
      React.cloneElement(React.Children.only(children), {
        href,
        testID: `link-${href}`
      }),
    Redirect: ({ href }: any) =>
      React.createElement(Text, { accessibilityLabel: `Redirect ${href}` }, href)
  };
});

function apiResponseFor(path: string, options?: any) {
  if (path === "/api/commercial/storefront" && !options) {
    return Promise.resolve({
      storefront: {
        id: "store-1",
        name: "Grow Shop",
        slug: "grow-shop",
        logoUrl: "",
        bannerUrl: "",
        isPublished: false
      }
    });
  }
  if (path === "/api/commercial/products" && !options) {
    return Promise.resolve({
      products: [
        {
          id: "product-1",
          name: "Living Soil Base",
          status: "draft",
          imageUrl: "https://example.com/soil.jpg",
          shortDescription: "Base soil blend for veg.",
          category: "soil_mix",
          linkedRecipeId: "recipe-1"
        },
        {
          id: "product-2",
          name: "Published Bloom Topdress",
          status: "published",
          imageUrl: "https://example.com/bloom.jpg",
          shortDescription: "Ready storefront product card.",
          price: 39,
          category: "dry_amendment",
          unitSize: "2 lb bag",
          growInterests: ["living soil", "flower"],
          stripePriceId: "price_123",
          inventoryItem: { name: "Bloom batch 001" }
        },
        {
          id: "product-archived",
          name: "Archived QA Product",
          status: "archived",
          imageUrl: "https://example.com/archived.jpg"
        }
      ]
    });
  }
  if (path === "/api/commercial/product-lines" && !options) {
    return Promise.resolve({
      productLines: [
        {
          id: "line-1",
          name: "Living Soil Line",
          category: "soil",
          status: "active",
          publicSummary: "Base soils and dry amendments by stage.",
          growInterests: ["living soil", "dry amendments"]
        }
      ]
    });
  }
  if (path === "/api/commercial/courses" && !options) {
    return Promise.resolve({
      courses: [
        {
          id: "course-1",
          title: "Living Soil Basics",
          description: "Build a practical soil mix and product education path.",
          status: "published",
          skillLevel: "beginner",
          access: "free",
          growInterests: ["living soil", "dry amendments"],
          linkedProductIds: ["product-1"],
          linkedLiveIds: ["live-1"],
          forumThreadId: "thread-course"
        }
      ]
    });
  }
  if (path === "/api/commercial/lives" && !options) {
    return Promise.resolve({
      lives: [
        {
          id: "live-1",
          title: "Live Soil Mixing Demo",
          description: "RSVP for a product demo tied to the course.",
          status: "scheduled",
          scheduledStart: "2026-07-17T20:00:00Z",
          twitchChannelName: "growpath",
          relatedProductId: "product-1",
          relatedCourseId: "course-1",
          relatedFeedCampaignId: "campaign-1",
          forumThreadId: "thread-1"
        }
      ]
    });
  }
  if (path === "/api/commercial/feed" && !options) {
    return Promise.resolve({
      items: [
        {
          id: "campaign-1",
          title: "New Veg Mix Launch",
          body: "Promotional storefront placement for the new mix.",
          type: "product_ad",
          status: "active",
          imageUrl: "https://example.com/campaign.jpg",
          growInterests: ["living soil", "recipe building"],
          linkedProductId: "product-1",
          linkedProductLineId: "line-1",
          linkedCourseId: "course-1",
          linkedLiveId: "live-1",
          linkedForumThreadId: "thread-1"
        }
      ]
    });
  }
  if (path === "/api/commercial/inventory" && !options) {
    return Promise.resolve({ inventory: [] });
  }
  if (path === "/api/commercial/storefront" && options?.method === "PATCH") {
    return Promise.resolve({ storefront: { id: "store-1", ...options.body } });
  }
  if (path === "/api/commercial/products" && options?.method === "POST") {
    return Promise.resolve({ product: { id: "product-new", ...options.body } });
  }
  if (path === "/api/tasks" && options?.method === "POST") {
    return Promise.resolve({ task: { id: "task-new", ...options.body } });
  }
  return Promise.resolve({});
}

describe("Storefront route", () => {
  beforeEach(() => {
    jest.resetAllMocks();
    mockUseAuth.mockReturnValue({ user: { id: "seller-1" } });
    mockGetConnectStatus.mockResolvedValue({
      connected: false,
      onboardingStatus: "none"
    });
    mockApiRequest.mockImplementation(apiResponseFor);
    mockRequestPermissions.mockResolvedValue({ granted: true });
    mockAttachPhotos.mockResolvedValue({ prompted: true, attached: false });
    mockLaunchLibrary
      .mockResolvedValueOnce({
        canceled: false,
        assets: [{ uri: "file:///tmp/logo.jpg" }]
      })
      .mockResolvedValueOnce({
        canceled: false,
        assets: [{ uri: "file:///tmp/product.jpg" }]
      });
    mockPersistImageUri
      .mockResolvedValueOnce("/uploads/logo.jpg")
      .mockResolvedValueOnce("/uploads/product.jpg");
  });

  it("uses verified seller readiness without copied storefront Stripe fields", async () => {
    mockGetConnectStatus.mockResolvedValue({
      connected: true,
      onboardingStatus: "complete",
      transfersEnabled: true,
      payoutsEnabled: true,
      detailsSubmitted: true
    });
    const screen = await render(<Storefront />);
    expect(await screen.findByText(/Stripe has verified this seller/)).toBeTruthy();
    expect(mockGetConnectStatus).toHaveBeenCalledTimes(1);
    expect(
      mockApiRequest.mock.calls.some(([path]) => String(path).includes("/checkout"))
    ).toBe(false);
  });

  it("does not accept legacy Stripe identifiers or labels as seller readiness", async () => {
    mockApiRequest.mockImplementation(async (path: string, options?: any) => {
      const result: any = await apiResponseFor(path, options);
      return path === "/api/commercial/storefront" && !options
        ? {
            storefront: {
              ...result.storefront,
              stripeAccountId: "acct_legacy",
              stripeCustomerId: "cus_legacy",
              stripeConnected: true,
              stripeStatus: "ready"
            }
          }
        : result;
    });
    mockGetConnectStatus.mockResolvedValue({
      connected: true,
      onboardingStatus: "restricted",
      transfersEnabled: false
    });
    const screen = await render(<Storefront />);
    expect(await screen.findByText(/Connect Stripe from Profile & Billing/)).toBeTruthy();
    expect(screen.queryByText(/Stripe has verified this seller/)).toBeNull();
  });

  it("isolates failed Stripe verification and recovers through a single-flight refresh", async () => {
    mockGetConnectStatus.mockRejectedValueOnce(new Error("private provider diagnostic"));
    const screen = await render(<Storefront />);
    expect(await screen.findByText("Unverified")).toBeTruthy();
    expect(await screen.findByText("Living Soil Base")).toBeTruthy();
    expect(screen.queryByText("private provider diagnostic")).toBeNull();
    expect(screen.queryByLabelText("Retry commercial storefront workspace")).toBeNull();
    await fireEvent.press(screen.getByLabelText("Create storefront setup tasks"));
    await screen.findByText(/Created \d+ storefront setup tasks/);
    expect(
      mockApiRequest.mock.calls.some(
        ([path, options]) =>
          path === "/api/tasks" &&
          options?.body?.title === "Complete storefront setup: Stripe connection"
      )
    ).toBe(false);
    let resolveStatus!: (value: any) => void;
    mockGetConnectStatus.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveStatus = resolve;
      })
    );
    await fireEvent.press(screen.getByLabelText("Refresh storefront Stripe status"));
    await fireEvent.press(screen.getByLabelText("Refresh storefront Stripe status"));
    expect(mockGetConnectStatus).toHaveBeenCalledTimes(2);
    expect(screen.getByText("Checking")).toBeTruthy();
    await act(async () =>
      resolveStatus({
        connected: true,
        onboardingStatus: "complete",
        transfersEnabled: true,
        payoutsEnabled: true,
        detailsSubmitted: true
      })
    );
    expect(await screen.findByText(/Stripe has verified this seller/)).toBeTruthy();
    mockGetConnectStatus.mockRejectedValueOnce(new Error("temporary failure"));
    await fireEvent.press(screen.getByLabelText("Refresh storefront Stripe status"));
    expect(await screen.findByText("Unverified")).toBeTruthy();
    expect(screen.queryByText(/Stripe has verified this seller/)).toBeNull();
  });

  it("ignores a previous seller's late Stripe status after an account switch", async () => {
    let resolveFirst!: (value: any) => void;
    mockGetConnectStatus.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveFirst = resolve;
      })
    );
    const screen = await render(<Storefront />);
    await screen.findByText("Living Soil Base");
    mockUseAuth.mockReturnValue({ user: { id: "seller-2" } });
    await screen.rerender(<Storefront />);
    expect(await screen.findByText(/Connect Stripe from Profile & Billing/)).toBeTruthy();
    await act(async () =>
      resolveFirst({
        connected: true,
        onboardingStatus: "complete",
        transfersEnabled: true,
        payoutsEnabled: true,
        detailsSubmitted: true
      })
    );
    expect(mockGetConnectStatus).toHaveBeenCalledTimes(2);
    expect(screen.queryByText(/Stripe has verified this seller/)).toBeNull();
  });

  it("uploads storefront and product images before save", async () => {
    const screen = await render(<Storefront />);

    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith("/api/commercial/storefront")
    );
    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith("/api/commercial/lives")
    );
    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith("/api/commercial/courses")
    );
    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith("/api/commercial/product-lines")
    );
    expect(
      screen.getByText(
        "Public storefront, product cards, courses, lives, campaigns, and user preview links."
      )
    ).toBeTruthy();
    expect(screen.getByText("Featured Courses")).toBeTruthy();
    expect(screen.getByText("Storefront Launch Actions")).toBeTruthy();
    expect(screen.getByTestId("link-/home/commercial/products/new")).toBeTruthy();
    expect(
      screen.getByTestId("link-/courses/create?from=%2Fhome%2Fcommercial%2Fstorefront")
    ).toBeTruthy();
    expect(screen.getByTestId("link-/home/commercial/lives")).toBeTruthy();
    expect(screen.getAllByTestId("link-/home/commercial/feed").length).toBeGreaterThan(0);
    expect(screen.getByTestId("link-/home/commercial/orders")).toBeTruthy();
    expect(screen.getByTestId("link-/home/commercial/analytics")).toBeTruthy();
    expect(screen.getByText("View Public Store")).toBeTruthy();
    expect(screen.queryByText("Legacy brand profile")).toBeNull();
    expect(screen.getAllByTestId("link-/store/grow-shop").length).toBeGreaterThan(0);
    expect(screen.queryByTestId("link-/storefront/grow-shop")).toBeNull();
    expect(screen.queryByTestId("link-/brands/grow-shop")).toBeNull();
    expect(screen.getAllByText("Needs work").length).toBeGreaterThan(0);
    expect(screen.queryByText("TODO")).toBeNull();
    expect(screen.getAllByText("Product Lines").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Living Soil Line").length).toBeGreaterThan(0);
    expect(
      screen.getAllByText(/Interests living soil, dry amendments/).length
    ).toBeGreaterThan(0);
    expect(screen.getByText("Open Line")).toBeTruthy();
    expect(screen.getByText("View Public Store")).toBeTruthy();
    expect(screen.getByTestId("link-/home/commercial/product-lines/line-1")).toBeTruthy();
    expect(
      screen.getAllByTestId("link-/store/grow-shop?line=line-1").length
    ).toBeGreaterThan(0);
    expect(screen.getByText("Living Soil Basics")).toBeTruthy();
    expect(
      screen.getAllByText(/Interests living soil, dry amendments/).length
    ).toBeGreaterThan(0);
    expect(screen.getAllByText("Open Course").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Open Q&A").length).toBeGreaterThan(0);
    expect(screen.getByTestId("link-/forum/post?id=thread-course")).toBeTruthy();
    expect(screen.getByText("Live Soil Mixing Demo")).toBeTruthy();
    expect(screen.getByText("Open Live")).toBeTruthy();
    expect(screen.getAllByTestId("link-/forum/post?id=thread-1").length).toBeGreaterThan(
      0
    );
    expect(screen.getAllByText(/Product product-1/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Forum\/Q&A thread-1/).length).toBeGreaterThan(0);
    expect(screen.getByText("New Veg Mix Launch")).toBeTruthy();
    expect(screen.getByText("Open Campaigns")).toBeTruthy();
    expect(screen.getByText(/Advertising \/ outreach/)).toBeTruthy();
    expect(screen.getByText(/Product line line-1/)).toBeTruthy();
    expect(screen.getAllByText("Browse Line").length).toBeGreaterThan(0);
    expect(screen.getByText(/Live live-1/)).toBeTruthy();
    expect(screen.getByText(/Interests living soil, recipe building/)).toBeTruthy();
    expect(
      screen.getAllByTestId("link-/store/grow-shop?line=line-1").length
    ).toBeGreaterThan(0);
    expect(screen.getByText("Living Soil Base")).toBeTruthy();
    expect(screen.getByText("Price TBD | soil_mix")).toBeTruthy();
    expect(screen.getAllByText("Open Product").length).toBeGreaterThan(0);
    expect(screen.getByText("Published Bloom Topdress")).toBeTruthy();
    expect(screen.queryByText("Archived QA Product")).toBeNull();
    expect(
      screen.queryByTestId("link-/home/commercial/products/product-archived")
    ).toBeNull();
    expect(screen.getByText("Missing grow interests")).toBeTruthy();
    expect(screen.getByText("Missing size/weight")).toBeTruthy();
    expect(screen.getByText("Missing checkout link")).toBeTruthy();
    expect(screen.getByText("Missing published status")).toBeTruthy();
    expect(screen.getByText("Checkout path added")).toBeTruthy();
    expect(screen.getByText("Storefront card ready")).toBeTruthy();
    expect(screen.getByText("Linked evidence: recipe")).toBeTruthy();
    expect(screen.getByText("Linked inventory: Bloom batch 001")).toBeTruthy();
    expect(screen.getByText("Publish blocked")).toBeTruthy();
    expect(screen.getByText(/add logo/)).toBeTruthy();
    expect(screen.getByText(/add banner/)).toBeTruthy();
    expect(screen.getByText(/add description/)).toBeTruthy();
    expect(screen.getByText(/add grow interests/)).toBeTruthy();
    expect(screen.getByText("Stripe connection")).toBeTruthy();
    expect(screen.getByText(/Connect Stripe from Profile & Billing/)).toBeTruthy();
    expect(screen.getByPlaceholderText("support@growpathai.com")).toBeTruthy();
    expect(
      screen.getByLabelText("Publish storefront").props.accessibilityState?.disabled
    ).toBe(true);

    await fireEvent.press(screen.getByLabelText("Create storefront setup tasks"));
    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith(
        "/api/tasks",
        expect.objectContaining({
          method: "POST",
          body: expect.objectContaining({
            workspaceType: "commercial",
            title: "Complete storefront setup: Logo",
            sourceType: "storefront",
            sourceId: "store-1",
            linkedStorefrontId: "store-1",
            linkedStorefrontSlug: "grow-shop",
            storefrontName: "Grow Shop",
            setupItemLabel: "Logo",
            setupItemHelper: "Brand identity appears on cards and public pages.",
            growInterests: [],
            linkedProductIds: ["product-1", "product-2"],
            linkedPublishedProductIds: ["product-2"],
            linkedCourseIds: ["course-1"],
            linkedLiveIds: ["live-1"],
            linkedFeedCampaignIds: ["campaign-1"],
            linkedFeedPostIds: ["campaign-1"],
            allDay: true,
            calendarType: "storefront_setup_task",
            sourceStage: "storefront_logo_review",
            priority: "high",
            reminderPlan: { label: "24 hours before", channels: ["in_app"] }
          })
        })
      )
    );
    expect(mockApiRequest).toHaveBeenCalledWith(
      "/api/tasks",
      expect.objectContaining({
        method: "POST",
        body: expect.objectContaining({
          title: "Complete storefront setup: Grow interests",
          sourceType: "storefront",
          sourceId: "store-1",
          linkedStorefrontId: "store-1",
          linkedStorefrontSlug: "grow-shop",
          linkedProductIds: ["product-1", "product-2"],
          linkedCourseIds: ["course-1"],
          linkedLiveIds: ["live-1"],
          linkedFeedCampaignIds: ["campaign-1"],
          linkedFeedPostIds: ["campaign-1"],
          allDay: true,
          calendarType: "storefront_setup_task",
          sourceStage: "storefront_grow_interests_review",
          priority: "high"
        })
      })
    );
    expect(screen.getByText("Created 6 storefront setup tasks.")).toBeTruthy();

    await waitFor(() =>
      expect(screen.getByLabelText("Upload storefront logo").props.disabled).not.toBe(
        true
      )
    );
    await fireEvent.press(screen.getByLabelText("Upload storefront logo"));
    await waitFor(() =>
      expect(mockPersistImageUri).toHaveBeenCalledWith("file:///tmp/logo.jpg")
    );
    await waitFor(() =>
      expect(screen.getByDisplayValue("/uploads/logo.jpg")).toBeTruthy()
    );
    expect(mockAttachPhotos).not.toHaveBeenCalled();

    await fireEvent.changeText(
      screen.getByLabelText("Storefront website URL"),
      "https://shop.example.com"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Storefront support email"),
      "support@example.com"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Storefront social links"),
      "Instagram: https://instagram.example.com/grow-shop"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Storefront grow interests"),
      "living soil, dry amendments"
    );
    await fireEvent.press(screen.getByLabelText("Save storefront settings"));
    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith(
        "/api/commercial/storefront",
        expect.objectContaining({
          method: "PATCH",
          body: expect.objectContaining({
            logoUrl: "/uploads/logo.jpg",
            websiteUrl: "https://shop.example.com",
            supportEmail: "support@example.com",
            socialLinksText: "Instagram: https://instagram.example.com/grow-shop",
            growInterests: ["living soil", "dry amendments"]
          })
        })
      )
    );

    await waitFor(() =>
      expect(
        screen.getByLabelText("Upload product listing image").props.disabled
      ).not.toBe(true)
    );
    await fireEvent.press(screen.getByLabelText("Upload product listing image"));
    await waitFor(() =>
      expect(mockPersistImageUri).toHaveBeenCalledWith("file:///tmp/product.jpg")
    );
    await waitFor(() =>
      expect(screen.getByDisplayValue("/uploads/product.jpg")).toBeTruthy()
    );
    expect(mockAttachPhotos).not.toHaveBeenCalled();

    await fireEvent.changeText(screen.getByLabelText("Product name"), "Living Soil");
    await fireEvent.changeText(screen.getByLabelText("Product category"), "soil mix");
    await fireEvent.changeText(
      screen.getByLabelText("Product grow interests"),
      "living soil, seedlings"
    );
    await fireEvent.changeText(screen.getByLabelText("Product size or weight"), "5 lb bag");
    await fireEvent.changeText(screen.getByLabelText("Product label N-P2O5-K2O"), "3-1-1");
    await fireEvent.changeText(
      screen.getByLabelText("Product short description"),
      "Seedling-safe living soil"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Product guaranteed analysis"),
      "N 3\nP2O5 1\nK2O 1"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Product ingredients"),
      "Compost\nAeration\nAlfalfa meal"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Product application rate"),
      "1 cup per cubic foot"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Product usage instructions"),
      "Use 1 gallon per small container."
    );
    await fireEvent.changeText(
      screen.getByLabelText("Product warnings"),
      "Do not use as fast calcium rescue."
    );
    await fireEvent.changeText(
      screen.getByLabelText("Product external purchase URL"),
      "https://shop.example.com/living-soil"
    );
    expect(screen.queryByLabelText("Product Stripe price ID")).toBeNull();
    expect(screen.queryByLabelText("Linked recipe id")).toBeNull();
    await fireEvent.press(screen.getByLabelText("Show advanced product links"));
    await fireEvent.changeText(
      screen.getByLabelText("Product Stripe price ID"),
      "price_storefront_quick"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Product Stripe product ID"),
      "prod_storefront_quick"
    );
    await fireEvent.press(screen.getByLabelText("Use product line Living Soil Line"));
    await fireEvent.changeText(screen.getByLabelText("Linked recipe id"), "recipe-1");
    await fireEvent.changeText(screen.getByLabelText("Linked batch id"), "batch-1");
    await fireEvent.changeText(screen.getByLabelText("Linked evidence run id"), "trial-1");
    await fireEvent.changeText(screen.getByLabelText("Linked course id"), "course-1");
    await fireEvent.press(screen.getByLabelText("Create storefront product"));

    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith(
        "/api/commercial/products",
        expect.objectContaining({
          method: "POST",
          body: expect.objectContaining({
            imageUrl: "/uploads/product.jpg",
            category: "soil mix",
            growInterests: ["living soil", "seedlings"],
            unitSize: "5 lb bag",
            npk: "3-1-1",
            labelNpk: "3-1-1",
            guaranteedAnalysis: "N 3\nP2O5 1\nK2O 1",
            ingredients: ["Compost", "Aeration", "Alfalfa meal"],
            applicationRate: "1 cup per cubic foot",
            shortDescription: "Seedling-safe living soil",
            usageInstructions: "Use 1 gallon per small container.",
            directions: "Use 1 gallon per small container.",
            warnings: "Do not use as fast calcium rescue.",
            specs: {
              unitSize: "5 lb bag",
              npk: "3-1-1",
              labelNpk: "3-1-1",
              guaranteedAnalysis: "N 3\nP2O5 1\nK2O 1",
              ingredients: ["Compost", "Aeration", "Alfalfa meal"],
              directions: "Use 1 gallon per small container.",
              applicationRate: "1 cup per cubic foot",
              warnings: "Do not use as fast calcium rescue."
            },
            externalPurchaseUrl: "https://shop.example.com/living-soil",
            stripeProductId: "prod_storefront_quick",
            stripePriceId: "price_storefront_quick",
            productLineId: "line-1",
            linkedRecipeId: "recipe-1",
            linkedBatchId: "batch-1",
            linkedTrialId: "trial-1",
            linkedGrowTrialId: "trial-1",
            linkedCourseId: "course-1"
          })
        })
      )
    );
    const createCall = mockApiRequest.mock.calls.find(
      ([requestPath, options]) =>
        requestPath === "/api/commercial/products" && options?.method === "POST"
    );
    expect(createCall?.[1]?.body?.price).toBeUndefined();
    expect(createCall?.[1]?.body?.currency).toBeUndefined();
  });

  it("configures a dispensary for location discovery and external or pickup handoff", async () => {
    const screen = await render(<Storefront />);

    await waitFor(() => expect(screen.getByDisplayValue("Grow Shop")).toBeTruthy());
    await fireEvent.press(screen.getByLabelText("Storefront type Dispensary"));

    await fireEvent.changeText(screen.getByLabelText("Dispensary country"), "us");
    await fireEvent.changeText(screen.getByLabelText("Dispensary city"), "Boston");
    await fireEvent.changeText(screen.getByLabelText("Dispensary state"), "ma");
    await fireEvent.changeText(screen.getByLabelText("Dispensary latitude"), "42.3601");
    await fireEvent.changeText(screen.getByLabelText("Dispensary longitude"), "-71.0589");
    await fireEvent.changeText(
      screen.getByLabelText("Storefront website URL"),
      "https://dispensary.example.com/menu"
    );
    await fireEvent.press(screen.getByLabelText("Dispensary offers in-store pickup"));
    await fireEvent.changeText(
      screen.getByLabelText("Dispensary pickup instructions"),
      "Bring a valid government-issued ID."
    );
    await fireEvent.press(screen.getByLabelText("Save storefront settings"));

    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith(
        "/api/commercial/storefront",
        expect.objectContaining({
          method: "PATCH",
          body: expect.objectContaining({
            storefrontType: "dispensary",
            city: "Boston",
            countryCode: "US",
            stateCode: "MA",
            latitude: 42.3601,
            longitude: -71.0589,
            websiteUrl: "https://dispensary.example.com/menu",
            pickupAvailable: true,
            pickupInstructions: "Bring a valid government-issued ID."
          })
        })
      )
    );

    expect(screen.queryByLabelText("Product Stripe price ID")).toBeNull();
    await fireEvent.changeText(screen.getByLabelText("Product name"), "Licensed Flower");
    await fireEvent.changeText(screen.getByLabelText("Product category"), "cannabis");
    await fireEvent.changeText(
      screen.getByLabelText("Product external purchase URL"),
      "https://dispensary.example.com/menu/flower"
    );
    await fireEvent.press(screen.getByLabelText("Product is regulated cannabis"));
    await fireEvent.press(
      screen.getByLabelText("Regulated product class Regulated cannabis product")
    );
    await fireEvent.press(screen.getByLabelText("Product available for in-store pickup"));
    await fireEvent.changeText(
      screen.getByLabelText("Product pickup instructions"),
      "Pickup during posted store hours."
    );
    await fireEvent.press(screen.getByLabelText("Create storefront product"));

    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith(
        "/api/commercial/products",
        expect.objectContaining({
          method: "POST",
          body: expect.objectContaining({
            name: "Licensed Flower",
            regulatedCannabis: true,
            regulatedProductClass: "regulated_cannabis_product",
            externalPurchaseUrl: "https://dispensary.example.com/menu/flower",
            pickupAvailable: true,
            pickupInstructions: "Pickup during posted store hours.",
            stripeProductId: undefined,
            stripePriceId: undefined
          })
        })
      )
    );
    expect(screen.getByText("Product handoff path")).toBeTruthy();
    expect(screen.queryByText("Stripe connection")).toBeNull();
  });

  it("disables public preview links until a real slug exists", async () => {
    mockApiRequest.mockImplementation((path: string, options?: any) => {
      if (options) return apiResponseFor(path, options);
      if (path === "/api/commercial/storefront") {
        return Promise.resolve({
          storefront: {
            id: "store-empty",
            name: "",
            slug: "",
            isPublished: false
          }
        });
      }
      if (path === "/api/commercial/products") {
        return Promise.resolve({ products: [] });
      }
      if (path === "/api/commercial/product-lines") {
        return Promise.resolve({ productLines: [] });
      }
      if (path === "/api/commercial/courses") {
        return Promise.resolve({ courses: [] });
      }
      if (path === "/api/commercial/lives") {
        return Promise.resolve({ lives: [] });
      }
      if (path === "/api/commercial/feed") {
        return Promise.resolve({ items: [] });
      }
      if (path === "/api/commercial/inventory") {
        return Promise.resolve({ inventory: [] });
      }
      return Promise.resolve({});
    });

    const screen = await render(<Storefront />);
    await act(async () => {
      await Promise.resolve();
    });

    await waitFor(() =>
      expect(
        screen.getByText("Save a public slug to create the public store URL.")
      ).toBeTruthy()
    );

    expect(screen.queryByTestId("link-/store/your-brand")).toBeNull();
    expect(screen.queryByText("https://growpathai.com/store/your-brand")).toBeNull();
    expect(
      screen.getByLabelText("View as User unavailable. Save a public slug first.").props
        .accessibilityState?.disabled
    ).toBe(true);
    expect(
      screen.getByLabelText("View Public Store unavailable. Save a public slug first.")
        .props.accessibilityState?.disabled
    ).toBe(true);

    await fireEvent.changeText(screen.getByLabelText("Storefront slug"), "unsaved-new-store");

    expect(screen.queryByTestId("link-/store/unsaved-new-store")).toBeNull();
    expect(
      screen.getByLabelText("View as User unavailable. Save a public slug first.").props
        .accessibilityState?.disabled
    ).toBe(true);
    expect(
      screen.getByLabelText("View Public Store unavailable. Save a public slug first.")
        .props.accessibilityState?.disabled
    ).toBe(true);
  });

  it("keeps public and product-line previews on the saved slug until save succeeds", async () => {
    const screen = await render(<Storefront />);
    await waitFor(() => expect(screen.getByDisplayValue("Grow Shop")).toBeTruthy());

    await fireEvent.changeText(screen.getByLabelText("Storefront slug"), "renamed-grow-shop");

    expect(screen.getAllByTestId("link-/store/grow-shop").length).toBeGreaterThan(0);
    expect(
      screen.getAllByTestId("link-/store/grow-shop?line=line-1").length
    ).toBeGreaterThan(0);
    expect(screen.queryByTestId("link-/store/renamed-grow-shop")).toBeNull();
    expect(screen.queryByTestId("link-/store/renamed-grow-shop?line=line-1")).toBeNull();

    await fireEvent.press(screen.getByLabelText("Save storefront settings"));
    await waitFor(() => expect(screen.getByText("Storefront saved.")).toBeTruthy());

    expect(screen.queryByTestId("link-/store/grow-shop")).toBeNull();
    expect(screen.getAllByTestId("link-/store/renamed-grow-shop").length).toBeGreaterThan(
      0
    );
    expect(
      screen.getAllByTestId("link-/store/renamed-grow-shop?line=line-1").length
    ).toBeGreaterThan(0);
  });

  it.each([
    ["current storefront type", { storefrontType: "dispensary" }],
    ["legacy business type", { businessType: "dispensary" }],
    ["legacy dispensary flag", { isDispensary: true }],
    [
      "conflicting current and legacy types",
      { storefrontType: "general", businessType: "dispensary" }
    ]
  ] as const)(
    "withholds saved dispensary previews for %s without changing records or course tools",
    async (_label, classification) => {
      mockApiRequest.mockImplementation(async (path: string, options?: any) => {
        const result: any = await apiResponseFor(path, options);
        return path === "/api/commercial/storefront" && !options
          ? {
              storefront: {
                ...result.storefront,
                ...classification,
                isPublished: true
              }
            }
          : result;
      });
      const screen = await render(<Storefront />);
      await screen.findByDisplayValue("Grow Shop");

      expect(screen.getByDisplayValue("grow-shop")).toBeTruthy();
      expect(screen.getByLabelText("Set storefront draft")).toBeTruthy();
      expect(screen.getByText("Saved store address — unavailable publicly")).toBeTruthy();
      expect(screen.queryAllByTestId(/^link-\/store\//)).toHaveLength(0);
      const unavailable = screen.getAllByLabelText(
        /unavailable\. Dispensary discovery is unavailable\./
      );
      expect(unavailable).toHaveLength(4);
      for (const preview of unavailable) {
        expect(preview.props.accessibilityState?.disabled).toBe(true);
        await fireEvent.press(preview);
      }
      expect(
        screen.queryByText(/Published dispensaries can show linked inventory/)
      ).toBeNull();
      expect(
        screen.queryByText(/Owner has intentionally made the storefront visible/)
      ).toBeNull();
      expect(screen.getByTestId("link-/home/commercial/products/product-1")).toBeTruthy();
      expect(screen.getByTestId("link-/home/commercial/courses/course-1")).toBeTruthy();
      expect(
        screen.getByTestId("link-/courses/create?from=%2Fhome%2Fcommercial%2Fstorefront")
      ).toBeTruthy();
      expect(mockApiRequest.mock.calls.some(([, options]) => options?.method)).toBe(
        false
      );
    }
  );

  it("does not reopen a saved dispensary preview through an unsaved General selection", async () => {
    mockApiRequest.mockImplementation(async (path: string, options?: any) => {
      const result: any = await apiResponseFor(path, options);
      return path === "/api/commercial/storefront" && !options
        ? { storefront: { ...result.storefront, storefrontType: "dispensary" } }
        : result;
    });
    const screen = await render(<Storefront />);
    await screen.findByDisplayValue("Grow Shop");
    await fireEvent.press(
      screen.getByLabelText("Storefront type General Commercial Storefront")
    );
    await fireEvent.changeText(screen.getByLabelText("Storefront slug"), "unfinished-store");

    expect(screen.queryAllByTestId(/^link-\/store\//)).toHaveLength(0);
    expect(
      screen.getByLabelText(
        "View Public Store unavailable. Dispensary discovery is unavailable."
      ).props.accessibilityState?.disabled
    ).toBe(true);
    expect(screen.getByTestId("link-/home/commercial/courses/course-1")).toBeTruthy();
    expect(mockApiRequest.mock.calls.some(([, options]) => options?.method)).toBe(false);
  });

  it("keeps ordinary saved storefront previews and course tools available during the dispensary pause", async () => {
    const screen = await render(<Storefront />);
    await screen.findByDisplayValue("Grow Shop");

    expect(screen.getAllByTestId("link-/store/grow-shop")).toHaveLength(2);
    expect(screen.getAllByTestId("link-/store/grow-shop?line=line-1")).toHaveLength(2);
    expect(
      screen.queryAllByLabelText(/Dispensary discovery is unavailable/)
    ).toHaveLength(0);
    expect(screen.getByTestId("link-/home/commercial/courses/course-1")).toBeTruthy();
    expect(mockApiRequest.mock.calls.some(([, options]) => options?.method)).toBe(false);
  });

  it("redirects the legacy root storefront route to the commercial workspace", async () => {
    const screen = await render(<LegacyStorefrontRoute />);

    expect(screen.getByLabelText("Redirect /home/commercial/storefront")).toBeTruthy();
  });

  it("gives nested edit and preview routes shared back behavior", async () => {
    const editScreen = await render(<StorefrontEdit />);

    await waitFor(() => expect(editScreen.getByText("Edit Storefront")).toBeTruthy());
    await waitFor(() => expect(editScreen.getByDisplayValue("Grow Shop")).toBeTruthy());
    expect(editScreen.getByText("Shared Back /home/commercial/storefront")).toBeTruthy();
    await editScreen.unmount();

    const previewScreen = await render(<StorefrontPreview />);

    await waitFor(() =>
      expect(previewScreen.getByText("Storefront Preview")).toBeTruthy()
    );
    await waitFor(() =>
      expect(previewScreen.getByDisplayValue("Grow Shop")).toBeTruthy()
    );
    expect(
      previewScreen.getByText("Shared Back /home/commercial/storefront")
    ).toBeTruthy();
  });

  it.each(["/api/commercial/storefront", "/api/commercial/courses"])(
    "blocks edits and writes after an initial %s failure, then retries the existing store",
    async (failedPath) => {
      let loadAttempts = 0;
      mockApiRequest.mockImplementation((path: string, options?: any) => {
        if (path === failedPath && !options) {
          loadAttempts += 1;
          if (loadAttempts === 1) {
            return Promise.reject(new Error("Storefront workspace unavailable"));
          }
        }
        return apiResponseFor(path, options);
      });
      const screen = await render(<Storefront />);

      await waitFor(() =>
        expect(screen.getByText("Storefront workspace unavailable")).toBeTruthy()
      );
      expect(screen.getByLabelText("Storefront name").props.editable).toBe(false);
      expect(screen.getByLabelText("Storefront slug").props.editable).toBe(false);
      expect(screen.getByLabelText("Product name").props.editable).toBe(false);
      expect(screen.getByLabelText("Save storefront settings")).toBeDisabled();
      expect(screen.getByLabelText("Create storefront setup tasks")).toBeDisabled();
      expect(screen.getByLabelText("Upload storefront logo")).toBeDisabled();
      expect(
        screen.getByLabelText("Retry commercial storefront workspace")
      ).toBeEnabled();
      await fireEvent.press(screen.getByLabelText("Save storefront settings"));
      await fireEvent.press(screen.getByLabelText("Create storefront setup tasks"));
      await fireEvent.press(screen.getByLabelText("Upload storefront logo"));
      expect(
        mockApiRequest.mock.calls.filter(([, options]) => options?.method)
      ).toHaveLength(0);
      expect(mockPersistImageUri).not.toHaveBeenCalled();

      await fireEvent.press(screen.getByLabelText("Retry commercial storefront workspace"));

      await waitFor(() => expect(loadAttempts).toBe(2));
      await waitFor(() => expect(screen.getByDisplayValue("Grow Shop")).toBeTruthy());
      expect(screen.getByLabelText("Storefront name").props.editable).toBe(true);
      await fireEvent.changeText(
        screen.getByLabelText("Storefront name"),
        "Recovered Grow Shop"
      );
      await fireEvent.press(screen.getByLabelText("Save storefront settings"));

      await waitFor(() => expect(screen.getByText("Storefront saved.")).toBeTruthy());
      expect(mockApiRequest.mock.calls.filter(([, options]) => options?.method)).toEqual([
        [
          "/api/commercial/storefront",
          expect.objectContaining({
            method: "PATCH",
            body: expect.objectContaining({
              name: "Recovered Grow Shop",
              slug: "grow-shop"
            })
          })
        ]
      ]);
    }
  );

  it("rejects invalid storefront coordinates and product prices without writes", async () => {
    const screen = await render(<Storefront />);
    await waitFor(() => expect(screen.getByDisplayValue("Grow Shop")).toBeTruthy());

    await fireEvent.press(screen.getByLabelText("Storefront type Dispensary"));
    await fireEvent.changeText(screen.getByLabelText("Dispensary city"), "Boston");
    await fireEvent.changeText(screen.getByLabelText("Dispensary country"), "US");
    await fireEvent.changeText(screen.getByLabelText("Dispensary state"), "MA");
    await fireEvent.changeText(screen.getByLabelText("Dispensary latitude"), "100");
    await fireEvent.changeText(screen.getByLabelText("Dispensary longitude"), "-71.0589");
    await fireEvent.press(screen.getByLabelText("Save storefront settings"));

    expect(screen.getByText("Latitude must be a number from -90 to 90.")).toBeTruthy();
    expect(screen.getByLabelText("Dispensary latitude").props.value).toBe("100");
    expect(
      mockApiRequest.mock.calls.filter(
        ([path, options]) =>
          path === "/api/commercial/storefront" && options?.method === "PATCH"
      )
    ).toHaveLength(0);

    await fireEvent.changeText(screen.getByLabelText("Product name"), "Invalid price draft");
    await fireEvent.changeText(screen.getByLabelText("Product price dollars"), "-5");
    await fireEvent.press(screen.getByLabelText("Create storefront product"));

    expect(
      screen.getByText("Product price must be a number that is zero or greater.")
    ).toBeTruthy();
    expect(screen.getByLabelText("Product price dollars").props.value).toBe("-5");
    expect(
      mockApiRequest.mock.calls.filter(
        ([path, options]) =>
          path === "/api/commercial/products" && options?.method === "POST"
      )
    ).toHaveLength(0);

    await fireEvent.changeText(screen.getByLabelText("Product price dollars"), "10");
    await fireEvent.press(screen.getByLabelText("Publish product listing"));
    await fireEvent.press(screen.getByLabelText("Create storefront product"));

    expect(screen.getByText(/Published product still needs:/)).toBeTruthy();
    expect(
      mockApiRequest.mock.calls.filter(
        ([path, options]) =>
          path === "/api/commercial/products" && options?.method === "POST"
      )
    ).toHaveLength(0);
  });

  it("publishes a complete ordinary product from its saved amount without copied Stripe IDs", async () => {
    const screen = await render(<Storefront />);
    await waitFor(() => expect(screen.getByDisplayValue("Grow Shop")).toBeTruthy());
    await fireEvent.changeText(screen.getByLabelText("Product name"), "Garden consultation");
    await fireEvent.changeText(screen.getByLabelText("Product size or weight"), "One session");
    await fireEvent.changeText(screen.getByLabelText("Product grow interests"), "vegetables");
    await fireEvent.changeText(
      screen.getByLabelText("Product description"),
      "A garden planning session."
    );
    await fireEvent.changeText(
      screen.getByLabelText("Product image URL"),
      "https://example.com/garden.jpg"
    );
    await fireEvent.changeText(screen.getByLabelText("Product price dollars"), "10.00");
    await fireEvent.press(screen.getByLabelText("Publish product listing"));
    await fireEvent.press(screen.getByLabelText("Create storefront product"));

    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith(
        "/api/commercial/products",
        expect.objectContaining({
          method: "POST",
          body: expect.objectContaining({
            name: "Garden consultation",
            status: "published",
            price: 10,
            stripePriceId: undefined,
            stripeProductId: undefined,
            externalPurchaseUrl: undefined,
            inventoryItemId: undefined
          })
        })
      )
    );
    expect(
      mockApiRequest.mock.calls.filter(
        ([path, options]) =>
          path === "/api/commercial/products" && options?.method === "POST"
      )
    ).toHaveLength(1);
    expect(
      mockApiRequest.mock.calls.some(([path]) => String(path).includes("/checkout"))
    ).toBe(false);
  });

  it("does not turn a dispensary price into a GrowPath checkout path", async () => {
    const screen = await render(<Storefront />);
    await waitFor(() => expect(screen.getByDisplayValue("Grow Shop")).toBeTruthy());
    await fireEvent.press(screen.getByLabelText("Storefront type Dispensary"));
    await fireEvent.changeText(screen.getByLabelText("Product name"), "Informational listing");
    await fireEvent.changeText(screen.getByLabelText("Product size or weight"), "One unit");
    await fireEvent.changeText(screen.getByLabelText("Product grow interests"), "gardening");
    await fireEvent.changeText(
      screen.getByLabelText("Product description"),
      "Informational only."
    );
    await fireEvent.changeText(
      screen.getByLabelText("Product image URL"),
      "https://example.com/item.jpg"
    );
    await fireEvent.changeText(screen.getByLabelText("Product price dollars"), "10.00");
    await fireEvent.press(screen.getByLabelText("Publish product listing"));
    await fireEvent.press(screen.getByLabelText("Create storefront product"));
    expect(
      screen.getByText(/Published product still needs: website or pickup handoff/)
    ).toBeTruthy();
    expect(
      mockApiRequest.mock.calls.filter(
        ([path, options]) =>
          path === "/api/commercial/products" && options?.method === "POST"
      )
    ).toHaveLength(0);
  });

  it("saves storefront settings once and locks conflicting controls", async () => {
    let resolveSave: ((value: any) => void) | undefined;
    mockApiRequest.mockImplementation((path: string, options?: any) => {
      if (path === "/api/commercial/storefront" && options?.method === "PATCH") {
        return new Promise((resolve) => {
          resolveSave = resolve;
        });
      }
      return apiResponseFor(path, options);
    });
    const screen = await render(<Storefront />);
    await waitFor(() => expect(screen.getByDisplayValue("Grow Shop")).toBeTruthy());
    await fireEvent.changeText(screen.getByLabelText("Storefront name"), "Retained Store");
    const save = screen.getByLabelText("Save storefront settings");

    // The save remains pending until the assertions below have observed the lock.
    const user = userEvent.setup();
    await user.press(save);
    await user.press(save);

    expect(
      mockApiRequest.mock.calls.filter(
        ([path, options]) =>
          path === "/api/commercial/storefront" && options?.method === "PATCH"
      )
    ).toHaveLength(1);
    expect(screen.getByLabelText("Saving storefront settings in progress")).toBeTruthy();
    expect(screen.getByLabelText("Storefront name").props.editable).toBe(false);
    expect(
      screen.getByLabelText("Create storefront product").props.accessibilityState.disabled
    ).toBe(true);

    await act(() =>
      resolveSave?.({
        storefront: {
          id: "store-1",
          name: "Retained Store",
          slug: "grow-shop",
          isPublished: false
        }
      })
    );
    await waitFor(() => expect(screen.getByText("Storefront saved.")).toBeTruthy());
  });

  it("retains a failed product draft and reports the error in page", async () => {
    mockApiRequest.mockImplementation((path: string, options?: any) => {
      if (path === "/api/commercial/products" && options?.method === "POST") {
        return Promise.reject(new Error("Product creation unavailable"));
      }
      return apiResponseFor(path, options);
    });
    const screen = await render(<Storefront />);
    await waitFor(() => expect(screen.getByDisplayValue("Grow Shop")).toBeTruthy());
    await fireEvent.changeText(screen.getByLabelText("Product name"), "Keep failed product");
    await fireEvent.press(screen.getByLabelText("Create storefront product"));

    await waitFor(() =>
      expect(screen.getByText("Product creation unavailable")).toBeTruthy()
    );
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(screen.getByLabelText("Product name").props.value).toBe("Keep failed product");
  });

  it("uses one H1 and explicit H2 sections for the storefront workspace", async () => {
    const screen = await render(<Storefront />);
    await waitFor(() => expect(screen.getByDisplayValue("Grow Shop")).toBeTruthy());

    expect(screen.getByRole("header", { name: "Storefront" }).props["aria-level"]).toBe(
      1
    );
    [
      "Storefront Setup Checklist",
      "Storefront Launch Actions",
      "Product Lines",
      "Featured Courses",
      "Storefront Settings",
      "Public Discovery",
      "Upcoming Lives",
      "Active Feed Campaigns",
      "Create Product",
      "Products"
    ].forEach((heading) => {
      expect(screen.getByRole("header", { name: heading }).props["aria-level"]).toBe(2);
    });
    expect(screen.getByTestId("link-/home/commercial/regulated-commerce")).toBeTruthy();
    expect(screen.getByText(/informational inventory remain separate/i)).toBeTruthy();
  });
});
