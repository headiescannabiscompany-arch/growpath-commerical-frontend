/** @jest-environment jsdom */
import React from "react";
import { Platform } from "react-native";
import PrimaryButton from "@/components/PrimaryButton";
import { act, cleanup, fireEvent, render } from "@testing-library/react-native";
import http from "node:http";
import https from "node:https";
import Entry, {
  InternalCourseGiftEntryBoundary
} from "@/components/courseGifts/CourseGiftCourseEntry";
import { suppressCourseGiftDiagnostic } from "@/utils/courseGiftDiagnosticPrivacy";
import CourseDetailScreen from "@/screens/CourseDetailScreen";
import CommercialCourseDetailRoute from "@/app/home/commercial/courses/[courseId]";

const COURSE = "a".repeat(24),
  USER = "b".repeat(24),
  OTHER = "c".repeat(24);
const ATTEMPT = "a0000000-0000-4000-8000-000000000001";
const HASH = "d".repeat(64);
let mockAuth: any, mockEntitlements: any, mockFacility: any, mockCourse: any;
const mockApi = jest.fn(),
  mockReadCourse = jest.fn(),
  mockNavigate = jest.fn();
const mockMutation = jest.fn();
const mockCommercialRead = jest.fn();
const mockRouter = { push: jest.fn(), replace: jest.fn(), setParams: jest.fn() };
const mockNavigation = { isReady: () => true, addListener: () => () => undefined };
jest.mock("expo-router", () => ({
  useRouter: () => mockRouter,
  usePathname: () => "/courses",
  useGlobalSearchParams: () => ({}),
  useNavigationContainerRef: () => mockNavigation,
  useUnstableGlobalHref: () => "/courses",
  useLocalSearchParams: () => ({}),
  Link: ({ children }: any) => children
}));
jest.mock("@/auth/AuthContext", () => ({ useAuth: () => mockAuth }));
jest.mock("@/entitlements", () => ({ useEntitlements: () => mockEntitlements }));
jest.mock("@/state/useFacility", () => ({ useFacility: () => mockFacility }));
jest.mock("@/theme/appTheme", () => {
  const actual = jest.requireActual("@/theme/appTheme");
  return {
    ...actual,
    useAppTheme: () => ({ palette: actual.getThemePalette("night", "dark") })
  };
});
jest.mock("@/features/learning/learningAccess", () => ({
  getLearningAccess: () => ({
    canViewCourses: true,
    canSeePaidCourses: true,
    canCreateCourses: true,
    canSellPaidCourses: true,
    canPublishCourses: true,
    maxLessonsPerCourse: 12
  })
}));
jest.mock("@/components/feed/PersonalFeedPlacement", () => () => null);
jest.mock("@/components/sharing/PublicShareActions", () => () => null);
jest.mock("@/components/learning/LessonMediaCard", () => () => null);
jest.mock("@/components/learning/AuthorizedCourseImage", () => () => null);
jest.mock("@/components/learning/LessonMediaSourceEditor", () => () => null);
jest.mock("@/components/videos/VideoLibraryPicker", () => () => null);
jest.mock(
  "@/components/layout/AppPage",
  () =>
    ({ children }: any) =>
      children
);
jest.mock("@/api/commercialWorkflows", () => ({
  fetchCommercialCourse: (...args: any[]) => mockCommercialRead(...args),
  fetchProductLines: async () => [],
  addCommercialCourseLesson: (...args: any[]) => mockMutation(...args),
  archiveCommercialCourse: (...args: any[]) => mockMutation(...args),
  deleteCommercialCourseLesson: (...args: any[]) => mockMutation(...args),
  publishCommercialCourse: (...args: any[]) => mockMutation(...args),
  unpublishCommercialCourse: (...args: any[]) => mockMutation(...args),
  updateCommercialCourse: (...args: any[]) => mockMutation(...args),
  updateCommercialCourseLesson: (...args: any[]) => mockMutation(...args)
}));
jest.mock("@/api/apiRequest", () => ({
  apiRequest: (...args: any[]) => mockApi(...args),
  ApiError: class extends Error {}
}));
jest.mock("@/api/courses", () => ({
  getCourse: (...args: any[]) => mockReadCourse(...args),
  getEnrollmentStatus: async () => ({ enrolled: false }),
  getCourseLearnerNotes: async () => ({ notes: [] }),
  getReviews: async () => [],
  trackCourseView: async () => ({}),
  trackDropoff: async () => ({}),
  archiveCourse: (...args: any[]) => mockMutation(...args),
  enrollInCourse: (...args: any[]) => mockMutation(...args),
  completeLesson: (...args: any[]) => mockMutation(...args),
  publishCourse: (...args: any[]) => mockMutation(...args),
  saveCourseLearnerNote: (...args: any[]) => mockMutation(...args),
  sendWatchTime: (...args: any[]) => mockMutation(...args),
  unpublishCourse: (...args: any[]) => mockMutation(...args),
  updateCourse: (...args: any[]) => mockMutation(...args)
}));
jest.mock("@/api/coursePayments", () => ({
  getCoursePaymentStatus: async () => ({ paymentStatus: "not_started" }),
  startCourseCheckout: (...args: any[]) => mockMutation(...args),
  requestCourseRefund: (...args: any[]) => mockMutation(...args),
  openCourseDispute: (...args: any[]) => mockMutation(...args)
}));
jest.mock("@/api/reports", () => ({
  submitReport: (...args: any[]) => mockMutation(...args),
  exportCourseSales: (...args: any[]) => mockMutation(...args)
}));
jest.mock("@/api/grows", () => ({ listPersonalGrows: async () => [] }));
jest.mock("@/api/tasks", () => ({
  createPersonalTask: (...args: any[]) => mockMutation(...args)
}));
jest.mock("@/api/uploads", () => ({
  getCourseMediaAccessUrl: (...args: any[]) => mockMutation(...args)
}));

let records: Map<string, string>, storage: any, newId: jest.Mock;
const giftCalls = () =>
  mockApi.mock.calls.filter(([url]) => url.startsWith("/api/course-gifts/"));
function Root({ children }: { children: React.ReactNode }) {
  return (
    <InternalCourseGiftEntryBoundary
      storage={storage}
      newRequestId={newId}
      onNavigateToCheckout={mockNavigate}
    >
      {children}
    </InternalCourseGiftEntryBoundary>
  );
}
function page() {
  return (
    <Root>
      <CourseDetailScreen route={{ params: { id: COURSE } }} />
    </Root>
  );
}
const flush = async () => {
  await act(async () => {
    await Promise.resolve();
  });
};
const nodeEnv = process.env.NODE_ENV;
beforeEach(() => {
  jest.clearAllMocks();
  process.env.NODE_ENV = "test";
  jest.replaceProperty(Platform, "OS", "web");
  mockAuth = {
    isAuthed: true,
    isHydrating: false,
    meStatus: "ready",
    token: "synthetic-token",
    user: { id: USER, emailVerified: true, plan: "pro", role: "user" }
  };
  mockEntitlements = {
    ready: true,
    mode: "personal",
    facilityId: null,
    facilityRole: null
  };
  mockFacility = { selectedId: null };
  mockCourse = {
    id: COURSE,
    title: "Synthetic paid course",
    creator: USER,
    _viewerOwnsCourse: true,
    salesClosed: true,
    isPublished: true,
    priceCents: 2500,
    lessons: []
  };
  mockReadCourse.mockImplementation(async () => mockCourse);
  mockCommercialRead.mockImplementation(async () => ({
    ...mockCourse,
    userId: USER,
    status: "published",
    access: "paid",
    price: 25
  }));
  mockApi.mockImplementation(async (url: string) => {
    if (url.endsWith("creator/review"))
      return { success: true, data: review() };
    if (url.endsWith("creator/revoke")) {
      enabled = false;
      return { success: true, data: consent() };
    }
    if (url.startsWith("/api/course-gifts/")) throw Error("Synthetic unavailable");
    return { sessionIds: [] };
  });
  records = new Map();
  storage = {
    getItem: jest.fn((key) => records.get(key) || null),
    setItem: jest.fn((key, value) => records.set(key, value))
  };
  newId = jest.fn(() => ATTEMPT);
  enabled = true;
  stale = false;
  const forbidden = () => {
    throw Error("No network in local entry checks");
  };
  for (const module of [http, https])
    for (const method of ["get", "request"] as const)
      jest.spyOn(module, method).mockImplementation(forbidden);
  if (typeof global.fetch === "function")
    jest.spyOn(global, "fetch").mockImplementation(forbidden);
});
afterEach(() => {
  cleanup();
  expect(suppressCourseGiftDiagnostic("ordinary message")).toBe(false);
  expect(mockMutation).not.toHaveBeenCalled();
  expect(mockNavigate).not.toHaveBeenCalled();
  expect(giftCalls().every(([url]) => /^\/api\/course-gifts\/creator\/(review|revoke)$/.test(url))).toBe(true);
  jest.restoreAllMocks();
  process.env.NODE_ENV = nodeEnv;
});

let enabled: boolean, stale: boolean;
const consent = () => ({
  reference: "fixture-consent",
  revision: enabled ? 1 : 2,
  enabled,
  replayed: false,
  revokedAt: enabled ? null : "2026-12-23T00:00:00.000Z"
});
const review = () => ({
  courseId: COURSE,
  canAccept: stale,
  matchesPolicy: false,
  consent: consent(),
  policy: stale
    ? {
        reference: "fixture-policy",
        fingerprint: HASH,
        version: "v1",
        creatorTermsText: "Synthetic terms"
      }
    : null
});
const label = "Review existing gift consent";
const reviewButton = "Review current gift permission";
const revokeButton = "Revoke gift consent";
const confirm = "I want to revoke gift consent for this course";
const commercial = (preview = "0") => (
  <Root>
    <CommercialCourseDetailRoute route={{ params: { courseId: COURSE, preview } }} />
  </Root>
);
const direct = (closed = true, owner = USER, id = COURSE) => (
  <Root>
    <Entry
      courseId={id}
      requestedCourseId={COURSE}
      mode="creator"
      eligible
      withdrawalOnly={closed}
      withdrawalOwnerId={owner}
    />
  </Root>
);

async function openSaved(screen: ReturnType<typeof render>) {
  fireEvent.press(await screen.findByText(label));
  await flush();
  expect(giftCalls()).toHaveLength(0);
  fireEvent.press(screen.getByText(reviewButton));
  await flush();
  expect(screen.getByText("Gift consent is still saved for this course.")).toBeTruthy();
  expect(screen.queryByText(/Save gift consent|Retry same consent request|I agree to these gift terms/)).toBeNull();
  expect(screen.queryByText("Review gifting this course")).toBeNull();
  expect(giftCalls()).toHaveLength(1);
}

function seedPending(expired = false) {
  records.set(
    `course_gift_sale_v1:${USER}:${COURSE}:creator`,
    JSON.stringify({
      version: 1,
      userId: USER,
      expiresAt: Date.now() + (expired ? -1000 : 600000),
      value: {
        kind: "creator",
        courseId: COURSE,
        requestId: ATTEMPT,
        policyReference: "fixture-policy",
        policyFingerprint: HASH,
        expectedConsentRef: null
      }
    })
  );
}

describe("F24 closed withdrawal", () => {
  test.each(["native", "commercial"])(
    "%s author reviews, explicitly revokes the exact consent and reads back without a purchase",
    async (source) => {
      if (source === "commercial") {
        mockEntitlements.mode = "commercial";
        stale = true;
      }
      const screen = render(source === "commercial" ? commercial() : page());
      await openSaved(screen);
      fireEvent.press(screen.getByText(revokeButton));
      await flush();
      expect(giftCalls()).toHaveLength(1);
      fireEvent.press(screen.getByLabelText(confirm));
      fireEvent.press(screen.getByText(revokeButton));
      await flush();
      expect(screen.getByText(/Consent revoked\./)).toBeTruthy();
      fireEvent.press(screen.getByText(reviewButton));
      await flush();
      expect(screen.getByText("No active gift consent is saved for this course.")).toBeTruthy();
      expect(screen.queryByText(revokeButton)).toBeNull();
      expect(screen.queryByText("Save gift consent")).toBeNull();
      expect(giftCalls().map(([url, options]) => [url, options.method, options.body])).toEqual([
        ["/api/course-gifts/creator/review", "POST", { courseId: COURSE }],
        ["/api/course-gifts/creator/revoke", "POST", {
          courseId: COURSE, reference: "fixture-consent", confirmed: true
        }],
        ["/api/course-gifts/creator/review", "POST", { courseId: COURSE }]
      ]);
    }
  );

  test.each([false, true])("keeps unresolved creator recovery read-only, expired %s", async expired => {
    seedPending(expired);
    const prior = Array.from(records);
    stale = true;
    const screen = render(direct());
    await openSaved(screen);
    expect(screen.getByText(/Contact support to resolve your previous consent/)).toBeTruthy();
    expect(screen.queryByText(revokeButton)).toBeNull();
    expect(newId).not.toHaveBeenCalled();
    expect(Array.from(records)).toEqual(prior);
  });

  test("blocks confirmation if another consent attempt appears after review", async () => {
    const screen = render(direct());
    await openSaved(screen);
    fireEvent.press(screen.getByLabelText(confirm));
    seedPending();
    const prior = Array.from(records);
    fireEvent.press(screen.getByText(revokeButton));
    await flush();
    expect(giftCalls()).toHaveLength(1);
    expect(screen.getByText(/We could not confirm/)).toBeTruthy();
    expect(Array.from(records)).toEqual(prior);
  });

  test("disposes an open consent form and its previous save handler when sales close", async () => {
    stale = true;
    const screen = render(direct(false));
    fireEvent.press(screen.getByText("Review course gift settings"));
    await flush();
    fireEvent.press(screen.getByText(reviewButton));
    await flush();
    fireEvent.press(screen.getByLabelText("I agree to these gift terms for this course"));
    const button = screen.UNSAFE_getAllByType(PrimaryButton)
      .find(item => item.props.title === "Save gift consent")!;
    expect(button.props.disabled).toBe(false);
    const save = button.props.onPress;
    screen.rerender(direct());
    expect(screen.getByText(label)).toBeTruthy();
    expect(screen.queryByText("Save gift consent")).toBeNull();
    await act(async () => { save(); });
    expect(giftCalls()).toHaveLength(1);
    expect(records.size).toBe(0);
  });

  test("removes a reviewed revocation when the verified account changes", async () => {
    const screen = render(direct());
    await openSaved(screen);
    fireEvent.press(screen.getByLabelText(confirm));
    const revoke = screen.UNSAFE_getAllByType(PrimaryButton)
      .find(item => item.props.title === revokeButton)!.props.onPress;
    mockAuth = { ...mockAuth, token: "changed", user: { ...mockAuth.user, id: OTHER } };
    screen.rerender(direct());
    expect(screen.queryByText(revokeButton)).toBeNull();
    expect(screen.queryByText(label)).toBeNull();
    await act(async () => { revoke(); });
    expect(giftCalls()).toHaveLength(1);
  });

  test("withholds the entry for mismatched rows, other owners, unverified accounts and default roots", () => {
    const screen = render(direct(true, USER, OTHER));
    expect(screen.queryByText(label)).toBeNull();
    screen.rerender(direct(true, OTHER));
    expect(screen.queryByText(label)).toBeNull();
    const ordinary = render(<Entry courseId={COURSE} requestedCourseId={COURSE} eligible
      mode="creator" withdrawalOnly withdrawalOwnerId={USER} />);
    expect(ordinary.toJSON()).toBeNull();
    ordinary.unmount();
    mockAuth.user.emailVerified = false;
    screen.rerender(direct());
    expect(screen.queryByText(label)).toBeNull();
    expect(giftCalls()).toHaveLength(0);
    expect(newId).not.toHaveBeenCalled();
  });

  test("withholds both gift paths from a closed buyer page", async () => {
    Object.assign(mockCourse, { creator: OTHER, creatorId: OTHER, _viewerOwnsCourse: false });
    const screen = render(page());
    await screen.findByText("Synthetic paid course");
    expect(screen.queryByText(label)).toBeNull();
    expect(screen.queryByText("Review gifting this course")).toBeNull();
    expect(giftCalls()).toHaveLength(0);
  });

  test("withholds the owner entry in Commercial learner preview", async () => {
    mockEntitlements.mode = "commercial";
    const screen = render(commercial("1"));
    await screen.findByText("Course overview");
    expect(mockCommercialRead).toHaveBeenCalledWith(COURSE);
    expect(screen.queryByText(label)).toBeNull();
    expect(screen.queryByText("Review gifting this course")).toBeNull();
    expect(giftCalls()).toHaveLength(0);
  });
});
