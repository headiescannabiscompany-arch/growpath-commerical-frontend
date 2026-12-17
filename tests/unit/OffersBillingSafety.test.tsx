import React from "react";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import { View as MockView } from "react-native";
import { findEventHandler } from "@testing-library/react-native/dist/events/propagation";

import Offers, { isExactOffersGiftContinuation } from "@/app/offers";
import {
  createCheckoutSession,
  createGiftCheckoutQuote,
  getGiftCheckoutRecovery,
  getSubscription,
  getSubscriptionSetupStatus
} from "@/api/subscription";
import { clearGiftCheckoutAttemptWhenAllowed } from "@/features/billing/giftCheckoutAttempt";

const mockRetryMe = jest.fn();
const mockPush = jest.fn();
const mockSearchParams: {
  subscription?: string;
  gift?: string | string[];
} = {};
let mockTrialUsed = true;
let mockTrialPlansUsed = ["pro", "commercial", "facility"];
let mockSubscriptionStatus = "inactive";
let mockActivePlan = "free";
let mockToken: string | null = "buyer-token";
let mockUserAvailable = true;
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const originalWindow = (globalThis as any).window;
const originalSessionStorageDescriptor = originalWindow
  ? Object.getOwnPropertyDescriptor(originalWindow, "sessionStorage")
  : undefined;
let attemptStorageValues = new Map<string, string>();

function giftQuote(overrides: Record<string, any> = {}) {
  return {
    schemaVersion: "gift_quote_v1",
    version: 1,
    plan: "pro",
    interval: "monthly",
    quantity: 1,
    amountCents: 1234,
    currency: "usd",
    renews: false,
    issuedAt: "2099-01-01T12:00:00.000Z",
    expiresAt: "2099-01-01T12:05:00.000Z",
    confirmationToken: "1.eyJzYWZlIjoidGVzdCJ9.c2lnbmF0dXJl",
    ...overrides
  };
}

function recurringQuotes() {
  const makeQuote = (
    plan: "pro" | "commercial" | "facility",
    interval: "monthly" | "yearly",
    unitAmount: number
  ) => ({
    available: true,
    plan,
    interval,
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
  });
  return {
    pro: {
      monthly: makeQuote("pro", "monthly", 1000),
      yearly: makeQuote("pro", "yearly", 10000)
    },
    commercial: {
      monthly: makeQuote("commercial", "monthly", 5000),
      yearly: makeQuote("commercial", "yearly", 50000)
    },
    facility: {
      monthly: makeQuote("facility", "monthly", 10000),
      yearly: makeQuote("facility", "yearly", 100000)
    }
  };
}

function installAttemptSessionStorage() {
  attemptStorageValues = new Map<string, string>();
  const windowObject = originalWindow || {};
  Object.defineProperty(windowObject, "sessionStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => attemptStorageValues.get(key) ?? null,
      removeItem: (key: string) => attemptStorageValues.delete(key),
      setItem: (key: string, value: string) => attemptStorageValues.set(key, value)
    }
  });
  (globalThis as any).window = windowObject;
}

jest.mock("expo-router", () => ({
  useLocalSearchParams: () => mockSearchParams,
  useRouter: () => ({ push: mockPush })
}));

jest.mock("@/auth/AuthContext", () => ({
  useAuth: () => ({
    token: mockToken,
    user:
      mockToken && mockUserAvailable
        ? {
            id: "buyer",
            subscriptionStatus: mockSubscriptionStatus,
            trialUsed: mockTrialUsed,
            trialPlansUsed: mockTrialPlansUsed
          }
        : null,
    isHydrating: false,
    retryMe: mockRetryMe
  })
}));

jest.mock("@/entitlements", () => ({
  useEntitlements: () => ({ plan: mockActivePlan })
}));

jest.mock("@/api/subscription", () => {
  const actual = jest.requireActual("@/api/subscription");
  return {
    ...actual,
    createCheckoutSession: jest.fn(),
    createGiftCheckoutQuote: jest.fn(),
    getGiftCheckoutRecovery: jest.fn(),
    getSubscription: jest.fn(),
    getSubscriptionSetupStatus: jest.fn(),
    isSafeStripeCheckoutUrl: (value: unknown) =>
      typeof value === "string" && value.startsWith("https://checkout.stripe.com/c/pay/")
  };
});

jest.mock("@/components/layout/AppPage", () => ({
  __esModule: true,
  default: ({ header, children }: any) => (
    <MockView>
      {header}
      {children}
    </MockView>
  )
}));

jest.mock("@/components/layout/AppCard", () => ({
  __esModule: true,
  default: ({ children }: any) => <MockView>{children}</MockView>
}));

describe("Offers billing safety", () => {
  it("exposes the visible plan title as the page heading", async () => {
    const screen = await render(<Offers />);
    await waitFor(() => expect(getSubscriptionSetupStatus).toHaveBeenCalled());

    expect(screen.getByRole("header", { name: "Choose your GrowPath plan" })).toHaveProp(
      "aria-level",
      1
    );
  });

  beforeEach(async () => {
    installAttemptSessionStorage();
    await clearGiftCheckoutAttemptWhenAllowed(true);
    mockTrialUsed = true;
    mockTrialPlansUsed = ["pro", "commercial", "facility"];
    mockSubscriptionStatus = "inactive";
    mockActivePlan = "free";
    mockToken = "buyer-token";
    mockUserAvailable = true;
    delete mockSearchParams.subscription;
    delete mockSearchParams.gift;
    jest.clearAllMocks();
    (getSubscriptionSetupStatus as jest.Mock).mockResolvedValue({
      mode: "live",
      giftCheckoutConfigured: false,
      trial: { enabled: true, days: 30 },
      catalogReady: true,
      quotes: recurringQuotes()
    });
    (getSubscription as jest.Mock).mockResolvedValue({
      plan: "free",
      subscriptionStatus: "inactive",
      canStartCheckout: true
    });
    (createCheckoutSession as jest.Mock).mockResolvedValue({});
    (createGiftCheckoutQuote as jest.Mock).mockResolvedValue(giftQuote());
    (getGiftCheckoutRecovery as jest.Mock).mockResolvedValue({
      state: "none",
      attempt: null
    });
  });

  afterAll(() => {
    if (originalWindow && originalSessionStorageDescriptor) {
      Object.defineProperty(
        originalWindow,
        "sessionStorage",
        originalSessionStorageDescriptor
      );
    } else if (originalWindow) {
      delete originalWindow.sessionStorage;
    }
    (globalThis as any).window = originalWindow;
  });

  it.each(["pricing", "subscription", "both"] as const)(
    "retries failed %s reads without starting checkout or changing the chosen interval",
    async (failed) => {
      const pricingFailed = failed !== "subscription";
      const subscriptionFailed = failed !== "pricing";
      if (pricingFailed) {
        (getSubscriptionSetupStatus as jest.Mock).mockRejectedValueOnce(new Error("503"));
      }
      if (subscriptionFailed) {
        (getSubscription as jest.Mock).mockRejectedValueOnce(new Error("503"));
      }

      const screen = await render(<Offers />);
      const retry = await screen.findByRole("button", { name: "Retry plan details" });
      await fireEvent.press(screen.getByRole("button", { name: "Yearly billing" }));
      const paidReview = screen.queryByLabelText("Review paid Pro Grower checkout");
      if (paidReview) expect(paidReview).toBeDisabled();
      expect(createCheckoutSession).not.toHaveBeenCalled();

      await fireEvent.press(retry);
      const review = await screen.findByLabelText("Review paid Pro Grower checkout");
      await waitFor(() => expect(review).toBeEnabled());
      expect(getSubscriptionSetupStatus).toHaveBeenCalledTimes(pricingFailed ? 2 : 1);
      expect(getSubscription).toHaveBeenCalledTimes(subscriptionFailed ? 2 : 1);
      expect(screen.getByRole("button", { name: "Yearly billing" }).props.accessibilityState.selected).toBe(true);
      expect(screen.queryByRole("button", { name: "Retry plan details" })).toBeNull();
      expect(createCheckoutSession).not.toHaveBeenCalled();
      expect(createGiftCheckoutQuote).not.toHaveBeenCalled();
      expect(mockRetryMe).not.toHaveBeenCalled();
    }
  );

  it("shows saved self-checkout recovery without opening or starting another purchase", async () => {
    (getSubscription as jest.Mock).mockResolvedValue({
      plan: "free",
      subscriptionStatus: "canceled",
      source: "stripe",
      active: false,
      paymentState: "nonpaid",
      consistency: "consistent",
      canStartCheckout: false,
      checkoutInProgress: true,
      canResumeCheckout: true,
      checkoutRecovery: {
        checkoutAttemptId: "123e4567-e89b-42d3-a456-426614174000",
        plan: "pro",
        interval: "monthly"
      }
    });
    const screen = await render(<Offers />);
    await waitFor(() =>
      expect(screen.getByLabelText("Resume saved subscription checkout")).toBeTruthy()
    );
    expect(screen.getByText(/saved monthly Pro checkout/)).toBeTruthy();
    expect(createCheckoutSession).not.toHaveBeenCalled();
  });

  it("blocks protected Admin personal checkout but leaves the existing gift controls available", async () => {
    mockTrialUsed = false;
    mockTrialPlansUsed = [];
    (getSubscription as jest.Mock).mockResolvedValueOnce({
      plan: "free",
      subscriptionStatus: "free",
      source: "platform",
      canStartCheckout: false,
      canResumeCheckout: false,
      checkoutBlockedReason: "protected_identity",
      trialUsed: false,
      trialPlansUsed: [],
      trialEligibility: {
        enabled: true,
        eligible: false,
        days: 30,
        policy: "one_per_account"
      }
    });
    (getSubscriptionSetupStatus as jest.Mock).mockResolvedValueOnce({
      mode: "live",
      giftCheckoutConfigured: true,
      trial: { enabled: true, days: 30 },
      catalogReady: true,
      quotes: recurringQuotes()
    });
    const screen = await render(<Offers />);
    await waitFor(() =>
      expect(
        screen.getAllByText(/Personal subscription checkout is disabled/).length
      ).toBeGreaterThan(0)
    );
    expect(screen.queryByText("Start 30-day trial")).toBeNull();
    expect(screen.queryByText("Review paid checkout")).toBeNull();
    expect(screen.queryByLabelText("Resume saved subscription checkout")).toBeNull();
    expect(screen.queryByText(/already used its one introductory trial/)).toBeNull();
    expect(screen.getByLabelText("Gift subscription mode")).toBeEnabled();
    await fireEvent.press(screen.getByLabelText("Gift subscription mode"));
    expect(screen.getByLabelText("Gift recipient email")).toBeTruthy();
    await fireEvent.changeText(
      screen.getByLabelText("Gift recipient email"),
      "recipient@example.com"
    );
    const review = screen.getByLabelText("Review Pro Grower authoritative gift price");
    expect(review).toBeEnabled();
    await fireEvent.press(review);
    await waitFor(() => expect(createGiftCheckoutQuote).toHaveBeenCalledTimes(1));
    expect(createCheckoutSession).not.toHaveBeenCalled();
  });

  it("does not advertise personal checkout for protected Admin while gifts are disabled", async () => {
    (getSubscription as jest.Mock).mockResolvedValueOnce({
      plan: "free",
      subscriptionStatus: "free",
      source: "platform",
      canStartCheckout: false,
      checkoutBlockedReason: "protected_identity",
      trialUsed: false,
      trialPlansUsed: [],
      trialEligibility: {
        enabled: true,
        eligible: false,
        days: 30,
        policy: "one_per_account"
      }
    });
    const screen = await render(<Offers />);
    await waitFor(() =>
      expect(
        screen.getAllByText(/Personal subscription checkout is disabled/).length
      ).toBeGreaterThan(0)
    );
    expect(screen.queryByText(/Buy for me remains available/)).toBeNull();
    expect(screen.queryByText(/already used its one introductory trial/)).toBeNull();
    expect(screen.getByLabelText("Gift subscriptions unavailable")).toBeDisabled();
    expect(createCheckoutSession).not.toHaveBeenCalled();
  });

  it("accepts only the exact raw web gift continuation", () => {
    expect(isExactOffersGiftContinuation({ gift: "1" }, "", "/offers?gift=1")).toBe(true);
    expect(isExactOffersGiftContinuation({ gift: "1" }, "", "/offers?gift=%31")).toBe(
      false
    );
    expect(isExactOffersGiftContinuation({ gift: "1" }, "", "/offers?%67ift=1")).toBe(
      false
    );
    expect(
      isExactOffersGiftContinuation(
        { gift: "1", extra: "1" },
        "",
        "/offers?gift=1&extra=1"
      )
    ).toBe(false);
    expect(
      isExactOffersGiftContinuation({ gift: ["1", "1"] }, "", "/offers?gift=1&gift=1")
    ).toBe(false);
    expect(
      isExactOffersGiftContinuation(
        { gift: "1", liveSessionId: "507f191e810c19729de86001" },
        "",
        "/offers?gift=1&liveSessionId=507f191e810c19729de86001"
      )
    ).toBe(true);
    expect(
      isExactOffersGiftContinuation(
        { gift: "1", liveSessionId: "bad" },
        "",
        "/offers?gift=1&liveSessionId=bad"
      )
    ).toBe(false);
  });

  it("preserves the second explicit action before immediate self checkout", async () => {
    const screen = await render(<Offers />);
    await waitFor(() => expect(getSubscriptionSetupStatus).toHaveBeenCalled());

    await fireEvent.press(screen.getAllByText("Review paid checkout")[1]);
    expect(createCheckoutSession).not.toHaveBeenCalled();
    expect(screen.getByText("Continue — billed $50")).toBeTruthy();

    await fireEvent.press(screen.getByText("Continue — billed $50"));
    await waitFor(() =>
      expect(createCheckoutSession).toHaveBeenCalledWith({
        plan: "commercial",
        interval: "monthly"
      })
    );
    expect(createGiftCheckoutQuote).not.toHaveBeenCalled();
  });

  it("offers exactly one account-wide trial on the plan the user chooses", async () => {
    mockTrialUsed = false;
    mockTrialPlansUsed = [];
    (getSubscription as jest.Mock).mockResolvedValueOnce({
      plan: "free",
      subscriptionStatus: "inactive",
      canStartCheckout: true,
      trialUsed: false,
      trialPlansUsed: [],
      trialEligibility: {
        enabled: true,
        eligible: true,
        days: 30,
        policy: "one_per_account"
      }
    });
    const screen = await render(<Offers />);

    await waitFor(() =>
      expect(
        screen.getByText(/one 30-day introductory trial.*account's only trial/i)
      ).toBeTruthy()
    );
    expect(screen.getAllByText("Start 30-day trial")).toHaveLength(2);
    expect(screen.getByRole("button", { name: "Choose or create a Facility" })).toBeOnTheScreen();
    expect(screen.queryByText(/separate.*trial/i)).toBeNull();
  });

  it("does not advertise another plan trial after any account trial was used", async () => {
    mockTrialUsed = true;
    mockTrialPlansUsed = ["pro"];
    (getSubscription as jest.Mock).mockResolvedValueOnce({
      plan: "free",
      subscriptionStatus: "inactive",
      canStartCheckout: true,
      trialUsed: true,
      trialPlansUsed: ["pro"],
      trialEligibility: {
        enabled: true,
        eligible: false,
        days: 30,
        policy: "one_per_account"
      }
    });
    const screen = await render(<Offers />);

    await waitFor(() =>
      expect(screen.getByText(/already used its one introductory trial/i)).toBeTruthy()
    );
    expect(screen.queryByText("Start 30-day trial")).toBeNull();
    expect(screen.getAllByText("Review paid checkout")).toHaveLength(2);
    expect(screen.getByRole("button", { name: "Choose or create a Facility" })).toBeOnTheScreen();
  });

  it("keeps self checkout closed when the exact recurring quote is malformed", async () => {
    const quotes = recurringQuotes();
    quotes.commercial.monthly = {
      ...quotes.commercial.monthly,
      plan: "facility"
    };
    (getSubscriptionSetupStatus as jest.Mock).mockResolvedValueOnce({
      mode: "live",
      giftCheckoutConfigured: false,
      trial: { enabled: true, days: 30 },
      catalogReady: true,
      quotes
    });
    const screen = await render(<Offers />);

    await waitFor(() => expect(getSubscriptionSetupStatus).toHaveBeenCalled());
    expect(screen.getByLabelText("Review paid Commercial checkout")).toBeDisabled();
    expect(screen.getByLabelText("Review paid Pro Grower checkout")).toBeEnabled();
    await fireEvent.press(screen.getByLabelText("Review paid Commercial checkout"));
    expect(createCheckoutSession).not.toHaveBeenCalled();
  });

  it("does not offer self checkout for active gift or cancel-scheduled access", async () => {
    (getSubscription as jest.Mock).mockResolvedValueOnce({
      plan: "pro",
      subscriptionStatus: "active",
      source: "gift",
      giftEntitlementEndsAt: "2030-05-15T18:30:00.000Z"
    });
    const screen = await render(<Offers />);

    await waitFor(() =>
      expect(screen.getAllByText(/prepaid gift does not renew/i).length).toBeGreaterThan(
        0
      )
    );
    expect(screen.queryByText("Review paid checkout")).toBeNull();
    expect(screen.queryByText(/Start 30-day trial/)).toBeNull();
    expect(createCheckoutSession).not.toHaveBeenCalled();
  });

  it("opens payment help and purchaser history without starting checkout", async () => {
    const screen = await render(<Offers />);
    await waitFor(() => expect(getSubscriptionSetupStatus).toHaveBeenCalled());

    await fireEvent.press(screen.getByLabelText("Open payment help"));
    expect(screen.getByText("Payment Issues Help")).toBeTruthy();
    await fireEvent.press(screen.getByText("Close"));
    await fireEvent.press(screen.getByLabelText("View gifts purchased by this account"));

    expect(mockPush).toHaveBeenCalledWith("/account/sent-gifts");
    expect(createCheckoutSession).not.toHaveBeenCalled();
  });

  it("keeps ordinary subscription return behavior separate from gifts", async () => {
    mockSearchParams.subscription = "success";
    mockSearchParams.gift = "success";
    mockRetryMe.mockResolvedValue(undefined);
    const screen = await render(<Offers />);

    await waitFor(() => expect(mockRetryMe).toHaveBeenCalledTimes(1));
    expect(
      screen.getByText(
        "You’re back from Stripe. Your plan may take a moment to update. Check Billing before starting another checkout."
      )
    ).toBeTruthy();
    expect(screen.queryByText(/prepaid Pro gift will be delivered/i)).toBeNull();
    await fireEvent.press(screen.getByLabelText("Check my plan in Billing"));
    expect(mockPush).toHaveBeenCalledTimes(1);
    expect(mockPush).toHaveBeenCalledWith("/account/billing");
    expect(createCheckoutSession).not.toHaveBeenCalled();
    expect(createGiftCheckoutQuote).not.toHaveBeenCalled();
  });

  it("opens Billing without repeating checkout when the return refresh fails", async () => {
    mockSearchParams.subscription = "success";
    mockRetryMe.mockRejectedValueOnce(new Error("offline"));
    const screen = await render(<Offers />);
    await screen.findByText(
      "GrowPath couldn’t refresh your plan. Check Billing before starting another checkout."
    );
    await fireEvent.press(screen.getByLabelText("Check my plan in Billing"));
    expect(mockRetryMe).toHaveBeenCalledTimes(1);
    expect(mockPush).toHaveBeenCalledTimes(1);
    expect(mockPush).toHaveBeenCalledWith("/account/billing");
    expect(createCheckoutSession).not.toHaveBeenCalled();
    expect(createGiftCheckoutQuote).not.toHaveBeenCalled();
  });

  it("keeps the return action out of canceled checkouts", async () => {
    mockSearchParams.subscription = "canceled";
    const screen = await render(<Offers />);
    await screen.findByText(
      "Checkout canceled. No new payment was submitted by this checkout."
    );
    expect(screen.queryByLabelText("Check my plan in Billing")).toBeNull();
    expect(mockRetryMe).not.toHaveBeenCalled();
    expect(mockPush).not.toHaveBeenCalled();
    expect(createCheckoutSession).not.toHaveBeenCalled();
  });

  it("does not present a private plan link on a signed-out return", async () => {
    mockSearchParams.subscription = "success";
    mockToken = null;
    mockRetryMe.mockResolvedValueOnce(undefined);
    const screen = await render(<Offers />);
    await waitFor(() => expect(getSubscriptionSetupStatus).toHaveBeenCalled());
    expect(screen.queryByLabelText("Check my plan in Billing")).toBeNull();
    expect(mockPush).not.toHaveBeenCalled();
    expect(createCheckoutSession).not.toHaveBeenCalled();
  });

  it("blocks every gift control while production setup reports disabled", async () => {
    mockSearchParams.gift = "1";
    const screen = await render(<Offers />);
    await waitFor(() => expect(getSubscriptionSetupStatus).toHaveBeenCalled());

    expect(screen.getByLabelText("Gift subscriptions unavailable")).toBeDisabled();
    expect(screen.queryByLabelText("Gift recipient email")).toBeNull();
    expect(createGiftCheckoutQuote).not.toHaveBeenCalled();
    expect(createCheckoutSession).not.toHaveBeenCalled();
  });

  it("enters gift mode from the exact continuation only after auth and setup", async () => {
    mockSearchParams.gift = "1";
    (getSubscriptionSetupStatus as jest.Mock).mockResolvedValueOnce({
      mode: "live",
      giftCheckoutConfigured: true,
      trial: { enabled: true, days: 30 }
    });
    const screen = await render(<Offers />);

    await waitFor(() =>
      expect(screen.getByLabelText("Gift recipient email")).toBeTruthy()
    );
    expect(screen.getByLabelText("Gift subscription mode")).toBeSelected();
    expect(
      screen.getByText(/Facility billing stays tied to one selected workspace/)
    ).toBeTruthy();
    expect(
      screen.queryByLabelText("Review Facility authoritative gift price")
    ).toBeNull();
  });

  it("does not enter gift mode from duplicate continuation values", async () => {
    mockSearchParams.gift = ["1", "1"];
    (getSubscriptionSetupStatus as jest.Mock).mockResolvedValueOnce({
      mode: "live",
      giftCheckoutConfigured: true,
      trial: { enabled: true, days: 30 }
    });
    const screen = await render(<Offers />);

    await waitFor(() => expect(getSubscriptionSetupStatus).toHaveBeenCalledTimes(1));
    expect(screen.queryByLabelText("Gift recipient email")).toBeNull();
    expect(screen.getByLabelText("Gift subscription mode")).not.toBeSelected();
  });

  it("opens the gift link straight to independently priced monthly and annual gifts", async () => {
    mockToken = null;
    mockSearchParams.gift = "1";
    const quotes = recurringQuotes();
    quotes.pro.yearly.unitAmount = 7601;
    (getSubscriptionSetupStatus as jest.Mock).mockResolvedValueOnce({
      giftCheckoutConfigured: true,
      quotes
    });
    const screen = await render(<Offers />);

    expect(await screen.findByText("$10 · one-time gift")).toBeTruthy();
    expect(screen.getByText("$50 · one-time gift")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "One year" }));
    expect(screen.getByText("$76.01 · one-time gift")).toBeTruthy();
    expect(screen.getByText("$500 · one-time gift")).toBeTruthy();
    expect(screen.queryByText(/one introductory trial/i)).toBeNull();
    expect(screen.queryByLabelText("Gift recipient email")).toBeNull();
    expect(screen.queryByText("Facility")).toBeNull();
    expect(mockPush).not.toHaveBeenCalled();
    expect(getSubscription).not.toHaveBeenCalled();
    expect(getGiftCheckoutRecovery).not.toHaveBeenCalled();
    expect(createGiftCheckoutQuote).not.toHaveBeenCalled();
    expect(createCheckoutSession).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByRole("button", { name: "Buy with an existing account" }));
    expect(mockPush).toHaveBeenCalledWith("/login?next=%2Foffers%3Fgift%3D1");
  });

  it("keeps a partial session on the public review and never guesses a missing gift price", async () => {
    mockUserAvailable = false;
    mockSearchParams.gift = "1";
    (getSubscriptionSetupStatus as jest.Mock).mockResolvedValueOnce({
      giftCheckoutConfigured: true
    });
    const screen = await render(<Offers />);
    expect(await screen.findAllByText("Price unavailable for this term")).toHaveLength(2);
    expect(screen.queryByLabelText("Gift recipient email")).toBeNull();
    expect(getGiftCheckoutRecovery).not.toHaveBeenCalled();
    expect(createGiftCheckoutQuote).not.toHaveBeenCalled();
    expect(createCheckoutSession).not.toHaveBeenCalled();
  });

  it("lets a guest retry the public catalog without a payment or sign-in", async () => {
    mockToken = null;
    mockSearchParams.gift = "1";
    (getSubscriptionSetupStatus as jest.Mock)
      .mockRejectedValueOnce(new Error("unavailable"))
      .mockResolvedValueOnce({ giftCheckoutConfigured: true, quotes: recurringQuotes() });
    const screen = await render(<Offers />);
    const retry = await screen.findByRole("button", { name: "Check again" });
    expect(screen.queryByText(/one-time gift/)).toBeNull();
    await fireEvent.press(retry);
    expect(await screen.findByText("$10 · one-time gift")).toBeTruthy();
    expect(mockPush).not.toHaveBeenCalled();
    expect(getSubscription).not.toHaveBeenCalled();
    expect(createCheckoutSession).not.toHaveBeenCalled();
  });

  it("opens public gift review from the signed-out plan list", async () => {
    mockToken = null;
    (getSubscriptionSetupStatus as jest.Mock).mockResolvedValueOnce({
      giftCheckoutConfigured: true,
      quotes: recurringQuotes()
    });
    const screen = await render(<Offers />);
    await fireEvent.press(await screen.findByRole("button", { name: "Review prepaid gifts" }));
    expect(mockPush).toHaveBeenCalledWith("/offers?gift=1");
    expect(createCheckoutSession).not.toHaveBeenCalled();
  });

  it("clears manually selected gift mode when authentication is lost", async () => {
    (getSubscriptionSetupStatus as jest.Mock).mockResolvedValueOnce({
      mode: "live",
      giftCheckoutConfigured: true,
      trial: { enabled: true, days: 30 }
    });
    const screen = await render(<Offers />);
    await waitFor(() =>
      expect(screen.getByLabelText("Gift subscription mode")).toBeTruthy()
    );
    await fireEvent.press(screen.getByLabelText("Gift subscription mode"));
    expect(screen.getByLabelText("Gift recipient email")).toBeTruthy();

    mockToken = null;
    await screen.rerender(<Offers />);

    await waitFor(() =>
      expect(screen.queryByLabelText("Gift recipient email")).toBeNull()
    );
    expect(screen.getByLabelText("Gift checkout sign in required")).toBeTruthy();
    expect(createGiftCheckoutQuote).not.toHaveBeenCalled();
    expect(createCheckoutSession).not.toHaveBeenCalled();
  });

  it("shows cross-device server recovery even when gift checkout is disabled", async () => {
    (getGiftCheckoutRecovery as jest.Mock).mockResolvedValueOnce({
      state: "recoverable",
      attempt: {
        checkoutAttemptId: "123e4567-e89b-42d3-a456-426614174000",
        checkoutState: "open",
        plan: "pro",
        interval: "monthly",
        amountCents: 1234,
        currency: "usd",
        expiresAt: "2099-01-01T13:00:00.000Z",
        canReconcile: true
      }
    });
    const screen = await render(<Offers />);

    await waitFor(() =>
      expect(screen.getByLabelText("Gift subscriptions unavailable")).toBeDisabled()
    );
    await waitFor(() =>
      expect(
        screen.getByLabelText("Check active gift checkout for this account")
      ).toBeTruthy()
    );
    expect(
      screen.getByText(/active monthly Pro gift checkout for \$12\.34/i)
    ).toBeTruthy();
    expect(screen.queryByLabelText("Gift recipient email")).toBeNull();
    expect(createGiftCheckoutQuote).not.toHaveBeenCalled();
    expect(createCheckoutSession).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByLabelText("Check active gift checkout for this account"));
    expect(mockPush).toHaveBeenCalledWith("/account/gift-checkout/recover");
  });

  it("hides hardcoded gift pricing until a recipient-bound server quote is reviewed", async () => {
    (getSubscriptionSetupStatus as jest.Mock).mockResolvedValueOnce({
      mode: "test",
      giftCheckoutConfigured: true,
      trial: { enabled: true, days: 30 }
    });
    const screen = await render(<Offers />);
    await waitFor(() =>
      expect(screen.getByLabelText("Gift subscription mode")).toBeEnabled()
    );
    await fireEvent.press(screen.getByLabelText("Gift subscription mode"));

    expect(
      screen.getByLabelText("Pro Grower gift price pending server quote")
    ).toBeTruthy();
    expect(screen.queryByText("$10")).toBeNull();
    expect(
      screen.getByLabelText("Review Pro Grower authoritative gift price")
    ).toBeDisabled();
    await fireEvent.changeText(
      screen.getByLabelText("Gift recipient email"),
      " Friend@Example.com "
    );
    await fireEvent.changeText(screen.getByLabelText("Gift recipient name"), "Casey");
    await fireEvent.changeText(screen.getByLabelText("Gift message"), "Enjoy this");
    await fireEvent.press(screen.getByLabelText("Review Pro Grower authoritative gift price"));

    await waitFor(() => expect(createGiftCheckoutQuote).toHaveBeenCalledTimes(1));
    const quoteRequest = (createGiftCheckoutQuote as jest.Mock).mock.calls[0][0];
    expect(quoteRequest).toEqual({
      plan: "pro",
      interval: "monthly",
      checkoutAttemptId: expect.stringMatching(UUID_V4),
      giftRecipientEmail: "friend@example.com",
      giftRecipientName: "Casey",
      giftMessage: "Enjoy this"
    });
    expect(screen.getByText("$12.34")).toBeTruthy();
    expect(screen.getByText("Recipient email: friend@example.com")).toBeTruthy();
    expect(screen.getByText("Recipient name: Casey")).toBeTruthy();
    expect(screen.getByText("Gift message: Enjoy this")).toBeTruthy();
    expect(
      screen.getByText(
        "Access begins only after the recipient successfully claims the gift."
      )
    ).toBeTruthy();
    expect(createCheckoutSession).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByLabelText("Confirm and continue - $12.34"));
    await waitFor(() => expect(createCheckoutSession).toHaveBeenCalledTimes(1));
    expect(createCheckoutSession).toHaveBeenCalledWith({
      plan: "pro",
      interval: "monthly",
      giftMode: true,
      giftRecipientEmail: "friend@example.com",
      giftRecipientName: "Casey",
      giftMessage: "Enjoy this",
      checkoutAttemptId: quoteRequest.checkoutAttemptId,
      giftQuoteToken: giftQuote().confirmationToken
    });
  });

  it("invalidates a quote after edits and safely rotates only its quote-only attempt", async () => {
    (getSubscriptionSetupStatus as jest.Mock).mockResolvedValueOnce({
      mode: "test",
      giftCheckoutConfigured: true,
      trial: { enabled: true, days: 30 }
    });
    (createGiftCheckoutQuote as jest.Mock)
      .mockResolvedValueOnce(giftQuote())
      .mockResolvedValueOnce(giftQuote({ amountCents: 1500 }));
    const screen = await render(<Offers />);
    await waitFor(() =>
      expect(screen.getByLabelText("Gift subscription mode")).toBeEnabled()
    );
    await fireEvent.press(screen.getByLabelText("Gift subscription mode"));
    await fireEvent.changeText(
      screen.getByLabelText("Gift recipient email"),
      "friend@example.com"
    );
    await fireEvent.press(screen.getByLabelText("Review Pro Grower authoritative gift price"));
    await waitFor(() => expect(screen.getByText("$12.34")).toBeTruthy());
    const firstId = (createGiftCheckoutQuote as jest.Mock).mock.calls[0][0]
      .checkoutAttemptId;

    await fireEvent.changeText(screen.getByLabelText("Gift message"), "Changed after review");
    await waitFor(() => expect(screen.queryByText("$12.34")).toBeNull());
    expect(
      screen.getByLabelText("Review Pro Grower authoritative gift price")
    ).toBeEnabled();
    await fireEvent.press(screen.getByLabelText("Review Pro Grower authoritative gift price"));

    await waitFor(() => expect(createGiftCheckoutQuote).toHaveBeenCalledTimes(2));
    const secondId = (createGiftCheckoutQuote as jest.Mock).mock.calls[1][0]
      .checkoutAttemptId;
    expect(secondId).toMatch(UUID_V4);
    expect(secondId).not.toBe(firstId);
    expect(screen.getByText("$15.00")).toBeTruthy();
    expect(createCheckoutSession).not.toHaveBeenCalled();
  });

  it("guards rapid actions and routes ambiguous edited attempts into reconciliation", async () => {
    (getSubscriptionSetupStatus as jest.Mock).mockResolvedValueOnce({
      mode: "test",
      giftCheckoutConfigured: true,
      trial: { enabled: true, days: 30 }
    });
    let resolveQuote: (value: any) => void = () => undefined;
    (createGiftCheckoutQuote as jest.Mock).mockImplementationOnce(
      () => new Promise((resolve) => (resolveQuote = resolve))
    );
    let rejectCreate: (reason?: any) => void = () => undefined;
    (createCheckoutSession as jest.Mock).mockImplementationOnce(
      () => new Promise((_resolve, reject) => (rejectCreate = reject))
    );
    const screen = await render(<Offers />);
    await waitFor(() =>
      expect(screen.getByLabelText("Gift subscription mode")).toBeEnabled()
    );
    await fireEvent.press(screen.getByLabelText("Gift subscription mode"));
    await fireEvent.changeText(
      screen.getByLabelText("Gift recipient email"),
      "friend@example.com"
    );

    await fireEvent.press(screen.getByLabelText("Review Pro Grower authoritative gift price"));
    await fireEvent.press(screen.getByLabelText("Review Pro Grower authoritative gift price"));
    await waitFor(() => expect(createGiftCheckoutQuote).toHaveBeenCalledTimes(1));
    await act(async () => {
      resolveQuote(giftQuote());
      await Promise.resolve();
    });
    await waitFor(() => expect(screen.getByText("$12.34")).toBeTruthy());

    const confirmation = screen.getByLabelText("Confirm and continue - $12.34");
    const { handler: confirm } = findEventHandler(confirmation, "press", { bubbles: true });
    if (!confirm) throw new Error("Expected the rendered checkout confirmation handler.");
    await act(() => {
      confirm();
      confirm();
    });
    await waitFor(() => expect(createCheckoutSession).toHaveBeenCalledTimes(1));
    await act(async () => {
      rejectCreate(new Error("Checkout response was uncertain."));
      await Promise.resolve();
    });
    await waitFor(() =>
      expect(screen.getByLabelText("Check saved gift checkout")).toBeTruthy()
    );

    await fireEvent.changeText(screen.getByLabelText("Gift recipient name"), "Edited");
    await waitFor(() => expect(screen.queryByText("$12.34")).toBeNull());
    expect(
      screen.queryByLabelText("Review Pro Grower authoritative gift price")
    ).toBeNull();
    expect(screen.getByLabelText("Check saved gift checkout")).toBeTruthy();
    expect(createGiftCheckoutQuote).toHaveBeenCalledTimes(1);
    expect(createCheckoutSession).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByLabelText("Check saved gift checkout"));
    const savedAttemptId = (createCheckoutSession as jest.Mock).mock.calls[0][0]
      .checkoutAttemptId;
    expect(savedAttemptId).toMatch(UUID_V4);
    await waitFor(() =>
      expect(mockPush).toHaveBeenCalledWith(
        `/account/gift-checkout/cancel?checkout_attempt_id=${savedAttemptId}`
      )
    );
    expect(mockPush).toHaveBeenCalledTimes(1);
    expect(createCheckoutSession).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByLabelText("Buy for me mode"));
    await waitFor(() =>
      expect(screen.getByLabelText("Check saved checkout from this browser")).toBeTruthy()
    );
  });

  it("keeps an ambiguous checkout recoverable after reload when gifts become unavailable", async () => {
    (getSubscriptionSetupStatus as jest.Mock).mockResolvedValue({
      mode: "test",
      giftCheckoutConfigured: true,
      trial: { enabled: true, days: 30 }
    });
    (createCheckoutSession as jest.Mock).mockRejectedValueOnce(
      new Error("Network response unknown")
    );
    const first = await render(<Offers />);
    await waitFor(() =>
      expect(first.getByLabelText("Gift subscription mode")).toBeEnabled()
    );
    await fireEvent.press(first.getByLabelText("Gift subscription mode"));
    await fireEvent.changeText(
      first.getByLabelText("Gift recipient email"),
      "friend@example.com"
    );
    await fireEvent.press(first.getByLabelText("Review Pro Grower authoritative gift price"));
    await waitFor(() => expect(first.getByText("$12.34")).toBeTruthy());
    await fireEvent.press(first.getByLabelText("Confirm and continue - $12.34"));
    await waitFor(() => expect(createCheckoutSession).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(first.getByLabelText("Check saved gift checkout")).toBeTruthy()
    );
    await first.unmount();

    (getSubscriptionSetupStatus as jest.Mock).mockResolvedValue({
      mode: "live",
      giftCheckoutConfigured: false,
      trial: { enabled: true, days: 30 }
    });
    const reloaded = await render(<Offers />);
    await waitFor(() =>
      expect(reloaded.getByLabelText("Gift subscriptions unavailable")).toBeDisabled()
    );
    await waitFor(() =>
      expect(
        reloaded.getByLabelText("Check saved checkout from this browser")
      ).toBeTruthy()
    );
    expect(reloaded.queryByLabelText("Gift recipient email")).toBeNull();
    expect(createGiftCheckoutQuote).toHaveBeenCalledTimes(1);
    expect(createCheckoutSession).toHaveBeenCalledTimes(1);
    await fireEvent.press(reloaded.getByLabelText("Check saved checkout from this browser"));
    expect(mockPush).toHaveBeenCalledWith(
      expect.stringMatching(
        /^\/account\/gift-checkout\/cancel\?checkout_attempt_id=[0-9a-f-]{36}$/i
      )
    );
  });
});
