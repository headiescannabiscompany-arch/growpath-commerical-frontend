import React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";

import FacilityBillingHome from "@/features/billing/screens/FacilityBillingHome";
import { openExternalUrl } from "@/utils/openExternalUrl";

const mockUseFacilityBilling = jest.fn();
const mockUseRecurringPriceQuotes = jest.fn();
const mockCancelPlan = jest.fn();
const mockRefetch = jest.fn();
const mockStartCheckout = jest.fn();
const mockOpenPortal = jest.fn();
const mockEntitlements: Record<string, any> = {
  facilityId: "facility-1",
  facilityRole: "STAFF"
};

jest.mock("@/entitlements", () => ({
  useEntitlements: () => mockEntitlements
}));

jest.mock("@/state/useFacility", () => ({
  useFacility: () => ({
    selectedId: "facility-1",
    selected: { id: "facility-1", name: "Triple Bag Genetics" }
  })
}));

jest.mock("@/hooks/useFacilityBilling", () => ({
  useFacilityBilling: (...args: any[]) => mockUseFacilityBilling(...args)
}));

jest.mock("@/hooks/useRecurringPriceQuotes", () => ({
  useRecurringPriceQuotes: () => mockUseRecurringPriceQuotes()
}));

jest.mock("@/utils/openExternalUrl", () => ({
  openExternalUrl: jest.fn()
}));

function facilityQuote(interval: "monthly" | "yearly") {
  const unitAmount = interval === "monthly" ? 10000 : 100000;
  return {
    plan: "facility",
    interval,
    available: true,
    unitAmount,
    currency: "usd",
    formattedAmount: `$${(unitAmount / 100).toFixed(2)}`,
    verifiedAt: "2026-09-04T12:00:00.000Z",
    trialTerms: {
      days: 30,
      eligibility: "one_per_account",
      paymentMethodRequired: true,
      renewsUnlessCanceled: true
    }
  };
}

describe("FacilityBillingHome", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockEntitlements.facilityRole = "STAFF";
    mockCancelPlan.mockResolvedValue({ ok: true });
    mockRefetch.mockResolvedValue({ data: null });
    mockStartCheckout.mockResolvedValue({
      checkoutUrl: "https://checkout.stripe.com/c/pay/cs_test_facility"
    });
    mockOpenPortal.mockResolvedValue({
      url: "https://billing.stripe.com/p/session/bps_facility"
    });
    (openExternalUrl as jest.Mock).mockResolvedValue(undefined);
    mockUseRecurringPriceQuotes.mockReturnValue({
      loading: false,
      ready: true,
      quotes: {
        facility: {
          monthly: facilityQuote("monthly"),
          yearly: facilityQuote("yearly")
        }
      }
    });
    mockUseFacilityBilling.mockReturnValue({
      billing: {
        status: "active",
        billingSource: "stripe",
        canManageBilling: true,
        canCancelSubscription: true,
        canOpenBillingPortal: true,
        cancelAtPeriodEnd: false,
        currentPeriodEnd: "2026-09-22T00:00:00.000Z"
      },
      isLoading: false,
      error: null,
      refetch: mockRefetch,
      startCheckout: mockStartCheckout,
      openPortal: mockOpenPortal,
      cancelPlan: mockCancelPlan,
      isStartingCheckout: false,
      isOpeningPortal: false,
      isCanceling: false
    });
  });

  it.each(["STAFF", "VIEWER", "FACILITY_ADMIN", "SUPER_ADMIN"])(
    "shows the selected Facility status without exposing billing mutation to %s",
    async (facilityRole) => {
      mockEntitlements.facilityRole = facilityRole;
      const screen = await render(<FacilityBillingHome />);

      expect(screen.getByText("Triple Bag Genetics")).toBeTruthy();
      expect(screen.getByText("active")).toBeTruthy();
      expect(
        screen.getByText(new RegExp(`Your ${facilityRole} access is read-only here`))
      ).toBeTruthy();
      expect(screen.queryByLabelText("Cancel Facility renewal")).toBeNull();
      expect(screen.queryByLabelText("Start Facility plan checkout")).toBeNull();
      expect(screen.queryByLabelText("Manage Facility billing in Stripe")).toBeNull();
      expect(screen.queryByText(/Plan: pro/i)).toBeNull();
    }
  );

  it("exposes the exact Facility cancellation action to its owner", async () => {
    mockEntitlements.facilityRole = "OWNER";

    const screen = await render(<FacilityBillingHome />);

    expect(screen.getByLabelText("Cancel Facility renewal")).toBeTruthy();
    expect(screen.queryByText(/read-only here/)).toBeNull();
  });

  it("opens the compact Stripe portal action only when both role and backend permit it", async () => {
    mockEntitlements.facilityRole = "OWNER";
    const screen = await render(<FacilityBillingHome />);

    await fireEvent.press(screen.getByLabelText("Manage Facility billing in Stripe"));

    await waitFor(() => expect(mockOpenPortal).toHaveBeenCalledTimes(1));
    expect(openExternalUrl).toHaveBeenCalledWith(
      "https://billing.stripe.com/p/session/bps_facility"
    );
    expect(
      screen.getByText("Secure Stripe Facility billing management opened.")
    ).toBeTruthy();
  });

  it("shows an inline error when verified Facility portal creation fails", async () => {
    mockEntitlements.facilityRole = "OWNER";
    mockOpenPortal.mockRejectedValueOnce(
      new Error("Facility billing ownership could not be verified.")
    );
    const screen = await render(<FacilityBillingHome />);

    await fireEvent.press(screen.getByLabelText("Manage Facility billing in Stripe"));

    await waitFor(() =>
      expect(
        screen.getByText("Facility billing ownership could not be verified.")
      ).toBeTruthy()
    );
    expect(openExternalUrl).not.toHaveBeenCalled();
  });

  it("honors the account-covered management instruction without offering workspace billing", async () => {
    mockEntitlements.facilityRole = "OWNER";
    mockUseFacilityBilling.mockReturnValue({
      billing: {
        plan: "facility-plan",
        status: "active",
        billingSource: "account",
        canManageBilling: false,
        canStartCheckout: false,
        canCancelSubscription: false,
        managementMessage:
          "This Facility is covered by the owner's account plan. Manage it from Account billing."
      },
      isLoading: false,
      error: null,
      refetch: mockRefetch,
      startCheckout: mockStartCheckout,
      cancelPlan: mockCancelPlan,
      isStartingCheckout: false,
      isCanceling: false
    });

    const screen = await render(<FacilityBillingHome />);

    expect(
      screen.getAllByText(
        "This Facility is covered by the owner's account plan. Manage it from Account billing."
      )
    ).toHaveLength(2);
    expect(screen.queryByLabelText("Start Facility plan checkout")).toBeNull();
    expect(screen.queryByLabelText("Cancel Facility renewal")).toBeNull();
    expect(screen.queryByText(/Your OWNER access is read-only here/)).toBeNull();
  });

  it("shows the backend reason when additional workspace checkout is disabled", async () => {
    mockEntitlements.facilityRole = "OWNER";
    mockUseFacilityBilling.mockReturnValue({
      billing: {
        status: "none",
        billingSource: "unknown",
        canManageBilling: true,
        canStartCheckout: false,
        canCancelSubscription: false,
        managementMessage:
          "The owner's account-level Facility plan covers only the primary workspace. Additional workspace billing is disabled in this release."
      },
      isLoading: false,
      error: null,
      refetch: mockRefetch,
      startCheckout: mockStartCheckout,
      cancelPlan: mockCancelPlan,
      isStartingCheckout: false,
      isCanceling: false
    });

    const screen = await render(<FacilityBillingHome />);

    expect(
      screen.getAllByText(
        "The owner's account-level Facility plan covers only the primary workspace. Additional workspace billing is disabled in this release."
      )
    ).toHaveLength(2);
    expect(screen.queryByLabelText("Start Facility plan checkout")).toBeNull();
  });

  it("cancels only after the inline confirmation in the web-safe interaction flow", async () => {
    mockEntitlements.facilityRole = "OWNER";
    mockRefetch.mockResolvedValueOnce({
      data: { status: "active", billingSource: "stripe", cancelAtPeriodEnd: true }
    });
    const screen = await render(<FacilityBillingHome />);

    await fireEvent.press(screen.getByLabelText("Cancel Facility renewal"));
    expect(mockCancelPlan).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Confirm Facility cancellation")).toBeTruthy();

    await fireEvent.press(screen.getByLabelText("Confirm cancel Facility renewal"));

    await waitFor(() => {
      expect(mockCancelPlan).toHaveBeenCalledWith("CANCEL FACILITY RENEWAL");
      expect(mockRefetch).toHaveBeenCalledTimes(1);
      expect(
        screen.getByText(
          "Facility renewal was canceled. Access remains active through the current billing period."
        )
      ).toBeTruthy();
    });
  });

  it("keeps past-due Facility cancellation separate from inactive access and blocked checkout", async () => {
    mockEntitlements.facilityRole = "OWNER";
    const current = mockUseFacilityBilling();
    const pastDue = {
      ...current.billing,
      plan: "free",
      status: "past_due",
      isPro: false,
      hasActiveSubscription: false,
      canStartCheckout: false
    };
    mockUseFacilityBilling.mockReturnValue({ ...current, billing: pastDue });
    mockRefetch.mockResolvedValueOnce({
      data: { ...pastDue, cancelAtPeriodEnd: true, canCancelSubscription: false }
    });
    const screen = await render(<FacilityBillingHome />);
    expect(screen.queryByLabelText("Start Facility plan checkout")).toBeNull();
    expect(screen.getByLabelText("Manage Facility billing in Stripe")).toBeTruthy();
    await fireEvent.press(screen.getByLabelText("Cancel Facility renewal"));
    expect(
      screen.getByText(/Canceling renewal does not restore paid Facility access/)
    ).toBeTruthy();
    expect(screen.queryByText(/access remains active/i)).toBeNull();
    expect(mockCancelPlan).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByLabelText("Confirm cancel Facility renewal"));
    await screen.findByText(
      "Facility renewal was canceled. Paid Facility access is not active. Manage any outstanding invoice in Stripe."
    );
    expect(mockStartCheckout).not.toHaveBeenCalled();
    expect(screen.queryByText(/access remains active/i)).toBeNull();
  });

  it("does not label a past-due cancellation's financial period as active access", async () => {
    const current = mockUseFacilityBilling();
    mockUseFacilityBilling.mockReturnValue({
      ...current,
      billing: {
        ...current.billing,
        status: "past_due",
        cancelAtPeriodEnd: true,
        canCancelSubscription: false,
        canStartCheckout: false
      }
    });
    const screen = await render(<FacilityBillingHome />);
    expect(screen.queryByText("Access ends")).toBeNull();
    expect(screen.getByText("Current billing period through")).toBeTruthy();
    expect(screen.queryByText(/access remains active/i)).toBeNull();
  });

  it("shows an inline error when Facility cancellation fails", async () => {
    mockEntitlements.facilityRole = "OWNER";
    mockCancelPlan.mockRejectedValueOnce(
      new Error("Facility cancellation could not be confirmed.")
    );
    const screen = await render(<FacilityBillingHome />);

    await fireEvent.press(screen.getByLabelText("Cancel Facility renewal"));
    await fireEvent.press(screen.getByLabelText("Confirm cancel Facility renewal"));

    await waitFor(() =>
      expect(
        screen.getByText("Facility cancellation could not be confirmed.")
      ).toBeTruthy()
    );
    expect(mockRefetch).not.toHaveBeenCalled();
  });

  it("requires explicit backend permission before exposing Facility checkout", async () => {
    mockEntitlements.facilityRole = "OWNER";
    mockUseFacilityBilling.mockReturnValue({
      billing: {
        plan: "free",
        status: "inactive",
        billingSource: "free",
        canManageBilling: true,
        canCancelSubscription: false,
        canStartCheckout: false
      },
      isLoading: false,
      error: null,
      refetch: jest.fn(),
      startCheckout: jest.fn(),
      cancelPlan: jest.fn(),
      isStartingCheckout: false,
      isCanceling: false
    });

    const blocked = await render(<FacilityBillingHome />);
    expect(blocked.queryByLabelText("Start Facility plan checkout")).toBeNull();
    await blocked.unmount();

    mockUseFacilityBilling.mockReturnValue({
      billing: {
        plan: "free",
        status: "inactive",
        billingSource: "free",
        canManageBilling: true,
        canCancelSubscription: false,
        canStartCheckout: true
      },
      isLoading: false,
      error: null,
      refetch: jest.fn(),
      startCheckout: jest.fn(),
      cancelPlan: jest.fn(),
      isStartingCheckout: false,
      isCanceling: false
    });

    const allowed = await render(<FacilityBillingHome />);
    expect(allowed.getByLabelText("Start Facility plan checkout")).toBeEnabled();
  });

  it("opens only the interval with a verified Facility quote", async () => {
    mockEntitlements.facilityRole = "OWNER";
    mockUseFacilityBilling.mockReturnValue({
      billing: {
        plan: "free",
        status: "inactive",
        billingSource: "free",
        canManageBilling: true,
        canCancelSubscription: false,
        canStartCheckout: true
      },
      isLoading: false,
      error: null,
      refetch: mockRefetch,
      startCheckout: mockStartCheckout,
      cancelPlan: mockCancelPlan,
      isStartingCheckout: false,
      isCanceling: false
    });
    const screen = await render(<FacilityBillingHome />);

    expect(screen.getByText("Monthly: $100")).toBeTruthy();
    await fireEvent.press(screen.getByLabelText("Choose Facility yearly billing"));
    expect(screen.getByText("Yearly: $1,000")).toBeTruthy();
    await fireEvent.press(screen.getByLabelText("Start Facility plan checkout"));

    await waitFor(() => expect(mockStartCheckout).toHaveBeenCalledWith("yearly"));
    expect(openExternalUrl).toHaveBeenCalledWith(
      "https://checkout.stripe.com/c/pay/cs_test_facility"
    );
  });

  it("leaves Facility checkout disabled when its quote is unavailable", async () => {
    mockEntitlements.facilityRole = "OWNER";
    mockUseRecurringPriceQuotes.mockReturnValue({
      loading: false,
      ready: false,
      quotes: {}
    });
    mockUseFacilityBilling.mockReturnValue({
      billing: {
        plan: "free",
        status: "inactive",
        billingSource: "free",
        canManageBilling: true,
        canCancelSubscription: false,
        canStartCheckout: true
      },
      isLoading: false,
      error: null,
      refetch: mockRefetch,
      startCheckout: mockStartCheckout,
      cancelPlan: mockCancelPlan,
      isStartingCheckout: false,
      isCanceling: false
    });
    const screen = await render(<FacilityBillingHome />);

    expect(
      screen.getByText("Stripe pricing is unavailable. Checkout is disabled.")
    ).toBeTruthy();
    expect(screen.getByLabelText("Start Facility plan checkout")).toBeDisabled();
    await fireEvent.press(screen.getByLabelText("Start Facility plan checkout"));
    expect(mockStartCheckout).not.toHaveBeenCalled();
  });
});
