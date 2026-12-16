import React from "react";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import { findEventHandler } from "@testing-library/react-native/dist/events/propagation";
import { isInstanceMounted } from "@testing-library/react-native/dist/helpers/component-tree";

import FacilitySelectRoute from "@/app/home/facility/select";

const mockApiRequest = jest.fn();
const mockHandleApiError = jest.fn();
const mockLogout = jest.fn();
const mockReplace = jest.fn();
const mockPush = jest.fn();
const mockSelectFacility = jest.fn();
let mockParams: { reviewBilling?: string | string[] } = {};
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
  useLocalSearchParams: () => mockParams,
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
  useAuth: () => ({ logout: (...args: any[]) => mockLogout(...args) })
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
    mockParams = {};
    mockApiRequest.mockResolvedValue([
      { id: "facility-current", name: "Current Facility" },
      { id: "facility-next", name: "Next Facility" }
    ]);
    mockLogout.mockResolvedValue(undefined);
  });

  it("opens billing for the workspace explicitly selected from a billing review", async () => {
    mockParams = { reviewBilling: "1" };
    const screen = await render(<FacilitySelectRoute />);
    await fireEvent.press(await screen.findByLabelText("Select facility Next Facility"));

    expect(mockSelectFacility).toHaveBeenCalledWith({
      id: "facility-next",
      name: "Next Facility"
    });
    expect(mockReplace).toHaveBeenCalledWith("/home/facility/billing");
  });

  it("announces loading and exposes current and pending facility selection", async () => {
    const facilities = [
      { id: "facility-current", name: "Current Facility" },
      { id: "facility-next", name: "Next Facility" }
    ];
    let finishRead!: (value: typeof facilities) => void;
    mockApiRequest.mockReturnValueOnce(
      new Promise<typeof facilities>((resolve) => {
        finishRead = resolve;
      })
    );
    const screen = await render(<FacilitySelectRoute />);

    expect(screen.getByLabelText("Loading facilities").props).toMatchObject({
      accessibilityLiveRegion: "polite",
      accessibilityRole: "progressbar"
    });

    await act(async () => {
      finishRead(facilities);
    });
    const current = await screen.findByLabelText("Select facility Current Facility");
    expect(current.props.accessibilityState).toMatchObject({ selected: true });

    const next = screen.getByLabelText("Select facility Next Facility");
    await fireEvent.press(next);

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
    await screen.unmount();
  });

  it("prevents duplicate logout actions while logout is pending", async () => {
    let finishLogout: (() => void) | undefined;
    mockLogout.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          finishLogout = resolve;
        })
    );
    const screen = await render(<FacilitySelectRoute />);
    const logout = screen.getByLabelText("Log out");

    let firstPress: unknown;
    await act(() => {
      const handler = isInstanceMounted(logout)
        ? findEventHandler(logout, "press", { bubbles: true }).handler
        : null;
      if (!handler) throw new Error("Expected the enabled logout control.");
      firstPress = handler();
    });
    const duplicatePress = fireEvent.press(logout);

    expect(mockLogout).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText("Log out").props.accessibilityState).toMatchObject({
      busy: true,
      disabled: true
    });
    await act(async () => {
      finishLogout?.();
      await Promise.all([firstPress, duplicatePress]);
    });
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/login"));
    await screen.unmount();
  });
});
