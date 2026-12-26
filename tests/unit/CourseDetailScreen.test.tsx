/** @jest-environment jsdom */

import React from "react";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import { Linking, Platform, StyleSheet } from "react-native";

import CourseDetailScreen, {
  courseDetailImageSource,
  createStyles
} from "@/screens/CourseDetailScreen";
import { getThemePalette } from "@/theme/appTheme";
import FacilityCoursesRoute from "@/app/home/facility/(tabs)/courses";
import CoursesScreen from "@/screens/CoursesScreen";

let mockCatalogParams: Record<string, string> = {};
const mockReadPendingCourse = jest.fn();
jest.mock("@/utils/buyerCheckoutRecovery", () => ({
  readPendingBuyerCheckout: (...args: any[]) => mockReadPendingCourse(...args)
}));
const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockArchiveCourse = jest.fn();
const mockSaveNote = jest.fn();
const mockCompleteLesson = jest.fn();
const mockApiRequest = jest.fn();
const mockGetCourse = jest.fn();
const mockGetEnrollmentStatus = jest.fn();
const mockGetCourseLearnerNotes = jest.fn();
const mockEnrollInCourse = jest.fn();
const mockGetReviews = jest.fn();
const mockTrackLessonView = jest.fn();
const mockSendWatchTime = jest.fn();
const mockTrackDropoff = jest.fn();
const mockGetCoursePaymentStatus = jest.fn();
const mockOpenCourseDispute = jest.fn();
const mockRequestCourseRefund = jest.fn();
const mockStartCourseCheckout = jest.fn();
const mockPublishCourse = jest.fn();
const mockSubmitReport = jest.fn();
const mockUnpublishCourse = jest.fn();
const mockUpdateCourse = jest.fn();
const mockRetryMe = jest.fn();
const mockLearningAccess = {
  canViewCourses: true,
  canSeePaidCourses: true,
  canCreateCourses: false,
  canSellPaidCourses: false,
  canPublishCourses: false,
  canViewCourseAnalytics: false,
  maxLessonsPerCourse: 12
};
const mockEntitlements = {
  mode: "personal",
  ready: true,
  bootstrapError: null as string | null,
  facilityId: "facility-1",
  facilityRole: "MANAGER"
};
let mockViewerId = "learner-1";
const mockAuthState = {
  isAuthed: true,
  isHydrating: false,
  token: "learner-1-token" as string | null,
  meStatus: "ready",
  retryMe: mockRetryMe
};
const mockFacility = { selectedId: "facility-1", selected: null };
const mockFacilityList = jest.fn();
const mockFacilityGet = jest.fn();
const mockFacilityLearnerState = jest.fn();
const mockFacilityUnpublish = jest.fn();

const mockNavGift = {isReady:()=>true,addListener:()=>()=>{}};
 const mockGiftRouter={ push: mockPush, replace: mockReplace,setParams:jest.fn() };
 jest.mock("expo-router", () => ({
  usePathname: () => "/courses",
  useGlobalSearchParams: () => ({}),
  useNavigationContainerRef: () => mockNavGift,
  useUnstableGlobalHref: () => "/courses",
  useLocalSearchParams: () => mockCatalogParams,
  useRouter: () => mockGiftRouter
}));
jest.mock("@/auth/AuthContext", () => ({
  useAuth: () => ({
    ...mockAuthState,
    user: mockViewerId ? { id: mockViewerId, emailVerified: true } : null
  })
}));
jest.mock("@/entitlements", () => ({
  CAPABILITY_KEYS: { COMMERCIAL_HOME: "COMMERCIAL_HOME" },
  useEntitlements: () => mockEntitlements
}));
jest.mock("@/state/useFacility", () => ({ useFacility: () => mockFacility }));
jest.mock("@/components/ScreenBoundary", () => ({
  ScreenBoundary: ({ children }: any) => children
}));
jest.mock("@/screens/commercial/CreateCourseScreen", () => () => null);
jest.mock("@/screens/AddLessonScreen", () => () => null);
jest.mock("@/screens/EditLessonScreen", () => () => null);
jest.mock("@/api/facilityCourses", () => ({
  ...jest.requireActual("@/api/facilityCourses"),
  listFacilityCourses: (...args: any[]) => mockFacilityList(...args),
  getFacilityCourse: (...args: any[]) => mockFacilityGet(...args),
  getFacilityCourseLearnerState: (...args: any[]) => mockFacilityLearnerState(...args),
  unpublishFacilityCourse: (...args: any[]) => mockFacilityUnpublish(...args)
}));
jest.mock("@/features/learning/learningAccess", () => ({
  getLearningAccess: () => mockLearningAccess,
  countPaidCourses: (courses: any[]) =>
    courses.filter((course) => Number(course?.priceCents || course?.price || 0) > 0)
      .length
}));
jest.mock("@/theme/appTheme", () => {
  const actual = jest.requireActual("@/theme/appTheme");
  return {
    ...actual,
    useAppTheme: () => ({ palette: actual.getThemePalette("night", "dark") })
  };
});
jest.mock("@/components/feed/PersonalFeedPlacement", () => () => null);
jest.mock("@/api/grows", () => ({ listPersonalGrows: jest.fn().mockResolvedValue([]) }));
jest.mock("@/api/tasks", () => ({ createPersonalTask: jest.fn() }));
jest.mock("@/api/apiRequest", () => ({
  API_URL: "https://growpath-api-staging.onrender.com",
  apiRequest: (...args: any[]) => mockApiRequest(...args)
}));
jest.mock("@/api/coursePayments", () => ({
  getCoursePaymentStatus: (...args: any[]) => mockGetCoursePaymentStatus(...args),
  openCourseDispute: (...args: any[]) => mockOpenCourseDispute(...args),
  requestCourseRefund: (...args: any[]) => mockRequestCourseRefund(...args),
  startCourseCheckout: (...args: any[]) => mockStartCourseCheckout(...args)
}));
jest.mock("@/api/reports", () => ({
  submitReport: (...args: any[]) => mockSubmitReport(...args),
  exportCourseSales: jest.fn()
}));
jest.mock("@/api/courses", () => ({
  archiveCourse: (...args: any[]) => mockArchiveCourse(...args),
  completeLesson: (...args: any[]) => mockCompleteLesson(...args),
  enrollInCourse: (...args: any[]) => mockEnrollInCourse(...args),
  getCourse: (...args: any[]) => mockGetCourse(...args),
  getCourseLearnerNotes: (...args: any[]) => mockGetCourseLearnerNotes(...args),
  getEnrollmentStatus: (...args: any[]) => mockGetEnrollmentStatus(...args),
  getReviews: (...args: any[]) => mockGetReviews(...args),
  publishCourse: (...args: any[]) => mockPublishCourse(...args),
  saveCourseLearnerNote: (...args: any[]) => mockSaveNote(...args),
  sendWatchTime: (...args: any[]) => mockSendWatchTime(...args),
  trackDropoff: (...args: any[]) => mockTrackDropoff(...args),
  trackCourseProductClick: () => Promise.resolve(),
  trackCourseView: () => Promise.resolve(),
  trackLessonView: (...args: any[]) => mockTrackLessonView(...args),
  unpublishCourse: (...args: any[]) => mockUnpublishCourse(...args),
  updateCourse: (...args: any[]) => mockUpdateCourse(...args)
}));

const freeCourse: any = {
  id: "course-1",
  title: "Living Soil Course",
  coverImageUrl: "https://example.com/living-soil-cover.jpg",
  price: 0,
  lessons: [{ id: "lesson-1", title: "Build the mix", content: "Mix it." }],
  documents: [{ title: "Worksheet", storageUrl: "https://example.com/work.pdf" }],
  mediaAssets: [],
  forumThreadId: "thread-1",
  linkedProductIds: ["product-1"],
  liveSessions: [
    {
      id: "live-1",
      title: "Living Soil Q&A",
      scheduledStart: "2026-07-30T19:00:00-04:00",
      timezone: "America/New_York",
      twitchChannel: "growpath",
      reminderPlan: { label: "1 hour before", channels: ["in_app"] },
      notificationPlan: [
        "new_live_scheduled",
        "24h_before",
        "1h_before",
        "15m_before",
        "live_now",
        "replay_available"
      ]
    }
  ]
};

describe("CourseDetailScreen learner player", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    Object.assign(mockLearningAccess, {
      canViewCourses: true,
      canSeePaidCourses: true,
      canCreateCourses: false,
      canSellPaidCourses: false,
      canPublishCourses: false,
      canViewCourseAnalytics: false,
      maxLessonsPerCourse: 12
    });
    mockEntitlements.mode = "personal";
    mockEntitlements.ready = true;
    mockEntitlements.bootstrapError = null;
    mockRetryMe.mockResolvedValue(undefined);
    mockEntitlements.facilityId = "facility-1";
    mockEntitlements.facilityRole = "MANAGER";
    mockFacility.selectedId = "facility-1";
    mockViewerId = "learner-1";
    Object.assign(mockAuthState, {
      isAuthed: true,
      isHydrating: false,
      meStatus: "ready",
      token: "learner-1-token"
    });
    mockApiRequest.mockResolvedValue({ sessionIds: [] });
    mockSaveNote.mockResolvedValue({ note: "Updated note" });
    mockPublishCourse.mockResolvedValue({ published: true });
    mockSubmitReport.mockResolvedValue({ accepted: true });
    mockUnpublishCourse.mockResolvedValue({ published: false });
    mockUpdateCourse.mockResolvedValue({});
    mockArchiveCourse.mockResolvedValue({ archived: true });
    mockGetCourse.mockResolvedValue(freeCourse);
    mockGetCourseLearnerNotes.mockResolvedValue({
      notes: [{ lessonId: "lesson-1", note: "Existing note" }]
    });
    mockEnrollInCourse.mockResolvedValue({ enrolled: true });
    mockGetReviews.mockResolvedValue([]);
    mockTrackLessonView.mockResolvedValue({});
    mockSendWatchTime.mockResolvedValue({});
    mockTrackDropoff.mockResolvedValue({});
    mockGetEnrollmentStatus.mockResolvedValue({
      enrolled: true,
      progress: { completedLessonIds: ["lesson-1"], completedLessons: 1, totalLessons: 1 }
    });
    mockGetCoursePaymentStatus.mockResolvedValue({
      paymentStatus: "not_started",
      refundStatus: "none",
      disputeStatus: "none"
    });
    mockOpenCourseDispute.mockResolvedValue({ accepted: true });
    mockRequestCourseRefund.mockResolvedValue({ accepted: true });
  });

  const publicCourseId = "6aa2f5c5d339157652995f10";
  const secondPublicCourseId = "6aa2f5c5d339157652995f11";

  function signOut() {
    mockViewerId = "";
    Object.assign(mockAuthState, { isAuthed: false, isHydrating: false, token: null });
  }

  function publishedCourse(overrides: Record<string, unknown> = {}) {
    return {
      ...freeCourse,
      id: publicCourseId,
      isPublished: true,
      summary: "Public course description",
      ...overrides
    };
  }

  function deferred<T = any>() {
    let resolve!: (value: T) => void;
    const promise = new Promise<T>((done) => {
      resolve = done;
    });
    return { promise, resolve };
  }

  function expectNoPrivateReads() {
    expect(mockGetEnrollmentStatus).not.toHaveBeenCalled();
    expect(mockGetCoursePaymentStatus).not.toHaveBeenCalled();
    expect(mockGetCourseLearnerNotes).not.toHaveBeenCalled();
    expect(mockApiRequest.mock.calls.some(([path]) => /live-rsvps/.test(path))).toBe(
      false
    );
  }

  function expectNoLearnerMutations() {
    expect(mockEnrollInCourse).not.toHaveBeenCalled();
    expect(mockStartCourseCheckout).not.toHaveBeenCalled();
    expect(mockSaveNote).not.toHaveBeenCalled();
    expect(mockCompleteLesson).not.toHaveBeenCalled();
    expect(mockSubmitReport).not.toHaveBeenCalled();
    expect(mockOpenCourseDispute).not.toHaveBeenCalled();
    expect(mockRequestCourseRefund).not.toHaveBeenCalled();
  }

  it.each(["auth", "entitlements", "both"])(
    "waits for %s readiness without a false detail denial or learner request",
    async (pending) => {
      mockAuthState.isHydrating = pending !== "entitlements";
      mockEntitlements.ready = pending === "auth";
      mockLearningAccess.canViewCourses = false;
      const route = { params: { id: "course-1" } };
      const screen = render(<CourseDetailScreen route={route} />);
      expect(screen.getByText("Loading course...")).toBeTruthy();
      expect(screen.queryByText("Course unavailable")).toBeNull();
      expect(mockGetCourse).not.toHaveBeenCalled();
      expect(mockGetEnrollmentStatus).not.toHaveBeenCalled();
      expect(mockGetCoursePaymentStatus).not.toHaveBeenCalled();
      expect(mockGetCourseLearnerNotes).not.toHaveBeenCalled();
      mockAuthState.isHydrating = false;
      mockEntitlements.ready = true;
      mockLearningAccess.canViewCourses = true;
      await act(async () => screen.rerender(<CourseDetailScreen route={route} />));
      expect(await screen.findByText("Living Soil Course")).toBeTruthy();
      expect(mockGetCourse).toHaveBeenCalledTimes(1);
    }
  );

  it("retains a true settled denial and starts no detail requests", () => {
    mockLearningAccess.canViewCourses = false;
    const screen = render(<CourseDetailScreen route={{ params: { id: "course-1" } }} />);
    expect(
      screen.getByText("Course access is not available for this account.")
    ).toBeTruthy();
    expect(screen.queryByText("Loading course...")).toBeNull();
    expect(mockGetCourse).not.toHaveBeenCalled();
    expect(mockGetEnrollmentStatus).not.toHaveBeenCalled();
  });

  it("shows an initial access-check failure and retries only on explicit request", async () => {
    mockEntitlements.ready = false;
    mockEntitlements.bootstrapError = "Unavailable account service";
    const route = { params: { id: "course-1" } };
    const screen = render(<CourseDetailScreen route={route} />);
    expect(screen.getByText(/Unable to verify course access/)).toBeTruthy();
    expect(screen.queryByText("Loading course...")).toBeNull();
    expect(mockGetCourse).not.toHaveBeenCalled();
    expect(mockRetryMe).not.toHaveBeenCalled();
    await act(async () =>
      fireEvent.press(screen.getByRole("button", { name: "Retry course access" }))
    );
    expect(mockRetryMe).toHaveBeenCalledTimes(1);
    expect(mockGetCourse).not.toHaveBeenCalled();
    mockEntitlements.ready = true;
    mockEntitlements.bootstrapError = null;
    await act(async () => screen.rerender(<CourseDetailScreen route={route} />));
    expect(await screen.findByText("Living Soil Course")).toBeTruthy();
  });

  it.each(["loading", "error"])(
    "does not erase ready detail during background account %s",
    async (meStatus) => {
      const route = { params: { id: "course-1" } };
      const screen = render(<CourseDetailScreen route={route} />);
      await screen.findByText("Living Soil Course");
      const calls = mockGetCourse.mock.calls.length;
      mockAuthState.meStatus = meStatus;
      await act(async () => screen.rerender(<CourseDetailScreen route={route} />));
      expect(screen.getByText("Living Soil Course")).toBeTruthy();
      expect(screen.queryByText("Loading course...")).toBeNull();
      expect(mockGetCourse).toHaveBeenCalledTimes(calls);
    }
  );

  it("discards a late detail when entitlement readiness is lost", async () => {
    let resolveCourse!: (value: unknown) => void;
    mockGetCourse.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveCourse = resolve;
        })
    );
    const route = { params: { id: "course-1" } };
    const screen = render(<CourseDetailScreen route={route} />);
    await waitFor(() => expect(mockGetCourse).toHaveBeenCalledTimes(1));
    mockEntitlements.ready = false;
    await act(async () => screen.rerender(<CourseDetailScreen route={route} />));
    await act(async () =>
      resolveCourse({ ...freeCourse, title: "Earlier private course" })
    );
    expect(screen.getByText("Loading course...")).toBeTruthy();
    expect(screen.queryByText("Earlier private course")).toBeNull();
    expect(mockGetCourse).toHaveBeenCalledTimes(1);
    mockEntitlements.ready = true;
    await act(async () => screen.rerender(<CourseDetailScreen route={route} />));
    expect(await screen.findByText("Living Soil Course")).toBeTruthy();
    expect(screen.queryByText("Earlier private course")).toBeNull();
  });

  it("keeps anonymous paid discovery public and returns sign-in to the saved course identity", async () => {
    signOut();
    const course = publishedCourse({
      priceCents: 2500,
      _viewerHasAccess: true,
      _viewerOwnsCourse: true,
      enrolled: true,
      creatorId: "former-viewer"
    });
    mockGetCourse.mockResolvedValue(course);
    mockGetReviews.mockResolvedValue([
      { id: "review-1", rating: 5, text: "Public review" }
    ]);
    const screen = render(
      <CourseDetailScreen route={{ params: { id: "requested-course-alias" } }} />
    );

    await screen.findByText("Public course description");
    expect(screen.getByText("$25.00 | published")).toBeTruthy();
    expect(screen.getByText("Public review")).toBeTruthy();
    expect(screen.getByText("Build the mix")).toBeTruthy();
    expect(screen.queryByText("Start Checkout")).toBeNull();
    expect(screen.queryByText("Enroll")).toBeNull();
    expect(screen.queryByText("Purchase Status")).toBeNull();
    expect(screen.queryByText("Your progress")).toBeNull();
    expect(screen.queryByText("Creator pricing")).toBeNull();
    expect(screen.queryByText("Ask AI About This Course")).toBeNull();
    expect(screen.queryByText("Report Course")).toBeNull();
    expect(screen.queryByText("Worksheet")).toBeNull();
    expect(screen.queryByText("Living Soil Q&A")).toBeNull();
    const locked = screen.getByLabelText(
      "Lesson Build the mix locked until payment is confirmed"
    );
    expect(locked).toBeDisabled();
    fireEvent.press(locked);
    expect(screen.queryByText("Mix it.")).toBeNull();
    expectNoPrivateReads();

    fireEvent.press(screen.getByLabelText("Sign in to continue with this course"));
    expect(mockPush).toHaveBeenCalledWith(
      `/login?next=${encodeURIComponent(`/courses?courseId=${publicCourseId}`)}`
    );
    expectNoLearnerMutations();
  });

  it("retains an intentionally public free preview without learner controls or private reads", async () => {
    signOut();
    mockGetCourse.mockResolvedValue(publishedCourse());
    const screen = render(
      <CourseDetailScreen route={{ params: { id: publicCourseId } }} />
    );
    await screen.findByText("Living Soil Course");
    expect(screen.getByText("Worksheet")).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Open lesson Build the mix"));
    expect(await screen.findByText("Mix it.")).toBeTruthy();
    expect(screen.queryByLabelText("Private lesson notes")).toBeNull();
    expect(screen.queryByText("Mark Complete")).toBeNull();
    expect(screen.queryByText("Ask AI About This Lesson")).toBeNull();
    expect(screen.queryByText("Save Note")).toBeNull();
    expect(screen.queryByText("Report Course")).toBeNull();
    expect(screen.queryByLabelText("RSVP to Living Soil Q&A")).toBeNull();
    expect(
      screen.queryByLabelText("Add Living Soil Q&A reminder to My Tasks")
    ).toBeNull();
    expect(screen.queryByText("Open Discussion")).toBeNull();
    expectNoPrivateReads();
    expectNoLearnerMutations();
  });

  it.each([
    undefined,
    "friendly-course",
    [publicCourseId],
    `${publicCourseId}&admin=true`
  ])("falls back to plain login for an invalid saved identity: %p", async (id) => {
    signOut();
    mockGetCourse.mockResolvedValue(publishedCourse({ id }));
    const screen = render(
      <CourseDetailScreen route={{ params: { id: publicCourseId } }} />
    );
    fireEvent.press(await screen.findByLabelText("Sign in to continue with this course"));
    expect(mockPush).toHaveBeenCalledWith("/login");
    expectNoPrivateReads();
    expectNoLearnerMutations();
  });

  it("waits for hydration and does not enroll or buy when authentication settles", async () => {
    mockAuthState.isHydrating = true;
    mockGetCourse.mockResolvedValue(publishedCourse({ priceCents: 2500 }));
    mockGetEnrollmentStatus.mockResolvedValue({ enrolled: false });
    const screen = render(
      <CourseDetailScreen route={{ params: { id: publicCourseId } }} />
    );
    expect(screen.getByText("Loading course...")).toBeTruthy();
    expect(screen.queryByLabelText("Sign in to continue with this course")).toBeNull();
    expect(mockGetCourse).not.toHaveBeenCalled();
    expectNoPrivateReads();

    mockAuthState.isHydrating = false;
    await act(async () => {
      screen.rerender(<CourseDetailScreen route={{ params: { id: publicCourseId } }} />);
    });
    expect(await screen.findByText("Start Checkout")).toBeTruthy();
    expect(mockGetEnrollmentStatus).toHaveBeenCalledWith(publicCourseId);
    expectNoLearnerMutations();
  });

  it.each([0, 2500])(
    "does not replay enrollment or checkout after sign-in for a %p-cent course",
    async (priceCents) => {
      signOut();
      mockGetCourse.mockResolvedValue(publishedCourse({ priceCents }));
      mockGetEnrollmentStatus.mockResolvedValue({ enrolled: false });
      const screen = render(
        <CourseDetailScreen route={{ params: { id: publicCourseId } }} />
      );
      fireEvent.press(
        await screen.findByLabelText("Sign in to continue with this course")
      );
      mockViewerId = "new-learner";
      Object.assign(mockAuthState, { isAuthed: true, token: "new-learner-token" });
      await act(async () => {
        screen.rerender(
          <CourseDetailScreen route={{ params: { id: publicCourseId } }} />
        );
      });
      expect(
        await screen.findByText(priceCents ? "Start Checkout" : "Enroll")
      ).toBeTruthy();
      expectNoLearnerMutations();
      expect(mockPush).toHaveBeenCalledTimes(1);
    }
  );

  it.each(["sign-out", "viewer", "token", "course"])(
    "discards an old authenticated load after a %s boundary change",
    async (boundary) => {
      const oldLoad = deferred();
      mockGetCourse.mockReturnValueOnce(oldLoad.promise);
      mockGetEnrollmentStatus
        .mockResolvedValueOnce({
          enrolled: true,
          progress: { completedLessonIds: ["lesson-1"] }
        })
        .mockResolvedValue({ enrolled: false });
      mockGetCourseLearnerNotes
        .mockResolvedValueOnce({
          notes: [{ lessonId: "lesson-1", note: "Old private note" }]
        })
        .mockResolvedValue({ notes: [] });
      const screen = render(
        <CourseDetailScreen route={{ params: { id: publicCourseId } }} />
      );
      await waitFor(() => expect(mockGetCourse).toHaveBeenCalledTimes(1));
      const nextId = boundary === "course" ? secondPublicCourseId : publicCourseId;
      if (boundary === "sign-out") signOut();
      if (boundary === "viewer") mockViewerId = "learner-2";
      if (boundary === "token") mockAuthState.token = "renewed-token";
      mockGetCourse.mockResolvedValue(
        publishedCourse({
          id: nextId,
          title: "Current public course",
          priceCents: 2500,
          lessons: [{ id: "current-lesson", title: "Current lesson" }]
        })
      );
      await act(async () => {
        screen.rerender(<CourseDetailScreen route={{ params: { id: nextId } }} />);
      });
      expect(await screen.findByText("Current public course")).toBeTruthy();
      await act(async () => {
        oldLoad.resolve(
          publishedCourse({
            title: "Old private course",
            _viewerHasAccess: true,
            _viewerOwnsCourse: true,
            priceCents: 2500
          })
        );
      });
      expect(screen.queryByText("Old private course")).toBeNull();
      expect(screen.queryByText("Creator pricing")).toBeNull();
      expect(screen.queryByDisplayValue("Old private note")).toBeNull();
      expect(screen.queryByText("1 of 1 lessons complete")).toBeNull();
      expect(
        screen.getByLabelText("Lesson Current lesson locked until payment is confirmed")
      ).toBeDisabled();
      expectNoLearnerMutations();
    }
  );

  it("clears an open private lesson on sign-out and ignores stale handlers and payment refresh", async () => {
    mockGetCourse.mockResolvedValue(publishedCourse({ priceCents: 2500 }));
    const screen = render(
      <CourseDetailScreen route={{ params: { id: publicCourseId } }} />
    );
    await screen.findByText("Living Soil Course");
    fireEvent.press(screen.getByLabelText("Open lesson Build the mix"));
    await screen.findByDisplayValue("Existing note");
    let noteButton: any = screen.getByText("Save Note");
    while (noteButton && typeof noteButton.props.onPress !== "function") {
      noteButton = noteButton.parent;
    }
    const noteHandler = noteButton?.props.onPress;
    expect(noteHandler).toEqual(expect.any(Function));
    const oldPayment = deferred();
    const oldStatus = deferred();
    mockGetCoursePaymentStatus.mockReturnValueOnce(oldPayment.promise);
    mockGetEnrollmentStatus.mockReturnValueOnce(oldStatus.promise);
    fireEvent.press(screen.getByText("Refresh Status"));
    signOut();
    await act(async () => {
      screen.rerender(<CourseDetailScreen route={{ params: { id: publicCourseId } }} />);
    });
    await screen.findByLabelText("Sign in to continue with this course");
    await act(async () => {
      await noteHandler();
      oldPayment.resolve({ paymentStatus: "paid" });
      oldStatus.resolve({
        enrolled: true,
        progress: { completedLessonIds: ["lesson-1"] }
      });
    });
    expect(screen.queryByDisplayValue("Existing note")).toBeNull();
    expect(screen.queryByText("Mix it.")).toBeNull();
    expect(screen.queryByText("Purchase Status")).toBeNull();
    expect(screen.queryByText("Your progress")).toBeNull();
    expect(
      screen.getByLabelText("Lesson Build the mix locked until payment is confirmed")
    ).toBeDisabled();
    expectNoLearnerMutations();
  });

  it("never trusts privileged embedded catalog hints when the fresh detail cannot load", async () => {
    mockGetCourse.mockRejectedValue(new Error("Fresh course denied"));
    const screen = render(
      <CourseDetailScreen
        route={{
          params: {
            id: publicCourseId,
            course: publishedCourse({ _viewerOwnsCourse: true, _viewerHasAccess: true })
          }
        }}
      />
    );
    expect(await screen.findByText("Course unavailable")).toBeTruthy();
    expect(screen.queryByText("Living Soil Course")).toBeNull();
    expect(screen.queryByText("Creator pricing")).toBeNull();
    expect(screen.queryByText("Mix it.")).toBeNull();
  });

  it("rejects an ID-less privileged initial course instead of displaying unverified content", async () => {
    const screen = render(
      <CourseDetailScreen
        route={{
          params: {
            course: {
              title: "Unverified private draft",
              isPublished: false,
              priceCents: 2500,
              _viewerOwnsCourse: true,
              _viewerHasAccess: true,
              lessons: [
                {
                  id: "private-lesson",
                  title: "Private lesson",
                  content: "Protected text"
                }
              ]
            }
          }
        }}
      />
    );
    expect(await screen.findByText("Course unavailable")).toBeTruthy();
    expect(screen.queryByText("Unverified private draft")).toBeNull();
    expect(screen.queryByText("Private lesson")).toBeNull();
    expect(screen.queryByText("Protected text")).toBeNull();
    expect(screen.queryByText("Creator pricing")).toBeNull();
    expect(screen.queryByLabelText("Sign in to continue with this course")).toBeNull();
    expect(mockGetCourse).not.toHaveBeenCalled();
    expect(mockGetReviews).not.toHaveBeenCalled();
    expect(mockApiRequest).not.toHaveBeenCalled();
    expect(mockPush).not.toHaveBeenCalled();
    expectNoPrivateReads();
    expectNoLearnerMutations();
  });

  it.each([0, 2500])(
    "enforces the real catalog-to-embedded-detail anonymous boundary for a %p-cent course",
    async (priceCents) => {
      signOut();
      const course = publishedCourse({ priceCents });
      mockApiRequest.mockImplementation((path: string) =>
        Promise.resolve(path === "/api/courses" ? [course] : [])
      );
      mockGetCourse.mockResolvedValue(course);
      const screen = render(<CoursesScreen />);
      expect(await screen.findByText("Published course catalog")).toBeTruthy();
      fireEvent.press(await screen.findByText("Open details"));
      expect(
        await screen.findByLabelText("Sign in to continue with this course")
      ).toBeTruthy();
      expect(screen.getByText("Back to courses")).toBeTruthy();
      expect(screen.queryByText("Start Checkout")).toBeNull();
      expect(screen.queryByText("Enroll")).toBeNull();
      expect(screen.queryByText("Purchase Status")).toBeNull();
      expect(screen.queryByText("Report Course")).toBeNull();
      expect(screen.queryByText("Your progress")).toBeNull();
      expect(mockGetCourse).toHaveBeenCalledWith(publicCourseId);
      expect(mockApiRequest.mock.calls.some(([path]) => /\/mine/.test(path))).toBe(false);
      expectNoPrivateReads();
      expectNoLearnerMutations();
      fireEvent.press(screen.getByLabelText("Sign in to continue with this course"));
      expect(mockPush).toHaveBeenCalledWith(
        `/login?next=${encodeURIComponent(`/courses?courseId=${publicCourseId}`)}`
      );
    }
  );

  it("renders a loaded course with Night palette surfaces and keeps Day styles palette-driven", async () => {
    const nightPalette = getThemePalette("night", "dark");
    const dayPalette = getThemePalette("day", "light");
    const screen = render(<CourseDetailScreen route={{ params: { id: "course-1" } }} />);

    const title = await screen.findByText("Living Soil Course");
    expect(
      screen.getByLabelText("Living Soil Course full course image").props.source
    ).toEqual({
      uri: "https://example.com/living-soil-cover.jpg"
    });
    const reportTitle = screen.getByText("Report Course");
    const reportInput = screen.getByLabelText("Course report reason");

    expect(StyleSheet.flatten(title.props.style).color).toBe(nightPalette.text);
    expect(
      StyleSheet.flatten(reportTitle.parent?.parent?.props.style).backgroundColor
    ).toBe(nightPalette.surface);
    expect(StyleSheet.flatten(reportInput.props.style)).toEqual(
      expect.objectContaining({
        backgroundColor: nightPalette.surface,
        borderColor: nightPalette.border,
        color: nightPalette.text
      })
    );
    expect(reportInput.props.placeholderTextColor).toBe(nightPalette.textMuted);

    const dayStyles = createStyles(dayPalette);
    expect(dayStyles.container.backgroundColor).toBe(dayPalette.page);
    expect(dayStyles.card.backgroundColor).toBe(dayPalette.surface);
    expect(dayStyles.title.color).toBe(dayPalette.text);
    expect(dayStyles.input).toEqual(
      expect.objectContaining({
        backgroundColor: dayPalette.surface,
        borderColor: dayPalette.border,
        color: dayPalette.text
      })
    );
  });

  it("prefers a detail banner and leaves an image-free course intentionally text-only", () => {
    expect(
      courseDetailImageSource({
        bannerUrl: "https://example.com/detail-banner.jpg",
        coverImageUrl: "https://example.com/catalog-cover.jpg"
      })
    ).toEqual({ uri: "https://example.com/detail-banner.jpg" });
    expect(courseDetailImageSource({})).toBeNull();
  });

  it("shows progress, resources, discussion, products, AI, and persistent notes", async () => {
    const screen = render(<CourseDetailScreen route={{ params: { id: "course-1" } }} />);

    await waitFor(() => expect(screen.getByText("Living Soil Course")).toBeTruthy(), {
      timeout: 15000
    });
    expect(screen.getByText("1 of 1 lessons complete")).toBeTruthy();
    expect(screen.getByText("Worksheet")).toBeTruthy();
    expect(screen.getByText("Open Discussion")).toBeTruthy();
    expect(screen.getByText("View Product product-1")).toBeTruthy();
    expect(screen.getByText("Ask AI About This Course")).toBeTruthy();
    expect(screen.getByText("Living Soil Q&A")).toBeTruthy();
    expect(screen.getByText(/6 notification checkpoints/)).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Open GrowPath Schedule for course lives"));
    expect(mockPush).toHaveBeenCalledWith("/home/schedule");
    fireEvent.press(screen.getByLabelText("Open Notification Center for course lives"));
    expect(mockPush).toHaveBeenCalledWith("/home/notifications");

    fireEvent.press(screen.getByText("Open Lesson"));
    await waitFor(() => expect(screen.getByDisplayValue("Existing note")).toBeTruthy());
    fireEvent.changeText(screen.getByLabelText("Private lesson notes"), "Updated note");
    fireEvent.press(screen.getByText("Save Note"));

    await waitFor(() =>
      expect(mockSaveNote).toHaveBeenCalledWith("course-1", "lesson-1", "Updated note")
    );
    fireEvent.press(screen.getByText("Ask AI About This Lesson"));
    expect(mockPush).toHaveBeenCalledWith(expect.stringContaining("courseId=course-1"));
  });

  it("lists lesson documents and opens every unique canonical document", async () => {
    const firstDocument = "https://example.com/lesson-one.pdf";
    const secondDocument = "https://example.com/lesson-two.pdf";
    mockGetCourse.mockResolvedValue({
      ...freeCourse,
      lessons: [
        {
          id: "lesson-1",
          title: "Build the mix",
          content: "Mix it.",
          pdfUrl: firstDocument,
          documentUrls: [firstDocument, ` ${firstDocument} `, secondDocument]
        }
      ]
    });
    const openUrl = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    const screen = render(<CourseDetailScreen route={{ params: { id: "course-1" } }} />);

    await screen.findByText("Living Soil Course");
    expect(screen.getByText("Text  Documents")).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Open lesson Build the mix"));

    fireEvent.press(await screen.findByLabelText("Open lesson document 1 of 2"));
    fireEvent.press(screen.getByLabelText("Open lesson document 2 of 2"));

    await waitFor(() => expect(openUrl).toHaveBeenCalledTimes(2));
    expect(openUrl).toHaveBeenNthCalledWith(1, firstDocument);
    expect(openUrl).toHaveBeenNthCalledWith(2, secondDocument);
    expect(screen.queryByText("Open PDF lesson")).toBeNull();
  });

  it("exchanges a protected Facility lesson document before opening a new tab", async () => {
    const protectedDocument = "/api/course-media/64f000000000000000000991/file";
    const signedDocument =
      "/api/course-media/64f000000000000000000991/file?access=signed";
    mockGetCourse.mockResolvedValue({
      ...freeCourse,
      lessons: [
        {
          id: "lesson-1",
          title: "Protected lesson",
          content: "Use the protected worksheet.",
          pdfUrl: protectedDocument
        }
      ]
    });
    mockApiRequest.mockImplementation((path: string) =>
      path === "/api/course-media/64f000000000000000000991/access"
        ? Promise.resolve({ url: signedDocument })
        : Promise.resolve({ sessionIds: [] })
    );
    const openUrl = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    const screen = render(<CourseDetailScreen route={{ params: { id: "course-1" } }} />);

    await screen.findByText("Living Soil Course");
    fireEvent.press(screen.getByLabelText("Open lesson Protected lesson"));
    fireEvent.press(await screen.findByText("Open PDF lesson"));

    await waitFor(() =>
      expect(openUrl).toHaveBeenCalledWith(`https://api.growpath.test${signedDocument}`)
    );
    expect(mockApiRequest).toHaveBeenCalledWith(
      "/api/course-media/64f000000000000000000991/access",
      { invalidateOn401: false }
    );
  });

  it.each(["sign-out", "viewer", "token", "course", "workspace", "role", "unmount"])(
    "does not open a delayed course document after %s",
    async (boundary) => {
      const pendingAccess = deferred();
      const resourcePath = "/api/course-media/64f000000000000000000991/file";
      mockGetCourse.mockResolvedValue({
        ...freeCourse,
        documents: [{ title: "Protected worksheet", storageUrl: resourcePath }]
      });
      mockApiRequest.mockImplementation((path: string) =>
        path.endsWith("/access")
          ? pendingAccess.promise
          : Promise.resolve({ sessionIds: [] })
      );
      const openUrl = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
      const screen = render(
        <CourseDetailScreen route={{ params: { id: "course-1" } }} />
      );
      fireEvent.press(await screen.findByText("Open Resource", {}, { timeout: 15000 }));
      await waitFor(() =>
        expect(mockApiRequest).toHaveBeenCalledWith(
          resourcePath.replace("/file", "/access"),
          { invalidateOn401: false }
        )
      );
      if (boundary === "sign-out") signOut();
      if (boundary === "viewer") mockViewerId = "learner-2";
      if (boundary === "token") mockAuthState.token = "replacement-token";
      if (boundary === "workspace") mockEntitlements.mode = "facility";
      if (boundary === "role") mockEntitlements.facilityRole = "VIEWER";
      await act(async () => {
        if (boundary === "unmount") screen.unmount();
        else
          screen.rerender(
            <CourseDetailScreen
              route={{ params: { id: boundary === "course" ? "course-2" : "course-1" } }}
            />
          );
      });
      await act(async () => {
        pendingAccess.resolve({ url: `${resourcePath}?access=synthetic-expiring-link` });
      });
      expect(openUrl).not.toHaveBeenCalled();
      expectNoLearnerMutations();
    }
  );

  it("allows an explicit retry after a denied document without opening the raw protected URL", async () => {
    const resourcePath = "/api/course-media/64f000000000000000000991/file";
    mockGetCourse.mockResolvedValue({
      ...freeCourse,
      documents: [{ title: "Protected worksheet", storageUrl: resourcePath }]
    });
    let attempts = 0;
    mockApiRequest.mockImplementation((path: string) => {
      if (!path.endsWith("/access")) return Promise.resolve({ sessionIds: [] });
      attempts += 1;
      return attempts === 1
        ? Promise.reject(new Error("Document access unavailable. Try again."))
        : Promise.resolve({ url: `${resourcePath}?access=synthetic-expiring-link` });
    });
    const openUrl = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    const screen = render(<CourseDetailScreen route={{ params: { id: "course-1" } }} />);
    fireEvent.press(await screen.findByText("Open Resource", {}, { timeout: 15000 }));
    expect(
      await screen.findByText("Document access unavailable. Try again.")
    ).toBeTruthy();
    expect(openUrl).not.toHaveBeenCalled();
    fireEvent.press(screen.getByText("Open Resource"));
    await waitFor(() => expect(openUrl).toHaveBeenCalledTimes(1));
    expect(openUrl).toHaveBeenCalledWith(
      `https://api.growpath.test${resourcePath}?access=synthetic-expiring-link`
    );
    expectNoLearnerMutations();
  });

  it("opens the saved course and lesson discussion destinations without replaying learner actions", async () => {
    mockGetCourse.mockResolvedValue({
      ...freeCourse,
      forumThreadId: "64f000000000000000000991",
      lessons: [
        {
          id: "lesson-1",
          title: "Discuss the worksheet",
          content: "Synthetic lesson",
          forumThreadId: "64f000000000000000000992"
        }
      ]
    });
    const screen = render(<CourseDetailScreen route={{ params: { id: "course-1" } }} />);
    fireEvent.press(await screen.findByText("Open Discussion", {}, { timeout: 15000 }));
    expect(mockPush).toHaveBeenLastCalledWith("/forum/post/64f000000000000000000991");
    fireEvent.press(screen.getByLabelText("Open lesson Discuss the worksheet"));
    fireEvent.press(await screen.findByText("Discuss This Lesson"));
    expect(mockPush).toHaveBeenLastCalledWith("/forum/post/64f000000000000000000992");
    expectNoLearnerMutations();
  });

  it("renders protected Facility lesson images through an authorized URL", async () => {
    const protectedImage = "/api/uploads/course-media/64f000000000000000000992/file";
    const signedImage = `${protectedImage}?access=signed`;
    mockGetCourse.mockResolvedValue({
      ...freeCourse,
      sourceType: "facility_course",
      authoringSource: "facility_workspace",
      facilityId: "facility-1",
      lessons: [
        {
          id: "lesson-1",
          title: "Protected image lesson",
          content: "Review the image.",
          imageUrls: [protectedImage]
        }
      ]
    });
    mockApiRequest.mockImplementation((path: string) =>
      path === "/api/uploads/course-media/64f000000000000000000992/access"
        ? Promise.resolve({ url: signedImage })
        : Promise.resolve({ sessionIds: [] })
    );
    const screen = render(<CourseDetailScreen route={{ params: { id: "course-1" } }} />);

    await screen.findByText("Living Soil Course");
    fireEvent.press(screen.getByLabelText("Open lesson Protected image lesson"));

    const image = await screen.findByLabelText("Protected image lesson image 1");
    expect(image.props.source).toEqual({
      uri: `https://api.growpath.test${signedImage}`
    });
    expect(mockApiRequest).toHaveBeenCalledWith(
      "/api/uploads/course-media/64f000000000000000000992/access",
      { invalidateOn401: false }
    );
  });

  it("keeps the legacy single-PDF lesson link", async () => {
    const legacyPdf = "https://example.com/legacy-lesson.pdf";
    mockGetCourse.mockResolvedValue({
      ...freeCourse,
      lessons: [
        {
          id: "lesson-1",
          title: "Build the mix",
          content: "Mix it.",
          pdfUrl: legacyPdf
        }
      ]
    });
    const openUrl = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    const screen = render(<CourseDetailScreen route={{ params: { id: "course-1" } }} />);

    await screen.findByText("Living Soil Course");
    expect(screen.getByText("Text  Documents")).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Open lesson Build the mix"));
    fireEvent.press(await screen.findByText("Open PDF lesson"));

    await waitFor(() => expect(openUrl).toHaveBeenCalledTimes(1));
    expect(openUrl).toHaveBeenCalledWith(legacyPdf);
  });

  it("opens the Expo lesson editor when legacy navigation is unavailable", async () => {
    Object.assign(mockLearningAccess, { canCreateCourses: true });
    mockGetCourse.mockResolvedValue({ ...freeCourse, creatorId: mockViewerId });
    const screen = render(<CourseDetailScreen route={{ params: { id: "course-1" } }} />);

    await waitFor(() => expect(screen.getByText("Living Soil Course")).toBeTruthy());
    fireEvent.press(screen.getByLabelText("Edit lesson Build the mix"));

    expect(mockPush).toHaveBeenCalledWith(
      "/courses/edit-lesson?lessonId=lesson-1&courseId=course-1&from=%2Fcourses%3FcourseId%3Dcourse-1"
    );
  });

  it("keeps published native lessons readable but requires unpublish before editing", async () => {
    Object.assign(mockLearningAccess, {
      canCreateCourses: true,
      canPublishCourses: true
    });
    mockGetCourse.mockResolvedValue({
      ...freeCourse,
      _viewerOwnsCourse: true,
      isPublished: true
    });
    const screen = render(<CourseDetailScreen route={{ params: { id: "course-1" } }} />);
    await screen.findByText("Unpublish this course before adding or editing lessons.");
    expect(screen.queryByLabelText("Add course lesson")).toBeNull();
    expect(screen.queryByLabelText("Edit lesson Build the mix")).toBeNull();
    expect(screen.getByLabelText("Open lesson Build the mix")).toBeTruthy();
    expect(mockPush).not.toHaveBeenCalled();
  });

  it.each([false, true])(
    "keeps native lesson authoring hidden from a capable buyer when enrolled=%p",
    async (enrolled) => {
      Object.assign(mockLearningAccess, { canCreateCourses: true });
      mockGetCourse.mockResolvedValue({
        ...freeCourse,
        creatorId: "another-author",
        _viewerOwnsCourse: false,
        isPublished: true,
        priceCents: 2500,
        lessons: [{ id: "lesson-1", title: "Build the mix" }]
      });
      mockGetEnrollmentStatus.mockResolvedValue({ enrolled });
      mockGetCoursePaymentStatus.mockResolvedValue({
        paymentStatus: enrolled ? "paid" : "not_started"
      });

      const screen = render(
        <CourseDetailScreen route={{ params: { id: "course-1" } }} />
      );

      await screen.findByText("Living Soil Course");
      expect(screen.queryByRole("button", { name: "Add course lesson" })).toBeNull();
      expect(screen.queryByLabelText("Edit lesson Build the mix")).toBeNull();
      expect(
        screen.getByLabelText(
          enrolled
            ? "Open lesson Build the mix"
            : "Lesson Build the mix locked until payment is confirmed"
        )
      ).toBeTruthy();
      expect(mockPush).not.toHaveBeenCalled();
      expect(mockStartCourseCheckout).not.toHaveBeenCalled();
    }
  );

  it.each([
    ["matching creator", { creatorId: "learner-1" }, true],
    [
      "server-authorized owner/admin",
      { creatorId: "another-author", _viewerOwnsCourse: true },
      true
    ],
    ["owner without creation capability", { creatorId: "learner-1" }, false]
  ] as const)(
    "preserves native lesson authoring for %s",
    async (_label, ownerFields, canCreateCourses) => {
      Object.assign(mockLearningAccess, { canCreateCourses });
      mockGetCourse.mockResolvedValue({ ...freeCourse, ...ownerFields });

      const screen = render(
        <CourseDetailScreen route={{ params: { id: "course-1" } }} />
      );

      await screen.findByText("Living Soil Course");
      const add = screen.queryByRole("button", { name: "Add course lesson" });
      const edit = screen.queryByLabelText("Edit lesson Build the mix");
      if (canCreateCourses) {
        expect(add).toBeTruthy();
        expect(edit).toBeTruthy();
        fireEvent.press(add!);
        expect(mockPush).toHaveBeenCalledWith(
          "/courses/add-lesson?courseId=course-1&from=%2Fhome%2Fpersonal%2Fcourses"
        );
      } else {
        expect(add).toBeNull();
        expect(edit).toBeNull();
        expect(mockPush).not.toHaveBeenCalled();
      }
    }
  );

  it("exposes an operable course report path with exact content context", async () => {
    const screen = render(<CourseDetailScreen route={{ params: { id: "course-1" } }} />);
    await waitFor(() => expect(screen.getByText("Living Soil Course")).toBeTruthy());
    fireEvent.changeText(
      screen.getByLabelText("Course report reason"),
      "Production report-path verification."
    );
    fireEvent.press(screen.getByRole("button", { name: "Submit course report" }));
    await waitFor(() =>
      expect(mockSubmitReport).toHaveBeenCalledWith(
        expect.objectContaining({
          contentType: "course",
          contentId: "course-1",
          targetUrl: "/courses?courseId=course-1",
          reason: "Production report-path verification."
        })
      )
    );
    expect(await screen.findByText("Report submitted.")).toBeTruthy();
  });

  it.each([
    [
      "paid access with no amount",
      { access: "paid", price: 0 },
      "Paid — price unavailable",
      true
    ],
    [
      "legacy provider price",
      { stripePriceId: "price_synthetic", price: 0 },
      "Paid — price unavailable",
      true
    ],
    ["saved cents", { priceCents: 1250 }, "$12.50", true],
    ["ordinary free", { access: "free", price: 0 }, "Free", false]
  ] as const)("R09-04P shared detail label: %s", async (_name, pricing, label, paid) => {
    const course = publishedCourse({
      ...pricing,
      creator: { id: "creator-1" },
      _viewerHasAccess: false
    });
    mockGetCourse.mockResolvedValue(course);
    mockGetEnrollmentStatus.mockResolvedValue({ enrolled: false });
    const screen = render(
      <CourseDetailScreen route={{ params: { id: publicCourseId } }} />
    );
    expect(await screen.findByText(`${label} | published`)).toBeTruthy();
    expect(await screen.findByText(paid ? "Start Checkout" : "Enroll")).toBeTruthy();
    if (paid) {
      expect(screen.getByText("Locked — Payment Required")).toBeTruthy();
      expect(screen.queryByText("Free | published")).toBeNull();
    }
    expectNoLearnerMutations();
  });

  it("keeps unpaid lessons locked and hides refund or payment-issue forms", async () => {
    mockGetCourse.mockResolvedValue({
      id: "course-paid",
      title: "Protected Course",
      priceCents: 100,
      creator: { id: "creator-1" },
      _viewerHasAccess: false,
      lessons: [{ id: "lesson-paid", title: "Protected lesson" }]
    });
    mockGetEnrollmentStatus.mockResolvedValue({ enrolled: false });
    mockGetCoursePaymentStatus.mockResolvedValue({
      paymentStatus: "not_started",
      checkoutStatus: "not_started",
      refundStatus: "none",
      disputeStatus: "none"
    });

    const screen = render(
      <CourseDetailScreen route={{ params: { id: "course-paid" } }} />
    );

    await waitFor(() => expect(screen.getByText("Protected Course")).toBeTruthy());
    expect(screen.getByText("Start Checkout")).toBeTruthy();
    expect(screen.getByText("Locked — Payment Required")).toBeTruthy();
    expect(
      screen.getByText("No completed payment is recorded for this course.")
    ).toBeTruthy();
    expect(screen.queryByText("Refunds and payment support")).toBeNull();
    expect(screen.queryByText("Open Dispute")).toBeNull();
  });

  it("shows buyer support controls only after payment and labels issues truthfully", async () => {
    mockGetCourse.mockResolvedValue({
      id: "course-paid",
      title: "Purchased Course",
      priceCents: 100,
      creator: { id: "creator-1" },
      _viewerHasAccess: true,
      lessons: [
        {
          id: "lesson-paid",
          title: "Purchased lesson",
          content: "Paid lesson content"
        }
      ]
    });
    mockGetEnrollmentStatus.mockResolvedValue({ enrolled: true });
    mockGetCoursePaymentStatus.mockResolvedValue({
      enrolled: true,
      recordId: "507f191e810c19729de86001",
      refundedAmountCents: 0,
      paymentStatus: "paid",
      checkoutStatus: "recorded",
      refundStatus: "none",
      refundRequestStatus: "none",
      disputeStatus: "none",
      disputeReportStatus: "none"
    });

    const screen = render(
      <CourseDetailScreen route={{ params: { id: "course-paid" } }} />
    );

    await waitFor(() => expect(screen.getByText("Purchased Course")).toBeTruthy());
    expect(screen.getByText("Refunds and payment support")).toBeTruthy();
    expect(screen.getByText(/does not open a bank or card dispute/)).toBeTruthy();
    expect(screen.queryByText("Open Dispute")).toBeNull();
    expect(screen.getByText("Report Payment Issue")).toBeTruthy();

    fireEvent.changeText(
      screen.getByLabelText("Course payment issue"),
      "I do not recognize this payment."
    );
    fireEvent.press(screen.getByText("Report Payment Issue"));

    await waitFor(() =>
      expect(mockOpenCourseDispute).toHaveBeenCalledWith("course-paid", {
        recordId: "507f191e810c19729de86001",
        expectedRefundedAmountCents: 0,
        reason: "I do not recognize this payment."
      })
    );
    expect(
      await screen.findByText(
        "Payment issue sent to GrowPath support. This does not open a bank or card dispute."
      )
    ).toBeTruthy();
  });

  it.each([
    ["resolved", "Payment Issue Resolved"],
    ["declined", "Payment Issue Report Declined"]
  ])(
    "shows final buyer support state %s without reopening intake",
    async (state, label) => {
      mockGetCourse.mockResolvedValue({
        id: "course-paid",
        title: "Reviewed Course Purchase",
        priceCents: 100,
        creator: { id: "creator-1" },
        _viewerHasAccess: true,
        lessons: [{ id: "lesson-paid", title: "Purchased lesson" }]
      });
      mockGetEnrollmentStatus.mockResolvedValue({ enrolled: true });
      mockGetCoursePaymentStatus.mockResolvedValue({
        enrolled: true,
        recordId: "507f191e810c19729de86001",
        refundedAmountCents: 0,
        paymentStatus: "paid",
        refundStatus: "none",
        refundRequestStatus: "none",
        disputeStatus: "none",
        disputeReportStatus: state
      });
      const screen = render(
        <CourseDetailScreen route={{ params: { id: "course-paid" } }} />
      );

      await screen.findByText("Reviewed Course Purchase");
      expect(screen.getByText(label)).toBeTruthy();
      const report = screen.getByLabelText("Submit course payment issue report");
      expect(report).toBeDisabled();
      fireEvent.press(report);
      expect(mockOpenCourseDispute).not.toHaveBeenCalled();
    }
  );

  describe("Personal web audience", () => {
    const platform = Platform.OS;
    let draft: any;
    beforeEach(() => {
      Object.defineProperty(Platform, "OS", { value: "web", configurable: true });
      Object.assign(mockLearningAccess, {
        canCreateCourses: true,
        canSellPaidCourses: true,
        canPublishCourses: true
      });
      draft = {
        id: "course-owner",
        title: "Practice Course",
        _viewerOwnsCourse: true,
        priceCents: 100,
        visibility: "private",
        isPublished: false,
        lessons: [{ id: "lesson", title: "Practice", content: "Ready" }]
      };
      mockGetCourse.mockImplementation(async () => ({ course: { ...draft } }));
      mockPublishCourse.mockImplementation(async (_id, visibility) => {
        draft = { ...draft, isPublished: true, visibility };
        return { published: true, course: draft };
      });
      mockUnpublishCourse.mockImplementation(async () => {
        draft = { ...draft, isPublished: false, visibility: "private" };
        return { published: false, course: draft };
      });
    });
    afterEach(() => {
      Object.defineProperty(Platform, "OS", { value: platform, configurable: true });
    });
    const mount = () =>
      render(<CourseDetailScreen route={{ params: { id: "course-owner" } }} />);


    const {PreparedStagingCourseGiftWebBoundary:StagingBoundary} = require("@/components/courseGifts/PreparedStagingCourseGiftWebBoundary");
    const captured = {"draft": {"_id": "71040e40881f945bbd5a9a0c", "authoringSource": "native", "commercialRecordId": null, "facilityId": null, "facilityAuthorUserId": null, "facilityPaidPublicationSlot": null, "creator": "71040e40881f945bbd5a99ef", "title": "Synthetic R09 one-dollar staging fixture", "description": "Synthetic practice only.", "tags": [], "contentLabels": [], "documents": [], "mediaAssets": [], "liveSessions": [], "linkedProductIds": [], "linkedGrowIds": [], "linkedLiveIds": [], "linkedForumThreadIds": [], "forumThreadId": "", "price": 1, "priceCents": 100, "isPublished": false, "isFeatured": false, "targetAudience": "both", "students": [], "enrollments": 0, "totalRevenue": 0, "rating": 0, "ratingCount": 0, "lessons": [{"_id": "71040e40881f945bbd5a9a0d", "commercialLessonId": "", "title": "Synthetic lesson", "content": "", "videoUrl": "", "externalVideoUrl": "", "videoAssetId": "", "pdfUrl": "", "documentUrls": [], "audioUrl": "", "imageUrls": [], "viewCount": 0, "watchCount": 0, "dropoffCount": 0, "dropoffSeconds": 0, "order": 1, "id": "71040e40881f945bbd5a9a0d"}], "stripePriceId": null, "creatorStripeAccountId": null, "isDeleted": false, "archivedAt": null, "archivedBy": null, "creatorDisposition": "active", "creatorDispositionAt": null, "isHidden": false, "visibility": "private", "vendorProducts": [], "questions": [], "createdAt": "2030-01-31T12:00:00.000Z", "updatedAt": "2030-01-31T12:00:00.000Z", "__v": 0, "id": "71040e40881f945bbd5a9a0c", "_viewerOwnsCourse": true, "_viewerHasAccess": true}, "ready": {"_id": "71040e40881f945bbd5a9a0c", "authoringSource": "native", "commercialRecordId": null, "facilityId": null, "facilityAuthorUserId": null, "facilityPaidPublicationSlot": null, "creator": "71040e40881f945bbd5a99ef", "title": "Synthetic R09 one-dollar staging fixture", "description": "Synthetic practice only.", "tags": [], "contentLabels": [], "documents": [], "mediaAssets": [], "liveSessions": [], "linkedProductIds": [], "linkedGrowIds": [], "linkedLiveIds": [], "linkedForumThreadIds": [], "forumThreadId": "", "price": 1, "priceCents": 100, "isPublished": false, "isFeatured": false, "targetAudience": "both", "students": [], "enrollments": 0, "totalRevenue": 0, "rating": 0, "ratingCount": 0, "lessons": [{"_id": "71040e40881f945bbd5a9a0d", "commercialLessonId": "", "title": "Synthetic lesson", "content": "Synthetic paid body accessible to the enrolled learner only", "videoUrl": "", "externalVideoUrl": "", "videoAssetId": "", "pdfUrl": "", "documentUrls": [], "audioUrl": "", "imageUrls": [], "viewCount": 0, "watchCount": 0, "dropoffCount": 0, "dropoffSeconds": 0, "order": 1, "id": "71040e40881f945bbd5a9a0d"}], "stripePriceId": null, "creatorStripeAccountId": null, "isDeleted": false, "archivedAt": null, "archivedBy": null, "creatorDisposition": "active", "creatorDispositionAt": null, "isHidden": false, "visibility": "private", "vendorProducts": [], "questions": [], "createdAt": "2030-01-31T12:00:00.000Z", "updatedAt": "2030-01-31T12:00:00.000Z", "__v": 0, "id": "71040e40881f945bbd5a9a0c", "_viewerOwnsCourse": true, "_viewerHasAccess": true}, "published": {"_id": "71040e40881f945bbd5a9a0c", "authoringSource": "native", "commercialRecordId": null, "facilityId": null, "facilityAuthorUserId": null, "facilityPaidPublicationSlot": null, "creator": "71040e40881f945bbd5a99ef", "title": "Synthetic R09 one-dollar staging fixture", "description": "Synthetic practice only.", "tags": [], "contentLabels": [], "documents": [], "mediaAssets": [], "liveSessions": [], "linkedProductIds": [], "linkedGrowIds": [], "linkedLiveIds": [], "linkedForumThreadIds": [], "forumThreadId": "", "price": 1, "priceCents": 100, "isPublished": true, "isFeatured": false, "targetAudience": "both", "students": [], "enrollments": 0, "totalRevenue": 0, "rating": 0, "ratingCount": 0, "lessons": [{"_id": "71040e40881f945bbd5a9a0d", "commercialLessonId": "", "title": "Synthetic lesson", "content": "Synthetic paid body accessible to the enrolled learner only", "videoUrl": "", "externalVideoUrl": "", "videoAssetId": "", "pdfUrl": "", "documentUrls": [], "audioUrl": "", "imageUrls": [], "viewCount": 0, "watchCount": 0, "dropoffCount": 0, "dropoffSeconds": 0, "order": 1, "id": "71040e40881f945bbd5a9a0d"}], "stripePriceId": null, "creatorStripeAccountId": null, "isDeleted": false, "archivedAt": null, "archivedBy": null, "creatorDisposition": "active", "creatorDispositionAt": null, "isHidden": false, "visibility": "unlisted", "vendorProducts": [], "questions": [], "createdAt": "2030-01-31T12:00:00.000Z", "updatedAt": "2030-01-31T12:00:00.000Z", "__v": 0, "id": "71040e40881f945bbd5a9a0c", "socialPreviewUrl": "https://api.growpathai.com/api/courses/71040e40881f945bbd5a9a0c/share?v=63f4952d24b42179", "_viewerOwnsCourse": true, "_viewerHasAccess": true}, "preview": {"_id": "71040e40881f945bbd5a9a0c", "id": "71040e40881f945bbd5a9a0c", "creator": "71040e40881f945bbd5a99ef", "creatorId": "71040e40881f945bbd5a99ef", "title": "Synthetic R09 one-dollar staging fixture", "description": "Synthetic practice only.", "category": null, "tags": [], "contentLabels": [], "difficulty": null, "coverImage": "", "price": 1, "priceCents": 100, "access": "paid", "isPublished": true, "isFeatured": false, "targetAudience": "both", "enrollments": 0, "rating": 0, "ratingCount": 0, "visibility": "unlisted", "lessonCount": 1, "lessons": [{"title": "Synthetic lesson", "order": 1}], "questions": [], "documents": [], "mediaAssets": [], "liveSessions": [], "linkedProductIds": [], "linkedGrowIds": [], "linkedLiveIds": [], "linkedForumThreadIds": [], "forumThreadId": "", "createdAt": "2030-01-31T12:00:00.000Z", "updatedAt": "2030-01-31T12:00:00.000Z", "socialPreviewUrl": "https://api.growpathai.com/api/courses/71040e40881f945bbd5a9a0c/share?v=63f4952d24b42179", "_viewerOwnsCourse": false, "_viewerHasAccess": false}, "returned": {"_id": "71040e40881f945bbd5a9a0c", "authoringSource": "native", "commercialRecordId": null, "facilityId": null, "facilityAuthorUserId": null, "facilityPaidPublicationSlot": null, "creator": "71040e40881f945bbd5a99ef", "title": "Synthetic R09 one-dollar staging fixture", "description": "Synthetic practice only.", "tags": [], "contentLabels": [], "documents": [], "mediaAssets": [], "liveSessions": [], "linkedProductIds": [], "linkedGrowIds": [], "linkedLiveIds": [], "linkedForumThreadIds": [], "forumThreadId": "", "price": 1, "priceCents": 100, "isPublished": false, "isFeatured": false, "targetAudience": "both", "students": [], "enrollments": 0, "totalRevenue": 0, "rating": 0, "ratingCount": 0, "lessons": [{"_id": "71040e40881f945bbd5a9a0d", "commercialLessonId": "", "title": "Synthetic lesson", "content": "Synthetic paid body accessible to the enrolled learner only", "videoUrl": "", "externalVideoUrl": "", "videoAssetId": "", "pdfUrl": "", "documentUrls": [], "audioUrl": "", "imageUrls": [], "viewCount": 0, "watchCount": 0, "dropoffCount": 0, "dropoffSeconds": 0, "order": 1, "id": "71040e40881f945bbd5a9a0d"}], "stripePriceId": null, "creatorStripeAccountId": null, "isDeleted": false, "archivedAt": null, "archivedBy": null, "creatorDisposition": "active", "creatorDispositionAt": null, "isHidden": false, "visibility": "private", "vendorProducts": [], "questions": [], "createdAt": "2030-01-31T12:00:00.000Z", "updatedAt": "2030-01-31T12:00:00.000Z", "__v": 0, "id": "71040e40881f945bbd5a9a0c", "_viewerOwnsCourse": true, "_viewerHasAccess": true}};
    function openActual(snapshot: any, viewer: string) {
      expect(window.location.origin).toBe("https://growpath-web-staging.onrender.com");
      mockViewerId = viewer;
      mockGetEnrollmentStatus.mockResolvedValue({enrolled:false});
      mockGetCourse.mockResolvedValue(snapshot);
      return render(<StagingBoundary><CourseDetailScreen route={{params:{id:snapshot.id}}}/></StagingBoundary>);
    }
    it.each([false, true])("sales closure owner reads back a published course with lost reply %s", async (lost) => {
      const v = openActual(captured.published, String(captured.published.creator));
      const button = await v.findByRole("button", { name: "Unpublish course" });
      await v.findByText("Review course gift settings");
      const closed = { ...captured.published, salesClosed: true };
      mockUnpublishCourse.mockImplementationOnce(async () => {
        mockGetCourse.mockResolvedValue(closed);
        if (lost) throw new Error("Simulated lost reply");
        return { published: true, salesClosed: true, course: closed };
      });
      fireEvent.press(button);
      await v.findByText(/New enrollment and gift purchases are closed/, {}, { timeout: 7000 });
      expect(v.getByText(/^Sales closed *[|]/)).toBeTruthy();
      expect(v.queryByText(/^Free *[|]/)).toBeNull();
      expect(mockUnpublishCourse).toHaveBeenCalledTimes(1);
      expect(mockUnpublishCourse).toHaveBeenCalledWith(captured.published.id);
      expect(mockGetCourse).toHaveBeenCalledTimes(2);
      expect(v.queryByText("Review course gift settings")).toBeNull();
      expect(v.queryByText("Unpublish Course")).toBeNull();
      expect(v.queryByText("Creator pricing")).toBeNull();
      expect(v.queryByText("Publish Course")).toBeNull();
      expect(v.queryByText(/returned to a private draft/)).toBeNull();
      expect(v.queryByText(/Unpublish this course before/)).toBeNull();
      expect(v.queryByText("Archive draft course")).toBeNull();
    });

    it("closed Facility course preview cannot start a new paid checkout", async () => {
      const v = openActual({
        ...captured.preview, authoringSource: "facility_workspace",
        facilityId: "facility-1", salesClosed: true, priceCents: 100
      }, "b".repeat(24));
      await v.findByText(/New sales are closed/, {}, { timeout: 7000 });
      expect(v.getByText(/^Sales closed *[|]/)).toBeTruthy();
      expect(v.queryByText(/^Free *[|]/)).toBeNull();
      expect(v.queryByText("Start Checkout")).toBeNull();
      expect(v.queryByText("Enroll")).toBeNull();
      expect(v.queryByText("Enrolled")).toBeNull();
      expect(mockStartCourseCheckout).not.toHaveBeenCalled();
    });
    it("sales closure buyer cannot start checkout or a gift from a paid preview", async () => {
      const v = openActual({ ...captured.preview, salesClosed: true }, "b".repeat(24));
      await v.findByText(/New enrollment and gift purchases are closed/, {}, { timeout: 7000 });
      expect(v.getByText(/^Sales closed *[|]/)).toBeTruthy();
      expect(v.queryByText(/^Free *[|]/)).toBeNull();
      expect(v.queryByText("Review gifting this course")).toBeNull();
      expect(v.queryByText("Start Checkout")).toBeNull();
      expect(v.queryByText("Enroll")).toBeNull();
      expect(v.queryByText("Enrolled")).toBeNull();
      expect(v.queryByText(/Synthetic paid body accessible/)).toBeNull();
      expect(mockStartCourseCheckout).not.toHaveBeenCalled();
    });
    it("sales closure at a zero price does not offer a new enrollment or gift", async () => {
      const v = openActual({
        ...captured.preview, salesClosed: true, price: 0, priceCents: 0, access: "paid"
      }, "b".repeat(24));
      await v.findByText(/New enrollment and gift purchases are closed/, {}, { timeout: 7000 });
      expect(v.getByText(/^Sales closed *[|]/)).toBeTruthy();
      expect(v.queryByText(/^Free *[|]/)).toBeNull();
      expect(v.queryByText("Review gifting this course")).toBeNull();
      expect(v.queryByText("Start Checkout")).toBeNull();
      expect(v.queryByText("Enroll")).toBeNull();
      expect(v.queryByText("Enrolled")).toBeNull();
      expect(v.queryByText(/Synthetic paid body accessible/)).toBeNull();
      expect(mockEnrollInCourse).not.toHaveBeenCalled();
      expect(mockStartCourseCheckout).not.toHaveBeenCalled();
    });
    it("sales closure learner can open a paid lesson without a new checkout", async () => {
      mockViewerId = "d".repeat(24);
      mockGetEnrollmentStatus.mockResolvedValue({ enrolled: true });
      mockGetCourse.mockResolvedValue({
        ...captured.preview,
        _viewerHasAccess: true,
        salesClosed: true,
        lessons: captured.published.lessons
      });
      const v = render(<StagingBoundary><CourseDetailScreen route={{ params: { id: captured.preview.id } }} /></StagingBoundary>);
      await v.findByText(/New enrollment and gift purchases are closed/, {}, { timeout: 7000 });
      expect(v.getByText(/^Sales closed *[|]/)).toBeTruthy();
      expect(v.queryByText(/^Free *[|]/)).toBeNull();
      expect(v.getByText("Enrolled")).toBeTruthy();
      expect(v.queryByText("Start Checkout")).toBeNull();
      fireEvent.press(v.getByLabelText("Open lesson Synthetic lesson"));
      await v.findByText(captured.published.lessons[0].content);
      expect(mockStartCourseCheckout).not.toHaveBeenCalled();
    });
    it("joined course owner can select unlisted and verify saved audience before returning to draft", async () => {
      const v=openActual(captured.ready,String(captured.ready.creator));
      await v.findByRole("radio",{name:"Unlisted Link"});
      expect(v.getByRole("button",{name:"Publish Course"})).toBeDisabled();
      fireEvent.press(v.getByRole("radio",{name:"Unlisted Link"}));
      mockPublishCourse.mockImplementation(async () => {
        mockGetCourse.mockResolvedValue(captured.published);
        throw new Error("Simulated lost reply");
      });
      fireEvent.press(v.getByText("Publish unlisted"));
      await v.findByText("Unlisted. Anyone with the link can open the preview.");
      expect(mockPublishCourse).toHaveBeenCalledWith(captured.ready.id,"unlisted");
      expect(mockPublishCourse).toHaveBeenCalledTimes(1);
      await v.findByText("Review course gift settings");
      expect(v.queryByText("Review gifting this course")).toBeNull();
      mockUnpublishCourse.mockImplementation(async () => {
        mockGetCourse.mockResolvedValue(captured.returned);
        return {published:false,course:captured.returned};
      });
      fireEvent.press(v.getByText("Unpublish Course"));
      await v.findByText("Publish Course");
      expect(mockUnpublishCourse).toHaveBeenCalledTimes(1);
      expect(mockUnpublishCourse).toHaveBeenCalledWith(captured.ready.id);
      expect(v.getByRole("button",{name:"Publish Course"})).toBeDisabled();
    });
    it("joined course buyer sees the unlisted preview and buyer gift entry only",async()=>{
      const v=openActual(captured.preview,"b".repeat(24));
      await v.findByText("Review gifting this course");
      expect(v.queryByText("Review course gift settings")).toBeNull();
      expect(v.queryByText(/Synthetic paid body accessible/)).toBeNull();
      expect(v.queryByText("Unpublish Course")).toBeNull();
      expect(mockPublishCourse).not.toHaveBeenCalled();
      expect(mockUnpublishCourse).not.toHaveBeenCalled();
    });
    it("requires an audience before publishing and clears it after unpublish", async () => {
      const screen = mount();
      await act(async () => {});
      const publish = await screen.findByRole(
        "button",
        { name: "Publish Course" },
        { timeout: 5000 }
      );
      expect(publish).toBeDisabled();
      fireEvent.press(publish);
      expect(mockPublishCourse).not.toHaveBeenCalled();
      fireEvent.press(screen.getByRole("radio", { name: "Unlisted Link" }));
      expect(mockPublishCourse).not.toHaveBeenCalled();
      fireEvent.press(screen.getByText("Publish unlisted"));
      expect(
        await screen.findByText("Unlisted. Anyone with the link can open the preview.")
      ).toBeTruthy();
      expect(mockPublishCourse).toHaveBeenCalledWith("course-owner", "unlisted");
      fireEvent.press(screen.getByText("Unpublish Course"));
      fireEvent.press(await screen.findByText("Publish Course"));
      expect(mockUnpublishCourse).toHaveBeenCalledWith("course-owner");
      expect(mockPublishCourse).toHaveBeenCalledTimes(1);
    });

    it("keeps the public catalog an explicit choice", async () => {
      const screen = mount();
      fireEvent.press(await screen.findByText("Unlisted Link"));
      fireEvent.press(screen.getByText("Public Catalog"));
      fireEvent.press(screen.getByText("Publish to public catalog"));
      expect(await screen.findByText("Public. Listed in the catalog.")).toBeTruthy();
      expect(mockPublishCourse).toHaveBeenCalledWith("course-owner", "public");
      expect(mockPublishCourse).toHaveBeenCalledTimes(1);
    });

    it("resolves a lost reply from the saved audience without a repeat", async () => {
      mockPublishCourse.mockImplementationOnce(async () => {
        draft = { ...draft, isPublished: true, visibility: "unlisted" };
        throw new Error("Lost reply");
      });
      const screen = mount();
      fireEvent.press(await screen.findByText("Unlisted Link"));
      fireEvent.press(screen.getByText("Publish unlisted"));
      expect(
        await screen.findByText("Unlisted. Anyone with the link can open the preview.")
      ).toBeTruthy();
      expect(mockPublishCourse).toHaveBeenCalledTimes(1);
      expect(screen.queryByText("Lost reply")).toBeNull();
    });

    it("warns about a different saved audience and permits unpublish", async () => {
      mockPublishCourse.mockImplementationOnce(async () => {
        draft = { ...draft, isPublished: true, visibility: "public" };
        return { published: true, course: { ...draft, visibility: "unlisted" } };
      });
      const screen = mount();
      fireEvent.press(await screen.findByText("Unlisted Link"));
      fireEvent.press(screen.getByText("Publish unlisted"));
      expect(await screen.findByText(/saved audience differs/)).toBeTruthy();
      expect(screen.getByText("Public. Listed in the catalog.")).toBeTruthy();
      expect(screen.getByText("Unpublish Course")).toBeTruthy();
      expect(mockPublishCourse).toHaveBeenCalledTimes(1);
    });

    it("withholds audience controls from a different viewer", async () => {
      draft._viewerOwnsCourse = false;
      draft.creator = { id: "different-author" };
      const screen = mount();
      expect(await screen.findByText("Practice Course")).toBeTruthy();
      expect(screen.queryByText("Unlisted Link")).toBeNull();
      expect(screen.queryByText("Publish Course")).toBeNull();
      expect(mockPublishCourse).not.toHaveBeenCalled();
    });

    it("blocks a response for the wrong draft ID", async () => {
      draft.id = "different-draft";
      const screen = mount();
      fireEvent.press(await screen.findByText("Unlisted Link"));
      fireEvent.press(screen.getByText("Publish unlisted"));
      expect(mockPublishCourse).not.toHaveBeenCalled();
    });

    it("blocks unpublish for a mismatched saved course", async () => {
      draft = {
        ...draft,
        id: "different-draft",
        isPublished: true,
        visibility: "unlisted"
      };
      const screen = mount();
      const unpublish = await screen.findByRole(
        "button",
        { name: "Unpublish course" },
        { timeout: 5000 }
      );
      expect(unpublish).toBeDisabled();
      fireEvent.press(unpublish);
      expect(mockUnpublishCourse).not.toHaveBeenCalled();
    });

    it("holds a publication in flight and recovers an unchanged draft", async () => {
      let finish!: () => void;
      mockPublishCourse.mockImplementationOnce(
        () =>
          new Promise<void>((resolve) => {
            finish = resolve;
          })
      );
      const screen = mount();
      fireEvent.press(await screen.findByText("Unlisted Link"));
      const publish = screen.getByRole("button", { name: "Publish unlisted" });
      fireEvent.press(publish);
      expect(publish).toBeDisabled();
      fireEvent.press(publish);
      fireEvent.press(screen.getByText("Public Catalog"));
      expect(mockPublishCourse).toHaveBeenCalledTimes(1);
      expect(mockPublishCourse).toHaveBeenCalledWith("course-owner", "unlisted");
      await act(async () => {
        finish();
      });
      expect(await screen.findByText(/Publication was not confirmed/)).toBeTruthy();
      expect(screen.getByRole("button", { name: "Publish Course" })).toBeDisabled();
      expect(mockPublishCourse).toHaveBeenCalledTimes(1);
    });

    it("resets a choice when changing courses", async () => {
      const screen = mount();
      fireEvent.press(await screen.findByText("Unlisted Link"));
      draft = { ...draft, id: "second-draft", title: "Different Course" };
      screen.rerender(<CourseDetailScreen route={{ params: { id: "second-draft" } }} />);
      expect(await screen.findByText("Different Course")).toBeTruthy();
      fireEvent.press(screen.getByText("Publish Course"));
      expect(mockPublishCourse).not.toHaveBeenCalled();
    });
  });

  it("lets an owner update the fee, publish, and return the course to a private draft", async () => {
    Object.assign(mockLearningAccess, {
      canCreateCourses: true,
      canSellPaidCourses: true,
      canPublishCourses: true
    });
    let ownerCourse: any = {
      id: "course-owner",
      title: "Owner Course",
      creator: "learner-1",
      _viewerOwnsCourse: true,
      priceCents: 100,
      isPublished: false,
      lessons: [{ id: "owner-lesson", title: "Owner lesson", content: "Ready" }]
    };
    mockGetCourse.mockImplementation(() => Promise.resolve({ ...ownerCourse }));
    mockUpdateCourse.mockImplementation((_id, payload) =>
      Promise.resolve({ ...ownerCourse, ...payload })
    );
    mockPublishCourse.mockImplementation(() => {
      ownerCourse = { ...ownerCourse, isPublished: true, visibility: "public" };
      return Promise.resolve({ published: true, course: ownerCourse });
    });
    mockUnpublishCourse.mockImplementation(() => {
      ownerCourse = { ...ownerCourse, isPublished: false, visibility: "private" };
      return Promise.resolve({ published: false, course: ownerCourse });
    });

    const screen = render(
      <CourseDetailScreen route={{ params: { id: "course-owner" } }} />
    );

    await waitFor(() => expect(screen.getByText("Owner Course")).toBeTruthy());
    fireEvent.changeText(screen.getByLabelText("Edit course price USD"), "2.00");
    fireEvent.press(screen.getByLabelText("Save course fee"));
    await waitFor(() =>
      expect(mockUpdateCourse).toHaveBeenCalledWith("course-owner", {
        priceCents: 200,
        price: 2,
        currency: "usd",
        access: "paid"
      })
    );

    fireEvent.press(await screen.findByText("Publish Course"));
    await waitFor(() => expect(mockPublishCourse).toHaveBeenCalledWith("course-owner"));
    expect(await screen.findByText("Unpublish Course")).toBeTruthy();

    fireEvent.press(screen.getByText("Unpublish Course"));
    await waitFor(() => expect(mockUnpublishCourse).toHaveBeenCalledWith("course-owner"));
    expect(await screen.findByText("Publish Course")).toBeTruthy();
    expect(screen.queryByText("Submit for Review")).toBeNull();
    expect(screen.queryByText("Approve Course")).toBeNull();
  });

  it("routes Commercial-projected course authoring back to the Commercial workspace", async () => {
    Object.assign(mockLearningAccess, {
      canCreateCourses: true,
      canSellPaidCourses: true,
      canPublishCourses: true
    });
    mockGetCourse.mockResolvedValue({
      id: "commercial-course",
      title: "Commercial Projection",
      creator: "learner-1",
      _viewerOwnsCourse: true,
      authoringSource: "commercial_record",
      priceCents: 2500,
      isPublished: true,
      lessons: [{ id: "commercial-lesson", title: "Projected lesson", content: "Ready" }]
    });

    const screen = render(
      <CourseDetailScreen route={{ params: { id: "commercial-course" } }} />
    );

    await screen.findByText("Commercial Projection");
    expect(screen.getByText("Commercial course management")).toBeTruthy();
    expect(screen.queryByText("Creator pricing")).toBeNull();
    expect(screen.queryByText("Add Lesson")).toBeNull();
    expect(screen.queryByLabelText("Edit lesson Projected lesson")).toBeNull();
    expect(screen.queryByText("Unpublish Course")).toBeNull();
    expect(screen.queryByText("Archive draft course")).toBeNull();

    fireEvent.press(
      screen.getByRole("button", { name: "Manage course in Commercial workspace" })
    );
    expect(mockPush).toHaveBeenCalledWith("/home/commercial/courses/commercial-course");
    expect(mockUpdateCourse).not.toHaveBeenCalled();
    expect(mockUnpublishCourse).not.toHaveBeenCalled();
  });

  it("uses Facility permissions and the Facility lesson cap even when personal course access is Free-locked", async () => {
    Object.assign(mockLearningAccess, {
      canViewCourses: false,
      canCreateCourses: false,
      canSellPaidCourses: false,
      canPublishCourses: false,
      maxLessonsPerCourse: 1
    });
    const lessons = Array.from({ length: 100 }, (_value, index) => ({
      id: `facility-lesson-${index + 1}`,
      title: `Facility lesson ${index + 1}`,
      content: "Ready"
    }));
    const facilityCourse = {
      id: "facility-course",
      facilityId: "facility-1",
      authoringSource: "facility_workspace",
      title: "Facility Training",
      visibility: "facilityOnly",
      isPublished: false,
      lessons,
      permissions: {
        canEditCourse: true,
        canEditLessons: true,
        canSetPrice: true,
        canPublish: true,
        canUnpublish: false,
        canArchive: true
      }
    };
    const facilityApi = {
      get: jest.fn().mockResolvedValue(facilityCourse),
      update: jest.fn().mockResolvedValue(facilityCourse),
      publish: jest.fn().mockResolvedValue(facilityCourse),
      unpublish: jest.fn(),
      archive: jest.fn()
    };

    const screen = render(
      <CourseDetailScreen
        route={{ params: { id: "facility-course", course: facilityCourse } }}
        facilityWorkspace={{
          facilityId: "facility-1",
          role: "OWNER",
          limits: { maxLessonsPerCourse: 100 },
          api: facilityApi
        }}
      />
    );

    expect(await screen.findByText("Facility Training")).toBeTruthy();
    expect(screen.queryByText("Course unavailable")).toBeNull();
    expect(screen.getByText("Facility workspace course")).toBeTruthy();
    expect(screen.getByText("100/100")).toBeTruthy();
    const addLesson = screen.getByRole("button", { name: "Add course lesson" });
    expect(addLesson).toBeDisabled();
    fireEvent.press(addLesson);
    expect(mockPush).not.toHaveBeenCalledWith(
      expect.stringContaining("action=add-lesson")
    );

    fireEvent.press(
      screen.getByRole("radio", { name: "Set course audience to Public Catalog" })
    );
    fireEvent.changeText(screen.getByLabelText("Edit course price USD"), "12.00");
    fireEvent.press(screen.getByLabelText("Save course fee"));
    await waitFor(() =>
      expect(facilityApi.update).toHaveBeenCalledWith("facility-course", {
        priceCents: 1200,
        price: 12,
        currency: "usd",
        access: "paid",
        visibility: "public"
      })
    );
    expect(await screen.findByText("Course fee saved: $12.00.")).toBeTruthy();

    fireEvent.press(
      screen.getByRole("radio", { name: "Set course audience to Unlisted Link" })
    );
    fireEvent.press(
      screen.getByRole("button", { name: "Save Facility course audience" })
    );
    await waitFor(() =>
      expect(facilityApi.update).toHaveBeenCalledWith("facility-course", {
        visibility: "unlisted"
      })
    );
    expect(
      await screen.findByText("Facility course audience saved: Unlisted Link.")
    ).toBeTruthy();
    fireEvent.press(
      screen.getByRole("radio", { name: "Set course audience to Public Catalog" })
    );
    fireEvent.press(screen.getByText("Publish Course"));
    await waitFor(() =>
      expect(facilityApi.publish).toHaveBeenCalledWith("facility-course", {
        visibility: "public"
      })
    );
    await waitFor(() => expect(facilityApi.get).toHaveBeenCalledTimes(2));
    expect(mockPublishCourse).not.toHaveBeenCalled();
  });

  it("uses only scoped Facility learner progress, requester notes, and canonical Live RSVP IDs", async () => {
    const facilityCourse = {
      id: "facility-published",
      facilityId: "facility-1",
      authoringSource: "facility_workspace",
      title: "Published Facility Training",
      visibility: "facilityOnly",
      isPublished: true,
      priceCents: 2500,
      lessons: [{ id: "facility-lesson", title: "Safety lesson", content: "Ready" }],
      liveSessions: [
        {
          _id: "wrong-live-alias",
          sourceSessionId: "canonical-live-source",
          title: "Facility Q&A",
          scheduledStart: "2026-09-10T16:00:00.000Z"
        }
      ],
      permissions: {
        canEditCourse: false,
        canEditLessons: false,
        canSetPrice: false,
        canPublish: false,
        canUnpublish: false,
        canArchive: false
      }
    };
    const learnerState = {
      courseId: "facility-published",
      included: true,
      accessSource: "facility_workspace",
      label: "Included with Facility workspace",
      completedLessonIds: [],
      notes: [{ lessonId: "facility-lesson", note: "My Facility note" }],
      activeRsvpSourceSessionIds: []
    };
    const facilityApi = {
      get: jest.fn().mockResolvedValue(facilityCourse),
      getLearnerState: jest.fn().mockResolvedValue(learnerState),
      completeLesson: jest.fn().mockResolvedValue({
        ...learnerState,
        completedLessonIds: ["facility-lesson"]
      }),
      saveLearnerNote: jest.fn().mockResolvedValue(learnerState),
      rsvpLive: jest.fn().mockResolvedValue({
        ...learnerState,
        activeRsvpSourceSessionIds: ["canonical-live-source"]
      }),
      cancelLiveRsvp: jest.fn()
    };

    const screen = render(
      <CourseDetailScreen
        route={{ params: { id: "facility-published", course: facilityCourse } }}
        facilityWorkspace={{
          facilityId: "facility-1",
          role: "VIEWER",
          limits: { maxLessonsPerCourse: 100 },
          api: facilityApi
        }}
      />
    );

    expect(await screen.findByText("Included with Facility workspace")).toBeTruthy();
    expect(mockGetEnrollmentStatus).not.toHaveBeenCalled();
    expect(mockGetCoursePaymentStatus).not.toHaveBeenCalled();
    expect(screen.queryByText("Start Checkout")).toBeNull();
    expect(screen.queryByText("Enroll")).toBeNull();

    fireEvent.press(screen.getByRole("button", { name: "RSVP to Facility Q&A" }));
    await waitFor(() =>
      expect(facilityApi.rsvpLive).toHaveBeenCalledWith(
        "facility-published",
        "canonical-live-source"
      )
    );

    fireEvent.press(screen.getByRole("button", { name: "Open lesson Safety lesson" }));
    expect(await screen.findByDisplayValue("My Facility note")).toBeTruthy();
    fireEvent.changeText(screen.getByLabelText("Private lesson notes"), "Updated note");
    fireEvent.press(screen.getByText("Save Note"));
    await waitFor(() =>
      expect(facilityApi.saveLearnerNote).toHaveBeenCalledWith(
        "facility-published",
        "facility-lesson",
        "Updated note"
      )
    );
    expect(await screen.findByText("Private lesson note saved.")).toBeTruthy();
    fireEvent.press(screen.getByText("Mark Complete"));
    await waitFor(() =>
      expect(facilityApi.completeLesson).toHaveBeenCalledWith(
        "facility-published",
        "facility-lesson"
      )
    );
    expect(mockCompleteLesson).not.toHaveBeenCalled();
    expect(mockSaveNote).not.toHaveBeenCalled();
  });

  function setupFacilityRoute(facilityId = "facility-1") {
    mockEntitlements.mode = "facility";
    const course = {
      id: `training-${facilityId}`,
      facilityId,
      authoringSource: "facility_workspace",
      title: `Training for ${facilityId}`,
      visibility: "facilityOnly",
      isPublished: true,
      lessons: [{ id: "safety-lesson", title: "Safety lesson", content: "Ready" }],
      permissions: { canUnpublish: true }
    };
    mockFacilityList.mockResolvedValue({ courses: [course], permissions: {} });
    mockFacilityGet.mockResolvedValue(course);
    mockFacilityLearnerState.mockResolvedValue({
      courseId: course.id,
      included: true,
      accessSource: "facility_workspace",
      label: "Included with Facility workspace",
      completedLessonIds: [],
      notes: [{ lessonId: "safety-lesson", note: "Current requester note" }],
      activeRsvpSourceSessionIds: []
    });
    return course;
  }

  async function openFacilityRouteLesson(
    screen: ReturnType<typeof render>,
    title: string
  ) {
    fireEvent.press(await screen.findByText(title));
    fireEvent.press(
      await screen.findByRole("button", { name: "Open lesson Safety lesson" })
    );
    expect(await screen.findByDisplayValue("Current requester note")).toBeTruthy();
    fireEvent.changeText(
      screen.getByLabelText("Private lesson notes"),
      "Unsaved lesson note"
    );
  }

  it("keeps the open Facility lesson and unsaved note through unrelated context rerenders", async () => {
    const course = setupFacilityRoute();
    const screen = render(<FacilityCoursesRoute />);
    await openFacilityRouteLesson(screen, course.title);
    const listCalls = mockFacilityList.mock.calls.length;
    const detailCalls = mockFacilityGet.mock.calls.length;

    await act(async () => {
      screen.rerender(<FacilityCoursesRoute />);
    });

    expect(screen.getByText("Close Lesson")).toBeTruthy();
    expect(screen.getByDisplayValue("Unsaved lesson note")).toBeTruthy();
    expect(mockFacilityList).toHaveBeenCalledTimes(listCalls);
    expect(mockFacilityGet).toHaveBeenCalledTimes(detailCalls);
  });

  it.each(["account", "role", "facility"])(
    "clears Facility lesson state when the actual %s changes",
    async (change) => {
      const course = setupFacilityRoute();
      const screen = render(<FacilityCoursesRoute />);
      await openFacilityRouteLesson(screen, course.title);

      if (change === "account") mockViewerId = "learner-2";
      if (change === "role") mockEntitlements.facilityRole = "VIEWER";
      if (change === "facility") {
        mockFacility.selectedId = "facility-2";
        mockEntitlements.facilityId = "facility-2";
        setupFacilityRoute("facility-2");
      }
      mockFacilityLearnerState.mockResolvedValue({
        included: true,
        accessSource: "facility_workspace",
        label: "Included with Facility workspace",
        completedLessonIds: [],
        notes: [{ lessonId: "safety-lesson", note: "Rechecked requester note" }],
        activeRsvpSourceSessionIds: []
      });
      await act(async () => {
        screen.rerender(<FacilityCoursesRoute />);
      });

      expect(screen.queryByText("Close Lesson")).toBeNull();
      expect(screen.queryByDisplayValue("Unsaved lesson note")).toBeNull();
      if (change === "facility") {
        expect(screen.queryByText(course.title)).toBeNull();
        fireEvent.press(await screen.findByText("Training for facility-2"));
      } else {
        // A changed viewer or Facility role must deliberately reopen a fresh selection.
        fireEvent.press(await screen.findByText(course.title));
      }
      fireEvent.press(
        await screen.findByRole("button", { name: "Open lesson Safety lesson" })
      );
      expect(await screen.findByDisplayValue("Rechecked requester note")).toBeTruthy();
    }
  );


  it.each([false, true])("Facility sales closure reads current status once after lost reply %s", async (lost) => {
    const course = setupFacilityRoute();
    Object.assign(course, { visibility: "unlisted", priceCents: 100 });
    mockFacilityUnpublish.mockImplementation(async () => {
      const closed = { ...course, salesClosed: true, isPublished: true, permissions: {} };
      mockFacilityGet.mockResolvedValue(closed);
      if (lost) throw new Error("Synthetic lost reply");
      return { published: true, salesClosed: true, course: closed };
    });
    const screen = render(<FacilityCoursesRoute />);
    await openFacilityRouteLesson(screen, course.title);
    const prior = mockFacilityGet.mock.calls.length;
    fireEvent.press(screen.getByText("Unpublish Course"));
    await screen.findByText(/New sales are closed/, {}, { timeout: 7000 });
    expect(screen.getByText(/^Sales closed *[|]/)).toBeTruthy();
    expect(screen.queryByText(/^Free *[|]/)).toBeNull();
    expect(mockFacilityUnpublish).toHaveBeenCalledTimes(1);
    expect(mockFacilityGet).toHaveBeenCalledTimes(prior + 1);
    expect(screen.queryByText("Unpublish Course")).toBeNull();
    expect(screen.queryByText("Publish Course")).toBeNull();
    expect(screen.queryByText("Start Checkout")).toBeNull();
    expect(screen.queryByText("Synthetic lost reply")).toBeNull();
    expect(screen.queryByDisplayValue("Unsaved lesson note")).toBeNull();
    fireEvent.press(screen.getByRole("button", { name: "Open lesson Safety lesson" }));
    expect(await screen.findByDisplayValue("Current requester note")).toBeTruthy();
  });

  it("Facility sales closure with stale permissions hides sales controls", async () => {
    const course = setupFacilityRoute();
    mockFacilityGet.mockResolvedValue({
      ...course, visibility: "public", priceCents: 100, salesClosed: true,
      permissions: { canUnpublish: true, canSetPrice: true, canEditLessons: true }
    });
    const screen = render(<FacilityCoursesRoute />);
    fireEvent.press(await screen.findByText(course.title));
    await screen.findByText(/New sales are closed/, {}, { timeout: 7000 });
    expect(screen.getByText(/^Sales closed *[|]/)).toBeTruthy();
    expect(screen.queryByText(/^Free *[|]/)).toBeNull();
    expect(screen.queryByText("Unpublish Course")).toBeNull();
    expect(screen.queryByText("Facility course pricing")).toBeNull();
    expect(screen.queryByLabelText("Add course lesson")).toBeNull();
    expect(mockFacilityUnpublish).not.toHaveBeenCalled();
  });

  it("refreshes the Facility detail and closes its lesson after explicit unpublish", async () => {
    const course = setupFacilityRoute();
    mockFacilityUnpublish.mockImplementation(async () => {
      const draft = { ...course, isPublished: false, permissions: { canPublish: true } };
      mockFacilityGet.mockResolvedValue(draft);
      return draft;
    });
    const screen = render(<FacilityCoursesRoute />);
    await openFacilityRouteLesson(screen, course.title);
    const detailCalls = mockFacilityGet.mock.calls.length;

    fireEvent.press(screen.getByText("Unpublish Course"));

    expect(await screen.findByText("Publish Course")).toBeTruthy();
    expect(mockFacilityUnpublish).toHaveBeenCalledWith("facility-1", course.id);
    expect(mockFacilityGet).toHaveBeenCalledTimes(detailCalls + 1);
    expect(screen.queryByText("Close Lesson")).toBeNull();
    expect(screen.queryByDisplayValue("Unsaved lesson note")).toBeNull();
  });

  it("clears a prior Facility course when a newly requested scoped course is denied", async () => {
    const firstCourse = {
      id: "facility-first",
      facilityId: "facility-1",
      authoringSource: "facility_workspace",
      title: "First Facility Course",
      visibility: "facilityOnly",
      isPublished: true,
      lessons: [],
      permissions: {}
    };
    const facilityApi = {
      get: jest
        .fn()
        .mockResolvedValueOnce(firstCourse)
        .mockRejectedValueOnce(new Error("Course unavailable.")),
      getLearnerState: jest.fn().mockResolvedValue({
        courseId: "facility-first",
        included: true,
        accessSource: "facility_workspace",
        label: "Included with Facility workspace",
        completedLessonIds: [],
        notes: [],
        activeRsvpSourceSessionIds: []
      })
    };
    const facilityWorkspace = {
      facilityId: "facility-1",
      role: "VIEWER",
      limits: { maxLessonsPerCourse: 100 },
      api: facilityApi
    };
    const screen = render(
      <CourseDetailScreen
        route={{ params: { id: "facility-first" } }}
        facilityWorkspace={facilityWorkspace}
      />
    );

    expect(await screen.findByText("First Facility Course")).toBeTruthy();
    screen.rerender(
      <CourseDetailScreen
        route={{ params: { id: "facility-denied" } }}
        facilityWorkspace={facilityWorkspace}
      />
    );

    expect(await screen.findByText("Course unavailable")).toBeTruthy();
    expect(screen.getByText("Course unavailable.")).toBeTruthy();
    expect(screen.queryByText("First Facility Course")).toBeNull();
  });

  it("hides draft learner actions and requires confirmation before deleting a Facility lesson", async () => {
    const facilityCourse = {
      id: "facility-draft-delete",
      facilityId: "facility-1",
      authoringSource: "facility_workspace",
      title: "Facility Draft Delete",
      visibility: "facilityOnly",
      isPublished: false,
      lessons: [{ id: "draft-lesson", title: "Draft lesson", content: "Preview" }],
      liveSessions: [
        {
          sourceSessionId: "draft-live",
          title: "Draft live",
          scheduledStart: "2026-09-10T16:00:00.000Z"
        }
      ],
      permissions: {
        canEditCourse: true,
        canEditLessons: true,
        canSetPrice: true,
        canPublish: true,
        canUnpublish: false,
        canArchive: true
      }
    };
    const deleteLesson = jest.fn().mockResolvedValue({
      ...facilityCourse,
      lessons: []
    });
    const facilityApi = {
      get: jest.fn().mockResolvedValue(facilityCourse),
      update: jest.fn(),
      publish: jest.fn(),
      unpublish: jest.fn(),
      archive: jest.fn(),
      deleteLesson
    };
    const screen = render(
      <CourseDetailScreen
        route={{ params: { id: "facility-draft-delete", course: facilityCourse } }}
        facilityWorkspace={{
          facilityId: "facility-1",
          role: "OWNER",
          limits: { maxLessonsPerCourse: 100 },
          api: facilityApi
        }}
      />
    );

    expect(await screen.findByText("Facility Draft Delete")).toBeTruthy();
    expect(screen.queryByText("Your progress")).toBeNull();
    expect(screen.queryByRole("button", { name: "RSVP to Draft live" })).toBeNull();
    fireEvent.press(screen.getByRole("button", { name: "Open lesson Draft lesson" }));
    expect(await screen.findByText("Preview")).toBeTruthy();
    expect(screen.queryByLabelText("Private lesson notes")).toBeNull();
    expect(screen.queryByText("Mark Complete")).toBeNull();

    fireEvent.press(screen.getByRole("button", { name: "Delete lesson Draft lesson" }));
    expect(deleteLesson).not.toHaveBeenCalled();
    fireEvent.press(
      screen.getByRole("button", { name: "Confirm delete lesson Draft lesson" })
    );
    await waitFor(() =>
      expect(deleteLesson).toHaveBeenCalledWith("facility-draft-delete", "draft-lesson")
    );
  });

  it("keeps a Facility-mode generic course route learner-only without a scoped adapter", async () => {
    mockEntitlements.mode = "facility";
    Object.assign(mockLearningAccess, {
      canViewCourses: true,
      canCreateCourses: true,
      canSellPaidCourses: true,
      canPublishCourses: true,
      canViewCourseAnalytics: true
    });
    mockGetEnrollmentStatus.mockResolvedValue({ enrolled: false });
    mockGetCoursePaymentStatus.mockResolvedValue({
      paymentStatus: "not_started",
      refundStatus: "none",
      disputeStatus: "none"
    });
    mockGetCourse.mockResolvedValue({
      id: "generic-owner-course",
      title: "Generic Owner Projection",
      creator: "learner-1",
      _viewerOwnsCourse: true,
      sourceType: "facility_course",
      authoringSource: "facility_workspace",
      facilityId: "former-facility",
      priceCents: 500,
      visibility: "public",
      isPublished: true,
      lessons: [{ id: "generic-lesson", title: "Generic lesson", content: "Ready" }]
    });

    const screen = render(
      <CourseDetailScreen route={{ params: { id: "generic-owner-course" } }} />
    );

    expect(await screen.findByText("Generic Owner Projection")).toBeTruthy();
    expect(screen.queryByText("Creator pricing")).toBeNull();
    expect(screen.queryByText("Add Lesson")).toBeNull();
    expect(screen.queryByLabelText("Edit lesson Generic lesson")).toBeNull();
    expect(screen.queryByText("Publish Course")).toBeNull();
    expect(screen.queryByText("Archive draft course")).toBeNull();
    expect(screen.getByText("Start Checkout")).toBeTruthy();
    expect(
      screen.getByRole("button", {
        name: "Lesson Generic lesson locked until payment is confirmed"
      })
    ).toBeDisabled();
    expect(mockUpdateCourse).not.toHaveBeenCalled();
    expect(mockPublishCourse).not.toHaveBeenCalled();
  });

  it("invokes the embedded archive callback only after a Facility archive succeeds", async () => {
    const facilityCourse = {
      id: "facility-archive-success",
      facilityId: "facility-1",
      authoringSource: "facility_workspace",
      title: "Facility Archive Success",
      visibility: "facilityOnly",
      isPublished: false,
      lessons: [{ id: "archive-lesson", title: "Archive lesson" }],
      permissions: {
        canEditCourse: true,
        canEditLessons: true,
        canSetPrice: true,
        canPublish: true,
        canUnpublish: false,
        canArchive: true
      }
    };
    let resolveArchive: (value: any) => void = () => {};
    const archive = jest.fn(
      () =>
        new Promise((resolve) => {
          resolveArchive = resolve;
        })
    );
    const onArchived = jest.fn();
    const screen = render(
      <CourseDetailScreen
        route={{ params: { id: facilityCourse.id, course: facilityCourse } }}
        facilityWorkspace={{
          facilityId: "facility-1",
          role: "OWNER",
          limits: { maxLessonsPerCourse: 100 },
          api: {
            get: jest.fn().mockResolvedValue(facilityCourse),
            archive
          }
        }}
        onArchived={onArchived}
      />
    );

    expect(await screen.findByText("Facility Archive Success")).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: "Archive draft course" }));
    fireEvent.press(screen.getByRole("button", { name: "Confirm archive course" }));

    await waitFor(() => expect(archive).toHaveBeenCalledWith(facilityCourse.id));
    expect(onArchived).not.toHaveBeenCalled();
    expect(mockReplace).not.toHaveBeenCalled();

    await act(async () => {
      resolveArchive({ archived: true });
    });

    await waitFor(() => expect(onArchived).toHaveBeenCalledTimes(1));
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("retains the Facility course and does not navigate when archive fails", async () => {
    const facilityCourse = {
      id: "facility-archive-failure",
      facilityId: "facility-1",
      authoringSource: "facility_workspace",
      title: "Facility Archive Failure",
      visibility: "facilityOnly",
      isPublished: false,
      lessons: [{ id: "archive-lesson", title: "Archive lesson" }],
      permissions: {
        canEditCourse: true,
        canEditLessons: true,
        canSetPrice: true,
        canPublish: true,
        canUnpublish: false,
        canArchive: true
      }
    };
    const onArchived = jest.fn();
    const screen = render(
      <CourseDetailScreen
        route={{ params: { id: facilityCourse.id, course: facilityCourse } }}
        facilityWorkspace={{
          facilityId: "facility-1",
          role: "OWNER",
          limits: { maxLessonsPerCourse: 100 },
          api: {
            get: jest.fn().mockResolvedValue(facilityCourse),
            archive: jest.fn().mockRejectedValue(new Error("Archive blocked"))
          }
        }}
        onArchived={onArchived}
      />
    );

    expect(await screen.findByText("Facility Archive Failure")).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: "Archive draft course" }));
    fireEvent.press(screen.getByRole("button", { name: "Confirm archive course" }));

    expect(await screen.findByText("Archive blocked")).toBeTruthy();
    expect(screen.getByText("Facility Archive Failure")).toBeTruthy();
    expect(screen.getByText("Archive this private draft course?")).toBeTruthy();
    expect(onArchived).not.toHaveBeenCalled();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("uses the standalone catalog navigation fallback after a successful archive", async () => {
    Object.assign(mockLearningAccess, {
      canCreateCourses: true,
      canPublishCourses: true
    });
    mockGetCourse.mockResolvedValue({
      id: "course-owner",
      title: "Owner Draft",
      creator: "learner-1",
      _viewerOwnsCourse: true,
      isPublished: false,
      lessons: [{ id: "owner-lesson", title: "Owner lesson" }]
    });

    const screen = render(
      <CourseDetailScreen route={{ params: { id: "course-owner" } }} />
    );

    await waitFor(() => expect(screen.getByText("Owner Draft")).toBeTruthy());
    fireEvent.press(screen.getByRole("button", { name: "Archive draft course" }));
    expect(screen.getByText("Archive this private draft course?")).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: "Confirm archive course" }));

    await waitFor(() => expect(mockArchiveCourse).toHaveBeenCalledWith("course-owner"));
    expect(mockReplace).toHaveBeenCalledWith("/home/personal/courses");
  });

  it.each(["gift", "purchase", "waiting", "unavailable", "refunded"])(
    "checks access and purchase evidence separately on a closed course for %s",
    async (kind) => {
      const purchase = kind === "purchase" || kind === "refunded";
      const active = kind !== "refunded";
      mockGetCourse.mockResolvedValue(
        publishedCourse({
          access: "paid", salesClosed: true, priceCents: 100, _viewerHasAccess: active,
          lessons: active ? freeCourse.lessons : []
        })
      );
      mockGetEnrollmentStatus.mockResolvedValue({ enrolled: active });
      const state = kind === "purchase" ? "paid" : kind === "refunded" ? "refunded"
        : kind === "waiting" ? "pending" : "not_started";
      if (kind === "unavailable") {
        mockGetCoursePaymentStatus.mockRejectedValue(new Error("Status unavailable"));
      } else {
        mockGetCoursePaymentStatus.mockResolvedValue({
          enrolled: active, isEnrolled: active, paymentStatus: state,
          checkoutStatus: purchase ? "recorded" : kind === "waiting" ? "open" : "not_started",
          recordId: purchase ? "507f191e810c19729de86001" : null,
          refundStatus: kind === "refunded" ? "refunded" : "none", disputeStatus: "none"
        });
      }
      const screen = render(
        <CourseDetailScreen route={{ params: { id: publicCourseId, checkout: "success" } }} />
      );
      await screen.findByText(/New enrollment and gift purchases are closed/, {}, { timeout: 7000 });
      await waitFor(() => expect(mockGetCoursePaymentStatus).toHaveBeenCalledTimes(2));
      if (active) {
        expect(screen.getByText("Enrolled")).toBeTruthy();
        expect(screen.getByLabelText("Open lesson Build the mix")).toBeTruthy();
      }
      if (purchase) {
        expect(screen.getByText("Refunds and payment support")).toBeTruthy();
      } else {
        expect(screen.queryByText("Refunds and payment support")).toBeNull();
      }
      if (kind === "purchase") {
        expect(screen.getByText(/Payment confirmed/)).toBeTruthy();
      } else {
        expect(screen.queryByText(/Payment confirmed|Payment submitted/)).toBeNull();
        if (active) expect(screen.getByText(/Course access confirmed/)).toBeTruthy();
      }
      if (kind === "unavailable" || kind === "waiting") {
        expect(screen.getByText("Refresh Status")).toBeTruthy();
      }
      expect(screen.queryByText("Start Checkout")).toBeNull();
      expect(mockStartCourseCheckout).not.toHaveBeenCalled();
      expect(mockOpenCourseDispute).not.toHaveBeenCalled();
      expect(mockRequestCourseRefund).not.toHaveBeenCalled();
    }
  );

  describe.each(["closed", "open"])("%s course late enrollment", (state) => {
    const closed = state === "closed";
    const preview = publishedCourse({
      ...(closed ? { salesClosed: true } : {}),
      access: "paid",
      priceCents: 100,
      _viewerHasAccess: false,
      lessons: [{ title: "Build the mix", order: 0 }],
      documents: [],
      liveSessions: []
    });
    const full = {
      ...preview,
      _viewerHasAccess: true,
      documents: freeCourse.documents,
      lessons: [{ ...freeCourse.lessons[0], pdfUrl: "https://example.com/lesson.pdf" }]
    };
    const route = { params: { id: publicCourseId, checkout: "success" } };
    const paid = { paymentStatus: "paid", recordId: "507f191e810c19729de86001" };

    async function checkAvailability(screen: ReturnType<typeof render>) {
      await screen.findByText("Purchase Status", {}, { timeout: 7000 });
      const notice = screen.queryByText(/New enrollment and gift purchases are closed/);
      if (closed) expect(notice).toBeTruthy();
      else expect(notice).toBeNull();
    }

    beforeEach(() => {
      mockGetCourse.mockReset().mockResolvedValue(full).mockResolvedValueOnce(preview);
      mockGetCourseLearnerNotes.mockResolvedValueOnce({ notes: [] });
      mockGetEnrollmentStatus.mockResolvedValueOnce({ enrolled: false });
      mockGetCoursePaymentStatus
        .mockResolvedValue(paid)
        .mockResolvedValueOnce({ paymentStatus: "pending" });
    });

    it.each(["automatic", "manual"])("recovers the actual lesson on %s refresh", async (mode) => {
      if (mode === "manual") {
        mockGetEnrollmentStatus.mockResolvedValueOnce({ enrolled: false });
        mockGetCoursePaymentStatus.mockResolvedValueOnce({ paymentStatus: "pending" });
      }
      const screen = render(<CourseDetailScreen route={route} />);
      await checkAvailability(screen);
      if (mode === "manual") {
        await screen.findByText(/Course access is unconfirmed/, {}, { timeout: 7000 });
        expect(screen.queryByText("Worksheet")).toBeNull();
        expect(mockGetCourse).toHaveBeenCalledTimes(1);
        expect(screen.queryByText("Start Checkout")).toBeNull();
        fireEvent.press(screen.getByText("Refresh Status"));
      }
      await screen.findByText(/Payment confirmed/, {}, { timeout: 7000 });
      expect(screen.getByText("Worksheet")).toBeTruthy();
      expect(mockGetCourse.mock.calls).toEqual([[publicCourseId], [publicCourseId]]);
      expect(mockGetCourseLearnerNotes.mock.calls).toEqual([[publicCourseId], [publicCourseId]]);
      fireEvent.press(screen.getByLabelText("Open lesson Build the mix"));
      await screen.findByText("Mix it.");
      expect(screen.getByLabelText("Open PDF lesson")).toBeTruthy();
      expect(screen.getByDisplayValue("Existing note")).toBeTruthy();
      expect(screen.queryByText(/Course access is unconfirmed/)).toBeNull();
      expect(mockEnrollInCourse).not.toHaveBeenCalled();
      expect(mockStartCourseCheckout).not.toHaveBeenCalled();
    });

    it.each(["failure", "preview", "wrong course"])(
      "keeps the preview locked after %s and permits a fresh read",
      async (kind) => {
        if (kind === "failure") mockGetCourse.mockRejectedValueOnce(new Error("Offline"));
        else {
          mockGetCourse.mockResolvedValueOnce(
            kind === "preview" ? preview : { ...full, id: secondPublicCourseId }
          );
        }
        const screen = render(<CourseDetailScreen route={route} />);
        await checkAvailability(screen);
        await screen.findByText(/Course access is unconfirmed/, {}, { timeout: 7000 });
        expect(screen.queryByText(/Payment confirmed|Course access confirmed/)).toBeNull();
        expect(screen.queryByText("Worksheet")).toBeNull();
        expect(screen.queryByLabelText("Open lesson Build the mix")).toBeNull();
        expect(screen.queryByText("Start Checkout")).toBeNull();
        fireEvent.press(screen.getByText("Refresh Status"));
        await screen.findByText("Worksheet");
        expect(screen.getByLabelText("Open lesson Build the mix")).toBeTruthy();
        expect(mockGetCourse).toHaveBeenCalledTimes(3);
        expect(mockEnrollInCourse).not.toHaveBeenCalled();
        expect(mockStartCourseCheckout).not.toHaveBeenCalled();
      }
    );

    if (!closed) it("holds a first purchase button through active status and failed detail recovery", async () => {
      const late = deferred();
      mockGetCourse.mockReturnValueOnce(late.promise);
      const screen = render(<CourseDetailScreen route={{ params: { id: publicCourseId } }} />);
      let button: any = await screen.findByText("Start Checkout", {}, { timeout: 7000 });
      while (button && typeof button.props.onPress !== "function") button = button.parent;
      const savedHandler = button?.props.onPress;
      expect(savedHandler).toEqual(expect.any(Function));
      fireEvent.press(screen.getByText("Refresh Status"));
      await waitFor(() => expect(mockGetCourse).toHaveBeenCalledTimes(2));
      expect(screen.queryByText("Start Checkout")).toBeNull();
      expect(screen.queryByLabelText("Open lesson Build the mix")).toBeNull();
      await act(async () => {
        await savedHandler();
        late.resolve(preview);
        await late.promise;
      });
      await screen.findByText(/Course access is unconfirmed/);
      expect(screen.queryByText("Start Checkout")).toBeNull();
      await act(async () => { await savedHandler(); });
      fireEvent.press(screen.getByText("Refresh Status"));
      await screen.findByText("Worksheet");
      expect(screen.getByLabelText("Open lesson Build the mix")).toBeTruthy();
      expect(screen.queryByText("Start Checkout")).toBeNull();
      expect(mockStartCourseCheckout).not.toHaveBeenCalled();
      expect(mockEnrollInCourse).not.toHaveBeenCalled();
    });

    it.each(["sign-out", "newer status"])(
      "ignores an outstanding lesson response after %s",
      async (reason) => {
        const late = deferred();
        mockGetCourse.mockReturnValueOnce(late.promise);
        const screen = render(<CourseDetailScreen route={route} />);
        await checkAvailability(screen);
        await waitFor(() => expect(mockGetCourse).toHaveBeenCalledTimes(2), { timeout: 7000 });
        expect(screen.queryByText(/Payment confirmed/)).toBeNull();
        if (reason === "sign-out") {
          signOut();
          mockGetCourse.mockResolvedValue(preview);
          screen.rerender(<CourseDetailScreen route={route} />);
          await screen.findByLabelText("Sign in to continue with this course");
        } else {
          mockGetEnrollmentStatus.mockResolvedValueOnce({ enrolled: false });
          mockGetCoursePaymentStatus.mockResolvedValueOnce({ paymentStatus: "pending" });
          fireEvent.press(screen.getByText("Refresh Status"));
          await screen.findByText(/Course access is unconfirmed/, {}, { timeout: 7000 });
        }
        await act(async () => {
          late.resolve(full);
          await late.promise;
        });
        expect(screen.queryByText(/Payment confirmed|Course access confirmed/)).toBeNull();
        expect(screen.queryByLabelText("Open lesson Build the mix")).toBeNull();
        expect(screen.queryByText("Worksheet")).toBeNull();
        expect(mockEnrollInCourse).not.toHaveBeenCalled();
        expect(mockStartCourseCheckout).not.toHaveBeenCalled();
      }
    );
  });

  describe("catalog checkout target", () => {
    const courseA = publishedCourse({
      title: "Garden design", priceCents: 1800, access: "paid", _viewerHasAccess: true
    });
    const courseB = publishedCourse({
      id: secondPublicCourseId, title: "Garden planning", priceCents: 1900, access: "paid",
      _viewerHasAccess: false, documents: [], lessons: [{ title: "A garden plan", order: 0 }]
    });
    const paid = { enrolled: true, paymentStatus: "paid", recordId: "507f191e810c19729de86001" };
    const unpaid = { enrolled: false, paymentStatus: "not_started", recordId: null };

    beforeEach(() => {
      mockReadPendingCourse.mockResolvedValue({ kind: "course", itemId: publicCourseId });
      mockApiRequest.mockImplementation(async (path: string) =>
        path === "/api/courses" ? [courseA, courseB] : []
      );
      mockGetCourse.mockImplementation(async (id: string) =>
        id === publicCourseId ? courseA : courseB
      );
      mockGetCoursePaymentStatus.mockImplementation(async (id: string) =>
        id === publicCourseId ? paid : unpaid
      );
      mockGetEnrollmentStatus.mockImplementation(async (id: string) => ({
        enrolled: id === publicCourseId
      }));
    });

    afterEach(() => {
      mockCatalogParams = {};
    });

    it.each([
      ["direct", "success"],
      ["direct", "canceled"],
      ["recovered", "success"],
      ["recovered", "canceled"]
    ])("isolates a %s %s return while URL replacement is pending", async (source, checkout) => {
      mockCatalogParams = source === "direct" ? { course: publicCourseId, checkout } : { checkout };
      const screen = render(<CoursesScreen />);
      await screen.findByText(
        checkout === "success" ? /Payment confirmed/ : /Checkout was canceled/,
        {}, { timeout: 7000 }
      );
      expect(screen.getByLabelText("Selected course " + publicCourseId)).toBeTruthy();
      if (source === "direct") expect(mockReadPendingCourse).not.toHaveBeenCalled();
      else expect(mockReadPendingCourse).toHaveBeenCalledWith("course", mockViewerId);
      expect(mockGetCoursePaymentStatus.mock.calls).toEqual(
        checkout === "success" ? [[publicCourseId], [publicCourseId]] : [[publicCourseId]]
      );

      // Hold the old params until after the next card is selected.
      fireEvent.press(screen.getByText("Back to courses"));
      expect(mockReplace).toHaveBeenCalledWith("/courses");
      fireEvent.press(await screen.findByText(courseB.title));
      await screen.findByText("Purchase Status");
      expect(screen.getByLabelText("Selected course " + secondPublicCourseId)).toBeTruthy();
      expect(screen.getByText("Start Checkout")).toBeTruthy();
      expect(screen.queryByText(/Payment confirmed|Checkout was canceled|Course access is unconfirmed/)).toBeNull();
      expect(mockGetCoursePaymentStatus.mock.calls.filter(([id]) => id === secondPublicCourseId))
        .toEqual([[secondPublicCourseId]]);
      expect(mockStartCourseCheckout).not.toHaveBeenCalled();
      expect(mockEnrollInCourse).not.toHaveBeenCalled();
    });

    it.each(["success", "canceled"])(
      "ignores a new URL for B while A is still mounted on %s",
      async (checkout) => {
        mockCatalogParams = { courseId: publicCourseId };
        const screen = render(<CoursesScreen />);
        await screen.findByText("Purchase Status", {}, { timeout: 7000 });
        mockCatalogParams = { course: secondPublicCourseId, checkout };
        await act(async () => {
          screen.rerender(<CoursesScreen />);
        });
        expect(screen.getByLabelText("Selected course " + publicCourseId)).toBeTruthy();
        expect(screen.queryByText(/Payment confirmed|Checkout was canceled/)).toBeNull();
        expect(mockGetCoursePaymentStatus.mock.calls).toEqual([[publicCourseId]]);
        expect(mockStartCourseCheckout).not.toHaveBeenCalled();
      }
    );

    it("recognizes a real success return to the second paid course", async () => {
      mockCatalogParams = { course: secondPublicCourseId, checkout: "success" };
      const screen = render(<CoursesScreen />);
      await screen.findByText(/Course access is unconfirmed/, {}, { timeout: 7000 });
      expect(screen.getByLabelText("Selected course " + secondPublicCourseId)).toBeTruthy();
      expect(screen.queryByText("Start Checkout")).toBeNull();
      expect(mockGetCoursePaymentStatus.mock.calls).toEqual([[secondPublicCourseId], [secondPublicCourseId]]);
      expect(mockReadPendingCourse).not.toHaveBeenCalled();
      expect(mockStartCourseCheckout).not.toHaveBeenCalled();
    });
  });
});
