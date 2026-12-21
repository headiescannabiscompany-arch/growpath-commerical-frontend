import React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import { LoginWorkspaceChoiceContent } from "@/app/account/workspace";

const mockEntitlements = jest.fn();
const mockSetMode = jest.fn();
const mockPreference = jest.fn();
const mockReplace = jest.fn();
const mockPush = jest.fn();

jest.mock("@/entitlements", () => ({
  CAPABILITY_KEYS: { FACILITY_ACCESS: "FACILITY_ACCESS" },
  useEntitlements: () => mockEntitlements()
}));
jest.mock("@/auth/AuthContext", () => ({ useAuth: () => ({ user: { role: "user" } }) }));
jest.mock("@/state/useAccountMode", () => ({
  useAccountMode: () => ({ setMode: mockSetMode })
}));
jest.mock("expo-router", () => ({
  useRouter: () => ({ replace: mockReplace, push: mockPush })
}));
jest.mock("@/components/layout/AppPage", () => {
  const React = require("react");
  const { View } = require("react-native");
  return ({ header, children }: any) => (
    <View>
      {header}
      {children}
    </View>
  );
});

describe("workspace choice after sign-in", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it.each([
    { commercial: true, facility: false, choice: "Commercial Brand", mode: "commercial" },
    { commercial: false, facility: true, choice: "Facility", mode: "facility" },
    { commercial: true, facility: true, choice: "Facility", mode: "facility" }
  ])("matches the available cards for Commercial $commercial and Facility $facility", async ({
    commercial,
    facility,
    choice,
    mode
  }) => {
    mockEntitlements.mockReturnValue({
      ready: true,
      mode: "personal",
      commercialWorkspaceAccess: commercial,
      facilityId: facility ? "test-room" : null,
      facilityRole: facility ? "VIEWER" : null,
      can: () => false,
      setPreferredMode: mockPreference
    });

    const view = await render(<LoginWorkspaceChoiceContent />);
    expect(view.getByRole("button", { name: "Continue as Personal" })).toBeTruthy();
    expect(Boolean(view.queryByRole("button", { name: "Manage Commercial Brand" }))).toBe(
      commercial
    );
    expect(Boolean(view.queryByRole("button", { name: "Manage Facility" }))).toBe(facility);
    const description = view.getByText(/Choose your individual Personal account/);
    expect(description).toHaveTextContent(/Personal/);
    if (commercial) expect(description).toHaveTextContent(/Commercial/);
    else expect(description).not.toHaveTextContent(/Commercial/);
    if (facility) expect(description).toHaveTextContent(/Facility/);
    else expect(description).not.toHaveTextContent(/Facility/);

    await fireEvent.press(view.getByRole("button", { name: "Manage " + choice }));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/home/" + mode));
    expect(mockReplace).toHaveBeenCalledTimes(1);
    expect(mockPreference).toHaveBeenCalledWith(mode);
    expect(mockSetMode).toHaveBeenCalledWith(mode);
    expect(mockPush).not.toHaveBeenCalled();
  });
});
