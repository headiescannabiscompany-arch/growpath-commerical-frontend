import React from "react";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import { findEventHandler } from "@testing-library/react-native/dist/events/propagation";

import { ApiError } from "@/api/apiRequest";
import ClaimComplimentaryAccessScreen from "@/app/claim-complimentary-access";
import {
  browserComplimentaryClaimToken,
  clearComplimentaryClaimToken,
  readComplimentaryClaimToken,
  writeComplimentaryClaimToken
} from "@/utils/complimentaryClaimTokenStore";

const mockPreview = jest.fn();
const mockClaim = jest.fn();
const mockAccept = jest.fn();
let mockIsHydrating = false;
jest.mock("@/api/guestGiftAcceptance", () => ({
  acceptGuestGift: (...args: any[]) => mockAccept(...args)
}));
const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockRetryMe = jest.fn();
const mockLogout = jest.fn();
let mockToken: string | null = null;
let mockParams: { token?: string | string[] } = { token: "complimentary-token-1" };
const originalWindow = (globalThis as any).window;

jest.mock("@/api/complimentaryGrants", () => ({
  previewComplimentaryGrant: (...args: any[]) => mockPreview(...args),
  claimComplimentaryGrant: (...args: any[]) => mockClaim(...args)
}));

jest.mock("@/auth/AuthContext", () => ({
  useAuth: () => ({
    token: mockToken,
    isHydrating: mockIsHydrating,
    retryMe: (...args: any[]) => mockRetryMe(...args),
    logout: (...args: any[]) => mockLogout(...args)
  })
}));

jest.mock("expo-router", () => ({
  useLocalSearchParams: () => mockParams,
  useRouter: () => ({ push: mockPush, replace: mockReplace })
}));

const summary = {
  recipientEmail: "r*******t@example.com",
  recipientName: "Recipient",
  plan: "commercial",
  duration: "year",
  facilityId: null,
  message: "Welcome to GrowPathAI",
  complimentary: true,
  paymentState: "nonpaid",
  renews: false
} as const;

describe("ClaimComplimentaryAccessScreen", () => {
  beforeEach(async () => {
    (globalThis as any).window = undefined;
    await clearComplimentaryClaimToken();
    jest.clearAllMocks();
    mockToken = null;
    mockIsHydrating = false;
    mockAccept.mockReset();
    mockParams = { token: "complimentary-token-1" };
    mockPreview.mockResolvedValue(summary);
    mockLogout.mockResolvedValue(undefined);
    mockRetryMe.mockResolvedValue(undefined);
  });

  afterAll(() => {
    (globalThis as any).window = originalWindow;
  });

  it("accepts from the email link with no login, signup or optimistic activation", async () => {
    const screen = await render(<ClaimComplimentaryAccessScreen />);
    await screen.findByText(/One year|One month/, {}, { timeout: 6000 });
    const acceptButton = screen.getByRole("button", { name: "Accept my gift" });
    expect(mockAccept).not.toHaveBeenCalled();
    let complete!: () => void;
    mockAccept.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          complete = resolve;
        })
    );
    // Dispatch both taps before the existing mock settles so the in-flight guard is exercised.
    const acceptCompletions: unknown[] = [];
    await act(() => {
      const { handler } = findEventHandler(acceptButton, "press", { bubbles: true });
      if (!handler) throw new Error("Expected the mounted gift acceptance press handler.");
      acceptCompletions.push(handler(), handler());
    });
    expect(mockAccept).toHaveBeenCalledTimes(1);
    expect(mockAccept).toHaveBeenCalledWith("complimentary", "complimentary-token-1");
    expect(screen.queryByText(/Gift accepted for/)).toBeNull();
    await act(async () => {
      complete();
      await Promise.all(acceptCompletions);
    });
    expect(
      await screen.findByText("Gift accepted for the invited email address.")
    ).toBeTruthy();
    expect(mockClaim).not.toHaveBeenCalled();
    expect(mockRetryMe).not.toHaveBeenCalled();
    expect(mockPush).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole("button", { name: "Create a free account" }));
    expect(mockPush).toHaveBeenLastCalledWith({
      pathname: "/register",
      params: { plan: "free" }
    });
    await fireEvent.press(screen.getByRole("button", { name: "Sign in" }));
    expect(mockPush).toHaveBeenLastCalledWith("/login");
  });

  it("recovers a lost acceptance reply and requires a tap to retry", async () => {
    mockAccept
      .mockRejectedValueOnce(new Error("Lost reply"))
      .mockResolvedValueOnce(undefined);
    const screen = await render(<ClaimComplimentaryAccessScreen />);
    await fireEvent.press(await screen.findByRole("button", { name: "Accept my gift" }));
    expect(await screen.findByText(/couldn’t confirm your acceptance/)).toBeTruthy();
    expect(screen.queryByText(/Gift accepted for/)).toBeNull();
    expect(mockAccept).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByRole("button", { name: "Accept my gift" }));
    await screen.findByText(/Gift accepted for/);
    expect(mockAccept).toHaveBeenCalledTimes(2);
    expect(mockClaim).not.toHaveBeenCalled();
  });

  it.each([
    ["COMPLIMENTARY_RECIPIENT_EMAIL_MISMATCH", 403],
    ["SESSION_EXPIRED", 401]
  ] as const)(
    "accepts for the invited address after %s without switching the current account",
    async (code, status) => {
      mockToken = "different-or-expired-session";
      mockClaim.mockRejectedValueOnce(new ApiError(code, status));
      mockAccept.mockResolvedValueOnce(undefined);
      const screen = await render(<ClaimComplimentaryAccessScreen />);
      await fireEvent.press(await screen.findByLabelText("Activate complimentary access"));
      await fireEvent.press(
        await screen.findByRole("button", { name: "Accept for the invited address" })
      );
      await screen.findByText("Gift accepted for the invited email address.");
      expect(mockClaim).toHaveBeenCalledTimes(1);
      expect(mockAccept).toHaveBeenCalledTimes(1);
      expect(mockLogout).not.toHaveBeenCalled();
      expect(mockRetryMe).not.toHaveBeenCalled();
      expect(mockPush).not.toHaveBeenCalled();
      expect(mockReplace).not.toHaveBeenCalled();
    }
  );

  it("waits for session hydration and preserves the signed-in claim path", async () => {
    mockIsHydrating = true;
    const screen = await render(<ClaimComplimentaryAccessScreen />);
    await screen.findByText(/One year|One month/);
    expect(screen.queryByRole("button", { name: "Accept my gift" })).toBeNull();
    mockIsHydrating = false;
    mockToken = "signed-in";
    await screen.rerender(<ClaimComplimentaryAccessScreen />);
    expect(screen.queryByRole("button", { name: "Accept my gift" })).toBeNull();
    expect(mockAccept).not.toHaveBeenCalled();
  });

  it("records paid-period consent without offering to change billing while signed out", async () => {
    mockPreview.mockResolvedValue({ ...summary, startMode: "after_paid_period" });
    mockAccept.mockResolvedValue(undefined);
    const screen = await render(<ClaimComplimentaryAccessScreen />);
    await fireEvent.press(await screen.findByRole("button", { name: "Accept my gift" }));
    await screen.findByText(/paid subscription and renewal settings stay as they are/);
    expect(mockClaim).not.toHaveBeenCalled();
    expect(screen.queryByLabelText("Open Billing to manage renewal")).toBeNull();
  });

  it("stores an incoming token and uses tokenless sign-in and registration routes", async () => {
    const screen = await render(<ClaimComplimentaryAccessScreen />);

    await waitFor(() => expect(screen.getByText("One year of commercial")).toBeTruthy());
    expect(mockPreview).toHaveBeenCalledWith("complimentary-token-1");
    expect(
      screen.getByText(
        "This is Admin-issued access. No payment was made, no card is required, and it will not renew automatically."
      )
    ).toBeTruthy();

    await fireEvent.press(screen.getByRole("button", { name: "Sign in" }));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: "/login",
      params: { next: "/claim-complimentary-access" }
    });
    await fireEvent.press(screen.getByRole("button", { name: "Create a free account" }));
    expect(mockPush).toHaveBeenLastCalledWith({
      pathname: "/register",
      params: { next: "/claim-complimentary-access" }
    });
    expect(JSON.stringify(mockPush.mock.calls)).not.toContain("complimentary-token-1");
    await expect(readComplimentaryClaimToken()).resolves.toBe("complimentary-token-1");
  });

  it("states that a Facility grant is bound to the selected workspace", async () => {
    mockPreview.mockResolvedValue({
      ...summary,
      plan: "facility",
      facilityId: "507f191e810c19729de86001"
    });
    const screen = await render(<ClaimComplimentaryAccessScreen />);

    await waitFor(() => expect(screen.getByText("One year of facility")).toBeTruthy());
    expect(
      screen.getByText(
        "This access is bound to the specific Facility workspace selected by GrowPathAI."
      )
    ).toBeTruthy();
  });

  it("captures a fragment token and removes it from the visible browser URL", async () => {
    mockParams = {};
    const values = new Map<string, string>();
    const replaceState = jest.fn();
    (globalThis as any).window = {
      history: { replaceState, state: null },
      location: {
        hash: "#token=fragment-claim-token",
        pathname: "/claim-complimentary-access",
        search: ""
      },
      sessionStorage: {
        getItem: (key: string) => values.get(key) ?? null,
        removeItem: (key: string) => values.delete(key),
        setItem: (key: string, value: string) => values.set(key, value)
      }
    };

    expect(browserComplimentaryClaimToken()).toBe("fragment-claim-token");

    const screen = await render(<ClaimComplimentaryAccessScreen />);

    await waitFor(() => expect(mockPreview).toHaveBeenCalledWith("fragment-claim-token"));
    expect(replaceState).toHaveBeenCalledWith(null, "", "/claim-complimentary-access");
    expect(JSON.stringify(replaceState.mock.calls)).not.toContain("fragment-claim-token");
    await screen.unmount();
    (globalThis as any).window = undefined;
  });

  it("does not accept a web claim token from the logged query string", async () => {
    mockParams = { token: "query-claim-token" };
    const replaceState = jest.fn();
    (globalThis as any).window = {
      history: { replaceState, state: null },
      location: {
        hash: "",
        pathname: "/claim-complimentary-access",
        search: "?token=query-claim-token"
      },
      sessionStorage: {
        getItem: () => null,
        removeItem: jest.fn(),
        setItem: jest.fn()
      },
      localStorage: {
        getItem: () => null,
        removeItem: jest.fn(),
        setItem: jest.fn()
      }
    };

    const screen = await render(<ClaimComplimentaryAccessScreen />);

    await waitFor(() =>
      expect(
        screen.getByText(
          "This complimentary access link is missing its secure claim token."
        )
      ).toBeTruthy()
    );
    expect(mockPreview).not.toHaveBeenCalled();
    expect(replaceState).toHaveBeenCalledWith(null, "", "/claim-complimentary-access");
    expect(
      screen.getByText(/reopen the original complimentary-access email/i)
    ).toBeTruthy();
    expect(JSON.stringify(replaceState.mock.calls)).not.toContain("query-claim-token");
  });

  it("activates access, clears the token, and refreshes account truth", async () => {
    mockToken = "signed-in-token";
    mockClaim.mockResolvedValue({ plan: "commercial", complimentary: true });
    const screen = await render(<ClaimComplimentaryAccessScreen />);

    await waitFor(() => expect(screen.getByText("One year of commercial")).toBeTruthy());
    await fireEvent.press(screen.getByLabelText("Activate complimentary access"));

    await waitFor(() => {
      expect(mockClaim).toHaveBeenCalledWith("complimentary-token-1");
      expect(mockRetryMe).toHaveBeenCalledTimes(1);
      expect(
        screen.getByText(
          "Your complimentary commercial access is active and will not renew."
        )
      ).toBeTruthy();
    });
    await expect(readComplimentaryClaimToken()).resolves.toBe("");
    expect(screen.queryByLabelText("Activate complimentary access")).toBeNull();
  });

  it("explains paid time and routes renewal changes to Billing without claiming or losing the token", async () => {
    mockToken = "signed-in-token";
    mockPreview.mockResolvedValue({ ...summary, startMode: "after_paid_period" });
    const screen = await render(<ClaimComplimentaryAccessScreen />);
    expect(
      await screen.findByText(/You keep the time you already paid for/)
    ).toBeTruthy();
    expect(screen.queryByLabelText("Activate complimentary access")).toBeNull();
    await fireEvent.press(screen.getByLabelText("Open Billing to manage renewal"));
    expect(mockPush).toHaveBeenCalledWith("/account/billing");
    expect(mockClaim).not.toHaveBeenCalled();
    expect(mockLogout).not.toHaveBeenCalled();
    await expect(readComplimentaryClaimToken()).resolves.toBe("complimentary-token-1");
    expect(JSON.stringify(mockPush.mock.calls)).not.toContain("complimentary-token-1");
  });

  it("keeps a renewal-blocked invitation for an explicit retry after Billing", async () => {
    mockToken = "signed-in-token";
    mockPreview.mockResolvedValue({ ...summary, startMode: "after_paid_period" });
    const error = new ApiError("COMPLIMENTARY_RENEWAL_CANCELLATION_REQUIRED", 409);
    mockClaim.mockRejectedValueOnce(error).mockResolvedValueOnce({
      plan: "commercial",
      scheduled: true,
      startsAt: "2026-10-15T22:15:22.000Z"
    });
    const screen = await render(<ClaimComplimentaryAccessScreen />);
    await fireEvent.press(await screen.findByLabelText("Schedule complimentary access"));
    expect(await screen.findByText(/Stop renewal in Billing, then return/)).toBeTruthy();
    expect(screen.queryByLabelText("Schedule complimentary access")).toBeNull();
    await expect(readComplimentaryClaimToken()).resolves.toBe("complimentary-token-1");
    await fireEvent.press(screen.getByLabelText("Open Billing to manage renewal"));
    expect(mockPush).toHaveBeenCalledWith("/account/billing");
    expect(mockClaim).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByLabelText("Check again after stopping renewal"));
    await waitFor(() => expect(mockClaim).toHaveBeenCalledTimes(2));
    expect(
      await screen.findByText(/Your complimentary commercial gift is scheduled/)
    ).toBeTruthy();
    expect(mockLogout).not.toHaveBeenCalled();
  });

  it.each([false, true])(
    "shows scheduled success, never active access, including refresh failure %s",
    async (refreshFails) => {
      mockToken = "signed-in-token";
      mockPreview.mockResolvedValue({ ...summary, startMode: "after_paid_period" });
      const startsAt = "2026-10-15T22:15:22.000Z";
      mockClaim.mockResolvedValue({ plan: "commercial", scheduled: true, startsAt });
      if (refreshFails)
        mockRetryMe.mockRejectedValueOnce(new Error("Refresh unavailable"));
      const screen = await render(<ClaimComplimentaryAccessScreen />);
      await fireEvent.press(await screen.findByLabelText("Schedule complimentary access"));
      await waitFor(() => expect(mockRetryMe).toHaveBeenCalledTimes(1));
      expect(
        screen.getByText(/Your complimentary commercial gift is scheduled/).props.children
      ).toContain(new Date(startsAt).toLocaleString());
      expect(
        screen.getByText(/Your complimentary commercial gift is scheduled/).props.children
      ).toContain("will not renew automatically");
      expect(screen.queryByText(/access is active/)).toBeNull();
      expect(screen.queryByLabelText("Schedule complimentary access")).toBeNull();
      expect(screen.queryByLabelText("Open Billing to manage renewal")).toBeNull();
      await expect(readComplimentaryClaimToken()).resolves.toBe("");
      await fireEvent.press(screen.getByText("View access details"));
      expect(mockReplace).toHaveBeenCalledWith("/account/billing");
    }
  );

  it("offers a safe account switch for a recipient email mismatch", async () => {
    mockToken = "wrong-account-token";
    const mismatch = new ApiError("COMPLIMENTARY_RECIPIENT_EMAIL_MISMATCH", 403);
    mismatch.message = "Sign in with the email address that received this access.";
    mockClaim.mockRejectedValue(mismatch);
    const screen = await render(<ClaimComplimentaryAccessScreen />);

    await waitFor(() => expect(screen.getByText("One year of commercial")).toBeTruthy());
    await fireEvent.press(screen.getByLabelText("Activate complimentary access"));

    await waitFor(() =>
      expect(
        screen.getByLabelText("Use a different account for complimentary access")
      ).toBeTruthy()
    );
    await fireEvent.press(
      screen.getByLabelText("Use a different account for complimentary access")
    );

    await waitFor(() => {
      expect(mockLogout).toHaveBeenCalledTimes(1);
      expect(mockReplace).toHaveBeenCalledWith({
        pathname: "/login",
        params: { next: "/claim-complimentary-access" }
      });
    });
    await expect(readComplimentaryClaimToken()).resolves.toBe("complimentary-token-1");
  });

  it("offers account recovery instead of repeating a Facility ownership failure", async () => {
    mockToken = "wrong-owner-session";
    mockPreview.mockResolvedValue({
      ...summary,
      plan: "facility",
      facilityId: "synthetic-workspace"
    });
    const mismatch = new ApiError("COMPLIMENTARY_FACILITY_OWNER_MISMATCH", 409);
    mismatch.message =
      "The recipient must already be the current owner of the selected Facility workspace.";
    mockClaim.mockRejectedValue(mismatch);
    const screen = await render(<ClaimComplimentaryAccessScreen />);
    await waitFor(() => expect(screen.getByText("One year of facility")).toBeTruthy());
    await fireEvent.press(screen.getByLabelText("Activate complimentary access"));
    await waitFor(() =>
      expect(
        screen.getByLabelText("Use a different account for complimentary access")
      ).toBeTruthy()
    );
    expect(screen.queryByLabelText("Activate complimentary access")).toBeNull();
    expect(
      screen.getByText(/If you are already using that account, contact support/)
    ).toBeTruthy();
    await fireEvent.press(
      screen.getByLabelText("Use a different account for complimentary access")
    );
    await waitFor(() =>
      expect(mockReplace).toHaveBeenCalledWith({
        pathname: "/login",
        params: { next: "/claim-complimentary-access" }
      })
    );
    await expect(readComplimentaryClaimToken()).resolves.toBe("complimentary-token-1");
    expect(mockClaim).toHaveBeenCalledTimes(1);
  });

  it.each(["UNAUTHENTICATED", "SESSION_EXPIRED"])(
    "offers explicit sign-in recovery for a rejected session (%s)",
    async (code) => {
      mockToken = "stale-session";
      const error = new ApiError(code, 401);
      error.message = "Not authenticated";
      mockClaim.mockRejectedValue(error);
      const screen = await render(<ClaimComplimentaryAccessScreen />);
      await waitFor(() =>
        expect(screen.getByText("One year of commercial")).toBeTruthy()
      );
      await fireEvent.press(screen.getByLabelText("Activate complimentary access"));
      await waitFor(() =>
        expect(
          screen.getByLabelText("Sign in again to claim complimentary access")
        ).toBeTruthy()
      );
      expect(screen.queryByLabelText("Activate complimentary access")).toBeNull();
      expect(mockLogout).not.toHaveBeenCalled();
      expect(mockReplace).not.toHaveBeenCalled();
      await expect(readComplimentaryClaimToken()).resolves.toBe("complimentary-token-1");
      await fireEvent.press(
        screen.getByLabelText("Sign in again to claim complimentary access")
      );
      await waitFor(() =>
        expect(mockReplace).toHaveBeenCalledWith({
          pathname: "/login",
          params: { next: "/claim-complimentary-access" }
        })
      );
      expect(mockLogout).toHaveBeenCalledTimes(1);
      expect(mockClaim).toHaveBeenCalledTimes(1);
      expect(JSON.stringify(mockReplace.mock.calls)).not.toContain(
        "complimentary-token-1"
      );
      await expect(readComplimentaryClaimToken()).resolves.toBe("complimentary-token-1");
    }
  );

  it("clears a terminal token but retains a retryable claim token", async () => {
    mockParams = {};
    await writeComplimentaryClaimToken("expired-token");
    const invalid = new ApiError("COMPLIMENTARY_CLAIM_INVALID", 404);
    invalid.message = "This complimentary access link is invalid or expired.";
    mockPreview.mockRejectedValueOnce(invalid);
    const terminal = await render(<ClaimComplimentaryAccessScreen />);

    await waitFor(() =>
      expect(
        terminal.getByText("This complimentary access link is invalid or expired.")
      ).toBeTruthy()
    );
    await expect(readComplimentaryClaimToken()).resolves.toBe("");
    await terminal.unmount();

    await writeComplimentaryClaimToken("retry-token");
    mockPreview.mockResolvedValue(summary);
    mockClaim.mockRejectedValueOnce(new Error("Temporary network failure"));
    mockToken = "signed-in-token";
    const retryable = await render(<ClaimComplimentaryAccessScreen />);
    await waitFor(() => expect(mockPreview).toHaveBeenLastCalledWith("retry-token"));
    await fireEvent.press(retryable.getByLabelText("Activate complimentary access"));

    await waitFor(() =>
      expect(retryable.getByText("Temporary network failure")).toBeTruthy()
    );
    await expect(readComplimentaryClaimToken()).resolves.toBe("retry-token");
  });
});
