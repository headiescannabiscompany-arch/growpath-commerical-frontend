import React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";

import ResetPasswordScreen from "@/app/reset-password";

const mockResetPassword = jest.fn();
const mockReplace = jest.fn();
let mockParams: Record<string, any> = {};

jest.mock("@/api/auth", () => ({
  resetPassword: (...args: any[]) => mockResetPassword(...args)
}));

jest.mock("expo-router", () => ({
  useLocalSearchParams: () => mockParams,
  useRouter: () => ({
    replace: mockReplace,
    canGoBack: () => false,
    back: jest.fn()
  })
}));

describe("ResetPasswordScreen", () => {
  beforeEach(() => {
    mockResetPassword.mockReset();
    mockReplace.mockReset();
    mockParams = { token: "reset-token" };
  });

  it("submits a valid reset token and password", async () => {
    mockResetPassword.mockResolvedValueOnce({
      ok: true,
      email: "grower@example.com"
    });
    const screen = await render(<ResetPasswordScreen />);

    await fireEvent.changeText(screen.getByLabelText("New password"), "new-password");
    await fireEvent.changeText(screen.getByLabelText("Confirm new password"), "new-password");
    await fireEvent.press(screen.getByLabelText("Update password"));

    await waitFor(() => {
      expect(mockResetPassword).toHaveBeenCalledWith("reset-token", "new-password");
      expect(
        screen.getByText("Your password has been updated. You can sign in now.")
      ).toBeTruthy();
    });
  });

  it("accepts resetToken, code, and token_hash aliases from email links", async () => {
    mockResetPassword.mockResolvedValue({ ok: true });

    mockParams = { resetToken: "reset-alias" };
    const aliasScreen = await render(<ResetPasswordScreen />);
    await fireEvent.changeText(aliasScreen.getByLabelText("New password"), "new-password");
    await fireEvent.changeText(
      aliasScreen.getByLabelText("Confirm new password"),
      "new-password"
    );
    await fireEvent.press(aliasScreen.getByLabelText("Update password"));
    await waitFor(() =>
      expect(mockResetPassword).toHaveBeenCalledWith("reset-alias", "new-password")
    );
    await aliasScreen.unmount();

    mockParams = { code: ["code-alias"] };
    const codeScreen = await render(<ResetPasswordScreen />);
    await fireEvent.changeText(codeScreen.getByLabelText("New password"), "new-password");
    await fireEvent.changeText(
      codeScreen.getByLabelText("Confirm new password"),
      "new-password"
    );
    await fireEvent.press(codeScreen.getByLabelText("Update password"));
    await waitFor(() =>
      expect(mockResetPassword).toHaveBeenCalledWith("code-alias", "new-password")
    );
    await codeScreen.unmount();

    mockParams = { token_hash: "token-hash-alias" };
    const hashScreen = await render(<ResetPasswordScreen />);
    await fireEvent.changeText(hashScreen.getByLabelText("New password"), "new-password");
    await fireEvent.changeText(
      hashScreen.getByLabelText("Confirm new password"),
      "new-password"
    );
    await fireEvent.press(hashScreen.getByLabelText("Update password"));
    await waitFor(() =>
      expect(mockResetPassword).toHaveBeenCalledWith("token-hash-alias", "new-password")
    );
  });

  it("falls back to browser hash tokens from emailed reset links", async () => {
    mockResetPassword.mockResolvedValueOnce({ ok: true });
    mockParams = {};
    const previousWindow = (globalThis as any).window;
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: { location: { search: "", hash: "#access_token=browser-token" } }
    });
    try {
      const screen = await render(<ResetPasswordScreen />);

      await fireEvent.changeText(screen.getByLabelText("New password"), "new-password");
      await fireEvent.changeText(screen.getByLabelText("Confirm new password"), "new-password");
      await fireEvent.press(screen.getByLabelText("Update password"));

      await waitFor(() =>
        expect(mockResetPassword).toHaveBeenCalledWith("browser-token", "new-password")
      );
    } finally {
      Object.defineProperty(globalThis, "window", {
        configurable: true,
        value: previousWindow
      });
    }
  });

  it("shows actionable validation errors before calling the API", async () => {
    mockParams = {};
    const screen = await render(<ResetPasswordScreen />);

    await fireEvent.changeText(screen.getByLabelText("New password"), "short");
    await fireEvent.changeText(screen.getByLabelText("Confirm new password"), "different");
    await fireEvent.press(screen.getByLabelText("Update password"));

    expect(screen.getByText("This reset link is missing a token.")).toBeTruthy();
    expect(mockResetPassword).not.toHaveBeenCalled();
  });

  it("routes back to sign in after reset", async () => {
    const screen = await render(<ResetPasswordScreen />);

    await fireEvent.press(screen.getByLabelText("Go to sign in"));

    expect(mockReplace).toHaveBeenCalledWith("/login?reset=success");
  });

  it("keeps the raw gift token out of the sign-in continuation", async () => {
    mockParams = {
      token: "reset-token",
      next: "/claim-gift?token=private-gift-token"
    };
    const screen = await render(<ResetPasswordScreen />);

    await fireEvent.press(screen.getByLabelText("Go to sign in"));

    expect(mockReplace).toHaveBeenCalledWith("/login?next=%2Fclaim-gift&reset=success");
    expect(JSON.stringify(mockReplace.mock.calls)).not.toContain("private-gift-token");
  });

  it("preserves a validated purchaser checkout after password reset", async () => {
    mockParams = {
      token: "reset-token",
      next: "/account/gift-checkout/cancel?checkout_attempt_id=123e4567-e89b-42d3-a456-426614174000"
    };
    const screen = await render(<ResetPasswordScreen />);

    await fireEvent.press(screen.getByLabelText("Go to sign in"));

    expect(mockReplace).toHaveBeenCalledWith(
      "/login?next=%2Faccount%2Fgift-checkout%2Fcancel%3Fcheckout_attempt_id%3D123e4567-e89b-42d3-a456-426614174000&reset=success"
    );
  });

  it("preserves only the exact gift offers continuation after password reset", async () => {
    mockParams = {
      token: "reset-token",
      next: "/offers?gift=1"
    };
    const screen = await render(<ResetPasswordScreen />);

    await fireEvent.press(screen.getByLabelText("Go to sign in"));

    expect(mockReplace).toHaveBeenCalledWith(
      "/login?next=%2Foffers%3Fgift%3D1&reset=success"
    );
  });

  it("prefills the account email when continuing after a successful reset", async () => {
    mockResetPassword.mockResolvedValueOnce({
      ok: true,
      email: "Grower@Example.com"
    });
    const screen = await render(<ResetPasswordScreen />);

    await fireEvent.changeText(screen.getByLabelText("New password"), "new-password");
    await fireEvent.changeText(screen.getByLabelText("Confirm new password"), "new-password");
    await fireEvent.press(screen.getByLabelText("Update password"));
    await waitFor(() =>
      expect(
        screen.getByText("Your password has been updated. You can sign in now.")
      ).toBeTruthy()
    );

    await fireEvent.press(screen.getByLabelText("Go to sign in"));

    expect(mockReplace).toHaveBeenCalledWith(
      "/login?email=grower%40example.com&reset=success"
    );
  });

  it("offers a new link when the reset token expired", async () => {
    const { ApiError } = require("@/api/apiRequest");
    mockResetPassword.mockRejectedValueOnce(
      new ApiError("INVALID_RESET_TOKEN", 400, {
        message: "Reset token is invalid or expired"
      })
    );
    const screen = await render(<ResetPasswordScreen />);

    await fireEvent.changeText(screen.getByLabelText("New password"), "new-password");
    await fireEvent.changeText(screen.getByLabelText("Confirm new password"), "new-password");
    await fireEvent.press(screen.getByLabelText("Update password"));

    await waitFor(() =>
      expect(screen.getByLabelText("Request another reset link")).toBeTruthy()
    );
    await fireEvent.press(screen.getByLabelText("Request another reset link"));
    expect(mockReplace).toHaveBeenCalledWith("/forgot-password");
  });
});
