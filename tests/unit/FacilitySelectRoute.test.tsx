import React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";

import FacilitySelectRoute from "@/app/home/facility/select";

const mockApiRequest = jest.fn();
const mockHandleApiError = jest.fn();
const mockLogout = jest.fn();
const mockSession = {
  isAuthed: true,
  isHydrating: false,
  meStatus: "ready",
  token: "synthetic-session",
  user: { id: "synthetic-owner" },
  logout: mockLogout,
  setMode: jest.fn()
};
const mockReplace = jest.fn();
const mockPush = jest.fn();
const mockSelectFacility = jest.fn();
const mockFacilityStore = {
  selectedId: "facility-current",
  selectFacility: (...args: any[]) => mockSelectFacility(...args)
};
const mockApiErrorState = {
  error: null,
  clearError: jest.fn(),
  handleApiError: (...args: any[]) => mockHandleApiError(...args)
};

jest.mock("expo-router", () => ({
  useRouter: () => ({ replace: mockReplace, push: mockPush })
}));

jest.mock("@/components/ScreenBoundary", () => {
  const React = require("react");
  const { View } = require("react-native");
  return {
    ScreenBoundary: ({ children }: any) => React.createElement(View, null, children)
  };
});

jest.mock("@/components/InlineError", () => ({ InlineError: () => null }));

jest.mock("@/api/apiRequest", () => ({
  apiRequest: (...args: any[]) => mockApiRequest(...args)
}));

jest.mock("@/auth/AuthContext", () => ({
  useAuth: () => mockSession
}));

jest.mock("@/hooks/useApiErrorHandler", () => ({
  useApiErrorHandler: () => mockApiErrorState
}));

jest.mock("@/state/useFacility", () => ({
  useFacility: () => mockFacilityStore
}));

describe("FacilitySelectRoute", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockApiRequest.mockResolvedValue([
      { id: "facility-current", name: "Current Facility" },
      { id: "facility-next", name: "Next Facility" }
    ]);
    mockLogout.mockResolvedValue(undefined);
  });

  it("announces loading and exposes current and pending facility selection", async () => {
    const screen = render(<FacilitySelectRoute />);

    expect(screen.getByLabelText("Loading facilities").props).toMatchObject({
      accessibilityLiveRegion: "polite",
      accessibilityRole: "progressbar"
    });

    const current = await screen.findByLabelText("Select facility Current Facility");
    expect(current.props.accessibilityState).toMatchObject({ selected: true });

    const next = screen.getByLabelText("Select facility Next Facility");
    fireEvent.press(next);

    expect(mockSelectFacility).toHaveBeenCalledWith({
      id: "facility-next",
      name: "Next Facility"
    });
    expect(mockReplace).toHaveBeenCalledWith("/home/facility/dashboard");
    expect(
      screen.getByLabelText("Select facility Next Facility").props.accessibilityState
    ).toMatchObject({ busy: true, disabled: true, selected: false });
    expect(
      screen.getByLabelText("Select facility Current Facility").props.accessibilityState
    ).toMatchObject({ disabled: true, selected: true });
    screen.unmount();
  });

  for (const result of ["empty", "failed"] as const) {
    it("opens workspace choice without changing the signed-in session when the list is " + result, async () => {
      const failure = new Error("Synthetic read unavailable");
      if (result === "failed") mockApiRequest.mockRejectedValueOnce(failure);
      else mockApiRequest.mockResolvedValueOnce({ facilities: [] });
      const screen = render(<FacilitySelectRoute />);
      expect(screen.queryByLabelText("Switch workspace")).toBeNull();
      const choice = await screen.findByLabelText("Switch workspace");
      expect(screen.getByLabelText("Switch account")).toBeTruthy();
      if (result === "failed") {
        expect(mockHandleApiError).toHaveBeenCalledWith(failure);
        expect(screen.getByText("Couldn’t load your facilities.")).toBeTruthy();
        expect(screen.queryByText("No facility found.")).toBeNull();
      } else {
        expect(mockHandleApiError).not.toHaveBeenCalled();
        expect(screen.getByText("No facility found.")).toBeTruthy();
      }
      fireEvent.press(choice);
      expect(mockPush.mock.calls).toEqual([["/account/mode"]]);
      expect(mockReplace).not.toHaveBeenCalled();
      expect(mockLogout).not.toHaveBeenCalled();
      expect(mockSession.setMode).not.toHaveBeenCalled();
      expect(mockSession.token).toBe("synthetic-session");
      expect(mockSession.user.id).toBe("synthetic-owner");
      expect(mockSelectFacility).not.toHaveBeenCalled();
      expect(mockApiRequest.mock.calls).toEqual([["/api/facilities", { method: "GET" }]]);
      screen.unmount();
    });
  }

  it("disables workspace navigation during sign-out from an empty list", async () => {
    mockApiRequest.mockResolvedValueOnce([]);
    let finishLogout!: () => void;
    mockLogout.mockImplementationOnce(() => new Promise<void>(resolve => { finishLogout = resolve; }));
    const screen = render(<FacilitySelectRoute />);
    await screen.findByLabelText("Switch workspace");
    fireEvent.press(screen.getByLabelText("Switch account"));
    const choice = screen.getByLabelText("Switch workspace");
    expect(choice.props.accessibilityState.disabled).toBe(true);
    fireEvent.press(choice);
    expect(mockPush).not.toHaveBeenCalled();
    expect(mockLogout).toHaveBeenCalledTimes(1);
    finishLogout();
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/login"));
    screen.unmount();
  });

  it("prevents duplicate logout actions while logout is pending", async () => {
    let finishLogout: (() => void) | undefined;
    mockLogout.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          finishLogout = resolve;
        })
    );
    const screen = render(<FacilitySelectRoute />);
    const logout = screen.getByLabelText("Log out");

    fireEvent.press(logout);
    fireEvent.press(logout);

    expect(mockLogout).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText("Log out").props.accessibilityState).toMatchObject({
      busy: true,
      disabled: true
    });
    finishLogout?.();
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/login"));
    screen.unmount();
  });
});
