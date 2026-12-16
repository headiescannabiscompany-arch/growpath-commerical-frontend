import React from "react";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";

import FacilityProfileRoute from "@/app/home/facility/(tabs)/profile";
import { createCannabisContentControlStyles } from "@/components/account/CannabisContentControls";
import { getThemePalette } from "@/theme/appTheme";

const mockApiRequest = jest.fn();
const mockLogout = jest.fn();
const mockRetryMe = jest.fn();
const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockClearError = jest.fn();
const mockHandleApiError = jest.fn();
const mockUpdateNotificationPreferences = jest.fn();
const mockRouter = {
  push: (...args: any[]) => mockPush(...args),
  replace: (...args: any[]) => mockReplace(...args)
};
const mockAuth = {
  user: {
    id: "facility-user-1",
    email: "facility@example.com",
    displayName: "Facility Lead",
    role: "user"
  },
  logout: (...args: any[]) => mockLogout(...args),
  retryMe: (...args: any[]) => mockRetryMe(...args)
};
let mockFacilitySelection: {
  selectedId: string | null;
  selected?: Record<string, unknown>;
} = { selectedId: null };

jest.mock("expo-router", () => ({
  useRouter: () => mockRouter,
  usePathname: () => "/home/facility/profile",
  // FeedbackEntryCard uses Link; retain its child in this profile-focused harness.
  Link: ({ children }: { children: React.ReactNode }) => children
}));

jest.mock("@/components/ScreenBoundary", () => {
  const React = require("react");
  const { View } = require("react-native");
  return {
    ScreenBoundary: ({ children }: any) => React.createElement(View, null, children)
  };
});

jest.mock("@/components/InlineError", () => ({
  InlineError: () => null
}));

jest.mock("@/state/useFacility", () => ({
  useFacility: () => mockFacilitySelection
}));

jest.mock("@/api/apiRequest", () => ({
  apiRequest: (...args: any[]) => mockApiRequest(...args)
}));

jest.mock("@/api/users", () => ({
  updateNotificationPreferences: (...args: any[]) =>
    mockUpdateNotificationPreferences(...args)
}));

jest.mock("@/auth/AuthContext", () => ({
  useAuth: () => mockAuth
}));

jest.mock("@/entitlements", () => ({
  useEntitlements: () => ({
    plan: "facility",
    mode: "facility",
    facilityId: "facility-1",
    facilityRole: "admin"
  })
}));

jest.mock("@/hooks/useApiErrorHandler", () => ({
  useApiErrorHandler: () => ({
    error: null,
    clearError: mockClearError,
    handleApiError: mockHandleApiError
  })
}));

// The profile harness returns bare Link children. Only the feedback link renders
// a raw string in a native View; give that one link a native text host.
function withNativeFeedbackLink(run: () => Promise<void>) {
  return async () => {
    const router = jest.requireMock<typeof import("expo-router")>("expo-router");
    const { Text } = require("react-native") as Pick<typeof import("react-native"), "Text">;
    const originalLink = router.Link;
    const feedbackLink = jest.spyOn(router, "Link").mockImplementation((props) => {
      const { href, asChild, children, onPress, style } = props;
      if (href === "/feedback" && !asChild && children === "Share or manage feedback" && !onPress) {
        return React.createElement(Text, { accessibilityRole: "link", style }, children);
      }
      return React.createElement(originalLink, props);
    });
    try {
      await run();
    } finally {
      feedbackLink.mockRestore();
    }
  };
}

describe("FacilityProfileRoute", () => {
  beforeEach(() => {
    mockApiRequest.mockReset();
    mockLogout.mockReset();
    mockRetryMe.mockReset();
    mockPush.mockReset();
    mockReplace.mockReset();
    mockClearError.mockReset();
    mockHandleApiError.mockReset();
    mockUpdateNotificationPreferences.mockReset();
    mockUpdateNotificationPreferences.mockResolvedValue({});
    mockAuth.user.role = "user";
    mockFacilitySelection = { selectedId: null };
    mockApiRequest.mockImplementation((path: string) =>
      Promise.resolve(
        path === "/api/tokens/balance"
          ? { aiTokens: 100, maxTokens: 100, refreshCadence: "weekly" }
          : {}
      )
    );
  });

  it("uses the active Night palette for cannabis and parental controls", () => {
    const palette = getThemePalette("night", "dark");
    const styles = createCannabisContentControlStyles(palette);

    expect(styles.card.backgroundColor).toBe(palette.card);
    expect(styles.input.backgroundColor).toBe(palette.surface);
    expect(styles.input.color).toBe(palette.text);
    expect(styles.title.color).toBe(palette.text);
    expect(styles.actionText.color).toBe(palette.link);
  });

  it("shows workspace boundaries and opens account mode routes", withNativeFeedbackLink(async () => {
    const screen = await render(<FacilityProfileRoute />);

    expect(screen.getByText("Facility workspace")).toBeTruthy();
    expect(screen.getByText("Operational facility identity")).toBeTruthy();
    expect(screen.getByLabelText("Parental content control PIN").props).toMatchObject({
      autoComplete: "one-time-code",
      textContentType: "oneTimeCode",
      importantForAutofill: "no"
    });
    await fireEvent.press(screen.getByLabelText("Switch workspace mode"));
    await fireEvent.press(screen.getByLabelText("Open account profile"));
    await fireEvent.press(screen.getByLabelText("View facility plan and billing"));
    await fireEvent.press(screen.getByLabelText("View gifts purchased by this account"));
    await fireEvent.press(screen.getByLabelText("Log out"));

    expect(mockPush).toHaveBeenCalledWith("/account/mode");
    expect(mockPush).toHaveBeenCalledWith("/profile");
    expect(mockPush).toHaveBeenCalledWith("/home/facility/billing");
    expect(mockPush).toHaveBeenCalledWith("/account/sent-gifts");
    await waitFor(() => expect(mockLogout).toHaveBeenCalledTimes(1));
    expect(mockReplace).toHaveBeenCalledWith("/login");
    expect(screen.queryByText("Report Bug")).toBeNull();
    expect(screen.queryByLabelText("Open Admin Tools")).toBeNull();
    await waitFor(() =>
      expect(mockReplace).toHaveBeenCalledWith("/home/facility/select")
    );
  }));

  it("exposes platform administration to a platform admin", withNativeFeedbackLink(async () => {
    mockAuth.user.role = "admin";

    const screen = await render(<FacilityProfileRoute />);
    await fireEvent.press(screen.getByLabelText("Open Admin Tools"));

    expect(screen.getByText("Platform administration")).toBeTruthy();
    expect(mockPush).toHaveBeenCalledWith("/admin");
  }));

  it("shows the selected facility id when Viewer data has no facility record", withNativeFeedbackLink(async () => {
    mockFacilitySelection = { selectedId: "facility-1" };

    const screen = await render(<FacilityProfileRoute />);

    await waitFor(() => expect(screen.getByText("Selected facility")).toBeTruthy());
    expect(screen.getByText("facility-1")).toBeTruthy();
    expect(screen.queryByText(/Facility details are unavailable/)).toBeNull();
  }));

  it("announces profile loading and notification save state", async () => {
    const router = jest.requireMock<typeof import("expo-router")>("expo-router");
    const { Text } = require("react-native") as Pick<typeof import("react-native"), "Text">;
    const originalLink = router.Link;
    const feedbackLink = jest.spyOn(router, "Link").mockImplementation((props) => {
      const { href, asChild, children, onPress, style } = props;
      if (href === "/feedback" && !asChild && children === "Share or manage feedback" && !onPress) {
        return React.createElement(Text, { accessibilityRole: "link", style }, children);
      }
      return React.createElement(originalLink, props);
    });
    try {
      mockFacilitySelection = {
        selectedId: "facility-1",
        selected: { id: "facility-1", name: "Test Facility" }
      };
      let finishSave: (() => void) | undefined;
      mockUpdateNotificationPreferences.mockImplementation(
        () =>
          new Promise<void>((resolve) => {
            finishSave = resolve;
          })
      );

      let finishProfileRead!: (result: Record<string, never>) => void;
      const profileRead = new Promise<Record<string, never>>((resolve) => {
        finishProfileRead = resolve;
      });
      const readOtherPaths = mockApiRequest.getMockImplementation()!;
      mockApiRequest.mockImplementation((path: string, ...args: unknown[]) =>
        path === "/api/me" ? profileRead : readOtherPaths(path, ...args)
      );
      const screen = await render(<FacilityProfileRoute />);

      expect(screen.getByLabelText("Loading facility profile").props).toMatchObject({
        accessibilityRole: "progressbar",
        accessibilityLiveRegion: "polite"
      });

      await act(async () => {
        finishProfileRead({});
        await profileRead;
      });
      const save = await screen.findByLabelText("Save notification settings");
      await fireEvent.press(save);

      await waitFor(() =>
        expect(
          screen.getByLabelText("Save notification settings").props.accessibilityState
        ).toMatchObject({ disabled: true, busy: true })
      );
      await act(async () => { finishSave?.(); });

      const feedback = await screen.findByText("Notification settings saved.");
      expect(feedback.props.accessibilityLiveRegion).toBe("polite");
      expect(mockRetryMe).toHaveBeenCalledTimes(1);
      expect(
        screen.getByLabelText("Save notification settings").props.accessibilityState
      ).toMatchObject({ disabled: false, busy: false });
    } finally {
      feedbackLink.mockRestore();
    }
  });
});
