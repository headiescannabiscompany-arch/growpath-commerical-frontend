import React from "react";
import fs from "fs";
import path from "path";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import { StyleSheet } from "react-native";

import CommercialHome from "@/app/home/commercial";
import CommercialCommunityRoute from "@/app/home/commercial/community";
import CommercialCoursesRoute from "@/app/home/commercial/courses";
import CommercialCourseDetailRoute from "@/app/home/commercial/courses/[courseId]";
import CommercialMarketingRoute from "@/app/home/commercial/marketing";
import CommercialMoreRoute from "@/app/home/commercial/more";
import CommercialOrdersRoute from "@/app/home/commercial/orders";
import CommercialProductLinesRoute from "@/app/home/commercial/product-lines";
import CommercialProductLineDetailRoute from "@/app/home/commercial/product-lines/[lineId]";
import CommercialProductsRoute from "@/app/home/commercial/products";
import CommercialProductDetailRoute from "@/app/home/commercial/products/[productId]";
import NewCommercialProductRoute from "@/app/home/commercial/products/new";
import CommercialBatchPlannerRoute from "@/app/home/commercial/batch-planner";
import CommercialBatchDetailRoute from "@/app/home/commercial/batch-planner/[batchId]";
import CommercialAnalyticsRoute from "@/app/home/commercial/analytics";
import CommercialEvidenceRunsRoute from "@/app/home/commercial/evidence-runs";
import CommercialEvidenceRunDetailRoute from "@/app/home/commercial/evidence-runs/[id]";
import NewCommercialEvidenceRunRoute from "@/app/home/commercial/evidence-runs/new";
import CommercialTrialsRoute from "@/app/home/commercial/trials";
import CommercialTrialDetailRoute from "@/app/home/commercial/trials/[trialId]";
import CommercialInventoryItemDetailRoute from "@/app/home/commercial/inventory/[id]";

const mockApiRequest = jest.fn();
const mockReplace = jest.fn();
const mockPush = jest.fn();
const mockBack = jest.fn();
const mockUseAuth = jest.fn();
const mockCan = jest.fn((_capability?: string) => true);
const mockWorkflowLinkMarker = (href: string) => `commercial-workflow-link:${href}`;
const mockPickLessonMedia = jest.fn();
const mockUploadCourseMedia = jest.fn();

jest.setTimeout(15000);

jest.mock("expo-router", () => {
  const React = require("react");
  const mockRouter = { replace: mockReplace, push: mockPush, back: mockBack };
  return {
    Link: ({ children, href }: any) =>
      React.cloneElement(React.Children.only(children), {
        href,
        testID: mockWorkflowLinkMarker(href)
      }),
    Redirect: ({ href }: any) => React.createElement("Redirect", { href }),
    useLocalSearchParams: () => ({
      growId: "grow-1",
      batchId: "batch-1",
      courseId: "course-1",
      lineId: "line-1",
      productId: "product-1",
      trialId: "trial-1",
      orderId: "order-1",
      id: "inventory-1"
    }),
    useRouter: () => mockRouter
  };
});

jest.mock("@/auth/AuthContext", () => ({
  useAuth: () => mockUseAuth()
}));

jest.mock("@/api/apiRequest", () => ({
  apiRequest: (...args: any[]) => mockApiRequest(...args)
}));

jest.mock("expo-image-picker", () => ({
  requestMediaLibraryPermissionsAsync: async () => ({ granted: true }),
  launchImageLibraryAsync: (...args: any[]) => mockPickLessonMedia(...args),
  MediaTypeOptions: { Images: "images", Videos: "videos" }
}));

jest.mock("@/api/uploads", () => ({
  ...jest.requireActual("@/api/uploads"),
  uploadCourseMedia: (...args: any[]) => mockUploadCourseMedia(...args)
}));

jest.mock("@/components/InlineError", () => ({
  InlineError: () => null
}));

jest.mock("@/entitlements", () => ({
  CAPABILITY_KEYS: {
    COMMERCIAL_INVENTORY_WRITE: "commercial_inventory_write",
    BUSINESS_DESK_READ: "business_desk_read"
  },
  useEntitlements: () => ({
    ready: true,
    plan: "commercial",
    mode: "commercial",
    can: mockCan
  })
}));

jest.mock("@/components/layout/AppPage", () => {
  const React = require("react");
  const { View } = require("react-native");
  return function MockAppPage({ children, header }: any) {
    return React.createElement(View, null, header, children);
  };
});

jest.mock("@/components/layout/AppCard", () => {
  const React = require("react");
  const { View } = require("react-native");
  return function MockAppCard({ children, ...props }: any) {
    return React.createElement(View, props, children);
  };
});

describe("commercial workflow pages", () => {
  beforeEach(() => {
    mockApiRequest.mockReset();
    mockPickLessonMedia.mockReset();
    mockUploadCourseMedia.mockReset();
    mockReplace.mockReset();
    mockPush.mockReset();
    mockBack.mockReset();
    mockCan.mockReset();
    mockCan.mockReturnValue(true);
    mockUseAuth.mockReturnValue({
      user: { email: "brand@example.com", role: "user" },
      logout: jest.fn()
    });
    mockApiRequest.mockImplementation((path: string, options?: any) => {
      if (path === "/api/commercial/dashboard") {
        return Promise.resolve({
          dashboard: {
            storefront: {
              name: "Living Soil Labs",
              slug: "living-soil-labs",
              status: "draft"
            },
            counts: {
              activeTrials: 3,
              completedTrials: 2,
              productsMissingCompletedTrials: 1,
              batches: 4,
              productLines: 2,
              products: 5,
              productsMissingBatches: 1,
              storefrontViews: 88,
              inventory: 9,
              lowStock: 2,
              externalLeads: 6,
              orders: 7,
              draftPosts: 1,
              draftCourses: 2,
              courses: 4,
              posts: 3,
              adClicks: 42,
              externalClicks: 19,
              productViews: 75
            },
            actionItems: [
              {
                type: "product_missing_batch",
                title: "Bloom Topdress",
                priority: "medium",
                productId: "product-1"
              },
              {
                type: "inventory_low_stock",
                title: "Restock base soil bags",
                priority: "high",
                inventoryId: "inventory-1"
              },
              {
                type: "product_trial_followup",
                title: "Review veg trial evidence",
                priority: "normal",
                productTrialId: "trial-1"
              },
              {
                type: "feed_campaign_missing_destination",
                title: "Fix launch campaign CTA",
                priority: "high",
                feedCampaignId: "campaign-1"
              },
              {
                type: "order_fulfillment_due",
                title: "Fulfill wholesale order",
                priority: "medium",
                orderId: "order-1"
              },
              {
                type: "storefront_setup_alert",
                title: "Resolve storefront setup alert",
                priority: "critical",
                alertId: "alert-1"
              }
            ],
            guidance: [
              "Products need linked formulas/batches before strong public claims."
            ]
          }
        });
      }
      if (path === "/api/commercial/product-lines" && !options) {
        return Promise.resolve({
          productLines: [
            {
              id: "line-1",
              name: "Living Soil Line",
              category: "soil",
              status: "draft",
              publicSummary: "Purpose-built soil products",
              growInterests: ["living soil", "dry amendments"]
            }
          ]
        });
      }
      if (path === "/api/commercial/product-lines" && options?.method === "POST") {
        return Promise.resolve({ productLine: { id: "line-new", ...options.body } });
      }
      if (path === "/api/commercial/product-lines/line-1" && !options) {
        return Promise.resolve({
          productLine: {
            id: "line-1",
            name: "Living Soil Line",
            category: "soil",
            status: "testing",
            publicSummary: "Purpose-built soil products",
            description: "Seedling, veg, flower, and topdress products.",
            coverImageUrl: "https://example.com/line.jpg",
            growInterests: ["living soil", "dry amendments"]
          }
        });
      }
      if (
        path === "/api/commercial/product-lines/line-1" &&
        options?.method === "PATCH"
      ) {
        return Promise.resolve({
          productLine: {
            id: "line-1",
            name: "Living Soil Line",
            ...options.body
          }
        });
      }
      if (path === "/api/commercial/products" && !options) {
        return Promise.resolve({
          products: [
            {
              id: "product-1",
              name: "Living Soil Base",
              category: "soil_mix",
              status: "published",
              sku: "LSL-BASE",
              shortDescription: "Seedling-safe base soil",
              growInterests: ["living soil", "seedlings"],
              productLineId: "line-1",
              linkedRecipeId: "recipe-1",
              linkedCourseIds: ["course-1"],
              linkedLiveIds: ["live-1"],
              linkedFeedCampaignIds: ["campaign-1"],
              forumThreadId: "thread-product",
              externalPurchaseUrl: "https://example.com/base"
            }
          ]
        });
      }
      if (path === "/api/commercial/products" && options?.method === "POST") {
        return Promise.resolve({ product: { id: "product-new", ...options.body } });
      }
      if (path === "/api/commercial/orders" && (!options || options?.method === "GET")) {
        return Promise.resolve({
          orders: [
            {
              id: "order-1",
              productName: "Living Soil Base",
              customerName: "Casey Grower",
              customerEmail: "casey@example.com",
              quantity: 2,
              amountCents: 8400,
              currency: "usd",
              status: "paid",
              fulfillmentStatus: "unfulfilled",
              createdAt: "2026-07-01T12:00:00.000Z"
            }
          ]
        });
      }
      if (path === "/api/tasks" && options?.method === "POST") {
        return Promise.resolve({ task: { id: "task-new", ...options.body } });
      }
      if (path === "/api/commercial/products/product-1" && !options) {
        return Promise.resolve({
          product: {
            id: "product-1",
            name: "Living Soil Base",
            category: "soil_mix",
            status: "published",
            sku: "LSL-BASE",
            shortDescription: "Seedling-safe base soil",
            externalPurchaseUrl: "https://example.com/base",
            stripeProductId: "prod_product_existing",
            unitSize: "1 cu ft bag",
            productLineId: "line-1",
            growInterests: ["living soil", "seedlings"],
            specs: {
              sourceTool: "soil-builder",
              npk: "3-1-1",
              guaranteedAnalysis: "N 3 / P2O5 1 / K2O 1",
              guaranteedAnalysisEstimate: { N: 3, P2O5: 1, K2O: 1 },
              elementalEstimate: { N: 3, P: 0.4364, K: 0.8301 },
              ingredients: ["Compost", "Aeration", "Dry amendments"],
              directions: "Mix, moisten, and rest before transplant.",
              applicationRate: "Use as full medium",
              releaseCurve: { summary: "fast nitrogen plus slow background" },
              warnings: ["Compost values are estimates unless lab-tested."]
            }
          }
        });
      }
      if (path === "/api/commercial/products/product-1" && options?.method === "PATCH") {
        return Promise.resolve({
          product: {
            id: "product-1",
            name: "Living Soil Base",
            ...options.body
          }
        });
      }
      if (path === "/api/commercial/products/product-1/effectiveness") {
        return Promise.resolve({
          summary: {
            batchCount: 1,
            completedTrialCount: 1,
            growCount: 1,
            courseCount: 1,
            harvestQualityCount: 1,
            commercialCropSummaryCount: 1,
            latestHarvestQualityNotes: "Dense flower with strong citrus aroma.",
            latestCommercialCropSummary:
              "Product trial crop finished with strong quality and clear limitations.",
            publicProofReady: true,
            claimGuard:
              "Use linked batches, grow logs, pH/EC checks, harvest, dry/cure, and trial outcomes before making public product claims.",
            warnings: []
          },
          linked: {
            batches: [{ id: "batch-1" }],
            trials: [{ id: "trial-1" }],
            grows: [{ id: "grow-1" }],
            courses: [{ id: "course-1" }]
          }
        });
      }
      if (path === "/api/commercial/grows" && !options) {
        return Promise.resolve({
          grows: [
            {
              id: "grow-1",
              name: "Bloom Formula Trial",
              purpose: "product_trial",
              cropType: "cannabis",
              cultivar: "Sour Diesel",
              medium: "living_soil",
              productId: "product-1",
              batchId: "batch-1",
              publicShareStatus: "evidence_building",
              measurementPlan: "pH/EC, vigor, diagnosis, harvest quality",
              status: "active"
            }
          ]
        });
      }
      if (path === "/api/commercial/grows" && options?.method === "POST") {
        return Promise.resolve({ grow: { id: "grow-new", ...options.body } });
      }
      if (path === "/api/commercial/grows/grow-1" && !options) {
        return Promise.resolve({
          grow: {
            id: "grow-1",
            name: "Bloom Formula Trial",
            purpose: "product_trial",
            cropType: "cannabis",
            cultivar: "Sour Diesel",
            medium: "living_soil",
            plantCount: 4,
            productId: "product-1",
            productLineId: "line-1",
            batchId: "batch-1",
            formulaVersion: "v1",
            measurementPlan: "Track pH/EC, vigor, diagnosis, harvest, and dry/cure.",
            harvestQualityNotes: "Dense flower, strong citrus fuel aroma, clean dry.",
            commercialCropSummary:
              "Bloom formula trial finished with strong aroma and no major burn.",
            publicShareStatus: "evidence_building",
            status: "active",
            notes: "Needs week three update."
          }
        });
      }
      if (path === "/api/commercial/grows/grow-1" && options?.method === "PATCH") {
        return Promise.resolve({
          grow: {
            id: "grow-1",
            name: "Bloom Formula Trial",
            purpose: "product_trial",
            ...options.body
          }
        });
      }
      if (path === "/api/commercial/batches" && !options) {
        return Promise.resolve({
          batches: [
            {
              id: "batch-1",
              batchName: "Seedling Soil Batch",
              batchCode: "SSB-001",
              purpose: "seedling",
              formulaVersion: "v1",
              productId: "product-1",
              linkedTrialId: "trial-1",
              trialGrowId: "grow-1",
              releaseTimelineNotes: "Fast nitrogen plus slow background nutrition",
              status: "ready"
            }
          ]
        });
      }
      if (path === "/api/commercial/batches" && options?.method === "POST") {
        return Promise.resolve({ batch: { id: "batch-new", ...options.body } });
      }
      if (path === "/api/commercial/batches/batch-1" && !options) {
        return Promise.resolve({
          batch: {
            id: "batch-1",
            batchName: "Seedling Soil Batch",
            batchCode: "SSB-001",
            purpose: "seedling",
            formulaVersion: "v1",
            productId: "product-1",
            productLineId: "line-1",
            linkedTrialId: "trial-1",
            trialGrowId: "grow-1",
            batchVolume: 40,
            batchVolumeUnit: "cu_ft",
            estimatedCost: 250,
            guaranteedAnalysisNotes: "3-1-1 label target with elemental estimate.",
            releaseTimelineNotes: "Fast nitrogen plus slow background nutrition",
            ingredientSummary: "Compost, aeration, slow background amendments.",
            mixingInstructions: "Blend evenly and rest before use.",
            notes: "Use in seedling safety trial.",
            status: "ready"
          }
        });
      }
      if (path === "/api/commercial/batches/batch-1" && options?.method === "PATCH") {
        return Promise.resolve({
          batch: {
            id: "batch-1",
            batchName: "Seedling Soil Batch",
            ...options.body
          }
        });
      }
      if (path === "/api/commercial/courses" && !options) {
        return Promise.resolve({
          courses: [
            {
              id: "course-1",
              title: "Living Soil Product Use",
              description: "How to use the seedling soil line",
              thumbnailUrl: "https://example.com/course-thumb.jpg",
              category: "product_education",
              growInterests: ["living soil"],
              skillLevel: "beginner",
              access: "free",
              stripeProductId: "prod_course_existing",
              stripePriceId: "price_course_existing",
              linkedLiveIds: ["live-1"],
              modules: [{ title: "Start here" }],
              lessons: [{ title: "Application rate" }],
              quizzes: [{ title: "Label check" }],
              tasks: [{ title: "Watch lesson" }],
              status: "draft"
            },
            {
              id: "course-2",
              title: "Bloom Topdress Workshop",
              description: "",
              category: "product_education",
              growInterests: [],
              access: "paid",
              price: 0,
              linkedProductIds: ["product-2"],
              linkedProductLineIds: ["line-1"],
              linkedTrialIds: ["trial-2"],
              linkedGrowIds: ["grow-2"],
              linkedLiveIds: ["live-2"],
              linkedFeedCampaignIds: ["campaign-2"],
              forumThreadId: "thread-course",
              modules: [],
              lessons: [],
              status: "draft"
            }
          ]
        });
      }
      if (path === "/api/commercial/courses" && options?.method === "POST") {
        return Promise.resolve({ course: { id: "course-new", ...options.body } });
      }
      if (path === "/api/commercial/courses/course-1" && !options) {
        return Promise.resolve({
          course: {
            id: "course-1",
            title: "Living Soil Product Use",
            description: "How to use the seedling soil line",
            thumbnailUrl: "https://example.com/course-thumb.jpg",
            bannerUrl: "https://example.com/course-banner.jpg",
            category: "product_education",
            access: "free",
            price: 49,
            growInterests: ["living soil"],
            stripeProductId: "prod_course_existing",
            stripePriceId: "price_course_existing",
            linkedProductIds: ["product-1"],
            linkedProductLineIds: ["line-1"],
            linkedTrialIds: ["trial-1"],
            linkedGrowIds: ["grow-1"],
            linkedLiveIds: ["live-1"],
            lessons: [
              {
                id: "lesson-1",
                title: "Application rate",
                body: "Topdress and water in.",
                lessonType: "article",
                relatedProductIds: ["product-1"],
                relatedLiveIds: ["live-1"],
                forumThreadId: "thread-1",
                taskTemplate: { title: "Complete application checklist" },
                status: "draft",
                order: 1
              }
            ],
            status: "draft"
          }
        });
      }
      if (path === "/api/commercial/courses/course-1" && options?.method === "PATCH") {
        return Promise.resolve({
          course: {
            id: "course-1",
            title: "Living Soil Product Use",
            thumbnailUrl: "https://example.com/course-thumb.jpg",
            price: 49,
            growInterests: ["living soil"],
            lessons: [{ id: "lesson-1", title: "Application rate" }],
            ...options.body
          }
        });
      }
      if (
        path === "/api/commercial/courses/course-1/lessons" &&
        options?.method === "POST"
      ) {
        return Promise.resolve({
          course: {
            id: "course-1",
            title: "Living Soil Product Use",
            thumbnailUrl: "https://example.com/course-thumb.jpg",
            bannerUrl: "https://example.com/course-updated-banner.jpg",
            category: "Facility training",
            description: "Updated product course description.",
            access: "paid",
            price: 59,
            growInterests: ["living soil"],
            stripeProductId: "prod_course_updated",
            stripePriceId: "price_course_updated",
            lessons: [{ id: "lesson-new", ...options.body }]
          },
          lesson: { id: "lesson-new", ...options.body }
        });
      }
      if (
        path === "/api/commercial/courses/course-1/lessons/lesson-1" &&
        options?.method === "PATCH"
      ) {
        return Promise.resolve({
          course: {
            id: "course-1",
            title: "Living Soil Product Use",
            thumbnailUrl: "https://example.com/course-thumb.jpg",
            bannerUrl: "https://example.com/course-banner.jpg",
            category: "product_education",
            description: "How to use the seedling soil line",
            access: "free",
            growInterests: ["living soil"],
            lessons: [{ id: "lesson-1", ...options.body }],
            status: "draft"
          }
        });
      }
      if (
        path === "/api/commercial/courses/course-1/publish" &&
        options?.method === "POST"
      ) {
        return Promise.resolve({
          course: {
            id: "course-1",
            title: "Living Soil Product Use",
            thumbnailUrl: "https://example.com/course-updated-thumb.jpg",
            bannerUrl: "https://example.com/course-updated-banner.jpg",
            category: "Facility training",
            description: "Updated product course description.",
            access: "paid",
            price: 59,
            growInterests: ["living soil", "dry amendments"],
            stripeProductId: "prod_course_updated",
            stripePriceId: "price_course_updated",
            lessons: [{ id: "lesson-new", title: "Water-in schedule" }],
            status: "published"
          }
        });
      }
      if (
        path === "/api/commercial/courses/course-1/unpublish" &&
        options?.method === "POST"
      ) {
        return Promise.resolve({
          course: {
            id: "course-1",
            title: "Living Soil Product Use",
            thumbnailUrl: "https://example.com/course-updated-thumb.jpg",
            bannerUrl: "https://example.com/course-updated-banner.jpg",
            category: "Facility training",
            description: "Updated product course description.",
            access: "paid",
            price: 59,
            growInterests: ["living soil", "dry amendments"],
            stripeProductId: "prod_course_updated",
            stripePriceId: "price_course_updated",
            lessons: [{ id: "lesson-new", title: "Water-in schedule" }],
            status: "draft"
          }
        });
      }
      if (path === "/api/commercial/courses/course-1" && options?.method === "DELETE") {
        return Promise.resolve({ archived: true });
      }
      if (path === "/api/forum/feed/latest" && !options?.method) {
        return Promise.resolve({
          posts: [
            {
              id: "support-1",
              type: "product_qna",
              title: "How to use Bloom Mix",
              body: "Use it as a measured topdress and water in.",
              tags: ["support"],
              linkedProductId: "product-1",
              linkedCourseId: "course-1",
              linkedTrialId: "trial-1",
              linkedGrowId: "grow-1",
              linkedStorefrontSlug: "living-soil-labs"
            }
          ]
        });
      }
      if (path === "/api/forum/create" && options?.method === "POST") {
        return Promise.resolve({ post: { id: "post-new", ...options.body } });
      }
      if (path === "/api/commercial/campaigns" && !options) {
        return Promise.resolve({
          campaigns: [
            {
              id: "campaign-1",
              name: "Bloom Mix Launch",
              description: "Launch linked to the bloom product page",
              objective: "traffic",
              status: "scheduled",
              linkedProductId: "product-1",
              linkedProductLineId: "line-1",
              linkedCourseId: "course-1",
              linkedTrialId: "trial-1",
              linkedGrowId: "grow-1",
              brandSlug: "living-soil-labs",
              targetUrl: "https://example.com/bloom",
              clickCount: 42,
              budget: { totalBudget: 125 }
            }
          ]
        });
      }
      if (path === "/api/commercial/campaigns" && options?.method === "POST") {
        return Promise.resolve({ campaign: { id: "campaign-new", ...options.body } });
      }
      if (path === "/api/commercial/trials" && !options) {
        return Promise.resolve({
          trials: [
            {
              id: "trial-1",
              trialName: "Seedling Safety",
              purpose: "seedling_safety",
              status: "planned",
              productId: "product-1",
              growId: "grow-1"
            }
          ]
        });
      }
      if (path === "/api/commercial/trials" && options?.method === "POST") {
        return Promise.resolve({ trial: { id: "trial-new", ...options.body } });
      }
      if (path === "/api/commercial/trials/trial-1" && !options) {
        return Promise.resolve({
          trial: {
            id: "trial-1",
            trialName: "Seedling Safety",
            purpose: "seedling_safety",
            status: "active",
            productId: "product-1",
            productLineId: "line-1",
            batchId: "batch-1",
            growId: "grow-1",
            cropType: "cannabis",
            cultivar: "Sour Diesel",
            plantCount: 4,
            effectivenessSummary: "Strong seedling emergence with no burn.",
            harvestQualityNotes: "Clean finish with strong aroma after cure.",
            commercialCropSummary:
              "Seedling safety crop completed cleanly with good final quality.",
            notes: "Needs dry/cure data before public claim.",
            AIReview: {
              summary: "Good early vigor, limited final quality data.",
              evidence: ["No seedling burn", "Vigor stayed high"],
              limitations: ["Small sample size"]
            }
          }
        });
      }
      if (path === "/api/commercial/trials/trial-1" && options?.method === "PATCH") {
        return Promise.resolve({
          trial: {
            id: "trial-1",
            trialName: "Seedling Safety",
            ...options.body
          }
        });
      }
      if (
        path === "/api/commercial/trials/trial-1/ai-review" &&
        options?.method === "POST"
      ) {
        return Promise.resolve({
          trial: {
            id: "trial-1",
            trialName: "Seedling Safety",
            AIReview: options.body
          },
          aiReview: options.body
        });
      }
      if (
        path === "/api/business-inventory/inventory-1" &&
        (!options || options?.method === "GET")
      ) {
        return Promise.resolve({
          item: {
            id: "inventory-1",
            name: "Kelp Meal",
            sku: "KELP-001",
            itemType: "ingredient",
            category: "dry_amendment",
            quantity: 4,
            unit: "lb",
            reorderPoint: 5,
            vendor: "Amendment Supplier",
            linkedProductId: "product-1",
            linkedTrialId: "trial-1",
            linkedGrowId: "grow-1",
            location: "Dry room shelf A",
            status: "active",
            notes: "Used for veg mix test batches"
          }
        });
      }
      if (path === "/api/business-inventory/inventory-1" && options?.method === "PATCH") {
        return Promise.resolve({
          item: {
            id: "inventory-1",
            name: "Kelp Meal",
            ...options.data
          }
        });
      }
      if (path === "/api/commercial/analytics/overview") {
        return Promise.resolve({
          overview: {
            adClicks: 42,
            marketingClicks: 19,
            storefrontViews: 100,
            brandProfileViews: 33,
            productViews: 75,
            feedClicks: 12,
            feedImpressions: 120,
            feedConversions: 8,
            courseStarts: 6,
            liveViews: 25,
            liveRsvps: 7,
            orderCount: 5,
            orderRevenueCents: 8400,
            orderRevenueByCurrency: { USD: 8400 },
            forumReplies: 4,
            activeTrials: 3,
            completedTrials: 2,
            breakdowns: {
              ads: [
                {
                  key: "campaign-1",
                  label: "Veg Mix Launch",
                  count: 42,
                  eventTypes: ["ad_click"]
                }
              ],
              products: [
                {
                  key: "product-1",
                  label: "Veg Mix",
                  count: 17,
                  eventTypes: ["product_view", "product_external_link_click"]
                }
              ],
              storefronts: [
                {
                  key: "living-soil-labs",
                  label: "Living Soil Labs",
                  count: 11,
                  eventTypes: ["storefront_view"]
                }
              ],
              links: [
                {
                  key: "https://example.com/veg",
                  label: "Shop Veg Mix",
                  count: 9,
                  eventTypes: ["product_external_link_click"]
                }
              ],
              courses: [{ key: "course-1", label: "Living Soil 101", count: 6 }],
              lives: [{ key: "live-1", label: "Soil Q&A", count: 7 }],
              orders: [{ key: "product-1", label: "Paid product order", count: 5 }],
              growInterests: [{ key: "living-soil", label: "living-soil", count: 9 }]
            }
          }
        });
      }
      if (path === "/api/tasks" && options?.method === "POST") {
        return Promise.resolve({ task: { id: "task-dashboard", ...options.body } });
      }
      return Promise.resolve({});
    });
  });

  it("loads commercial home dashboard aggregation from backend", async () => {
    const screen = await render(<CommercialHome />);

    expect(screen.getByText("Brand Dashboard")).toBeTruthy();
    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith("/api/commercial/dashboard")
    );
    expect(
      screen.getByText("Storefront: Living Soil Labs /living-soil-labs")
    ).toBeTruthy();
    expect(
      screen.getByText(
        "Storefront slug is set, but the public brand home is still draft."
      )
    ).toBeTruthy();
    expect(screen.getAllByText("Draft").length).toBeGreaterThan(0);
    expect(screen.getByLabelText("Open Storefront").props.href).toBe(
      "/home/commercial/storefront"
    );
    expect(screen.getByLabelText("Edit Storefront").props.href).toBe(
      "/home/commercial/storefront/edit"
    );
    expect(screen.getByLabelText("View as User").props.href).toBe(
      "/store/living-soil-labs"
    );
    expect(screen.getByLabelText("Add Product").props.href).toBe(
      "/home/commercial/products/new"
    );
    expect(
      screen.getByText(
        "Brand profile and storefront plus the shared core surfaces, products, courses, lives, feed campaigns, orders, Stripe readiness, and analytics."
      )
    ).toBeTruthy();
    expect(screen.getByText("Shared core surfaces")).toBeTruthy();
    expect(
      screen.getAllByTestId(mockWorkflowLinkMarker("/home/commercial")).length
    ).toBeGreaterThan(0);
    expect(
      screen.getAllByTestId(mockWorkflowLinkMarker("/home/commercial/grows")).length
    ).toBeGreaterThan(0);
    expect(
      screen.getAllByTestId(mockWorkflowLinkMarker("/videos?tab=library")).length
    ).toBeGreaterThan(0);
    expect(
      screen.getAllByTestId(mockWorkflowLinkMarker("/home/commercial/discover")).length
    ).toBeGreaterThan(0);
    expect(
      screen.getAllByTestId(mockWorkflowLinkMarker("/home/notifications")).length
    ).toBeGreaterThan(0);
    expect(
      screen.getAllByTestId(mockWorkflowLinkMarker("/home/commercial/tasks")).length
    ).toBeGreaterThan(0);
    expect(screen.getByText("Action Items")).toBeTruthy();
    expect(screen.getByText("Bloom Topdress")).toBeTruthy();
    expect(screen.getByText("Restock base soil bags")).toBeTruthy();
    expect(screen.getByText("Review veg trial evidence")).toBeTruthy();
    expect(screen.getByText("Fix launch campaign CTA")).toBeTruthy();
    expect(screen.getByText("Dashboard Guidance")).toBeTruthy();
    expect(screen.getByText("Commercial launch assistant")).toBeTruthy();
    expect(screen.getByText("Open Commercial Tasks")).toBeTruthy();
    expect(screen.getByText("Plan Campaign Work")).toBeTruthy();
    expect(screen.queryByText("Platform Administration")).toBeNull();
    expect(screen.getAllByText("88").length).toBeGreaterThan(0);
    expect(screen.getAllByText("19").length).toBeGreaterThan(0);

    await fireEvent.press(
      screen.getByLabelText("Create task for dashboard action Bloom Topdress")
    );

    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith(
        "/api/tasks",
        expect.objectContaining({
          method: "POST",
          body: expect.objectContaining({
            workspaceType: "commercial",
            title: "Resolve dashboard action: Bloom Topdress",
            allDay: true,
            calendarType: "product_dashboard_task",
            sourceStage: "product_action",
            sourceType: "product",
            sourceId: "product-1",
            sourceObjectId: "product-1",
            actionItemType: "product_missing_batch",
            actionItemTitle: "Bloom Topdress",
            linkedProductId: "product-1",
            priority: "medium",
            reminderPlan: { label: "24 hours before", channels: ["in_app"] }
          })
        })
      )
    );
    expect(screen.getByText("Commercial dashboard task created.")).toBeTruthy();
    await waitFor(() => expect(screen.queryByText("Creating...")).toBeNull());

    await fireEvent.press(
      screen.getByLabelText("Create task for dashboard action Restock base soil bags")
    );
    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith(
        "/api/tasks",
        expect.objectContaining({
          method: "POST",
          body: expect.objectContaining({
            title: "Resolve dashboard action: Restock base soil bags",
            allDay: true,
            calendarType: "inventory_dashboard_task",
            sourceStage: "inventory_action",
            sourceType: "inventory",
            sourceId: "inventory-1",
            linkedInventoryId: "inventory-1",
            priority: "high"
          })
        })
      )
    );
    await waitFor(() => expect(screen.queryByText("Creating...")).toBeNull());

    await fireEvent.press(
      screen.getByLabelText("Create task for dashboard action Review veg trial evidence")
    );
    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith(
        "/api/tasks",
        expect.objectContaining({
          method: "POST",
          body: expect.objectContaining({
            title: "Resolve dashboard action: Review veg trial evidence",
            allDay: true,
            calendarType: "product_trial_dashboard_task",
            sourceStage: "product_trial_action",
            sourceType: "product_trial",
            sourceId: "trial-1",
            linkedProductTrialId: "trial-1",
            linkedTrialId: "trial-1",
            priority: "normal"
          })
        })
      )
    );
    await waitFor(() => expect(screen.queryByText("Creating...")).toBeNull());

    await fireEvent.press(
      screen.getByLabelText("Create task for dashboard action Fix launch campaign CTA")
    );
    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith(
        "/api/tasks",
        expect.objectContaining({
          method: "POST",
          body: expect.objectContaining({
            title: "Resolve dashboard action: Fix launch campaign CTA",
            allDay: true,
            calendarType: "feed_campaign_dashboard_task",
            sourceStage: "campaign_action",
            sourceType: "feed_campaign",
            sourceId: "campaign-1",
            linkedFeedCampaignId: "campaign-1",
            linkedFeedPostId: "campaign-1",
            priority: "high"
          })
        })
      )
    );

    await waitFor(() => expect(screen.queryByText("Creating...")).toBeNull());

    await fireEvent.press(
      screen.getByLabelText("Create task for dashboard action Fulfill wholesale order")
    );
    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith(
        "/api/tasks",
        expect.objectContaining({
          method: "POST",
          body: expect.objectContaining({
            title: "Resolve dashboard action: Fulfill wholesale order",
            allDay: true,
            calendarType: "order_dashboard_task",
            sourceStage: "order_action",
            sourceType: "order",
            sourceId: "order-1",
            linkedOrderId: "order-1",
            priority: "medium"
          })
        })
      )
    );

    await waitFor(() => expect(screen.queryByText("Creating...")).toBeNull());

    await fireEvent.press(
      screen.getByLabelText(
        "Create task for dashboard action Resolve storefront setup alert"
      )
    );
    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith(
        "/api/tasks",
        expect.objectContaining({
          method: "POST",
          body: expect.objectContaining({
            title: "Resolve dashboard action: Resolve storefront setup alert",
            allDay: true,
            calendarType: "alert_dashboard_task",
            sourceStage: "alert_action",
            sourceType: "alert",
            sourceId: "alert-1",
            linkedAlertId: "alert-1",
            priority: "critical"
          })
        })
      )
    );
  });

  it("does not claim missing setup or zero activity while the dashboard is pending", async () => {
    let resolve!: (value: any) => void;
    mockApiRequest.mockReturnValue(
      new Promise((done) => {
        resolve = done;
      })
    );
    const screen = await render(<CommercialHome />);
    expect(screen.getByText("Loading dashboard data...")).toBeTruthy();
    expect(screen.queryByText(/Draft shell:/)).toBeNull();
    expect(screen.queryByText("Missing")).toBeNull();
    expect(screen.queryByText("No products yet")).toBeNull();
    expect(screen.queryByText("Draft")).toBeNull();
    expect(screen.queryByText("0")).toBeNull();
    expect(screen.getByLabelText("Open Storefront")).toBeTruthy();
    await act(async () =>
      resolve({
        dashboard: {
          storefront: { slug: "saved", isPublished: true },
          counts: { products: 2 }
        }
      })
    );
    expect(screen.getByText("Storefront is live at /saved.")).toBeTruthy();
    expect(screen.getByText("2 ready")).toBeTruthy();
  });

  it.each([404, 500])(
    "keeps dashboard failure %s distinct from empty and retries once",
    async (status) => {
      mockApiRequest.mockRejectedValueOnce(
        Object.assign(new Error("Request failed"), { status })
      );
      const screen = await render(<CommercialHome />);
      await waitFor(() => expect(screen.getByLabelText("Retry dashboard")).toBeTruthy());
      expect(
        screen.getByText("Dashboard unavailable. Your saved store has not been changed.")
      ).toBeTruthy();
      expect(screen.queryByText(/Draft shell:/)).toBeNull();
      expect(screen.queryByText("0")).toBeNull();
      let resolve!: (value: any) => void;
      mockApiRequest.mockReturnValueOnce(
        new Promise((done) => {
          resolve = done;
        })
      );
      const retry = screen.getByLabelText("Retry dashboard");
      try {
        await act(async () => {
          await fireEvent.press(retry);
          await fireEvent.press(retry);
        });
        expect(mockApiRequest).toHaveBeenCalledTimes(2);
        expect(screen.getByText("Loading dashboard data...")).toBeTruthy();
      } finally {
        await act(async () => resolve({ dashboard: { counts: { products: 0 } } }));
      }
      expect(screen.getByText("No products yet")).toBeTruthy();
      expect(screen.queryByLabelText("Retry dashboard")).toBeNull();
      expect(mockApiRequest.mock.calls.every((call) => call.length === 1)).toBe(true);
    }
  );

  it.each([null, [], "invalid", { dashboard: null }, { success: false }])(
    "rejects an unverifiable dashboard response %j",
    async (response) => {
      mockApiRequest.mockResolvedValue(response);
      const screen = await render(<CommercialHome />);
      await waitFor(() => expect(screen.getByLabelText("Retry dashboard")).toBeTruthy());
      expect(screen.queryByText("No products yet")).toBeNull();
    }
  );

  it("ignores a previous account's late dashboard and clears saved state on session change", async () => {
    let oldResolve!: (value: any) => void;
    let currentResolve!: (value: any) => void;
    mockApiRequest
      .mockReturnValueOnce(
        new Promise((done) => {
          oldResolve = done;
        })
      )
      .mockReturnValueOnce(
        new Promise((done) => {
          currentResolve = done;
        })
      );
    const screen = await render(<CommercialHome />);
    mockUseAuth.mockReturnValue({
      user: { email: "other@example.com" },
      token: "other-session"
    });
    await screen.rerender(<CommercialHome />);
    await act(async () =>
      oldResolve({
        dashboard: { storefront: { slug: "old-private", isPublished: true } }
      })
    );
    expect(screen.queryByText(/old-private/)).toBeNull();
    expect(screen.getByText("Loading dashboard data...")).toBeTruthy();
    await act(async () =>
      currentResolve({
        dashboard: { storefront: { slug: "current-store", isPublished: true } }
      })
    );
    expect(screen.getByText("Storefront is live at /current-store.")).toBeTruthy();
    mockApiRequest.mockReturnValueOnce(new Promise(() => {}));
    mockUseAuth.mockReturnValue({
      user: { email: "other@example.com" },
      token: "renewed-session"
    });
    await screen.rerender(<CommercialHome />);
    expect(screen.queryByText(/current-store/)).toBeNull();
    expect(screen.getByText("Loading dashboard data...")).toBeTruthy();
  });

  it("does not reuse a dashboard after leaving and remounting", async () => {
    const first = await render(<CommercialHome />);
    await waitFor(() =>
      expect(first.getByText(/Storefront: Living Soil Labs/)).toBeTruthy()
    );
    await first.unmount();
    mockApiRequest.mockReturnValueOnce(new Promise(() => {}));
    const second = await render(<CommercialHome />);
    expect(second.getByText("Loading dashboard data...")).toBeTruthy();
    expect(second.queryByText(/Storefront: Living Soil Labs/)).toBeNull();
    expect(mockApiRequest).toHaveBeenCalledTimes(2);
  });

  it.each([
    { isPublished: true, status: "draft", storefrontStatus: "draft", live: true },
    { isPublished: false, status: "active", storefrontStatus: "published", live: false },
    {
      isPublished: undefined,
      status: "published",
      storefrontStatus: "draft",
      live: true
    },
    { isPublished: undefined, status: undefined, storefrontStatus: "draft", live: false }
  ])("uses saved publication state for dashboard visibility: %j", async (fixture) => {
    mockApiRequest.mockResolvedValue({
      dashboard: {
        storefront: { name: "QA Store", slug: "qa-store", ...fixture },
        counts: { products: 1 }
      }
    });
    const screen = await render(<CommercialHome />);
    const expected = fixture.live
      ? "Storefront is live at /qa-store."
      : "Storefront slug is set, but the public brand home is still draft.";
    await waitFor(() => expect(screen.getByText(expected)).toBeTruthy());
    expect(screen.getByText(fixture.live ? "published" : "draft")).toBeTruthy();
    expect(screen.getAllByText(fixture.live ? "Live" : "Draft").length).toBeGreaterThan(
      0
    );
    if (fixture.live) expect(screen.queryByText("Draft")).toBeNull();
    expect(mockApiRequest.mock.calls.every((call) => call.length === 1)).toBe(true);
  });

  it("keeps platform governance reachable for an administrator in Commercial", async () => {
    mockUseAuth.mockReturnValue({
      user: { email: "admin@growpathai.com", role: "ADMIN" },
      logout: jest.fn()
    });

    const screen = await render(<CommercialHome />);

    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith("/api/commercial/dashboard")
    );
    expect(screen.getByText("Platform Administration")).toBeTruthy();
    expect(screen.getAllByTestId(mockWorkflowLinkMarker("/admin")).length).toBeGreaterThan(0);
  });

  it("shows a draft shell when the commercial storefront is not configured yet", async () => {
    mockApiRequest.mockImplementation((path: string) => {
      if (path === "/api/commercial/dashboard") {
        return Promise.resolve({
          dashboard: {
            counts: {
              storefrontConfigured: 0,
              products: 0,
              courses: 0
            }
          }
        });
      }
      return Promise.resolve({});
    });

    const screen = await render(<CommercialHome />);

    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith("/api/commercial/dashboard")
    );

    expect(screen.getByText("Storefront not configured yet.")).toBeTruthy();
    expect(
      screen.getByText(
        "Draft shell: add a public slug, finish the brand profile, and create at least one product before publishing."
      )
    ).toBeTruthy();
    expect(screen.getByText("Public slug")).toBeTruthy();
    expect(screen.getByText("Missing")).toBeTruthy();
    expect(screen.getByText("No products yet")).toBeTruthy();
    expect(screen.getAllByText("Draft").length).toBeGreaterThan(0);
    expect(screen.getByLabelText("Preview Storefront").props.href).toBe(
      "/home/commercial/storefront/preview"
    );
    expect(screen.getByLabelText("Open Storefront").props.href).toBe(
      "/home/commercial/storefront"
    );
  });

  it("creates brand forum support posts with product links", async () => {
    const screen = await render(<CommercialCommunityRoute />);

    const pageHeading = screen.getByRole("header", { name: "Brand Forum / Q&A" });
    expect(pageHeading.props["aria-level"]).toBe(1);
    expect(
      screen.getByRole("header", { name: "Brand forum identity" }).props["aria-level"]
    ).toBe(2);
    expect(
      screen.getByRole("header", { name: "Forum / Q&A discovery" }).props["aria-level"]
    ).toBe(2);
    expect(
      screen.getByText(/Brand Forum \/ Q&A is discussion and support activity/)
    ).toBeTruthy();
    expect(
      screen.getByText(/Feed \/ Campaigns stays advertising and outreach/)
    ).toBeTruthy();
    expect(screen.queryByText(/Commercial community/)).toBeNull();
    expect(screen.getByText("Open Forum Directory")).toBeTruthy();
    expect(screen.queryByText("Open Communities")).toBeNull();
    expect(screen.getByText("Turn answers into support content")).toBeTruthy();
    expect(screen.getByText("Forum / Q&A discovery")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Open Feed" }).props.testID).toBe(
      mockWorkflowLinkMarker("/home/commercial/feed")
    );
    expect(screen.queryByText("Create linked campaign")).toBeNull();
    expect(screen.getByText("Public Store Directory")).toBeTruthy();
    await waitFor(() => expect(screen.getByText("How to use Bloom Mix")).toBeTruthy());
    expect(screen.getByText(/evidence run trial-1/)).toBeTruthy();
    expect(
      screen.getByTestId(mockWorkflowLinkMarker("/store/living-soil-labs/products/product-1"))
    ).toBeTruthy();
    expect(
      screen.getByTestId(mockWorkflowLinkMarker("/store/living-soil-labs/courses/course-1"))
    ).toBeTruthy();
    expect(
      screen.getByTestId(mockWorkflowLinkMarker("/home/commercial/evidence-runs/trial-1"))
    ).toBeTruthy();
    expect(screen.getByTestId(mockWorkflowLinkMarker("/store/living-soil-labs"))).toBeTruthy();

    await fireEvent.changeText(
      screen.getByLabelText("Brand support post title"),
      "Bloom Mix support"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Brand support post body"),
      "Apply after stretch and water in evenly."
    );
    await fireEvent.changeText(
      screen.getByLabelText("Brand support linked product"),
      "product-2"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Brand support linked course"),
      "course-2"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Brand support linked evidence run"),
      "grow-2"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Brand support storefront slug"),
      "living-soil-labs"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Brand support external link label"),
      "Product guide"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Brand support external link URL"),
      "https://example.com/guide"
    );
    await fireEvent.changeText(screen.getByLabelText("Brand support tags"), "support,bloom");
    await fireEvent.press(screen.getByLabelText("Create brand support post"));

    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith(
        "/api/forum/create",
        expect.objectContaining({
          method: "POST",
          body: expect.objectContaining({
            type: "product_qna",
            authorType: "commercial",
            title: "Bloom Mix support",
            body: "Apply after stretch and water in evenly.",
            linkedProductId: "product-2",
            linkedCourseId: "course-2",
            linkedTrialId: "grow-2",
            linkedGrowId: "grow-2",
            storefrontSlug: "living-soil-labs",
            tags: ["support", "bloom"],
            externalLinks: [{ label: "Product guide", url: "https://example.com/guide" }]
          })
        })
      )
    );
  });

  it("manages commercial courses as product education and universal course creation", async () => {
    const screen = await render(<CommercialCoursesRoute />);

    expect(screen.getByText("Commercial Course Builder")).toBeTruthy();
    expect(screen.getByText("Create a course")).toBeTruthy();
    expect(
      screen.getByText(/Commercial courses should add storefront context/)
    ).toBeTruthy();
    expect(screen.getAllByText("Product education").length).toBeGreaterThan(0);
    expect(screen.getByText("Free and paid courses")).toBeTruthy();
    expect(screen.getAllByText("Create Course").length).toBeGreaterThan(0);
    expect(screen.getByText("Open Full Course Builder")).toBeTruthy();
    expect(
      screen.getAllByTestId(mockWorkflowLinkMarker("/courses/create?from=%2Fhome%2Fcommercial%2Fcourses")).length
    ).toBeGreaterThan(0);
    expect(screen.getByText(/provider-aware GrowPath uploads/)).toBeTruthy();
    expect(
      screen.getByRole("radio", {
        name: "Set commercial course access to Free"
      }).props.accessibilityState?.checked
    ).toBe(true);
    expect(screen.getByText("Product Trials")).toBeTruthy();
    expect(screen.getByText("Course setup checklist")).toBeTruthy();
    expect(screen.queryByText(/add thumbnail/)).toBeNull();
    expect(screen.queryByText(/add banner/)).toBeNull();
    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith("/api/commercial/product-lines")
    );
    expect(screen.getByText("Choose Product Line")).toBeTruthy();
    expect(
      screen.getByLabelText("Use course product line Living Soil Line")
    ).toBeTruthy();
    await waitFor(() => expect(screen.getByText("Living Soil Product Use")).toBeTruthy());
    expect(screen.getByText("Bloom Topdress Workshop")).toBeTruthy();
    expect(
      screen.getAllByText(/Product education .* Beginner .* Free .* Draft/).length
    ).toBeGreaterThan(0);
    expect(screen.getAllByText("Edit Course").length).toBeGreaterThan(0);
    expect(screen.getByText(/1 quizzes/)).toBeTruthy();
    expect(screen.getAllByText("Learner Preview").length).toBeGreaterThan(0);
    expect(screen.getByText("Course Discussion")).toBeTruthy();
    expect(
      screen.getByTestId(mockWorkflowLinkMarker("/home/commercial/courses/course-1?preview=1"))
    ).toBeTruthy();

    await fireEvent.press(
      screen.getByLabelText("Create setup task for Bloom Topdress Workshop")
    );

    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith(
        "/api/tasks",
        expect.objectContaining({
          method: "POST",
          body: expect.objectContaining({
            workspaceType: "commercial",
            title: "Complete course setup: Bloom Topdress Workshop",
            sourceType: "course",
            sourceId: "course-2",
            sourceObjectId: "course-2",
            linkedCourseId: "course-2",
            growInterests: [],
            linkedProductIds: ["product-2"],
            linkedProductLineIds: ["line-1"],
            linkedTrialIds: ["trial-2"],
            linkedGrowIds: ["grow-2"],
            linkedLiveIds: ["live-2"],
            linkedFeedCampaignIds: ["campaign-2"],
            linkedFeedPostIds: ["campaign-2"],
            linkedForumThreadId: "thread-course",
            priority: "high",
            status: "open",
            allDay: true,
            calendarType: "course_setup_task",
            sourceStage: "course_setup_review",
            reminderPlan: { label: "24 hours before", channels: ["in_app"] }
          })
        })
      )
    );
    expect(
      screen.getByText("Created setup task for Bloom Topdress Workshop.")
    ).toBeTruthy();

    await fireEvent.changeText(
      screen.getByLabelText("Commercial course title"),
      "Bloom Topdress Training"
    );
    await fireEvent.press(
      screen.getByLabelText("Set commercial course category to Facility training")
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial course thumbnail URL"),
      "https://example.com/bloom-course.jpg"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial course banner URL"),
      "https://example.com/bloom-banner.jpg"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial course grow interests"),
      "living soil, dry amendments"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial course skill level"),
      "intermediate"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial course description"),
      "How to use the bloom topdress blend"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial course linked products"),
      "product-1, product-2"
    );
    await fireEvent.press(screen.getByLabelText("Use course product line Living Soil Line"));
    await fireEvent.changeText(
      screen.getByLabelText("Commercial course linked evidence runs"),
      "grow-1"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial course linked lives"),
      "live-1"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial course linked videos"),
      "https://example.com/video-1, https://example.com/video-2"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial course documents"),
      "https://example.com/label.pdf"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial course Forum Q&A thread"),
      "thread-bloom-course"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial course module outline"),
      "How the product works\nApplication timing"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial course lesson outline"),
      "Read the label\nApply and water in"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial course quiz outline"),
      "When should you water in? | Immediately | One week later"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial course task checklist"),
      "Watch lesson\nComplete product checklist"
    );
    await fireEvent.press(screen.getByLabelText("Set commercial course access to Paid"));
    expect(
      screen.getByRole("radio", {
        name: "Set commercial course access to Paid"
      }).props.accessibilityState?.checked
    ).toBe(true);
    expect(screen.getByText(/creates the Checkout price automatically/)).toBeTruthy();
    expect(screen.queryByLabelText("Commercial course Stripe product ID")).toBeNull();
    expect(screen.queryByLabelText("Commercial course Stripe price ID")).toBeNull();
    await fireEvent.changeText(screen.getByLabelText("Commercial course price"), "49");
    await fireEvent.press(screen.getByLabelText("Create commercial course"));

    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith(
        "/api/commercial/courses",
        expect.objectContaining({
          method: "POST",
          body: expect.objectContaining({
            title: "Bloom Topdress Training",
            category: "Facility training",
            description: "How to use the bloom topdress blend",
            thumbnailUrl: "https://example.com/bloom-course.jpg",
            bannerUrl: "https://example.com/bloom-banner.jpg",
            growInterests: ["living soil", "dry amendments"],
            skillLevel: "intermediate",
            linkedProductIds: ["product-1", "product-2"],
            linkedProductLineIds: ["line-1"],
            linkedTrialIds: ["grow-1"],
            linkedGrowIds: ["grow-1"],
            linkedLiveIds: ["live-1"],
            linkedVideoUrls: [
              "https://example.com/video-1",
              "https://example.com/video-2"
            ],
            documentUrls: ["https://example.com/label.pdf"],
            forumThreadId: "thread-bloom-course",
            modules: [
              expect.objectContaining({ title: "How the product works", sortOrder: 1 }),
              expect.objectContaining({ title: "Application timing", sortOrder: 2 })
            ],
            lessons: [
              expect.objectContaining({
                title: "Read the label",
                sortOrder: 1,
                lessonType: "article"
              }),
              expect.objectContaining({
                title: "Apply and water in",
                sortOrder: 2,
                lessonType: "article"
              })
            ],
            quizzes: [
              expect.objectContaining({
                title: "When should you water in?",
                question: "When should you water in?",
                options: ["Immediately", "One week later"],
                sortOrder: 1,
                status: "draft"
              })
            ],
            tasks: [
              expect.objectContaining({
                title: "Watch lesson",
                sourceType: "course",
                sortOrder: 1
              }),
              expect.objectContaining({
                title: "Complete product checklist",
                sourceType: "course",
                sortOrder: 2
              })
            ],
            access: "paid",
            price: 49
          })
        })
      )
    );
    const createCourseCall = mockApiRequest.mock.calls.find(
      ([path, options]) =>
        path === "/api/commercial/courses" && options?.method === "POST"
    );
    expect(createCourseCall?.[1]?.body).not.toHaveProperty("stripeProductId");
    expect(createCourseCall?.[1]?.body).not.toHaveProperty("stripePriceId");
  });

  it("keeps commercial courses usable when optional product-line suggestions fail", async () => {
    const baseline = mockApiRequest.getMockImplementation();
    mockApiRequest.mockImplementation((path: string, options?: any) => {
      if (path === "/api/commercial/product-lines" && !options) {
        return Promise.reject(new Error("Product lines unavailable"));
      }
      return baseline?.(path, options);
    });

    const screen = await render(<CommercialCoursesRoute />);

    await waitFor(() => expect(screen.getByText("Living Soil Product Use")).toBeTruthy());
    expect(screen.queryByText("Choose Product Line")).toBeNull();
    expect(screen.getByText("Create a course")).toBeTruthy();
  });

  it("normalizes structured Full Course Builder grow interests on Commercial detail", async () => {
    const baseline = mockApiRequest.getMockImplementation();
    mockApiRequest.mockImplementation((path: string, options?: any) => {
      if (path === "/api/commercial/courses/course-1" && !options) {
        return Promise.resolve({
          course: {
            id: "course-1",
            title: "Structured Interest Course",
            description: "Created by the shared Full Course Builder.",
            category: "Plant care",
            access: "free",
            growInterests: {
              crops: ["Cannabis"],
              environment: ["Indoor"]
            },
            lessons: [{ id: "lesson-1", title: "Evidence", status: "draft" }],
            status: "draft"
          }
        });
      }
      return baseline?.(path, options);
    });

    const screen = await render(<CommercialCourseDetailRoute />);

    await waitFor(() =>
      expect(screen.getByText("Structured Interest Course")).toBeTruthy()
    );
    expect(screen.queryByText("Something went wrong")).toBeNull();
    expect(
      screen.getByLabelText("Commercial course detail grow interests").props.value
    ).toBe("Cannabis, Indoor");
    expect(screen.getAllByText("Cannabis, Indoor").length).toBeGreaterThan(0);
  });

  it("labels and performs an existing lesson edit as an update", async () => {
    const screen = await render(<CommercialCourseDetailRoute />);

    await waitFor(() => expect(screen.getByText("Application rate")).toBeTruthy());
    await fireEvent.press(screen.getByLabelText("Edit lesson Application rate"));

    expect(screen.getByLabelText("Save commercial course lesson changes")).toBeTruthy();
    expect(screen.queryByLabelText("Add commercial course lesson")).toBeNull();
    await fireEvent.changeText(
      screen.getByLabelText("Commercial course lesson body"),
      "Updated existing lesson body."
    );
    await fireEvent.press(screen.getByLabelText("Save commercial course lesson changes"));

    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith(
        "/api/commercial/courses/course-1/lessons/lesson-1",
        expect.objectContaining({
          method: "PATCH",
          body: expect.objectContaining({ body: "Updated existing lesson body." })
        })
      )
    );
    await waitFor(() => expect(screen.getByText("Lesson updated.")).toBeTruthy());
  });

  it("saves a replacement video URL instead of a superseded commercial lesson upload", async () => {
    mockPickLessonMedia.mockResolvedValueOnce({
      canceled: false,
      assets: [{ uri: "file:///old-lesson.mp4", fileName: "old-lesson.mp4" }]
    });
    mockUploadCourseMedia.mockResolvedValueOnce({
      url: "/uploads/old-lesson.mp4"
    });
    const view = await render(<CommercialCourseDetailRoute />);
    await view.findByText("Application rate");

    await fireEvent.changeText(view.getByLabelText("Commercial course lesson title"), "Replacement lesson");
    await fireEvent.press(view.getByLabelText("Video provider: GrowPath upload"));
    await fireEvent.press(view.getByLabelText("Choose GrowPath lesson video upload"));
    await view.findByText("Selected: old-lesson.mp4");
    await fireEvent.press(view.getByLabelText("Video provider: YouTube"));
    await fireEvent.changeText(
      view.getByLabelText("Lesson video page URL"),
      "https://www.youtube.com/watch?v=abcdefghijk"
    );
    await fireEvent.press(view.getByLabelText("Add commercial course lesson"));

    await waitFor(() => expect(mockApiRequest).toHaveBeenCalledWith(
      "/api/commercial/courses/course-1/lessons",
      expect.objectContaining({
        method: "POST",
        body: expect.objectContaining({
          mediaSource: expect.objectContaining({ sourceType: "youtube", providerVideoId: "abcdefghijk" })
        })
      })
    ));
    expect(mockUploadCourseMedia).not.toHaveBeenCalled();
  });

  it.each([
    ["equivalent", "abcdefghijk", "library-video-1", true],
    ["distinct", "lmnopqrstuv", "", false]
  ])("updates link and review together for a %s commercial lesson URL", async (
    _caseName,
    videoId,
    expectedAssetId,
    expectedRights
  ) => {
    const request = mockApiRequest.getMockImplementation()!;
    mockApiRequest.mockImplementation(async (path: string, options?: any) => {
      const result = await request(path, options);
      if (path !== "/api/commercial/courses/course-1" || options) return result;
      const [lesson] = result.course.lessons;
      return {
        course: {
          ...result.course,
          lessons: [{
            ...lesson,
            videoAssetId: "library-video-1",
            mediaSource: {
              sourceType: "youtube",
              originalUrl: "https://www.youtube.com/watch?v=abcdefghijk",
              creatorRightsConfirmed: true
            }
          }]
        }
      };
    });
    const view = await render(<CommercialCourseDetailRoute />);
    await view.findByText("Application rate");
    await fireEvent.press(view.getByLabelText("Edit lesson Application rate"));

    const url = view.getByLabelText("Lesson video page URL");
    await fireEvent.changeText(url, "");
    await fireEvent.changeText(url, `https://youtu.be/${videoId}`);
    await fireEvent.press(view.getByLabelText("Save commercial course lesson changes"));

    await waitFor(() => expect(mockApiRequest).toHaveBeenCalledWith(
      "/api/commercial/courses/course-1/lessons/lesson-1",
      expect.objectContaining({
        method: "PATCH",
        body: expect.objectContaining({
          videoAssetId: expectedAssetId,
          mediaSource: expect.objectContaining({ providerVideoId: videoId, creatorRightsConfirmed: expectedRights })
        })
      })
    ));
  });

  it("opens and updates commercial course detail with lessons and publish", async () => {
    const screen = await render(<CommercialCourseDetailRoute />);

    await waitFor(() => expect(screen.getByText("Living Soil Product Use")).toBeTruthy());
    expect(screen.getByText("Course Record")).toBeTruthy();
    expect(screen.getAllByText("Lessons").length).toBeGreaterThan(0);
    expect(screen.getByText("Commercial Course Loop")).toBeTruthy();
    expect(
      screen.getByText("Answer course/product questions in Forum/Q&A support threads.")
    ).toBeTruthy();
    expect(screen.getByText("Application rate")).toBeTruthy();
    expect(screen.queryByText("prod_course_existing")).toBeNull();
    expect(screen.queryByText("price_course_existing")).toBeNull();
    expect(screen.getByText("https://example.com/course-banner.jpg")).toBeTruthy();
    expect(screen.queryByText(/add banner/)).toBeNull();

    await fireEvent.press(screen.getByLabelText("Set commercial course detail access to Paid"));
    await fireEvent.press(
      screen.getByLabelText("Set commercial course detail category to Facility training")
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial course detail grow interests"),
      "living soil, dry amendments"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial course detail thumbnail URL"),
      "https://example.com/course-updated-thumb.jpg"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial course detail banner URL"),
      "https://example.com/course-updated-banner.jpg"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial course detail description"),
      "Updated product course description."
    );
    await fireEvent.changeText(screen.getByLabelText("Commercial course detail price"), "59");
    expect(screen.getByText(/creates the Checkout price automatically/)).toBeTruthy();
    expect(
      screen.queryByLabelText("Commercial course detail Stripe product ID")
    ).toBeNull();
    expect(
      screen.queryByLabelText("Commercial course detail Stripe price ID")
    ).toBeNull();
    expect(
      screen.getByLabelText("Commercial course detail linked evidence runs").props.value
    ).toBe("trial-1");
    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith("/api/commercial/product-lines")
    );
    expect(screen.getByText("Choose Product Line")).toBeTruthy();
    expect(
      screen.getByLabelText("Use course detail product line Living Soil Line")
    ).toBeTruthy();
    await fireEvent.changeText(
      screen.getByLabelText("Commercial course detail linked products"),
      "product-1, product-2"
    );
    await fireEvent.press(
      screen.getByLabelText("Use course detail product line Living Soil Line")
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial course detail linked evidence runs"),
      "grow-1"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial course detail linked lives"),
      "live-1, live-2"
    );
    await fireEvent.press(screen.getByLabelText("Save commercial course detail"));

    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith(
        "/api/commercial/courses/course-1",
        expect.objectContaining({
          method: "PATCH",
          body: expect.objectContaining({
            access: "paid",
            price: 59,
            category: "Facility training",
            growInterests: ["living soil", "dry amendments"],
            thumbnailUrl: "https://example.com/course-updated-thumb.jpg",
            bannerUrl: "https://example.com/course-updated-banner.jpg",
            description: "Updated product course description.",
            linkedProductIds: ["product-1", "product-2"],
            linkedProductLineIds: ["line-1"],
            linkedTrialIds: ["grow-1"],
            linkedGrowIds: ["grow-1"],
            linkedLiveIds: ["live-1", "live-2"]
          })
        })
      )
    );
    const updateCourseCall = mockApiRequest.mock.calls.find(
      ([path, options]) =>
        path === "/api/commercial/courses/course-1" && options?.method === "PATCH"
    );
    expect(updateCourseCall?.[1]?.body).not.toHaveProperty("stripeProductId");
    expect(updateCourseCall?.[1]?.body).not.toHaveProperty("stripePriceId");

    await fireEvent.press(screen.getByLabelText("Clear commercial course detail thumbnail"));
    await fireEvent.press(screen.getByLabelText("Clear commercial course detail banner"));
    await fireEvent.press(screen.getByLabelText("Save commercial course detail"));

    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenLastCalledWith(
        "/api/commercial/courses/course-1",
        expect.objectContaining({
          method: "PATCH",
          body: expect.objectContaining({
            thumbnailUrl: "",
            bannerUrl: ""
          })
        })
      )
    );

    await fireEvent.changeText(
      screen.getByLabelText("Commercial course lesson title"),
      "Water-in schedule"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial course lesson body"),
      "Water in the topdress and check response."
    );
    await fireEvent.press(
      screen.getByLabelText("Set commercial course lesson type to Assignment")
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial course lesson related products"),
      "product-1, product-2"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Lesson video page URL"),
      "https://example.com/water-in-demo"
    );
    await fireEvent.press(screen.getByLabelText("Current availability: Available"));
    await fireEvent.press(
      screen.getByLabelText("Confirm rights or permission for lesson video")
    );
    await fireEvent.press(screen.getByLabelText("Captions: Provided"));
    await fireEvent.changeText(
      screen.getByLabelText("Learner-visible lesson video summary"),
      "See the water-in sequence and expected soil response."
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial course lesson documents"),
      "https://example.com/water-in-sop.pdf, https://example.com/topdress-chart.pdf"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial course lesson related lives"),
      "live-1"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial course lesson Forum Q&A thread"),
      "thread-1"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial course lesson task title"),
      "Upload topdress photo"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial course lesson task due offset days"),
      "7"
    );
    await fireEvent.press(screen.getByLabelText("Add commercial course lesson"));

    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith(
        "/api/commercial/courses/course-1/lessons",
        expect.objectContaining({
          method: "POST",
          body: expect.objectContaining({
            title: "Water-in schedule",
            body: "Water in the topdress and check response.",
            lessonType: "assignment",
            externalVideoUrl: "https://example.com/water-in-demo",
            mediaSource: expect.objectContaining({
              sourceType: "other_url",
              availabilityStatus: "available",
              creatorRightsConfirmed: true,
              captionsStatus: "provided",
              textSummary: "See the water-in sequence and expected soil response."
            }),
            documentUrls: [
              "https://example.com/water-in-sop.pdf",
              "https://example.com/topdress-chart.pdf"
            ],
            relatedProductIds: ["product-1", "product-2"],
            relatedLiveIds: ["live-1"],
            forumThreadId: "thread-1",
            taskTemplate: expect.objectContaining({
              title: "Upload topdress photo",
              workspaceType: "commercial",
              sourceType: "lesson",
              priority: "normal",
              status: "open",
              allDay: true,
              calendarType: "course_lesson_task",
              sourceStage: "assignment_lesson_action",
              linkedCourseId: "course-1",
              linkedProductIds: ["product-1", "product-2"],
              linkedLiveIds: ["live-1"],
              linkedForumThreadId: "thread-1",
              dueOffsetDays: 7,
              reminderPlan: { label: "24 hours before", channels: ["in_app"] },
              requiresProof: false,
              requiresApproval: false,
              completionCriteria: "lesson_action"
            }),
            status: "draft"
          })
        })
      )
    );
    await waitFor(() => expect(screen.getByText("Lesson added.")).toBeTruthy());

    await fireEvent.press(screen.getByLabelText("Publish commercial course"));

    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith(
        "/api/commercial/courses/course-1/publish",
        expect.objectContaining({
          method: "POST"
        })
      )
    );
    const lifecycleCalls = mockApiRequest.mock.calls.map(([path, options]) => ({
      path,
      method: options?.method
    }));
    const publishCallIndex = lifecycleCalls.findIndex(
      (call) =>
        call.path === "/api/commercial/courses/course-1/publish" && call.method === "POST"
    );
    const saveBeforePublishIndex = lifecycleCalls
      .slice(0, publishCallIndex)
      .map((call, index) => ({ ...call, index }))
      .filter(
        (call) =>
          call.path === "/api/commercial/courses/course-1" && call.method === "PATCH"
      )
      .at(-1)?.index;
    expect(saveBeforePublishIndex).toBeDefined();
    expect(saveBeforePublishIndex ?? Number.POSITIVE_INFINITY).toBeLessThan(
      publishCallIndex
    );
    await waitFor(() =>
      expect(screen.getByLabelText("Unpublish commercial course")).toBeTruthy()
    );
    expect(screen.queryByLabelText("Save commercial course detail")).toBeNull();
    expect(screen.queryByLabelText("Add commercial course lesson")).toBeNull();
    expect(screen.queryByLabelText("Edit lesson Water-in schedule")).toBeNull();

    await fireEvent.press(screen.getByLabelText("Unpublish commercial course"));
    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith(
        "/api/commercial/courses/course-1/unpublish",
        expect.objectContaining({ method: "POST" })
      )
    );
    await waitFor(() =>
      expect(screen.getByLabelText("Save commercial course detail")).toBeTruthy()
    );
    expect(screen.getByLabelText("Add commercial course lesson")).toBeTruthy();

    await fireEvent.press(screen.getByLabelText("Archive commercial course"));
    expect(mockApiRequest).not.toHaveBeenCalledWith(
      "/api/commercial/courses/course-1",
      expect.objectContaining({ method: "DELETE" })
    );
    expect(screen.getByText("Archive this draft course?")).toBeTruthy();
    await fireEvent.press(screen.getByLabelText("Confirm archive commercial course"));
    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith(
        "/api/commercial/courses/course-1",
        expect.objectContaining({ method: "DELETE" })
      )
    );
    await waitFor(() =>
      expect(
        screen.getByText("Course archived. Returning to active courses.")
      ).toBeTruthy()
    );
  });

  it("renders the commercial owner learner preview for draft courses", async () => {
    const screen = await render(
      <CommercialCourseDetailRoute route={{ params: { preview: "1" } }} />
    );

    await waitFor(() =>
      expect(screen.getAllByText("Living Soil Product Use").length).toBeGreaterThan(0)
    );
    expect(screen.getByText("Learner preview")).toBeTruthy();
    expect(screen.getByLabelText("Course learner preview banner")).toBeTruthy();
    expect(screen.getByText("Course lessons")).toBeTruthy();
    expect(screen.getByText("Application rate")).toBeTruthy();
    expect(screen.queryByLabelText("Save commercial course detail")).toBeNull();
    expect(screen.queryByLabelText("Add commercial course lesson")).toBeNull();
    expect(screen.getByText("Return to Course Editor")).toBeTruthy();
  });

  it("creates marketing plans with linked products and click tracking", async () => {
    const screen = await render(<CommercialMarketingRoute />);

    expect(screen.getByText("Marketing Planner")).toBeTruthy();
    expect(screen.getByText("Content launch planner")).toBeTruthy();
    expect(screen.getByText("Plan a product launch")).toBeTruthy();
    expect(screen.getByText("Turn trial results into content")).toBeTruthy();
    expect(screen.getByText(/Saving a plan does not publish a Feed campaign/)).toBeTruthy();
    expect(screen.getByText(/choose Create Campaign on a published item/)).toBeTruthy();
    expect(screen.getByText(/requires a published storefront/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Open Feed" }).props.testID).toBe(
      mockWorkflowLinkMarker("/home/commercial/feed")
    );
    expect(screen.getByText("Product Trials")).toBeTruthy();
    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith("/api/commercial/product-lines")
    );
    expect(screen.getByText("Choose Product Line")).toBeTruthy();
    expect(
      screen.getByLabelText("Use marketing product line Living Soil Line")
    ).toBeTruthy();
    await waitFor(() => expect(screen.getByText("Bloom Mix Launch")).toBeTruthy());
    expect(screen.getByText("Ad clicks tracked")).toBeTruthy();
    expect(screen.getAllByText("42").length).toBeGreaterThan(0);
    expect(screen.getByText(/Evidence run trial-1/)).toBeTruthy();
    expect(screen.getByText(/Product line line-1/)).toBeTruthy();
    expect(screen.getByText(/Storefront living-soil-labs/)).toBeTruthy();
    expect(screen.getByTestId(mockWorkflowLinkMarker("/store/living-soil-labs"))).toBeTruthy();
    expect(
      screen.getByTestId(mockWorkflowLinkMarker("/store/living-soil-labs/products/product-1"))
    ).toBeTruthy();
    expect(
      screen.getByTestId(mockWorkflowLinkMarker("/store/living-soil-labs/courses/course-1"))
    ).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText("Marketing plan name"), "Veg Mix Drop");
    await fireEvent.changeText(
      screen.getByLabelText("Marketing plan description"),
      "Launch the veg mix product page"
    );
    await fireEvent.changeText(screen.getByLabelText("Marketing plan objective"), "traffic");
    await fireEvent.changeText(screen.getByLabelText("Marketing plan platform"), "multi");
    await fireEvent.changeText(screen.getByLabelText("Marketing plan status"), "scheduled");
    await fireEvent.press(screen.getByLabelText("Marketing plan launch date"));
    await fireEvent(
      screen.getByLabelText("Marketing plan launch date month"),
      "valueChange",
      8,
      7
    );
    await fireEvent.press(screen.getByLabelText("Marketing plan launch date day 2026-08-01"));
    await fireEvent.press(
      screen.getByLabelText("Marketing plan launch date use selected date")
    );
    await fireEvent.press(
      screen.getByLabelText("Marketing plan reminder preset 1 hour before")
    );
    await fireEvent.press(screen.getByLabelText("Marketing plan recurrence preset weekly"));
    await fireEvent.changeText(screen.getByLabelText("Marketing plan budget"), "150");
    await fireEvent.changeText(
      screen.getByLabelText("Marketing plan linked product"),
      "product-2"
    );
    await fireEvent.press(screen.getByLabelText("Use marketing product line Living Soil Line"));
    await fireEvent.changeText(
      screen.getByLabelText("Marketing plan linked course"),
      "course-2"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Marketing plan linked evidence run"),
      "grow-2"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Marketing plan storefront slug"),
      "living-soil-labs"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Marketing plan target URL"),
      "https://example.com/veg"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Marketing plan platform notes"),
      "Campaign placement and email list"
    );
    await fireEvent.press(screen.getByLabelText("Create marketing plan"));

    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith(
        "/api/commercial/campaigns",
        expect.objectContaining({
          method: "POST",
          body: expect.objectContaining({
            name: "Veg Mix Drop",
            description: "Launch the veg mix product page",
            objective: "traffic",
            platform: "multi",
            status: "scheduled",
            launchDate: "2026-08-01",
            reminderPreference: "1 hour before",
            recurrenceRule: "weekly",
            linkedProductId: "product-2",
            linkedProductLineId: "line-1",
            linkedCourseId: "course-2",
            linkedTrialId: "grow-2",
            linkedGrowId: "grow-2",
            storefrontSlug: "living-soil-labs",
            targetUrl: "https://example.com/veg",
            externalUrl: "https://example.com/veg",
            platformNotes: "Campaign placement and email list",
            budget: { totalBudget: 150 }
          })
        })
      )
    );
  });

  it("keeps the legacy campaigns route as a canonical Feed/Campaigns redirect", () => {
    const routeSource = fs.readFileSync(
      path.join(process.cwd(), "src", "app", "campaigns", "index.tsx"),
      "utf8"
    );

    expect(routeSource).toContain('<Redirect href="/home/commercial/feed" />');
    expect(routeSource).not.toContain("Marketing Planner");
    expect(routeSource).not.toContain("Create Marketing Plan");
    expect(routeSource).not.toContain('objective: "content_plan"');
    expect(routeSource).not.toContain('accessibilityLabel="Create marketing plan"');
    expect(routeSource).not.toContain("No Marketing Plans Yet");
    expect(routeSource).not.toContain(">Create Campaign<");
    expect(routeSource).not.toContain(">No Campaigns Yet<");
  });

  it("keeps the legacy orders route as a canonical commercial orders redirect", () => {
    const routeSource = fs.readFileSync(
      path.join(process.cwd(), "src", "app", "orders", "index.tsx"),
      "utf8"
    );

    expect(routeSource).toContain('<Redirect href="/home/commercial/orders" />');
    expect(routeSource).not.toContain("apiRequest");
    expect(routeSource).not.toContain("endpoints.commercial.orders");
  });

  it("manages products with public storefront fields", async () => {
    const screen = await render(<CommercialProductsRoute />);

    expect(screen.getAllByText("Products").length).toBeGreaterThan(0);
    expect(screen.getByText("Product catalog")).toBeTruthy();
    expect(screen.getByText("Public product page")).toBeTruthy();
    expect(
      screen.getByText(
        "Published products should be inspectable from public storefronts and public storefront pages. Users should be able to move from feed to storefront to product detail to external purchase or support."
      )
    ).toBeTruthy();
    expect(
      screen.getByText(
        "Public product detail URLs use the saved storefront slug and the saved product ID."
      )
    ).toBeTruthy();
    expect(screen.queryByText(/your-brand-slug/)).toBeNull();
    expect(
      screen.getByText(
        "Storefront should expose featured products; legacy brand profile remains secondary"
      )
    ).toBeTruthy();
    expect(screen.getByText("Soil and nutrient product path")).toBeTruthy();
    expect(screen.getByText("Garden center and retail product path")).toBeTruthy();
    expect(screen.getAllByText("Batch Planner").length).toBeGreaterThan(0);
    await waitFor(() => expect(screen.getByText("Living Soil Base")).toBeTruthy());
    expect(screen.getByText("Open Detail")).toBeTruthy();
    expect(screen.getByText("Product publish blocked")).toBeTruthy();
    expect(screen.getByText(/add image/)).toBeTruthy();
    expect(screen.getByText(/add grow interests/)).toBeTruthy();
    expect(
      screen.getByLabelText("Toggle commercial product publish status").props
        .accessibilityState?.disabled
    ).toBe(true);
    await fireEvent.press(screen.getByLabelText("Create setup task for Living Soil Base"));
    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith(
        "/api/tasks",
        expect.objectContaining({
          method: "POST",
          body: expect.objectContaining({
            workspaceType: "commercial",
            title: "Complete product setup: Living Soil Base",
            sourceType: "product",
            sourceId: "product-1",
            sourceObjectId: "product-1",
            linkedProductId: "product-1",
            growInterests: ["living soil", "seedlings"],
            linkedProductLineId: "line-1",
            linkedRecipeId: "recipe-1",
            linkedCourseIds: ["course-1"],
            linkedLiveIds: ["live-1"],
            linkedFeedCampaignIds: ["campaign-1"],
            linkedFeedPostIds: ["campaign-1"],
            linkedForumThreadId: "thread-product",
            priority: "normal",
            allDay: true,
            calendarType: "product_setup_task",
            sourceStage: "product_setup_review",
            reminderPlan: { label: "24 hours before", channels: ["in_app"] }
          })
        })
      )
    );
    expect(screen.getByText("Created setup task for Living Soil Base.")).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText("Commercial product name"), "Bloom Mix");
    await fireEvent.changeText(
      screen.getByLabelText("Commercial product category"),
      "dry_amendment"
    );
    await fireEvent.changeText(screen.getByLabelText("Commercial product SKU"), "BLOOM-1");
    await fireEvent.changeText(
      screen.getByLabelText("Commercial product image URL"),
      "https://example.com/bloom.jpg"
    );
    await fireEvent.changeText(screen.getByLabelText("Commercial product price"), "29.99");
    await fireEvent.changeText(
      screen.getByLabelText("Commercial product size or weight"),
      "5 lb bag"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial product grow interests"),
      "living soil, dry amendments"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial product label N-P2O5-K2O"),
      "3-1-1"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial product application rate"),
      "1 cup per cubic foot"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial product batch or lot"),
      "LOT-BLOOM-2026"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial product external purchase URL"),
      "https://example.com/bloom"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial product Stripe price ID"),
      "price_bloom_mix"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial product Stripe product ID"),
      "prod_bloom_mix"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial product guaranteed analysis"),
      "N 3\nP2O5 1\nK2O 1"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial product ingredients"),
      "Alfalfa meal\nFish bone meal"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial product directions"),
      "Topdress and water in."
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial product document URLs"),
      "https://example.com/bloom-label.pdf\nhttps://example.com/bloom-sds.pdf"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial product short description"),
      "Flower topdress blend"
    );
    expect(
      screen.getByLabelText("Toggle commercial product publish status").props
        .accessibilityState?.disabled
    ).toBe(false);
    await fireEvent.press(screen.getByLabelText("Toggle commercial product publish status"));
    await fireEvent.press(screen.getByLabelText("Create commercial product"));

    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith(
        "/api/commercial/products",
        expect.objectContaining({
          method: "POST",
          body: expect.objectContaining({
            name: "Bloom Mix",
            category: "dry_amendment",
            sku: "BLOOM-1",
            imageUrl: "https://example.com/bloom.jpg",
            price: 29.99,
            unitSize: "5 lb bag",
            growInterests: ["living soil", "dry amendments"],
            externalPurchaseUrl: "https://example.com/bloom",
            stripeProductId: "prod_bloom_mix",
            stripePriceId: "price_bloom_mix",
            shortDescription: "Flower topdress blend",
            documentUrls: [
              "https://example.com/bloom-label.pdf",
              "https://example.com/bloom-sds.pdf"
            ],
            batchLot: "LOT-BLOOM-2026",
            specs: expect.objectContaining({
              unitSize: "5 lb bag",
              npk: "3-1-1",
              labelNpk: "3-1-1",
              guaranteedAnalysis: "N 3\nP2O5 1\nK2O 1",
              ingredients: ["Alfalfa meal", "Fish bone meal"],
              directions: "Topdress and water in.",
              applicationRate: "1 cup per cubic foot",
              documentUrls: [
                "https://example.com/bloom-label.pdf",
                "https://example.com/bloom-sds.pdf"
              ],
              batchLot: "LOT-BLOOM-2026"
            }),
            status: "published"
          })
        })
      )
    );
  });

  it("allows commercial product publish setup with Stripe price instead of external URL", async () => {
    const screen = await render(<CommercialProductsRoute />);

    await waitFor(() => expect(screen.getByText("Living Soil Base")).toBeTruthy());

    await fireEvent.changeText(screen.getByLabelText("Commercial product name"), "Stripe Mix");
    await fireEvent.changeText(
      screen.getByLabelText("Commercial product image URL"),
      "https://example.com/stripe-mix.jpg"
    );
    await fireEvent.changeText(screen.getByLabelText("Commercial product price"), "34");
    await fireEvent.changeText(
      screen.getByLabelText("Commercial product size or weight"),
      "2 lb bag"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial product grow interests"),
      "living soil"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial product short description"),
      "Checkout-ready product"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial product Stripe price ID"),
      "price_only_checkout"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial product Stripe product ID"),
      "prod_only_checkout"
    );

    expect(
      screen.getByLabelText("Toggle commercial product publish status").props
        .accessibilityState?.disabled
    ).toBe(false);

    await fireEvent.press(screen.getByLabelText("Toggle commercial product publish status"));
    await fireEvent.press(screen.getByLabelText("Create commercial product"));

    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith(
        "/api/commercial/products",
        expect.objectContaining({
          method: "POST",
          body: expect.objectContaining({
            name: "Stripe Mix",
            externalPurchaseUrl: "",
            stripeProductId: "prod_only_checkout",
            stripePriceId: "price_only_checkout",
            status: "published"
          })
        })
      )
    );
  });

  it("publishes every fully configured draft from the visual catalog after confirmation", async () => {
    mockApiRequest.mockImplementation((path: string, options?: any) => {
      if (path === "/api/commercial/products" && !options) {
        return Promise.resolve({
          products: [
            {
              id: "hat-ready-1",
              name: "Ready Hat One",
              status: "draft",
              imageUrl: "https://example.com/hat-one.jpg",
              shortDescription: "Approved hat concept one.",
              price: 49,
              unitSize: "One size",
              growInterests: ["community"],
              externalPurchaseUrl: "https://example.com/hat-one"
            },
            {
              id: "hat-ready-2",
              name: "Ready Hat Two",
              status: "draft",
              imageUrl: "https://example.com/hat-two.jpg",
              shortDescription: "Approved hat concept two.",
              price: 59,
              unitSize: "One size",
              growInterests: ["community"],
              externalPurchaseUrl: "https://example.com/hat-two"
            },
            {
              id: "hat-incomplete",
              name: "Incomplete Hat",
              status: "draft"
            }
          ]
        });
      }
      if (path === "/api/commercial/storefront") {
        return Promise.resolve({ storefront: { slug: "growpathai" } });
      }
      if (
        path.startsWith("/api/commercial/products/hat-ready-") &&
        options?.method === "PATCH"
      ) {
        return Promise.resolve({
          product: { id: path.split("/").pop(), ...options.body }
        });
      }
      return Promise.resolve({});
    });

    const screen = await render(<CommercialProductsRoute />);

    await waitFor(() => expect(screen.getByText("Ready Hat One")).toBeTruthy());
    expect(
      screen.getByText(/2 private drafts are fully configured and ready/)
    ).toBeTruthy();
    await fireEvent.press(screen.getByLabelText("Publish all ready commercial products"));
    await fireEvent.press(
      screen.getByLabelText("Confirm publish all ready commercial products")
    );

    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith(
        "/api/commercial/products/hat-ready-1",
        expect.objectContaining({ method: "PATCH", body: { status: "published" } })
      )
    );
    expect(mockApiRequest).toHaveBeenCalledWith(
      "/api/commercial/products/hat-ready-2",
      expect.objectContaining({ method: "PATCH", body: { status: "published" } })
    );
    expect(
      mockApiRequest.mock.calls.some(
        ([path, options]) =>
          path === "/api/commercial/products/hat-incomplete" &&
          options?.method === "PATCH"
      )
    ).toBe(false);
  });

  it("keeps a blank draft product price unset instead of converting it to zero", async () => {
    const screen = await render(<CommercialProductsRoute />);

    await waitFor(() => expect(screen.getByText("Living Soil Base")).toBeTruthy());
    expect(screen.getByText(/Price TBD/)).toBeTruthy();

    await fireEvent.changeText(
      screen.getByLabelText("Commercial product name"),
      "Prelaunch Placeholder"
    );
    await fireEvent.press(screen.getByLabelText("Create commercial product"));

    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith(
        "/api/commercial/products",
        expect.objectContaining({ method: "POST" })
      )
    );
    const createCall = mockApiRequest.mock.calls.find(
      ([requestPath, options]) =>
        requestPath === "/api/commercial/products" && options?.method === "POST"
    );
    expect(createCall?.[1]?.body?.price).toBeUndefined();
    expect(createCall?.[1]?.body?.currency).toBeUndefined();
  });

  it("opens and updates commercial product detail with effectiveness snapshot", async () => {
    const screen = await render(<CommercialProductDetailRoute />);

    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith("/api/commercial/products/product-1")
    );
    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith("/api/commercial/product-lines")
    );
    expect(screen.getByText("Commercial product workspace")).toBeTruthy();
    expect(screen.getAllByText("Living Soil Base").length).toBeGreaterThan(0);
    expect(screen.getByText("Effectiveness Snapshot")).toBeTruthy();
    expect(screen.getByText("Linked Evidence")).toBeTruthy();
    expect(screen.getByText("Focused product batch")).toBeTruthy();
    expect(screen.getByText("batch-1")).toBeTruthy();
    expect(screen.getByText(/opened from a batch-linked task/)).toBeTruthy();
    expect(
      screen.getByTestId(mockWorkflowLinkMarker("/home/commercial/batch-planner/batch-1"))
    ).toBeTruthy();
    expect(screen.getByText("Label / Use Specs")).toBeTruthy();
    expect(screen.getByText("soil-builder")).toBeTruthy();
    expect(screen.getByText("3-1-1")).toBeTruthy();
    expect(screen.getByText("N 3 / P2O5 1 / K2O 1")).toBeTruthy();
    expect(screen.getByText("N: 3, P2O5: 1, K2O: 1")).toBeTruthy();
    expect(screen.getByText("N: 3, P: 0.4364, K: 0.8301")).toBeTruthy();
    expect(screen.getByText("Compost, Aeration, Dry amendments")).toBeTruthy();
    expect(screen.getByText("Mix, moisten, and rest before transplant.")).toBeTruthy();
    expect(screen.getByText("fast nitrogen plus slow background")).toBeTruthy();
    expect(screen.getByText("prod_product_existing")).toBeTruthy();
    expect(
      screen.getByText("Compost values are estimates unless lab-tested.")
    ).toBeTruthy();
    expect(screen.getByText("Harvest quality notes")).toBeTruthy();
    expect(screen.getByText("Crop summaries")).toBeTruthy();
    expect(
      screen.getByText("Latest harvest quality: Dense flower with strong citrus aroma.")
    ).toBeTruthy();
    expect(
      screen.getByText(
        "Latest crop summary: Product trial crop finished with strong quality and clear limitations."
      )
    ).toBeTruthy();
    expect(
      screen.getByText("Public proof ready from linked batch and completed trial.")
    ).toBeTruthy();
    expect(
      screen.getByLabelText("Use product detail product line Living Soil Line")
    ).toBeTruthy();

    await fireEvent.changeText(
      screen.getByLabelText("Commercial product detail image URL"),
      "https://example.com/base-updated.jpg"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial product detail product line"),
      ""
    );
    await fireEvent.press(
      screen.getByLabelText("Use product detail product line Living Soil Line")
    );
    await fireEvent.changeText(screen.getByLabelText("Commercial product detail price"), "39");
    await fireEvent.changeText(
      screen.getByLabelText("Commercial product detail size or weight"),
      "2 cu ft bag"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial product detail label N-P2O5-K2O"),
      "4-2-3"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial product detail grow interests"),
      "living soil, dry amendments"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial product detail external URL"),
      "https://example.com/new-base"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial product detail Stripe price ID"),
      "price_product_updated"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial product detail Stripe product ID"),
      "prod_product_updated"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial product detail short description"),
      "Updated product copy."
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial product detail guaranteed analysis"),
      "N 4\nP2O5 2\nK2O 3"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial product detail ingredients"),
      "Compost\nKelp meal\nFish bone meal"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial product detail application rate"),
      "2 cups per cubic foot"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial product detail directions"),
      "Mix evenly and rest before transplant."
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial product detail warnings"),
      "Compost values are estimates\nDo not overapply"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial product detail document URLs"),
      "https://example.com/base-label.pdf\nhttps://example.com/base-coa.pdf"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial product detail batch or lot"),
      "LOT-BASE-2026"
    );
    await fireEvent.press(screen.getByLabelText("Unpublish commercial product"));
    await fireEvent.press(screen.getByLabelText("Confirm unpublish commercial product"));

    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith(
        "/api/commercial/products/product-1",
        expect.objectContaining({
          method: "PATCH",
          body: expect.objectContaining({
            status: "draft",
            imageUrl: "https://example.com/base-updated.jpg",
            productLineId: "line-1",
            price: 39,
            unitSize: "2 cu ft bag",
            npk: "4-2-3",
            labelNpk: "4-2-3",
            guaranteedAnalysis: "N 4\nP2O5 2\nK2O 3",
            ingredients: ["Compost", "Kelp meal", "Fish bone meal"],
            applicationRate: "2 cups per cubic foot",
            directions: "Mix evenly and rest before transplant.",
            warnings: ["Compost values are estimates", "Do not overapply"],
            documentUrls: [
              "https://example.com/base-label.pdf",
              "https://example.com/base-coa.pdf"
            ],
            batchLot: "LOT-BASE-2026",
            growInterests: ["living soil", "dry amendments"],
            externalPurchaseUrl: "https://example.com/new-base",
            stripeProductId: "prod_product_updated",
            stripePriceId: "price_product_updated",
            shortDescription: "Updated product copy.",
            description: "Updated product copy.",
            specs: expect.objectContaining({
              unitSize: "2 cu ft bag",
              npk: "4-2-3",
              labelNpk: "4-2-3",
              guaranteedAnalysis: "N 4\nP2O5 2\nK2O 3",
              ingredients: ["Compost", "Kelp meal", "Fish bone meal"],
              directions: "Mix evenly and rest before transplant.",
              applicationRate: "2 cups per cubic foot",
              warnings: ["Compost values are estimates", "Do not overapply"],
              documentUrls: [
                "https://example.com/base-label.pdf",
                "https://example.com/base-coa.pdf"
              ],
              batchLot: "LOT-BASE-2026"
            })
          })
        })
      )
    );
  });

  it("publishes saved-price product detail without an external link or Stripe ID", async () => {
    mockApiRequest.mockImplementation((path: string, options?: any) => {
      if (path === "/api/commercial/products/product-1" && !options) {
        return Promise.resolve({
          product: {
            id: "product-1",
            name: "Saved-price service",
            status: "draft",
            shortDescription: "One garden planning session",
            imageUrl: "https://example.com/service.jpg",
            priceCents: 1000,
            unitSize: "One session",
            growInterests: ["vegetables"]
          }
        });
      }
      if (path === "/api/commercial/products/product-1/effectiveness") {
        return Promise.resolve({ summary: {}, linked: {} });
      }
      if (path === "/api/commercial/products/product-1" && options?.method === "PATCH") {
        return Promise.resolve({ product: { id: "product-1", ...options.body } });
      }
      return Promise.resolve({});
    });
    const screen = await render(<CommercialProductDetailRoute />);
    await waitFor(() => expect(screen.getByText("Saved-price service")).toBeTruthy());
    await fireEvent.changeText(screen.getByLabelText("Commercial product detail price"), "0");
    await fireEvent.press(screen.getByLabelText("Publish commercial product"));
    expect(screen.getByText(/Product publish blocked: missing price/)).toBeTruthy();
    expect(
      mockApiRequest.mock.calls.some(
        ([path, options]) =>
          path === "/api/commercial/products/product-1" && options?.method === "PATCH"
      )
    ).toBe(false);
    await fireEvent.changeText(screen.getByLabelText("Commercial product detail price"), "10");
    await fireEvent.press(screen.getByLabelText("Publish commercial product"));
    const publicationCalls = () =>
      mockApiRequest.mock.calls.filter(
        ([path, options]) =>
          path === "/api/commercial/products/product-1" && options?.method === "PATCH"
      );
    await waitFor(() => expect(publicationCalls()).toHaveLength(1));
    expect(publicationCalls()[0][1].body).toEqual(
      expect.objectContaining({
        status: "published",
        price: 10,
        stripePriceId: undefined,
        stripeProductId: undefined,
        externalPurchaseUrl: ""
      })
    );
    expect(
      mockApiRequest.mock.calls.some(([path]) => String(path).includes("/checkout"))
    ).toBe(false);
  });

  it("blocks incomplete commercial product detail publish transitions", async () => {
    mockApiRequest.mockImplementation((path: string, options?: any) => {
      if (path === "/api/commercial/products/product-1" && !options) {
        return Promise.resolve({
          product: {
            id: "product-1",
            name: "Incomplete Product",
            status: "draft",
            shortDescription: "Needs public storefront setup"
          }
        });
      }
      if (path === "/api/commercial/products/product-1/effectiveness") {
        return Promise.resolve({ summary: {}, linked: {} });
      }
      if (path === "/api/commercial/products/product-1" && options?.method === "PATCH") {
        return Promise.resolve({ product: { id: "product-1", ...options.body } });
      }
      return Promise.resolve({});
    });
    const screen = await render(<CommercialProductDetailRoute />);

    await waitFor(() => expect(screen.getByText("Incomplete Product")).toBeTruthy());

    await fireEvent.press(screen.getByLabelText("Publish commercial product"));

    await waitFor(() =>
      expect(screen.getByText(/Product publish blocked: missing/)).toBeTruthy()
    );
    expect(
      mockApiRequest.mock.calls.some(
        ([path, options]) =>
          path === "/api/commercial/products/product-1" && options?.method === "PATCH"
      )
    ).toBe(false);
  });

  it("keeps an unavailable product detail read-only", async () => {
    mockApiRequest.mockImplementation((path: string) => {
      if (path === "/api/commercial/products/product-1") {
        return Promise.reject(
          Object.assign(new Error("Not found"), { code: "NOT_FOUND" })
        );
      }
      return Promise.resolve({});
    });

    const screen = await render(<CommercialProductDetailRoute />);

    await waitFor(() => expect(screen.getByText("Product unavailable")).toBeTruthy());
    expect(
      screen.getByText(
        "This product is missing, archived, or no longer available in this Commercial workspace."
      )
    ).toBeTruthy();
    expect(screen.getByText("Choose a safe next step")).toBeTruthy();
    expect(screen.getByTestId(mockWorkflowLinkMarker("/home/commercial/products"))).toBeTruthy();
    expect(
      screen.getByTestId(mockWorkflowLinkMarker("/home/commercial/storefront"))
    ).toBeTruthy();
    expect(screen.queryByText("Update Product")).toBeNull();
    expect(screen.queryByLabelText("Save commercial product detail")).toBeNull();
    expect(screen.queryByText("Tools for this record")).toBeNull();
  });

  it("routes create-product to the real product form", async () => {
    const screen = await render(<NewCommercialProductRoute />);

    expect(screen.getAllByText("Create Product").length).toBeGreaterThan(0);
    expect(screen.getByLabelText("Commercial product name")).toBeTruthy();
    expect(
      screen.getByLabelText("Commercial product external purchase URL")
    ).toBeTruthy();
    await waitFor(() => expect(screen.getByText("Living Soil Base")).toBeTruthy());
  });

  it("manages product lines as public storefront and brand families", async () => {
    const screen = await render(<CommercialProductLinesRoute />);

    await waitFor(() =>
      expect(screen.getAllByText("Product Lines").length).toBeGreaterThan(0)
    );
    expect(
      screen
        .getAllByRole("header", { name: "Product Lines" })
        .map((heading) => heading.props["aria-level"])
    ).toEqual([1, 2]);
    [
      "Create Product Line",
      "Line-level public page context",
      "Brand-type examples"
    ].forEach((heading) => {
      expect(screen.getByRole("header", { name: heading }).props["aria-level"]).toBe(2);
    });
    expect(screen.getByText(/group related items into a collection/)).toBeTruthy();
    expect(screen.getByText(/Each new line starts as a draft/)).toBeTruthy();
    expect(screen.getByText(/Products and choose Open Detail/)).toBeTruthy();
    expect(screen.getByText(/select the line and choose Save Product Details/)).toBeTruthy();
    expect(screen.getByText("Line-level public page context")).toBeTruthy();
    expect(screen.getByText("Brand-type examples")).toBeTruthy();
    expect(screen.getByText("Marketing Planner")).toBeTruthy();
    expect(
      screen.getByTestId(mockWorkflowLinkMarker("/home/commercial/products/new"))
    ).toBeTruthy();
    expect(() => screen.getByTestId(mockWorkflowLinkMarker("/storefront"))).toThrow();

    await waitFor(() => expect(screen.getByText("Living Soil Line")).toBeTruthy());
    expect(
      screen.getByRole("header", { name: "Living Soil Line" }).props["aria-level"]
    ).toBe(3);
    expect(screen.getByText("Open Detail")).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText("Product line name"), "Bloom Line");
    await fireEvent.changeText(screen.getByLabelText("Product line category"), "nutrient");
    await fireEvent.changeText(
      screen.getByLabelText("Product line public summary"),
      "Flower support products"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Product line grow interests"),
      "flower, dry amendments"
    );
    await fireEvent.press(screen.getByLabelText("Create product line"));

    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith(
        "/api/commercial/product-lines",
        expect.objectContaining({
          method: "POST",
          body: expect.objectContaining({
            name: "Bloom Line",
            category: "nutrient",
            publicSummary: "Flower support products",
            growInterests: ["flower", "dry amendments"],
            status: "draft"
          })
        })
      )
    );
  });

  it("opens and updates commercial product line detail", async () => {
    const screen = await render(<CommercialProductLineDetailRoute />);

    await waitFor(() => expect(screen.getByText("Living Soil Line")).toBeTruthy());
    expect(screen.getByText("Commercial Links")).toBeTruthy();
    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith("/api/commercial/products")
    );
    expect(screen.getByText("Products In This Line")).toBeTruthy();
    expect(screen.getByText("Living Soil Base")).toBeTruthy();
    expect(screen.getByText("Seedling-safe base soil")).toBeTruthy();
    expect(
      screen.getAllByText(/Interests living soil, seedlings/).length
    ).toBeGreaterThan(0);
    expect(
      screen.getByTestId(mockWorkflowLinkMarker("/home/commercial/products/product-1"))
    ).toBeTruthy();
    expect(screen.getByText("Public Use")).toBeTruthy();
    expect(
      screen.getByText(
        "Feature this line on the storefront; legacy brand profile remains secondary."
      )
    ).toBeTruthy();
    expect(screen.getByText("Purpose-built soil products")).toBeTruthy();

    await fireEvent.changeText(
      screen.getByLabelText("Commercial product line detail status"),
      "active"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial product line detail public summary"),
      "Updated public line summary."
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial product line detail cover image URL"),
      "https://example.com/new-line.jpg"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial product line detail grow interests"),
      "living soil, topdress"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial product line detail description"),
      "Updated line description."
    );
    await fireEvent.press(screen.getByLabelText("Save commercial product line detail"));

    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith(
        "/api/commercial/product-lines/line-1",
        expect.objectContaining({
          method: "PATCH",
          body: expect.objectContaining({
            status: "active",
            publicSummary: "Updated public line summary.",
            coverImageUrl: "https://example.com/new-line.jpg",
            growInterests: ["living soil", "topdress"],
            description: "Updated line description."
          })
        })
      )
    );
  });

  it("manages product trials as evidence collection with claim guardrails", async () => {
    const screen = await render(<CommercialTrialsRoute />);

    await waitFor(() =>
      expect(screen.getAllByText("Product Trials").length).toBeGreaterThan(0)
    );
    expect(
      screen
        .getAllByRole("header", { name: "Product Trials" })
        .map((heading) => heading.props["aria-level"])
    ).toEqual([1, 2]);
    [
      "Create Product Trial",
      "Evidence collection loop",
      "Claim guard",
      "Publishable result"
    ].forEach((heading) => {
      expect(screen.getByRole("header", { name: heading }).props["aria-level"]).toBe(2);
    });
    expect(screen.getByText("Evidence collection loop")).toBeTruthy();
    expect(screen.getByText("Claim guard")).toBeTruthy();
    expect(screen.getByText("Publishable result")).toBeTruthy();
    expect(screen.getByText(/Run Comparison when/)).toBeTruthy();
    expect(screen.getByText("Create Evidence Run")).toBeTruthy();
    expect(
      screen.getByTestId(mockWorkflowLinkMarker("/home/commercial/evidence-runs/new"))
    ).toBeTruthy();
    expect(screen.getByTestId(mockWorkflowLinkMarker("/home/commercial/products"))).toBeTruthy();
    expect(screen.queryByText("Create Personal Grow")).toBeNull();
    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith("/api/commercial/product-lines")
    );
    expect(screen.getByText("Trial product")).toBeTruthy();
    expect(screen.getByText("Trial product line")).toBeTruthy();
    expect(screen.getByText("Trial batch")).toBeTruthy();
    expect(screen.getByText("Trial evidence run")).toBeTruthy();
    expect(screen.getByLabelText("Trial product: Living Soil Base")).toBeTruthy();
    expect(screen.getByLabelText("Trial product line: Living Soil Line")).toBeTruthy();
    expect(screen.getByLabelText("Trial batch: Seedling Soil Batch")).toBeTruthy();
    expect(screen.getByLabelText("Trial evidence run: Bloom Formula Trial")).toBeTruthy();
    expect(screen.queryByLabelText("Trial product id")).toBeNull();
    await fireEvent.press(screen.getByLabelText("Show advanced trial record ID fields"));
    expect(screen.getByLabelText("Trial product id")).toBeTruthy();

    await waitFor(() => expect(screen.getByText("Seedling Safety")).toBeTruthy());
    expect(
      screen.getByRole("header", { name: "Seedling Safety" }).props["aria-level"]
    ).toBe(3);
    expect(screen.getByText("Open Detail")).toBeTruthy();
    expect(screen.getByText("Open Evidence Run")).toBeTruthy();
    expect(
      screen.getByTestId(mockWorkflowLinkMarker("/home/commercial/evidence-runs/grow-1"))
    ).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText("Product trial name"), "Bloom Trial");
    await fireEvent.changeText(
      screen.getByLabelText("Product trial purpose"),
      "flower_performance"
    );
    await fireEvent.press(screen.getByLabelText("Trial product: Living Soil Base"));
    await fireEvent.press(screen.getByLabelText("Trial product line: Living Soil Line"));
    await fireEvent.press(screen.getByLabelText("Trial batch: Seedling Soil Batch"));
    await fireEvent.press(screen.getByLabelText("Trial evidence run: Bloom Formula Trial"));
    await fireEvent.changeText(screen.getByLabelText("Trial plant count"), "8");
    await fireEvent.press(screen.getByLabelText("Create product trial"));

    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith(
        "/api/commercial/trials",
        expect.objectContaining({
          method: "POST",
          body: expect.objectContaining({
            trialName: "Bloom Trial",
            purpose: "flower_performance",
            productId: "product-1",
            productLineId: "line-1",
            batchId: "batch-1",
            growId: "grow-1",
            plantCount: 8,
            status: "planned"
          })
        })
      )
    );
  });

  it("keeps empty product-trial creation links web-safe", async () => {
    mockApiRequest
      .mockResolvedValueOnce({ trials: [] })
      .mockResolvedValueOnce({ products: [] })
      .mockResolvedValueOnce({ productLines: [] })
      .mockResolvedValueOnce({ batches: [] })
      .mockResolvedValueOnce({ grows: [] });

    const screen = await render(<CommercialTrialsRoute />);

    await waitFor(() =>
      expect(screen.getByText("No saved trial product records yet.")).toBeTruthy()
    );
    const createProductLink = screen.getByTestId(mockWorkflowLinkMarker("/home/commercial/products/new"));
    expect(Array.isArray(createProductLink.props.style)).toBe(false);
  });

  it("opens and updates commercial product trial detail evidence", async () => {
    const screen = await render(<CommercialTrialDetailRoute />);

    await waitFor(() => expect(screen.getByText("Seedling Safety")).toBeTruthy());
    expect(screen.getByText("Linked Commercial Evidence")).toBeTruthy();
    expect(screen.getByText("Claim Readiness")).toBeTruthy();
    expect(screen.getByText("Evidence building")).toBeTruthy();
    expect(screen.getByText("Missing complete trial")).toBeTruthy();
    expect(screen.getByText("Missing add measurement data")).toBeTruthy();
    expect(screen.getByText("Claim-Safe AI Review")).toBeTruthy();
    expect(screen.getByText("Publish Path")).toBeTruthy();
    expect(
      screen.getByTestId(mockWorkflowLinkMarker("/home/commercial/product-lines/line-1"))
    ).toBeTruthy();
    await fireEvent.press(screen.getByLabelText("Create trial evidence task"));

    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith(
        "/api/tasks",
        expect.objectContaining({
          method: "POST",
          body: expect.objectContaining({
            workspaceType: "commercial",
            title: "Complete trial evidence: Seedling Safety",
            sourceType: "product_trial",
            sourceId: "trial-1",
            sourceObjectId: "trial-1",
            linkedProductTrialId: "trial-1",
            linkedProductId: "product-1",
            linkedProductBatchId: "batch-1",
            linkedTrialId: "grow-1",
            linkedGrowId: "grow-1",
            priority: "high",
            status: "open",
            allDay: true,
            calendarType: "product_trial_evidence_task",
            sourceStage: "trial_claim_readiness",
            reminderPlan: { label: "24 hours before", channels: ["in_app"] }
          })
        })
      )
    );
    expect(screen.getByText("Created evidence task for Seedling Safety.")).toBeTruthy();
    expect(
      screen.getByLabelText("Commercial trial effectiveness summary").props.value
    ).toBe("Strong seedling emergence with no burn.");
    expect(
      screen.getByLabelText("Commercial trial harvest quality notes").props.value
    ).toBe("Clean finish with strong aroma after cure.");
    expect(screen.getByLabelText("Commercial trial crop summary").props.value).toBe(
      "Seedling safety crop completed cleanly with good final quality."
    );

    await fireEvent.changeText(screen.getByLabelText("Commercial trial status"), "complete");
    await fireEvent.changeText(
      screen.getByLabelText("Commercial trial effectiveness summary"),
      "Completed trial with clean seedling response."
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial trial harvest quality notes"),
      "Strong aroma, clean dry, no mold, good bag appeal."
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial trial crop summary"),
      "Crop summary supports a cautious public proof point."
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial trial notes"),
      "Ready for cautious storefront proof."
    );
    await fireEvent.press(screen.getByLabelText("Save commercial trial detail"));

    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith(
        "/api/commercial/trials/trial-1",
        expect.objectContaining({
          method: "PATCH",
          body: expect.objectContaining({
            status: "complete",
            effectivenessSummary: "Completed trial with clean seedling response.",
            harvestQualityNotes: "Strong aroma, clean dry, no mold, good bag appeal.",
            commercialCropSummary: "Crop summary supports a cautious public proof point.",
            notes: "Ready for cautious storefront proof."
          })
        })
      )
    );

    await fireEvent.changeText(
      screen.getByLabelText("Commercial trial AI review summary"),
      "Strong result with limited sample size."
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial trial AI review evidence"),
      "No burn\nGood vigor"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial trial AI review limitations"),
      "Small sample size"
    );
    await fireEvent.press(screen.getByLabelText("Save commercial trial AI review"));

    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith(
        "/api/commercial/trials/trial-1/ai-review",
        expect.objectContaining({
          method: "POST",
          body: expect.objectContaining({
            summary: "Strong result with limited sample size.",
            evidence: ["No burn", "Good vigor"],
            limitations: ["Small sample size"]
          })
        })
      )
    );
  });

  it("opens commercial inventory detail and keeps it connected to commercial workflows", async () => {
    mockUseAuth.mockReturnValue({
      user: { id: "commercial-owner", email: "brand@example.com", role: "user" },
      token: "inventory-test-session",
      isAuthed: true,
      isHydrating: false,
      logout: jest.fn()
    });
    const screen = await render(<CommercialInventoryItemDetailRoute />);

    await waitFor(() => expect(screen.getByText("Kelp Meal")).toBeTruthy());
    expect(screen.getByLabelText("Back")).toBeTruthy();
    expect(screen.getByText("Inventory Support Record")).toBeTruthy();
    expect(screen.getByText("Connected Workflows")).toBeTruthy();
    expect(screen.getByText("Linked Product")).toBeTruthy();
    expect(screen.getByText("Linked Evidence Run")).toBeTruthy();
    expect(screen.getByText("Batch Planner")).toBeTruthy();
    expect(screen.getByText("Product Trials")).toBeTruthy();
    expect(screen.getByText("Storefront")).toBeTruthy();
    expect(screen.getByText("ingredient | Dry room shelf A")).toBeTruthy();
    expect(screen.queryByLabelText("Commercial detail item type")).toBeNull();
    expect(screen.queryByLabelText("Commercial detail location")).toBeNull();
    expect(screen.queryByText("Inventory Support Item")).toBeNull();
    expect(screen.getByLabelText("Open linked commercial product")).toBeTruthy();
    expect(
      screen.getByLabelText("Open linked commercial product trial evidence run")
    ).toBeTruthy();

    await fireEvent.changeText(
      screen.getByLabelText("Commercial detail notes"),
      "Restocked for trial batches."
    );
    await fireEvent.press(screen.getByLabelText("Save commercial inventory changes"));

    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith(
        "/api/business-inventory/inventory-1",
        expect.objectContaining({
          method: "PATCH",
          data: expect.objectContaining({ notes: "Restocked for trial batches." })
        })
      )
    );
    const savedPayload = mockApiRequest.mock.calls.find(
      ([path, options]) =>
        path === "/api/business-inventory/inventory-1" && options?.method === "PATCH"
    )?.[1]?.data;
    expect(savedPayload).not.toHaveProperty("itemType");
    expect(savedPayload).not.toHaveProperty("location");
    expect(savedPayload).not.toHaveProperty("linkedProductId");
    expect(savedPayload).not.toHaveProperty("linkedTrialId");
    expect(savedPayload).not.toHaveProperty("linkedGrowId");
  });

  it("manages commercial batches as formula-to-product-to-trial workflow", async () => {
    const screen = await render(<CommercialBatchPlannerRoute />);

    expect(
      screen.getByRole("header", { name: "Soil & Nutrient Batch Planner" }).props[
        "aria-level"
      ]
    ).toBe(1);
    [
      "Commercial batch fields",
      "Create commercial batch",
      "Current batches",
      "From formula to product",
      "Effectiveness loop",
      "Naming rule"
    ].forEach((heading) => {
      expect(screen.getByRole("header", { name: heading }).props["aria-level"]).toBe(2);
    });
    expect(screen.getByText("From formula to product")).toBeTruthy();
    expect(screen.getByText("Effectiveness loop")).toBeTruthy();
    expect(screen.getByText("Naming rule")).toBeTruthy();
    expect(screen.getByText("Product Lines")).toBeTruthy();
    expect(screen.getByText("Create Product Draft")).toBeTruthy();
    expect(
      screen.getAllByTestId(mockWorkflowLinkMarker("/home/commercial/products/new")).length
    ).toBeGreaterThan(0);
    expect(screen.queryByText("Open Personal Batch Tool")).toBeNull();
    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith("/api/commercial/product-lines")
    );
    expect(screen.getByLabelText("Batch product: Living Soil Base")).toBeTruthy();
    expect(screen.getByLabelText("Batch product line: Living Soil Line")).toBeTruthy();
    expect(screen.getByLabelText("Batch evidence run: Bloom Formula Trial")).toBeTruthy();
    expect(screen.queryByLabelText("Commercial batch product id")).toBeNull();
    await fireEvent.press(screen.getByLabelText("Show advanced batch record ID fields"));
    expect(screen.getByLabelText("Commercial batch product id")).toBeTruthy();
    await waitFor(() => expect(screen.getByText("Seedling Soil Batch")).toBeTruthy());
    expect(
      screen.getByRole("header", { name: "Seedling Soil Batch" }).props["aria-level"]
    ).toBe(3);
    expect(screen.getByText(/trial trial-1/)).toBeTruthy();
    expect(screen.getByText("Open Detail")).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText("Commercial batch name"), "Bloom Batch");
    await fireEvent.changeText(screen.getByLabelText("Commercial batch code"), "BB-001");
    await fireEvent.changeText(screen.getByLabelText("Commercial batch purpose"), "flower");
    await fireEvent.changeText(screen.getByLabelText("Commercial batch formula version"), "v3");
    await fireEvent.press(screen.getByLabelText("Batch product: Living Soil Base"));
    await fireEvent.press(screen.getByLabelText("Batch product line: Living Soil Line"));
    await fireEvent.press(screen.getByLabelText("Batch evidence run: Bloom Formula Trial"));
    await fireEvent.changeText(screen.getByLabelText("Commercial batch volume"), "40");
    await fireEvent.changeText(screen.getByLabelText("Commercial batch estimated cost"), "250");
    await fireEvent.changeText(
      screen.getByLabelText("Commercial batch guaranteed analysis notes"),
      "3-1-1 label target"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial batch release timeline notes"),
      "1-1-1 slow background plus fast nitrogen"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial batch ingredient summary"),
      "Compost, aeration, dry amendments"
    );
    await fireEvent.press(screen.getByLabelText("Create commercial batch"));

    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith(
        "/api/commercial/batches",
        expect.objectContaining({
          method: "POST",
          body: expect.objectContaining({
            batchName: "Bloom Batch",
            batchCode: "BB-001",
            purpose: "flower",
            formulaVersion: "v3",
            productId: "product-1",
            productLineId: "line-1",
            linkedTrialId: "grow-1",
            trialGrowId: "grow-1",
            batchVolume: 40,
            estimatedCost: 250,
            guaranteedAnalysisNotes: "3-1-1 label target",
            releaseTimelineNotes: "1-1-1 slow background plus fast nitrogen",
            ingredientSummary: "Compost, aeration, dry amendments",
            status: "planned"
          })
        })
      )
    );
  });

  it("opens and updates commercial batch detail formula evidence", async () => {
    const screen = await render(<CommercialBatchDetailRoute />);

    await waitFor(() => expect(screen.getByText("Seedling Soil Batch")).toBeTruthy());
    expect(screen.getByText("Formula Evidence")).toBeTruthy();
    expect(screen.getByText("Connected records")).toBeTruthy();
    expect(screen.queryByText("Commercial Use Rules")).toBeNull();
    expect(screen.getByText("Evidence run ID")).toBeTruthy();
    expect(screen.getAllByText("trial-1").length).toBeGreaterThan(0);
    expect(
      screen.getByLabelText("Commercial batch detail guaranteed analysis notes").props
        .value
    ).toBe("3-1-1 label target with elemental estimate.");
    await fireEvent.press(screen.getByLabelText("Create batch production task"));

    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith(
        "/api/tasks",
        expect.objectContaining({
          method: "POST",
          body: expect.objectContaining({
            workspaceType: "commercial",
            title: "Run production batch: Seedling Soil Batch",
            sourceType: "product_batch",
            sourceId: "batch-1",
            sourceObjectId: "batch-1",
            linkedProductBatchId: "batch-1",
            linkedBatchId: "batch-1",
            linkedProductId: "product-1",
            linkedProductLineId: "line-1",
            linkedTrialId: "trial-1",
            linkedGrowId: "trial-1",
            priority: "high",
            status: "open",
            requiresProof: true,
            allDay: true,
            calendarType: "product_batch_production_task",
            sourceStage: "batch_production_run",
            reminderPlan: { label: "24 hours before", channels: ["in_app"] }
          })
        })
      )
    );
    expect(
      screen.getByText("Created production task for Seedling Soil Batch.")
    ).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText("Commercial batch detail status"), "used");
    await fireEvent.changeText(
      screen.getByLabelText("Commercial batch detail estimated cost"),
      "275"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial batch detail guaranteed analysis notes"),
      "Updated guaranteed analysis notes."
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial batch detail release timeline notes"),
      "Updated release timeline notes."
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial batch detail ingredient summary"),
      "Updated ingredient pull sheet."
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial batch detail mixing instructions"),
      "Updated mixing instructions."
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial batch detail notes"),
      "Updated batch notes."
    );
    await fireEvent.press(screen.getByLabelText("Save commercial batch detail"));

    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith(
        "/api/commercial/batches/batch-1",
        expect.objectContaining({
          method: "PATCH",
          body: expect.objectContaining({
            status: "used",
            estimatedCost: 275,
            guaranteedAnalysisNotes: "Updated guaranteed analysis notes.",
            releaseTimelineNotes: "Updated release timeline notes.",
            ingredientSummary: "Updated ingredient pull sheet.",
            mixingInstructions: "Updated mixing instructions.",
            notes: "Updated batch notes."
          })
        })
      )
    );
  });

  it("manages product trial evidence runs as private evidence source for public claims", async () => {
    const screen = await render(<CommercialEvidenceRunsRoute />);

    expect(
      screen.getByRole("header", { name: "Product Trial Evidence Runs" }).props[
        "aria-level"
      ]
    ).toBe(1);
    [
      "Evidence run overview",
      "Create Product Trial Evidence Run",
      "Current product trial evidence runs",
      "Advanced planning tools",
      "Evidence-to-claim guardrails",
      "Trial setup checklist"
    ].forEach((heading) => {
      expect(screen.getByRole("header", { name: heading }).props["aria-level"]).toBe(2);
    });
    expect(screen.getAllByText("Product Trials").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Batch Planner").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Create Evidence Run").length).toBeGreaterThan(0);
    expect(
      screen.getAllByTestId(mockWorkflowLinkMarker("/home/commercial/evidence-runs/new")).length
    ).toBeGreaterThan(0);
    expect(screen.queryByText("Open Grow Workspace")).toBeNull();
    expect(screen.queryByText("Open grow list")).toBeNull();
    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith("/api/commercial/product-lines")
    );
    expect(screen.getByText("Evidence run product")).toBeTruthy();
    expect(screen.getByText("Evidence run product line")).toBeTruthy();
    expect(screen.getByText("Evidence run product batch")).toBeTruthy();
    expect(screen.getByLabelText("Evidence run product: Living Soil Base")).toBeTruthy();
    expect(
      screen.getByLabelText("Evidence run product line: Living Soil Line")
    ).toBeTruthy();
    expect(
      screen.getByLabelText("Evidence run product batch: Seedling Soil Batch")
    ).toBeTruthy();
    expect(
      screen.getByLabelText("Public share status: Evidence building").props
        .accessibilityState
    ).toEqual(expect.objectContaining({ checked: true }));
    expect(screen.queryByLabelText("Product trial evidence run product id")).toBeNull();
    await fireEvent.press(screen.getByLabelText("Show advanced evidence run record ID fields"));
    expect(screen.getByLabelText("Product trial evidence run product id")).toBeTruthy();
    expect(
      screen.getByLabelText("Product trial evidence run product line id")
    ).toBeTruthy();
    expect(screen.getByLabelText("Product trial evidence run batch id")).toBeTruthy();
    await fireEvent.press(screen.getByLabelText("Hide advanced evidence run record ID fields"));
    expect(screen.queryByLabelText("Product trial evidence run product id")).toBeNull();
    await waitFor(() => expect(screen.getByText("Bloom Formula Trial")).toBeTruthy());
    expect(
      screen.getByRole("header", { name: "Bloom Formula Trial" }).props["aria-level"]
    ).toBe(3);
    expect(screen.getByText("Open Detail")).toBeTruthy();

    await fireEvent.changeText(
      screen.getByLabelText("Product trial evidence run name"),
      "Veg Mix Trial"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Product trial evidence run purpose"),
      "soil_trial"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Product trial evidence run crop type"),
      "tomato"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Product trial evidence run cultivar"),
      "Cherokee Purple"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Product trial evidence run medium"),
      "raised_bed"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Product trial evidence run plant count"),
      "12"
    );
    await fireEvent.press(screen.getByLabelText("Evidence run product: Living Soil Base"));
    await fireEvent.press(screen.getByLabelText("Evidence run product line: Living Soil Line"));
    await fireEvent.press(
      screen.getByLabelText("Evidence run product batch: Seedling Soil Batch")
    );
    await fireEvent.changeText(
      screen.getByLabelText("Product trial evidence run formula version"),
      "v2"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Product trial evidence run measurement plan"),
      "Weekly vigor and pH checks"
    );
    await fireEvent.press(screen.getByLabelText("Public share status: Public ready"));
    await fireEvent.press(screen.getByLabelText("Create product trial evidence run"));

    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith(
        "/api/commercial/grows",
        expect.objectContaining({
          method: "POST",
          body: expect.objectContaining({
            name: "Veg Mix Trial",
            purpose: "soil_trial",
            cropType: "tomato",
            cultivar: "Cherokee Purple",
            medium: "raised_bed",
            plantCount: 12,
            productId: "product-1",
            productLineId: "line-1",
            batchId: "batch-1",
            formulaVersion: "v2",
            measurementPlan: "Weekly vigor and pH checks",
            publicShareStatus: "public_ready",
            status: "active"
          })
        })
      )
    );
  });

  it("opens and updates product trial evidence run detail as evidence workspace", async () => {
    const screen = await render(<CommercialEvidenceRunDetailRoute />);

    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith("/api/commercial/grows/grow-1")
    );
    expect(screen.getByText("Product trial evidence run")).toBeTruthy();
    expect(screen.getAllByText("Bloom Formula Trial").length).toBeGreaterThan(0);
    expect(screen.getByText("Commercial Context")).toBeTruthy();
    expect(screen.getByText("Linked Evidence")).toBeTruthy();
    expect(screen.getByText("Measurement Plan")).toBeTruthy();
    expect(screen.getByText("Harvest Quality Notes")).toBeTruthy();
    expect(screen.getByText("Product Trial Crop Summary")).toBeTruthy();
    expect(screen.queryByText("Pro Grow Workspace")).toBeNull();
    expect(screen.getByTestId(mockWorkflowLinkMarker("/home/commercial/products"))).toBeTruthy();
    expect(
      screen.getByTestId(mockWorkflowLinkMarker("/home/commercial/products/product-1"))
    ).toBeTruthy();
    expect(
      screen.getByTestId(mockWorkflowLinkMarker("/home/commercial/batch-planner/batch-1"))
    ).toBeTruthy();
    expect(
      screen.getByTestId(mockWorkflowLinkMarker("/home/commercial/product-lines/line-1"))
    ).toBeTruthy();
    expect(
      screen.getByLabelText("Product trial evidence run harvest quality notes").props
        .value
    ).toBe("Dense flower, strong citrus fuel aroma, clean dry.");
    expect(
      screen.getByLabelText("Product trial evidence run crop summary").props.value
    ).toBe("Bloom formula trial finished with strong aroma and no major burn.");
    expect(screen.getByText("Create Feed Campaign")).toBeTruthy();

    await fireEvent.press(screen.getByLabelText("Evidence run status: Completed"));
    await fireEvent.press(
      screen.getByLabelText("Evidence run public share status: Public ready")
    );
    await waitFor(() =>
      expect(
        screen.getByLabelText("Evidence run status: Completed").props.accessibilityState
          .checked
      ).toBe(true)
    );
    await waitFor(() =>
      expect(
        screen.getByLabelText("Evidence run public share status: Public ready").props
          .accessibilityState.checked
      ).toBe(true)
    );
    await fireEvent.changeText(
      screen.getByLabelText("Product trial evidence run detail notes"),
      "Ready for public trial summary."
    );
    await fireEvent.changeText(
      screen.getByLabelText("Product trial evidence run harvest quality notes"),
      "High aroma, clean burn, dense flower."
    );
    await fireEvent.changeText(
      screen.getByLabelText("Product trial evidence run crop summary"),
      "Product trial crop finished with strong quality and clear next-run notes."
    );
    await fireEvent.press(screen.getByLabelText("Save product trial evidence run detail"));

    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith(
        "/api/commercial/grows/grow-1",
        expect.objectContaining({
          method: "PATCH",
          body: expect.objectContaining({
            status: "completed",
            publicShareStatus: "public_ready",
            harvestQualityNotes: "High aroma, clean burn, dense flower.",
            commercialCropSummary:
              "Product trial crop finished with strong quality and clear next-run notes.",
            notes: "Ready for public trial summary."
          })
        })
      )
    );
  });

  it("routes product trial evidence run creation to the real evidence form", async () => {
    const screen = await render(<NewCommercialEvidenceRunRoute />);

    expect(
      screen.getAllByText("Create Product Trial Evidence Run").length
    ).toBeGreaterThan(0);
    expect(screen.getByText("Trial setup checklist")).toBeTruthy();
    expect(
      screen.getByText(
        "Measurement plan: pH/EC, vigor, diagnosis, steering, harvest, dry/cure, final quality"
      )
    ).toBeTruthy();
    expect(screen.getByLabelText("Product trial evidence run name")).toBeTruthy();
    await waitFor(() => expect(screen.getByText("Bloom Formula Trial")).toBeTruthy());
  });

  it("offers creation paths when an evidence run has no records to link", async () => {
    mockApiRequest
      .mockResolvedValueOnce({ grows: [] })
      .mockResolvedValueOnce({ products: [] })
      .mockResolvedValueOnce({ productLines: [] })
      .mockResolvedValueOnce({ batches: [] });

    const screen = await render(<NewCommercialEvidenceRunRoute />);

    await waitFor(() => expect(screen.getByText("No saved products yet.")).toBeTruthy());
    expect(screen.getByText("No saved product lines yet.")).toBeTruthy();
    expect(screen.getByText("No saved product batches yet.")).toBeTruthy();
    expect(
      screen.getByTestId(mockWorkflowLinkMarker("/home/commercial/products/new"))
    ).toBeTruthy();
    expect(
      screen.getByTestId(mockWorkflowLinkMarker("/home/commercial/product-lines"))
    ).toBeTruthy();
    expect(
      screen.getAllByTestId(mockWorkflowLinkMarker("/home/commercial/batch-planner")).length
    ).toBeGreaterThan(0);
    expect(
      Array.isArray(
        screen.getByTestId(mockWorkflowLinkMarker("/home/commercial/products/new")).props.style
      )
    ).toBe(false);
  });

  it("describes analytics as event-backed external clicks and trial outcomes", async () => {
    const screen = await render(<CommercialAnalyticsRoute />);

    await waitFor(() =>
      expect(screen.getByRole("header", { name: "Overview Metrics" })).toBeTruthy()
    );

    expect(
      screen.getByRole("header", { name: "Commercial Analytics" }).props["aria-level"]
    ).toBe(1);
    [
      "Overview Metrics",
      "Click and View Breakdown",
      "Top ads / campaigns",
      "Top products",
      "Top storefronts",
      "Top links",
      "Courses",
      "Lives",
      "Paid orders",
      "Grow interests",
      "Simple metrics first",
      "Ad and marketing click counts",
      "External checkout reality",
      "Trial and content outcomes"
    ].forEach((heading) => {
      expect(screen.getByRole("header", { name: heading }).props["aria-level"]).toBe(2);
    });
    expect(screen.getAllByRole("header")).toHaveLength(15);
    expect(
      screen.getByRole("button", { name: "Refresh commercial analytics" })
    ).toBeTruthy();
    expect(screen.getByText("Simple metrics first")).toBeTruthy();
    expect(screen.getByText("Ad and marketing click counts")).toBeTruthy();
    expect(screen.getByText("External checkout reality")).toBeTruthy();
    expect(screen.getByText("Trial and content outcomes")).toBeTruthy();
    expect(screen.getByText("Brand Forum/Q&A support replies")).toBeTruthy();
    expect(screen.getAllByText("Forum / Q&A").length).toBeGreaterThan(0);
    expect(screen.queryByText("Community")).toBeNull();
    expect(screen.getAllByText("Orders").length).toBeGreaterThan(0);
    expect(screen.getByText("Product Trials")).toBeTruthy();
    await waitFor(() => expect(screen.getAllByText("42").length).toBeGreaterThan(0));
  });

  it("loads commercial orders from the commercial workspace route", async () => {
    const screen = await render(<CommercialOrdersRoute />);

    expect(screen.getAllByText("Orders").length).toBeGreaterThan(0);
    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith("/api/commercial/orders", {
        method: "GET"
      })
    );
    expect(screen.getByText("Living Soil Base")).toBeTruthy();
    expect(screen.getByLabelText("Selected commercial order order-1")).toBeTruthy();
    expect(screen.getByText("Casey Grower | casey@example.com")).toBeTruthy();
    expect(screen.getAllByText("$84.00").length).toBeGreaterThan(0);
  });

  it("keeps every secondary Commercial workspace reachable from compact navigation", async () => {
    const screen = await render(<CommercialMoreRoute />);

    expect(
      screen.getByRole("header", { name: "More Commercial Workspaces" }).props[
        "aria-level"
      ]
    ).toBe(1);
    [
      "Shared core surfaces",
      "Learning and engagement",
      "Sales and measurement",
      "Products and production",
      "Workspace"
    ].forEach((heading) => {
      expect(screen.getByRole("header", { name: heading }).props["aria-level"]).toBe(2);
    });
    [
      "Dashboard",
      "Grows",
      "Videos",
      "Discover",
      "Notifications",
      "Tasks",
      "Courses",
      "Lives",
      "Forum / Q&A",
      "External Channels",
      "Orders",
      "Analytics",
      "Business Desk",
      "Product Lines",
      "Product Batches",
      "Product Trials",
      "Inventory Support",
      "Profile",
      "Public Links",
      "Tools"
    ].forEach((destination) => {
      expect(screen.getByRole("link", { name: `Open ${destination}` })).toBeTruthy();
    });
    expect(screen.getByRole("link", { name: "Open Business Desk" }).props.href).toBe(
      "/home/commercial/business-desk"
    );
    expect(
      StyleSheet.flatten(screen.getByRole("link", { name: "Open Courses" }).props.style)
    ).toEqual(
      expect.objectContaining({
        flexBasis: 220,
        flexShrink: 1,
        maxWidth: "100%"
      })
    );
  });

  it("does not advertise Business Desk without own-workspace access", async () => {
    mockCan.mockImplementation((capability) => capability !== "business_desk_read");

    const screen = await render(<CommercialMoreRoute />);

    expect(screen.queryByRole("link", { name: "Open Business Desk" })).toBeNull();
    expect(screen.getByRole("link", { name: "Open Analytics" })).toBeTruthy();
  });

  it("exposes platform administration only to a platform admin", async () => {
    const memberScreen = await render(<CommercialMoreRoute />);
    expect(memberScreen.queryByRole("link", { name: "Open Admin Tools" })).toBeNull();
    await memberScreen.unmount();

    mockUseAuth.mockReturnValue({
      user: { email: "admin@growpathai.com", role: "admin" },
      logout: jest.fn()
    });

    const adminScreen = await render(<CommercialMoreRoute />);
    expect(adminScreen.getByRole("link", { name: "Open Admin Tools" }).props.href).toBe(
      "/admin"
    );
  });

  it("loads commercial analytics overview including ad clicks", async () => {
    const screen = await render(<CommercialAnalyticsRoute />);

    await waitFor(() => expect(screen.getByText("Ad clicks")).toBeTruthy());
    expect(screen.getAllByText("42").length).toBeGreaterThan(0);
    expect(screen.getByText("Feed impressions")).toBeTruthy();
    expect(screen.getByText("Live views")).toBeTruthy();
    expect(screen.getAllByText("Paid orders").length).toBeGreaterThan(0);
    expect(screen.getByText("Living Soil 101")).toBeTruthy();
    expect(screen.getByText("living-soil")).toBeTruthy();
    expect(screen.getByText("Marketing link clicks")).toBeTruthy();
    expect(screen.getByText("19")).toBeTruthy();
    expect(screen.getByText("Brand profile views")).toBeTruthy();
    expect(screen.getByText("33")).toBeTruthy();
    expect(screen.getByText("Click and View Breakdown")).toBeTruthy();
    expect(screen.getByText("Veg Mix Launch")).toBeTruthy();
    expect(screen.getByText("Veg Mix")).toBeTruthy();
    expect(screen.getByText("Living Soil Labs")).toBeTruthy();
    expect(screen.getByText("Shop Veg Mix")).toBeTruthy();
  });

  it("explains a truthful empty analytics state and lets the owner refresh", async () => {
    const baseline = mockApiRequest.getMockImplementation();
    mockApiRequest.mockImplementation((path: string, options?: any) => {
      if (path === "/api/commercial/analytics/overview") {
        return Promise.resolve({ overview: {} });
      }
      return baseline?.(path, options);
    });
    const screen = await render(<CommercialAnalyticsRoute />);

    expect(await screen.findByText("No recorded activity yet")).toBeTruthy();
    expect(
      screen.getByText(/Draft setup and owner workspace previews are not counted/i)
    ).toBeTruthy();

    await fireEvent.press(screen.getByRole("button", { name: "Refresh commercial analytics" }));
    await waitFor(() =>
      expect(
        mockApiRequest.mock.calls.filter(
          ([path]) => path === "/api/commercial/analytics/overview"
        )
      ).toHaveLength(2)
    );
  });
});
