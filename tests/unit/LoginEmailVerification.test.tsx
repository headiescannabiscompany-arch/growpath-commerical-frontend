import React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";

import { ApiError } from "@/api/apiRequest";
import LoginScreen from "@/app/login";

const mockLogin = jest.fn();
const mockRequestEmailVerification = jest.fn();
const mockReplace = jest.fn();
const mockPush = jest.fn();
let mockParams: Record<string, string> = {};
const COURSE_RETURN_PATHS = [
  "/courses?courseId=6aa2f5c5d339157652995f10",
  "/store/growpathai/courses/6aa2f5c5d339157652995f10"
];

jest.mock("@/auth/AuthContext", () => ({
  useAuth: () => ({
    login: (...args: any[]) => mockLogin(...args)
  })
}));

jest.mock("@/api/auth", () => ({
  requestEmailVerification: (...args: any[]) => mockRequestEmailVerification(...args)
}));

jest.mock("expo-router", () => ({
  useLocalSearchParams: () => mockParams,
  useRouter: () => ({
    replace: mockReplace,
    push: mockPush
  })
}));

describe("LoginScreen email verification", () => {
  beforeEach(() => {
    mockLogin.mockReset();
    mockRequestEmailVerification.mockReset();
    mockReplace.mockReset();
    mockPush.mockReset();
    mockParams = {};
    mockRequestEmailVerification.mockResolvedValue({ ok: true, emailSent: true });
  });

  it("uses the stronger gardener-platform tagline", async () => {
    const screen = await render(<LoginScreen />);

    expect(
      screen.getByText(
        "A gardener-built hub for grows, soil, tools, courses, and community."
      )
    ).toBeTruthy();
  });

  it("shows the reset-success handoff and prefills the account email", async () => {
    mockParams = { email: "grower@example.com", reset: "success" };

    const screen = await render(<LoginScreen />);

    expect(screen.getByDisplayValue("grower@example.com")).toBeTruthy();
    expect(
      screen.getByText("Password updated. Sign in with your new password.")
    ).toBeTruthy();
  });

  it("shows resend verification when the backend rejects an unverified email", async () => {
    mockLogin.mockRejectedValueOnce(
      new ApiError("EMAIL_NOT_VERIFIED", 403, {
        error: {
          code: "EMAIL_NOT_VERIFIED",
          message: "Please verify your email address before signing in."
        }
      })
    );

    const screen = await render(<LoginScreen />);

    await fireEvent.changeText(screen.getByPlaceholderText("Email"), "Grower@Example.com");
    await fireEvent.changeText(screen.getByPlaceholderText("Password"), "password123");
    await fireEvent.press(screen.getByLabelText("Sign in"));

    await waitFor(() => {
      expect(
        screen.getByText("Please verify your email address before signing in.")
      ).toBeTruthy();
      expect(
        screen.getByText("Check your inbox for the GrowPath verification link.")
      ).toBeTruthy();
    });

    await fireEvent.press(screen.getByLabelText("Resend verification email"));

    await waitFor(() => {
      expect(mockRequestEmailVerification).toHaveBeenCalledWith("grower@example.com");
      expect(
        screen.getByText("A new verification email was accepted for delivery.")
      ).toBeTruthy();
    });

    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("does not claim resend delivery when backend email delivery is unavailable", async () => {
    mockLogin.mockRejectedValueOnce(
      new ApiError("EMAIL_NOT_VERIFIED", 403, {
        error: {
          code: "EMAIL_NOT_VERIFIED",
          message: "Please verify your email address before signing in."
        }
      })
    );
    mockRequestEmailVerification.mockResolvedValueOnce({ ok: true, emailSent: false });

    const screen = await render(<LoginScreen />);

    await fireEvent.changeText(screen.getByPlaceholderText("Email"), "grower@example.com");
    await fireEvent.changeText(screen.getByPlaceholderText("Password"), "password123");
    await fireEvent.press(screen.getByLabelText("Sign in"));

    await waitFor(() => {
      expect(screen.getByLabelText("Resend verification email")).toBeTruthy();
    });

    await fireEvent.press(screen.getByLabelText("Resend verification email"));

    await waitFor(() => {
      expect(
        screen.getByText(
          "Verification email delivery is not available right now. Email support@growpathai.com for account access help."
        )
      ).toBeTruthy();
    });
  });

  it("normalizes email and routes to workspace choice after a successful login", async () => {
    mockLogin.mockResolvedValueOnce({ ok: true });

    const screen = await render(<LoginScreen />);

    await fireEvent.changeText(screen.getByPlaceholderText("Email"), " Grower@Example.com ");
    await fireEvent.changeText(screen.getByPlaceholderText("Password"), "password123");
    await fireEvent.press(screen.getByLabelText("Sign in"));

    await waitFor(() => {
      expect(mockLogin).toHaveBeenCalledWith("grower@example.com", "password123");
      expect(mockReplace).toHaveBeenCalledWith("/account/workspace");
    });
  });

  it("returns an existing shopper to the validated public product after login", async () => {
    const next = "/store/growpathai/products/6a90f76bf113936857750634";
    mockParams = { next };
    mockLogin.mockResolvedValueOnce({ ok: true });
    const screen = await render(<LoginScreen />);
    await fireEvent.changeText(screen.getByPlaceholderText("Email"), "shopper@example.com");
    await fireEvent.changeText(
      screen.getByPlaceholderText("Password"),
      "synthetic-test-password"
    );
    await fireEvent.press(screen.getByLabelText("Sign in"));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith(next));
  });

  it("returns a successful gift-recipient login only to a validated claim path", async () => {
    mockParams = { next: "/claim-gift?token=gift-token-1" };
    mockLogin.mockResolvedValueOnce({ ok: true });
    const screen = await render(<LoginScreen />);

    await fireEvent.changeText(screen.getByPlaceholderText("Email"), "friend@example.com");
    await fireEvent.changeText(screen.getByPlaceholderText("Password"), "password123");
    await fireEvent.press(screen.getByLabelText("Sign in"));

    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/claim-gift"));
    expect(JSON.stringify(mockReplace.mock.calls)).not.toContain("gift-token-1");
  });

  it.each(COURSE_RETURN_PATHS)(
    "returns an existing learner only to the exact course detail after login: %s",
    async (next) => {
      mockParams = { next };
      mockLogin.mockResolvedValueOnce({ ok: true });
      const screen = await render(<LoginScreen />);
      expect(mockLogin).not.toHaveBeenCalled();
      expect(mockReplace).not.toHaveBeenCalled();

      await fireEvent.changeText(screen.getByPlaceholderText("Email"), "learner@example.com");
      await fireEvent.changeText(
        screen.getByPlaceholderText("Password"),
        "synthetic-test-password"
      );
      await fireEvent.press(screen.getByLabelText("Sign in"));

      await waitFor(() => expect(mockReplace).toHaveBeenCalledWith(next));
      expect(mockReplace).toHaveBeenCalledTimes(1);
      expect(mockPush).not.toHaveBeenCalled();
    }
  );

  it.each(COURSE_RETURN_PATHS)(
    "keeps failed course-return login on the login screen: %s",
    async (next) => {
      mockParams = { next };
      mockLogin.mockRejectedValueOnce(
        new ApiError("BAD_LOGIN", 401, { message: "Invalid email or password." })
      );
      const screen = await render(<LoginScreen />);
      await fireEvent.changeText(screen.getByPlaceholderText("Email"), "learner@example.com");
      await fireEvent.changeText(screen.getByPlaceholderText("Password"), "wrong-password");
      await fireEvent.press(screen.getByLabelText("Sign in"));

      await waitFor(() =>
        expect(screen.getByText("Invalid email or password.")).toBeTruthy()
      );
      expect(mockReplace).not.toHaveBeenCalled();
      expect(mockPush).not.toHaveBeenCalled();
    }
  );

  it.each(COURSE_RETURN_PATHS)(
    "preserves a validated course return through forgot-password: %s",
    async (next) => {
      mockParams = { next };
      const screen = await render(<LoginScreen />);
      await fireEvent.press(screen.getByLabelText("Forgot password"));
      expect(mockPush).toHaveBeenCalledWith({
        pathname: "/forgot-password",
        params: { next }
      });
    }
  );

  it.each(COURSE_RETURN_PATHS)(
    "preserves the exact course destination into registration: %s",
    async (next) => {
      mockParams = { next };
      const screen = await render(<LoginScreen />);
      await fireEvent.press(screen.getByLabelText("Create account"));
      expect(mockPush).toHaveBeenCalledWith({ pathname: "/register", params: { next } });
      expect(mockLogin).not.toHaveBeenCalled();
      expect(mockReplace).not.toHaveBeenCalled();
    }
  );

  it("returns an existing viewer to the exact video only after successful login", async () => {
    const next = "/videos/6abec74c4b377597a8599928";
    mockParams = { next };
    mockLogin.mockResolvedValueOnce({ ok: true });
    const screen = await render(<LoginScreen />);
    expect(mockReplace).not.toHaveBeenCalled();
    await fireEvent.changeText(screen.getByPlaceholderText("Email"), "viewer@example.com");
    await fireEvent.changeText(
      screen.getByPlaceholderText("Password"),
      "synthetic-test-password"
    );
    await fireEvent.press(screen.getByLabelText("Sign in"));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith(next));
    expect(mockReplace).toHaveBeenCalledTimes(1);
    expect(mockPush).not.toHaveBeenCalled();
  });

  it("does not navigate to the video after failed login", async () => {
    mockParams = { next: "/videos/6abec74c4b377597a8599928" };
    mockLogin.mockRejectedValueOnce(
      new ApiError("BAD_LOGIN", 401, { message: "Invalid email or password." })
    );
    const screen = await render(<LoginScreen />);
    await fireEvent.changeText(screen.getByPlaceholderText("Email"), "viewer@example.com");
    await fireEvent.changeText(screen.getByPlaceholderText("Password"), "wrong-password");
    await fireEvent.press(screen.getByLabelText("Sign in"));
    await waitFor(() =>
      expect(screen.getByText("Invalid email or password.")).toBeTruthy()
    );
    expect(mockReplace).not.toHaveBeenCalled();
    expect(mockPush).not.toHaveBeenCalled();
  });

  it("preserves video login recovery without expanding signup continuation", async () => {
    const next = "/videos/6abec74c4b377597a8599928";
    mockParams = { next };
    const screen = await render(<LoginScreen />);
    await fireEvent.press(screen.getByLabelText("Forgot password"));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: "/forgot-password",
      params: { next }
    });
    mockPush.mockClear();
    await fireEvent.press(screen.getByLabelText("Create account"));
    expect(mockPush).toHaveBeenCalledWith({ pathname: "/register", params: undefined });
    expect(mockLogin).not.toHaveBeenCalled();
  });

  it("returns a purchaser login to one validated checkout identity", async () => {
    const next =
      "/account/gift-checkout/cancel?checkout_attempt_id=123e4567-e89b-42d3-a456-426614174000";
    mockParams = { next };
    mockLogin.mockResolvedValueOnce({ ok: true });
    const screen = await render(<LoginScreen />);

    await fireEvent.changeText(screen.getByPlaceholderText("Email"), "buyer@example.com");
    await fireEvent.changeText(screen.getByPlaceholderText("Password"), "password123");
    await fireEvent.press(screen.getByLabelText("Sign in"));

    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith(next));
  });

  it("returns a signed-in purchaser only to the exact gift offers continuation", async () => {
    const next = "/offers?gift=1";
    mockParams = { next };
    mockLogin.mockResolvedValueOnce({ ok: true });
    const screen = await render(<LoginScreen />);

    await fireEvent.changeText(screen.getByPlaceholderText("Email"), "buyer@example.com");
    await fireEvent.changeText(screen.getByPlaceholderText("Password"), "password123");
    await fireEvent.press(screen.getByLabelText("Sign in"));

    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith(next));
  });

  it("never passes a purchaser checkout continuation into registration", async () => {
    mockParams = {
      next: "/account/gift-checkout/success?session_id=cs_test_valid_session"
    };
    const screen = await render(<LoginScreen />);

    await fireEvent.press(screen.getByLabelText("Create account"));

    expect(mockPush).toHaveBeenCalledWith({ pathname: "/register", params: undefined });
  });

  it("preserves a validated purchaser return through forgot-password", async () => {
    const next =
      "/account/gift-checkout/cancel?checkout_attempt_id=123e4567-e89b-42d3-a456-426614174000";
    mockParams = { next };
    const screen = await render(<LoginScreen />);

    await fireEvent.press(screen.getByLabelText("Forgot password"));

    expect(mockPush).toHaveBeenCalledWith({
      pathname: "/forgot-password",
      params: { next }
    });
  });

  it("drops an untrusted next route from account creation", async () => {
    mockParams = { next: "https://evil.example/steal" };
    const screen = await render(<LoginScreen />);

    await fireEvent.press(screen.getByLabelText("Create account"));

    expect(mockPush).toHaveBeenCalledWith({ pathname: "/register", params: undefined });
  });

  it("shows an actionable failed-login message without navigating", async () => {
    mockLogin.mockRejectedValueOnce(
      new ApiError("BAD_LOGIN", 401, {
        message: "Invalid email or password."
      })
    );

    const screen = await render(<LoginScreen />);

    await fireEvent.changeText(screen.getByPlaceholderText("Email"), "grower@example.com");
    await fireEvent.changeText(screen.getByPlaceholderText("Password"), "wrong-password");
    await fireEvent.press(screen.getByLabelText("Sign in"));

    await waitFor(() => {
      expect(screen.getByText("Invalid email or password.")).toBeTruthy();
      expect(mockReplace).not.toHaveBeenCalled();
    });
  });

  it("separates server connectivity failures from bad credentials", async () => {
    const networkError = new ApiError("NETWORK_ERROR", null, {
      message: "Unable to reach the server."
    });
    networkError.message = "Unable to reach the server.";
    mockLogin.mockRejectedValueOnce(networkError);

    const screen = await render(<LoginScreen />);

    await fireEvent.changeText(screen.getByPlaceholderText("Email"), "grower@example.com");
    await fireEvent.changeText(screen.getByPlaceholderText("Password"), "password123");
    await fireEvent.press(screen.getByLabelText("Sign in"));

    await waitFor(() => {
      expect(
        screen.getByText(
          "Unable to reach GrowPath right now. Check your connection and try again. If it keeps happening, email support@growpathai.com."
        )
      ).toBeTruthy();
      expect(mockReplace).not.toHaveBeenCalled();
    });
  });
});
