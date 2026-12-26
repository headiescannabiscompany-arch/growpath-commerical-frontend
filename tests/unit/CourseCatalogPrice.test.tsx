import React from "react";
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react-native";

import CoursesScreen from "@/screens/CoursesScreen";
import CategoryCoursesScreen from "@/screens/CategoryCoursesScreen";

const mockApiRequest = jest.fn();
const mockCategoryRead = jest.fn();
let mockOwnerActions: { close: jest.Mock; get: jest.Mock } | null = null;
const mockForbiddenCourseCall = jest.fn();
const mockPush = jest.fn();
const mockNavigate = jest.fn();
const mockAuth = {
  isAuthed: true,
  isHydrating: false,
  token: "synthetic-catalog-session" as string | null,
  meStatus: "ready",
  user: { id: "catalog-reader", plan: "free", aiTokens: 37, growInterests: {} } as any
};
let mockPaidDiscovery = true;
let mockMode = "personal";
let mockPublicCourses: any[] = [];
let mockCommercialCourses: any[] = [];
let accountBefore: string;
let recordsBefore: string;
let fetchGuard: jest.SpyInstance;

jest.mock("@/auth/AuthContext", () => ({ useAuth: () => mockAuth }));
jest.mock("expo-router", () => ({
  useLocalSearchParams: () => ({}),
  useRouter: () => ({ push: mockPush })
}));
jest.mock("@/api/apiRequest", () => ({
  apiRequest: (...args: any[]) => mockApiRequest(...args)
}));
jest.mock("@/api/courses", () => ({
  getCategoryCourses: (...args: any[]) => mockCategoryRead(...args),
  getCourse: (...args: any[]) => (mockOwnerActions?.get || mockForbiddenCourseCall)(...args),
  unpublishCourse: (...args: any[]) => (mockOwnerActions?.close || mockForbiddenCourseCall)(...args)
}));
jest.mock("@/entitlements", () => ({
  CAPABILITY_KEYS: {
    COURSES_VIEW: "COURSES_VIEW",
    SEE_PAID_COURSES: "SEE_PAID_COURSES",
    COURSES_CREATE: "COURSES_CREATE",
    COURSES_SELL_PAID: "COURSES_SELL_PAID",
    PUBLISH_COURSES: "PUBLISH_COURSES",
    COURSES_ANALYTICS: "COURSES_ANALYTICS",
    COURSES_CERTIFICATES: "COURSES_CERTIFICATES",
    COMMERCIAL_HOME: "COMMERCIAL_HOME"
  },
  useEntitlements: () => ({
    ready: true,
    mode: mockMode,
    limits: {},
    can: (capability: string) =>
      (mockOwnerActions !== null && capability === "PUBLISH_COURSES") ||
      capability === "COURSES_VIEW" ||
      (capability === "SEE_PAID_COURSES" && mockPaidDiscovery)
  })
}));
jest.mock("@/components/feed/PersonalFeedPlacement", () => () => null);
jest.mock("@/components/learning/AuthorizedCourseImage", () => () => null);
jest.mock("@/screens/CourseDetailScreen", () => () => null);
jest.mock("@/components/ScreenContainer", () => {
  const React = require("react");
  const { View } = require("react-native");
  return ({ children }: any) => React.createElement(View, null, children);
});

function course(fields: Record<string, unknown> = {}, id = "catalog-course") {
  return Object.freeze({
    _id: id,
    title: `Course ${id}`,
    creator: "Independent educator",
    isPublished: true,
    rating: 0,
    ratingCount: 0,
    ...fields
  });
}

function recordSnapshot() {
  return JSON.stringify([mockPublicCourses, mockCommercialCourses]);
}

function supply(publicCourses: any[], commercialCourses: any[] = []) {
  mockPublicCourses = publicCourses;
  mockCommercialCourses = commercialCourses;
  recordsBefore = recordSnapshot();
}

function renderCategory() {
  return render(
    <CategoryCoursesScreen
      route={{ params: { category: "Plant care" } }}
      navigation={{ navigate: mockNavigate }}
    />
  );
}

async function settledShared() {
  const screen = render(<CoursesScreen />);
  await waitFor(() => expect(screen.queryByText("Loading courses...")).toBeNull());
  expect(mockApiRequest.mock.calls.map(([path]) => path)).toEqual([
    "/api/courses",
    "/api/commercial/courses/public"
  ]);
  return screen;
}

const labelCases = [
  [
    "conflicting public amounts",
    { access: "paid", priceCents: null, price: null },
    "Paid — price unavailable"
  ],
  ["legacy paid marker", { pricingType: "paid", price: 0 }, "Paid — price unavailable"],
  [
    "provider marker without amount",
    { stripePriceId: "price_synthetic", price: 0 },
    "Paid — price unavailable"
  ],
  ["saved cents preferred", { priceCents: 2500, price: 99 }, "$25.00"],
  ["legacy dollars", { priceCents: 0, price: "12.50" }, "$12.50"],
  ["ordinary zero free", { access: "free", priceCents: 0, price: 0 }, "Free"],
  ["invalid non-paid amount", { price: -1 }, "Price unavailable"]
] as const;

describe("R09-04T catalog price", () => {
  beforeEach(() => {
    jest.resetAllMocks();
    mockOwnerActions = null;
    Object.assign(mockAuth, {
      meStatus: "ready",
      isAuthed: true,
      isHydrating: false,
      token: "synthetic-catalog-session",
      user: Object.freeze({
        id: "catalog-reader",
        plan: "free",
        aiTokens: 37,
        growInterests: {}
      })
    });
    mockPaidDiscovery = true;
    mockMode = "personal";
    supply([]);
    accountBefore = JSON.stringify(mockAuth);
    fetchGuard = jest
      .spyOn(globalThis, "fetch")
      .mockRejectedValue(new Error("Network forbidden"));
    mockForbiddenCourseCall.mockImplementation(() => {
      throw new Error("Non-catalog course call forbidden");
    });
    mockApiRequest.mockImplementation(async (path: string, options?: any) => {
      if (options?.method && options.method !== "GET") throw new Error("Write forbidden");
      if (path === "/api/courses") return { courses: mockPublicCourses };
      if (path === "/api/commercial/courses/public")
        return { courses: mockCommercialCourses };
      throw new Error("Unexpected catalog path");
    });
    mockCategoryRead.mockImplementation(async () => ({ data: mockPublicCourses }));
  });

  afterEach(() => {
    cleanup();
    try {
      expect(fetchGuard).not.toHaveBeenCalled();
      expect(mockForbiddenCourseCall).not.toHaveBeenCalled();
      expect(
        mockApiRequest.mock.calls.every(
          ([path, options]) =>
            ["/api/courses", "/api/commercial/courses/public"].includes(path) &&
            (!options?.method || options.method === "GET")
        )
      ).toBe(true);
      expect(JSON.stringify(mockAuth)).toBe(accountBefore);
      expect(recordSnapshot()).toBe(recordsBefore);
    } finally {
      fetchGuard.mockRestore();
    }
  });


  it.each([
    ["closed native owner", { salesClosed: true }, true],
    ["different seller", { salesClosed: true, creator: "other" }, false],
    ["flag alone", { salesClosed: true, creator: null, _viewerOwnsCourse: true }, false],
    ["conflicting seller", { salesClosed: true, creatorId: "another" }, false],
    ["open course", { salesClosed: false }, false],
    ["commercial", { salesClosed: true, sourceType: "commercial_course" }, false],
    ["facility", { salesClosed: true, authoringSource: "facility_workspace" }, false],
    ["signed out", { salesClosed: true }, false],
    ["unverified", { salesClosed: true }, false],
    ["free-only discovery", { salesClosed: true }, false]
  ] as const)("closed seller navigation outside interests %s", async (name, fields, eligible) => {
    mockAuth.user = Object.freeze({ ...mockAuth.user, growInterests: { crops: ["Herbs"] } });
    mockAuth.meStatus = name === "unverified" ? "error" : "ready";
    if (name === "signed out") {
      mockAuth.isAuthed = false;
      mockAuth.token = null;
    }
    mockPaidDiscovery = name !== "free-only discovery";
    accountBefore = JSON.stringify(mockAuth);
    const row = course({ creator: "catalog-reader", tags: ["Vegetables"], priceCents: 100, ...fields });
    supply([row]);
    const screen = render(<CoursesScreen navigation={{ navigate: mockNavigate }} />);
    await waitFor(() => expect(screen.queryByText("Loading courses...")).toBeNull());
    if (!mockPaidDiscovery) {
      expect(screen.queryByText(row.title)).toBeNull();
    } else {
      const title = screen.getByText(row.title);
      fireEvent.press(title);
      if (eligible) {
        expect(mockNavigate).toHaveBeenCalledWith("CourseDetail", expect.objectContaining({ id: row._id }));
        expect(mockNavigate).toHaveBeenCalledTimes(1);
        expect(screen.queryByText("Outside your grow interests")).toBeNull();
        expect(screen.getByText("New sales are closed")).toBeTruthy();
      } else {
        expect(screen.getByText("Outside your grow interests")).toBeTruthy();
      }
    }
    if (!eligible) expect(mockNavigate).not.toHaveBeenCalled();
    expect(mockPush).not.toHaveBeenCalled();
  });

  it.each([0, 2400])("closed catalog course hides offer at %s cents", async (priceCents) => {
    supply([course({ priceCents, salesClosed: true })]);
    const screen = await settledShared();
    expect(screen.getByText("New sales are closed")).toBeTruthy();
    expect(screen.queryByText(/^(Free|\$24\.00)$/)).toBeNull();
    expect(screen.queryByRole("button", { name: /Unpublish/ })).toBeNull();
    expect(screen.getByText("Open details")).toBeTruthy();
  });

  it("closed zero-price course stays out of free-only discovery", async () => {
    mockPaidDiscovery = false;
    supply([course({ priceCents: 0, salesClosed: true }), course({ priceCents: 0 }, "open")]);
    const screen = await settledShared();
    expect(screen.queryByText("Course catalog-course")).toBeNull();
    expect(screen.getByText("Course open")).toBeTruthy();
    expect(screen.getAllByText("Free")).toHaveLength(1);
  });

  it.each([true, false])("closed category respects discovery permission %s", async (canSeePaid) => {
    mockPaidDiscovery = canSeePaid;
    supply([course({ priceCents: 0, salesClosed: true })]);
    const screen = renderCategory();
    fireEvent.press(await screen.findByText("Course catalog-course"));
    expect(screen.getByText("New sales are closed")).toBeTruthy();
    expect(screen.queryByText("Free")).toBeNull();
    expect(mockNavigate.mock.calls).toEqual(canSeePaid ? [["Course", { id: "catalog-course" }]] : []);
  });

  it.each(["closed", "draft", "lost reply", "other course", "other Facility", "unconfirmed"])(
    "closed Facility list action reflects the saved state after %s",
    async (scenario) => {
      mockMode = "facility";
      const initial = course({
        facilityId: "facility-synthetic", authoringSource: "facility_workspace", priceCents: 0,
        permissions: { canUnpublish: true }
      });
      const closed = { ...initial, salesClosed: true, permissions: { canUnpublish: false } };
      const saved = scenario === "draft" ? { ...initial, isPublished: false } : closed;
      const api = {
        list: jest.fn().mockResolvedValue({ courses: [initial], permissions: {} }),
        get: jest.fn().mockResolvedValue(scenario === "unconfirmed" ? initial : saved),
        unpublish: jest.fn().mockImplementation(async () => {
          if (scenario === "lost reply" || scenario === "unconfirmed") throw new Error("Lost reply");
          if (scenario === "other course") return { ...closed, _id: "other" };
          if (scenario === "other Facility") return { ...closed, facilityId: "other" };
          return saved;
        })
      };
      const screen = render(<CoursesScreen facilityWorkspace={{
        facilityId: "facility-synthetic", role: "MANAGER", api
      }} />);
      const button = await screen.findByLabelText("Unpublish Course catalog-course");
      fireEvent.press(button);
      if (scenario === "draft") {
        await screen.findByText("Draft");
        expect(screen.getByText(/Course unpublished/)).toBeTruthy();
      } else if (scenario === "unconfirmed") {
        await screen.findByText(/Reload this course to verify/);
        expect(screen.queryByText("Draft")).toBeNull();
        expect(screen.queryByText("New sales are closed")).toBeNull();
      } else {
        await screen.findByText("New sales are closed");
        expect(screen.queryByText("Draft")).toBeNull();
        expect(screen.queryByText("Free")).toBeNull();
        expect(screen.queryByText(/Course unpublished/)).toBeNull();
        expect(screen.getByText(/Existing learners keep access/)).toBeTruthy();
      }
      expect(screen.queryByLabelText("Unpublish Course catalog-course")).toBeNull();
      expect(api.unpublish.mock.calls).toEqual([["catalog-course"]]);
      expect(api.get.mock.calls).toEqual(["closed", "draft"].includes(scenario) ? [] : [["catalog-course"]]);
      expect(mockApiRequest).not.toHaveBeenCalled();
    }
  );

  it.each(["closed", "lost reply", "draft", "wrong read"])(
    "closed native catalog handles %s against the selected id",
    async (scenario) => {
      const initial = course({ creator: "catalog-reader", priceCents: 2500 });
      const closed = { ...initial, salesClosed: true };
      const isDraft = scenario === "draft";
      mockOwnerActions = {
        close: jest.fn().mockImplementation(async () => {
          if (scenario === "lost reply" || scenario === "wrong read") throw new Error("Lost reply");
          return { published: !isDraft, salesClosed: !isDraft,
            course: isDraft ? { ...initial, isPublished: false } : closed };
        }),
        get: jest.fn().mockResolvedValue(scenario === "wrong read" ? { ...closed, _id: "another" } : closed)
      };
      supply([initial]);
      const screen = render(<CoursesScreen />);
      fireEvent.press(await screen.findByLabelText("Unpublish Course catalog-course"));
      if (scenario === "wrong read") {
        await screen.findByText(/Reload this course to verify/);
        expect(screen.queryByText("New sales are closed")).toBeNull();
      } else if (isDraft) {
        await screen.findByText("Draft");
        expect(screen.getByText(/Course unpublished/)).toBeTruthy();
      } else {
        await screen.findByText("New sales are closed");
        expect(screen.queryByText("$25.00")).toBeNull();
        expect(screen.getByText(/Existing learners keep access/)).toBeTruthy();
      }
      if (!isDraft) expect(screen.queryByText("Draft")).toBeNull();
      expect(screen.queryByLabelText("Unpublish Course catalog-course")).toBeNull();
      expect(mockOwnerActions.close.mock.calls).toEqual([["catalog-course"]]);
      expect(mockOwnerActions.get.mock.calls).toEqual(
        ["lost reply", "wrong read"].includes(scenario) ? [["catalog-course"]] : []
      );
    }
  );
  it.each(labelCases)("shared card: %s", async (_name, fields, expected) => {
    supply([course(fields)]);
    const screen = await settledShared();
    expect(screen.getByText(expected)).toBeTruthy();
    if (expected !== "Free") expect(screen.queryByText("Free")).toBeNull();
    expect(mockPush).not.toHaveBeenCalled();
    expect(screen.queryByText(/Gift this course/)).toBeNull();
  });

  it.each(labelCases)("category card: %s", async (_name, fields, expected) => {
    supply([course(fields)]);
    const screen = renderCategory();
    await screen.findByText("Course catalog-course");
    expect(screen.getByText(expected)).toBeTruthy();
    if (expected !== "Free") expect(screen.queryByText(/^free$/i)).toBeNull();
    expect(mockCategoryRead).toHaveBeenCalledWith("Plant care");
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it.each(["signed-in", "signed-out"])("free-only discovery: %s", async (session) => {
    mockPaidDiscovery = false;
    if (session === "signed-out") {
      Object.assign(mockAuth, { isAuthed: false, token: null, user: null });
      accountBefore = JSON.stringify(mockAuth);
    }
    supply([
      course({ price: 0 }, "free"),
      course({}, "legacy-free"),
      course({ access: "paid", price: null, priceCents: null }, "conflict"),
      course({ pricingType: "paid", price: 0 }, "legacy-paid"),
      course({ stripePriceId: "price_synthetic" }, "provider-paid"),
      course({ priceCents: 2500 }, "priced"),
      course({ price: -1 }, "invalid"),
      course({ price: "unknown" }, "malformed")
    ]);
    const screen = await settledShared();
    expect(screen.getByText("Course free")).toBeTruthy();
    expect(screen.getByText("Course legacy-free")).toBeTruthy();
    for (const id of [
      "conflict",
      "legacy-paid",
      "provider-paid",
      "priced",
      "invalid",
      "malformed"
    ]) {
      expect(screen.queryByText(`Course ${id}`)).toBeNull();
    }
    expect(screen.getAllByText("Free")).toHaveLength(2);
    expect(mockPush).not.toHaveBeenCalled();
  });

  it.each([
    ["conflict", { access: "paid", priceCents: null, price: null }],
    ["cents", { priceCents: 2500, price: 0 }],
    ["legacy marker", { pricingType: "paid", price: 0 }]
  ] as const)("category keeps paid discovery restricted: %s", async (_name, fields) => {
    mockPaidDiscovery = false;
    supply([course(fields)]);
    const screen = renderCategory();
    fireEvent.press(await screen.findByText("Course catalog-course"));
    expect(mockNavigate).not.toHaveBeenCalled();
    expect(screen.getByText(/Sign in or refresh access/)).toBeTruthy();
  });

  it("category with paid discovery still opens the exact detail, not checkout", async () => {
    supply([course({ access: "paid", priceCents: null, price: null })]);
    const screen = renderCategory();
    fireEvent.press(await screen.findByText("Course catalog-course"));
    expect(screen.getByText("Paid — price unavailable")).toBeTruthy();
    expect(mockNavigate.mock.calls).toEqual([["Course", { id: "catalog-course" }]]);
  });

  it("Facility cards retain server-scoped access without global catalog requests", async () => {
    mockMode = "facility";
    const item = course({
      facilityId: "facility-synthetic",
      authoringSource: "facility_workspace",
      access: "paid",
      priceCents: null,
      price: null,
      permissions: {}
    });
    const api = {
      list: jest.fn().mockResolvedValue({ courses: [item], permissions: {} }),
      get: jest.fn()
    };
    const screen = render(
      <CoursesScreen
        facilityWorkspace={{ facilityId: "facility-synthetic", role: "VIEWER", api }}
      />
    );
    await screen.findByText("Course catalog-course");
    expect(screen.getByText("Paid — price unavailable")).toBeTruthy();
    expect(screen.getByText("Facility workspace course")).toBeTruthy();
    expect(api.list).toHaveBeenCalledTimes(1);
    expect(api.get).not.toHaveBeenCalled();
    expect(mockApiRequest).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: /Unpublish/ })).toBeNull();
  });

  it("keeps distinct shared and Commercial cards and their unavailable labels", async () => {
    supply(
      [course({ access: "paid", priceCents: null, price: null }, "shared")],
      [
        course(
          {
            access: "paid",
            price: null,
            sourceType: "commercial_course",
            storefrontSlug: "synthetic-educator"
          },
          "commercial"
        )
      ]
    );
    const screen = await settledShared();
    expect(screen.getAllByText("Paid — price unavailable")).toHaveLength(2);
    expect(screen.getByText("Course shared")).toBeTruthy();
    fireEvent.press(screen.getByText("Course commercial"));
    expect(mockPush.mock.calls).toEqual([
      ["/store/synthetic-educator/courses/commercial"]
    ]);
  });
});
