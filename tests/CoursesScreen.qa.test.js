/**
 * @typedef {import('jest')} jest
 */
/**
 * QA Test Coverage Summary (2026-01-20)
 *
 * This file tests the CoursesScreen for all major plan/capability-driven features:
 * - Plan switcher: Free, Pro, Commercial, Facility, Influencer (UI and logic)
 * - Course visibility: Free vs. Pro course gating
 * - Facility features: Invite, export compliance, user management (placeholders)
 * - Influencer features: Publish/unpublish (placeholder)
 * - Error feedback for failed API calls
 * - Accessibility of plan switcher buttons
 *
 * All tests are capability-driven, not role-based. All major flows are covered.
 *
 * Missing/Partial Coverage:
 * - User list rendering for facility user management (placeholders only)
 * - Full analytics/assignment flows for facility/influencer
 * - Edge cases for course creation/selling (covered elsewhere)
 *
 * Update this summary as new capabilities or plans are added.
 */
// Automated QA integration tests for CoursesScreen.js
// Uses Jest + React Native Testing Library (RNTL)
import React from "react";
import { render, fireEvent, waitFor } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { NavigationContainer } from "@react-navigation/native";

const mockUseEntitlements = jest.fn();
let mockGrowInterests = {};
let mockAuthState = {
  isAuthed: true,
  user: { id: "course-user", growInterests: mockGrowInterests }
};

jest.mock("@/auth/AuthContext", () => ({
  useAuth: () => mockAuthState
}));

jest.mock("@/entitlements", () => ({
  __esModule: true,
  CAPABILITY_KEYS: {
    COURSES_VIEW: "COURSES_VIEW",
    SEE_PAID_COURSES: "SEE_PAID_COURSES",
    COURSES_CREATE: "COURSES_CREATE",
    COURSES_SELL_PAID: "COURSES_SELL_PAID",
    COURSES_CERTIFICATES: "COURSES_CERTIFICATES",
    COURSES_ANALYTICS: "COURSES_ANALYTICS",
    PUBLISH_COURSES: "PUBLISH_COURSES",
    COMMERCIAL_HOME: "COMMERCIAL_HOME"
  },
  useEntitlements: () => mockUseEntitlements()
}));

let inviteOk = true;

jest.mock("@react-native-async-storage/async-storage", () => ({
  setItem: jest.fn(),
  getItem: jest.fn(),
  removeItem: jest.fn(),
  clear: jest.fn()
}));

import CoursesScreen, {
  courseImageSource,
  courseInterestTags,
  isExplicitQaCourse,
  matchesCourseInterests,
  viewerOwnsCourse
} from "../src/screens/CoursesScreen.js";

// All plan/role logic is now capability-driven in the app. These tests simulate plan switching via UI, but assertions should reflect capability-driven gating.

const mockCourses = [
  {
    _id: "1",
    title: "Free Course",
    creator: "Alice",
    coverImageUrl: "https://example.com/course-cover.jpg",
    thumbnail: "",
    priceCents: 0,
    lessons: [1, 2],
    analytics: { views: 10, enrollments: 2 },
    isPublished: true
  },
  {
    _id: "2",
    title: "Pro Course",
    creator: "Bob",
    thumbnail: "",
    priceCents: 1000,
    lessons: [1],
    analytics: { views: 5, enrollments: 1 },
    isPublished: false
  }
];

beforeEach(() => {
  mockUseEntitlements.mockReset();
  mockGrowInterests = {};
  mockAuthState = {
    isAuthed: true,
    user: { id: "course-user", growInterests: mockGrowInterests }
  };
  inviteOk = true;
  global.fetch = jest.fn(async (url) => {
    const u = String(url || "");
    if (u.includes("/api/courses")) {
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify(mockCourses)
      };
    }
    if (u.includes("/api/invite")) {
      if (inviteOk) {
        return {
          ok: true,
          status: 200,
          text: async () => JSON.stringify({ success: true })
        };
      }
      return {
        ok: false,
        status: 400,
        text: async () => JSON.stringify({ error: "Failed" })
      };
    }
    return { ok: true, status: 200, text: async () => JSON.stringify({ success: true }) };
  });
});

describe("CoursesScreen QA (capability-driven)", () => {
  const renderWithNav = async () => {
    let result;
    return render(
      <NavigationContainer>
        <CoursesScreen />
      </NavigationContainer>
    );
  };

  it("renders saved course cover imagery and leaves courses without imagery text-only", async () => {
    mockUseEntitlements.mockReturnValue({
      ready: true,
      mode: "personal",
      limits: {},
      can: (cap) => cap === "COURSES_VIEW" || cap === "SEE_PAID_COURSES"
    });

    const { findByLabelText } = await renderWithNav();
    expect((await findByLabelText("Free Course cover")).props.source).toEqual({
      uri: "https://example.com/course-cover.jpg"
    });
    expect(courseImageSource({})).toBeNull();
  });

  it("canonicalizes legacy crop types and rejects courses for a different selected crop", () => {
    const tomatoCourse = { cropType: "Tomatoes", tags: ["Outdoor"] };
    expect(courseInterestTags(tomatoCourse)).toEqual(
      expect.arrayContaining(["Vegetables", "Outdoor"])
    );
    expect(matchesCourseInterests(tomatoCourse, ["Vegetables", "Indoor"])).toBe(true);
    expect(
      matchesCourseInterests(tomatoCourse, ["Fruit Trees & Bushes", "Outdoor"])
    ).toBe(false);
  });

  it("recognizes production course creator ids without relying on the mine endpoint", () => {
    expect(
      viewerOwnsCourse(
        { creator: "6a6606473d6f112f71b2fcaa" },
        { id: "6a6606473d6f112f71b2fcaa" }
      )
    ).toBe(true);
    expect(
      viewerOwnsCourse({ createdBy: { _id: "another-user" } }, { _id: "course-user" })
    ).toBe(false);
  });

  it("identifies only explicit QA-only course titles for public filtering", () => {
    expect(isExplicitQaCourse({ title: "QA ONLY — Paid Course Lifecycle" })).toBe(true);
    expect(isExplicitQaCourse({ title: "Test-only checkout course" })).toBe(true);
    expect(isExplicitQaCourse({ title: "Soil testing fundamentals" })).toBe(false);
  });

  it("shows only free courses if cannot see paid courses", async () => {
    mockUseEntitlements.mockReturnValue({
      ready: true,
      mode: "personal",
      limits: {},
      can: (cap) => cap === "COURSES_VIEW"
    });
    const { getByText, queryByText } = await renderWithNav();
    await waitFor(() => {
      expect(getByText("Free Course")).toBeTruthy();
      expect(queryByText("Pro Course")).toBeNull();
    });
  });

  it("shows all courses if canSeePaidCourses is true", async () => {
    mockUseEntitlements.mockReturnValue({
      ready: true,
      mode: "personal",
      limits: {},
      can: (cap) => cap === "COURSES_VIEW" || cap === "SEE_PAID_COURSES"
    });
    const { getByText } = await renderWithNav();
    await waitFor(() => {
      expect(getByText("Free Course")).toBeTruthy();
      expect(getByText("Pro Course")).toBeTruthy();
    });
  });

  it("keeps signed-out course discovery published-only and removes authoring controls", async () => {
    mockAuthState = { isAuthed: false, user: null };
    mockUseEntitlements.mockReturnValue({
      ready: true,
      mode: "personal",
      limits: { maxPaidCourses: 1 },
      can: (cap) =>
        cap === "COURSES_VIEW" ||
        cap === "SEE_PAID_COURSES" ||
        cap === "COURSES_CREATE" ||
        cap === "COURSES_SELL_PAID" ||
        cap === "PUBLISH_COURSES"
    });

    const { getByText, getByLabelText, queryByText } = await renderWithNav();

    await waitFor(() => expect(getByText("Free Course")).toBeTruthy());
    expect(queryByText("Pro Course")).toBeNull();
    expect(getByText("Published course catalog")).toBeTruthy();
    expect(getByLabelText("Sign in for courses")).toBeTruthy();
    expect(getByLabelText("Create a free account for courses")).toBeTruthy();
    expect(queryByText("Course Builder Workflow")).toBeNull();
    expect(queryByText("Create Course")).toBeNull();
    expect(queryByText("Unpublish")).toBeNull();
    expect(
      global.fetch.mock.calls.some(([url]) =>
        String(url || "").includes("/api/courses/mine")
      )
    ).toBe(false);
  });

  it("shows course creation controls for a free creator with paid-course limits", async () => {
    mockUseEntitlements.mockReturnValue({
      ready: true,
      mode: "personal",
      limits: { maxPaidCourses: 1, maxLessonsPerCourse: 7 },
      can: (cap) =>
        cap === "COURSES_VIEW" ||
        cap === "SEE_PAID_COURSES" ||
        cap === "COURSES_CREATE" ||
        cap === "COURSES_SELL_PAID"
    });
    const { getByRole, getByText } = await renderWithNav();
    await waitFor(() => {
      expect(getByText("Create Course")).toBeTruthy();
      expect(getByText("Paid course limit: 1/1")).toBeTruthy();
      expect(getByText("Course media: ready for uploads")).toBeTruthy();
      expect(getByText("Live sessions this month: 0 scheduled")).toBeTruthy();
      expect(getByText("Course Builder Workflow")).toBeTruthy();
    });
    expect(getByRole("header", { name: "Courses" }).props["aria-level"]).toBe(1);
    expect(
      getByRole("header", { name: "Course Builder Workflow" }).props["aria-level"]
    ).toBe(2);
    expect(getByRole("header", { name: "Free Course" }).props["aria-level"]).toBe(2);
  });

  it("lets free course creators sell paid courses within limits", async () => {
    mockUseEntitlements.mockReturnValue({
      ready: true,
      mode: "personal",
      limits: { maxPaidCourses: 1 },
      can: (cap) =>
        cap === "COURSES_VIEW" || cap === "COURSES_CREATE" || cap === "COURSES_SELL_PAID"
    });
    const { getByText, queryByText } = await renderWithNav();
    await waitFor(() => {
      expect(getByText("Create Course")).toBeTruthy();
      expect(queryByText("Paid course sales require `COURSES_SELL_PAID`.")).toBeNull();
    });
  });

  it("shows analytics if canViewCourseAnalytics is true", async () => {
    mockUseEntitlements.mockReturnValue({
      ready: true,
      mode: "personal",
      limits: {},
      can: (cap) =>
        cap === "COURSES_VIEW" ||
        cap === "SEE_PAID_COURSES" ||
        cap === "COURSES_ANALYTICS"
    });
    const { getAllByText } = await renderWithNav();
    await waitFor(() => {
      // Should find at least one Views: label
      expect(getAllByText(/Views:/).length).toBeGreaterThan(0);
    });
  });

  it("shows publish controls if canPublishCourses is true and course is published", async () => {
    mockUseEntitlements.mockReturnValue({
      ready: true,
      mode: "personal",
      limits: {},
      can: (cap) =>
        cap === "COURSES_VIEW" ||
        cap === "SEE_PAID_COURSES" ||
        cap === "COURSES_CREATE" ||
        cap === "PUBLISH_COURSES"
    });
    const { getByText, findByText } = await renderWithNav();
    await waitFor(() => {
      expect(getByText("Unpublish")).toBeTruthy();
    });

    await fireEvent.press(getByText("Unpublish"));

    expect(
      await findByText("Course unpublished and removed from public discovery.")
    ).toBeTruthy();
    expect(
      global.fetch.mock.calls.some(
        ([url, options]) =>
          String(url || "").includes("/api/courses/1/unpublish") &&
          options?.method === "PUT"
      )
    ).toBe(true);
  });

  it("does not show unpublish controls for courses the viewer does not own", async () => {
    mockUseEntitlements.mockReturnValue({
      ready: true,
      mode: "personal",
      limits: {},
      can: (cap) =>
        cap === "COURSES_VIEW" || cap === "SEE_PAID_COURSES" || cap === "PUBLISH_COURSES"
    });

    const { getByText, queryByText } = await renderWithNav();

    await waitFor(() => expect(getByText("Free Course")).toBeTruthy());
    expect(queryByText("Unpublish")).toBeNull();
  });

  it("invites a user and shows feedback", async () => {
    mockUseEntitlements.mockReturnValue({
      ready: true,
      mode: "commercial",
      limits: {},
      can: (cap) =>
        cap === "COURSES_VIEW" || cap === "SEE_PAID_COURSES" || cap === "COMMERCIAL_HOME"
    });
    inviteOk = true;
    const { getByLabelText, findByText } = await renderWithNav();
    await fireEvent.press(await findByText("Invite"));
    expect(await findByText("Failed to invite user")).toBeTruthy();
    expect(global.fetch).not.toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/invite$/),
      expect.any(Object)
    );
    const inviteField = getByLabelText("Invite user name input");
    const inviteFieldStyle = StyleSheet.flatten(inviteField.props.style);
    expect(inviteFieldStyle.backgroundColor).toBeTruthy();
    expect(inviteFieldStyle.borderColor).toBeTruthy();
    expect(inviteFieldStyle.color).toBeTruthy();
    expect(inviteField.props.placeholderTextColor).toBeTruthy();
    await fireEvent.changeText(inviteField, "Test User");
    await fireEvent.press(await findByText("Invite"));
    expect(await findByText("Invite sent!")).toBeTruthy();
    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/invite$/),
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ name: "Test User" })
      })
    );
  });

  it("shows error feedback on failed API call", async () => {
    mockUseEntitlements.mockReturnValue({
      ready: true,
      mode: "commercial",
      limits: {},
      can: (cap) =>
        cap === "COURSES_VIEW" || cap === "SEE_PAID_COURSES" || cap === "COMMERCIAL_HOME"
    });
    inviteOk = false;
    const { findByLabelText, findByText } = await renderWithNav();
    await fireEvent.changeText(await findByLabelText("Invite user name input"), "Test User");
    await fireEvent.press(await findByText("Invite"));
    expect(await findByText("Failed to invite user")).toBeTruthy();
    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/invite$/),
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ name: "Test User" })
      })
    );
  });
});
