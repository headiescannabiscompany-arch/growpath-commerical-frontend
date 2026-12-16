import React from "react";
import { Picker } from "@react-native-picker/picker";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import { getCurrentFiber } from "@testing-library/react-native/dist/helpers/fiber";

import StripeConnectPayoutCard from "@/components/account/StripeConnectPayoutCard";
import { SELLER_COUNTRIES } from "@/constants/sellerCountries";

const mockGetStatus = jest.fn();
const mockStartOnboarding = jest.fn();
const mockDashboardLink = jest.fn();
const mockOpenExternalUrl = jest.fn();
jest.mock("@/auth/AuthContext", () => ({ useOptionalAuth: () => null }));

jest.mock("@/api/stripeConnect", () => ({
  getConnectPayoutStatus: (...args: any[]) => mockGetStatus(...args),
  startConnectPayoutOnboarding: (...args: any[]) => mockStartOnboarding(...args),
  createConnectPayoutDashboardLink: (...args: any[]) => mockDashboardLink(...args)
}));

jest.mock("@/utils/openExternalUrl", () => ({
  openExternalUrl: (...args: any[]) => mockOpenExternalUrl(...args)
}));

function connectStatus(overrides: Record<string, unknown> = {}) {
  return {
    connected: false,
    onboardingStatus: "none",
    chargesEnabled: false,
    transfersEnabled: false,
    payoutsEnabled: false,
    detailsSubmitted: false,
    requirements: {
      disabledReason: "",
      currentlyDueCount: 0,
      eventuallyDueCount: 0,
      pastDueCount: 0,
      pendingVerificationCount: 0
    },
    payoutManagement: "stripe_connect_dashboard",
    ...overrides
  };
}

function sellerCountryProps(screen: Awaited<ReturnType<typeof render>>): React.ComponentProps<typeof Picker> {
  // The label resolves to a host node in RNTL 14. Read the actual Picker's committed props.
  let fiber = screen.getByLabelText("Seller country").unstable_fiber;
  while (fiber !== null) {
    const current = getCurrentFiber(fiber);
    if (current.type === Picker) return current.memoizedProps;
    fiber = current.return;
  }
  throw new Error("Seller country Picker is not mounted");
}

describe("StripeConnectPayoutCard", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetStatus.mockResolvedValue(connectStatus());
    mockStartOnboarding.mockResolvedValue({
      url: "https://connect.stripe.com/setup/test",
      status: connectStatus({ connected: true, onboardingStatus: "pending" }),
      payoutManagement: "stripe_connect_dashboard"
    });
    mockDashboardLink.mockResolvedValue({
      url: "https://connect.stripe.com/express/test",
      status: connectStatus(),
      payoutManagement: "stripe_connect_dashboard"
    });
    mockOpenExternalUrl.mockResolvedValue(undefined);
  });

  it("keeps a failed initial read unknown and retries without starting setup", async () => {
    mockGetStatus.mockRejectedValueOnce(new Error("Status unavailable"));
    const screen = await render(<StripeConnectPayoutCard />);
    await screen.findByText("Status unavailable");
    expect(screen.getByText("Unable to verify")).toBeTruthy();
    expect(screen.queryByText("Not connected")).toBeNull();
    expect(screen.queryByLabelText("Seller country")).toBeNull();
    expect(screen.queryByTestId("stripe-connect-provider-action")).toBeNull();
    await fireEvent.press(screen.getByLabelText("Refresh Stripe payout status"));
    await screen.findByText("Not connected");
    expect(screen.getByLabelText("Seller country")).toBeTruthy();
    expect(mockStartOnboarding).not.toHaveBeenCalled();
    expect(mockDashboardLink).not.toHaveBeenCalled();
  });

  it("does not call a failed refresh disconnected or require new seller setup", async () => {
    mockGetStatus.mockResolvedValueOnce(
      connectStatus({ connected: true, onboardingStatus: "pending" })
    );
    const screen = await render(<StripeConnectPayoutCard />);
    await screen.findByText("Resume Stripe setup");
    mockGetStatus.mockRejectedValueOnce(new Error("Refresh unavailable"));
    await fireEvent.press(screen.getByLabelText("Refresh Stripe payout status"));
    await screen.findByText("Refresh unavailable");
    expect(screen.getByText("Unable to verify")).toBeTruthy();
    expect(screen.queryByText("Not connected")).toBeNull();
    expect(screen.queryByLabelText("Seller country")).toBeNull();
    expect(screen.queryByTestId("stripe-connect-provider-action")).toBeNull();
    mockGetStatus.mockResolvedValueOnce(
      connectStatus({ connected: true, onboardingStatus: "pending" })
    );
    await fireEvent.press(screen.getByLabelText("Refresh Stripe payout status"));
    await screen.findByText("Resume Stripe setup");
    expect(mockStartOnboarding).not.toHaveBeenCalled();
  });

  it("withholds readiness while a fresh verification is pending", async () => {
    const ready = connectStatus({
      connected: true,
      onboardingStatus: "complete",
      transfersEnabled: true,
      payoutsEnabled: true,
      detailsSubmitted: true
    });
    mockGetStatus.mockResolvedValueOnce(ready);
    const screen = await render(<StripeConnectPayoutCard />);
    await screen.findByText("Ready");
    let resolveStatus!: (value: any) => void;
    mockGetStatus.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveStatus = resolve;
      })
    );
    await fireEvent.press(screen.getByLabelText("Refresh Stripe payout status"));
    expect(screen.getByText("Checking Stripe payout status...")).toBeTruthy();
    expect(screen.queryByText("Ready")).toBeNull();
    expect(screen.queryByTestId("stripe-connect-provider-action")).toBeNull();
    await act(async () => resolveStatus(ready));
    expect(screen.getByText("Ready")).toBeTruthy();
  });

  it("starts server-controlled onboarding for a disconnected seller", async () => {
    const screen = await render(<StripeConnectPayoutCard />);
    await screen.findByText("Set up Stripe payouts");
    await fireEvent(screen.getByLabelText("Seller country"), "valueChange", "US");
    await fireEvent.press(screen.getByText("Set up Stripe payouts"));

    await waitFor(() => expect(mockStartOnboarding).toHaveBeenCalledTimes(1));
    expect(mockStartOnboarding).toHaveBeenCalledWith("US");
    expect(mockOpenExternalUrl).toHaveBeenCalledWith(
      "https://connect.stripe.com/setup/test"
    );
  });

  it.each([false, true])(
    "opens an Accounts v2 onboarding link without claiming readiness (resuming: %s)",
    async (resuming) => {
      mockGetStatus.mockResolvedValue(
        connectStatus({
          connected: resuming,
          onboardingStatus: resuming ? "pending" : "none"
        })
      );
      const url = "https://accounts.stripe.com/r/acct_test#alu_test_example";
      mockStartOnboarding.mockResolvedValue({
        url,
        status: connectStatus({ connected: true, onboardingStatus: "pending" }),
        payoutManagement: "stripe_connect_dashboard"
      });

      const screen = await render(<StripeConnectPayoutCard />);
      await screen.findByText(resuming ? "Resume Stripe setup" : "Set up Stripe payouts");
      if (!resuming) {
        await fireEvent(screen.getByLabelText("Seller country"), "valueChange", "CA");
      }
      await fireEvent.press(
        screen.getByText(resuming ? "Resume Stripe setup" : "Set up Stripe payouts")
      );

      await waitFor(() => expect(mockOpenExternalUrl).toHaveBeenCalledWith(url));
      expect(mockStartOnboarding).toHaveBeenCalledTimes(1);
      expect(mockStartOnboarding).toHaveBeenCalledWith(resuming ? undefined : "CA");
      expect(mockDashboardLink).not.toHaveBeenCalled();
      expect(screen.getByText("Setup in progress")).toBeTruthy();
      expect(screen.queryByText("Ready")).toBeNull();
    }
  );

  it("uses a resume action when Stripe reports incomplete onboarding", async () => {
    mockGetStatus.mockResolvedValue(
      connectStatus({ connected: true, onboardingStatus: "pending" })
    );

    const screen = await render(<StripeConnectPayoutCard />);

    expect(await screen.findByText("Setup in progress")).toBeTruthy();
    expect(screen.getByText("Resume Stripe setup")).toBeTruthy();
    expect(screen.queryByLabelText("Seller country")).toBeNull();
  });

  it("opens Stripe payout management only after provider-verified readiness", async () => {
    mockGetStatus.mockResolvedValue(
      connectStatus({
        connected: true,
        onboardingStatus: "complete",
        transfersEnabled: true,
        payoutsEnabled: true,
        detailsSubmitted: true
      })
    );

    const screen = await render(<StripeConnectPayoutCard />);
    const action = await screen.findByText("Open Stripe payouts");
    await fireEvent.press(action);

    await waitFor(() => expect(mockDashboardLink).toHaveBeenCalledTimes(1));
    expect(mockStartOnboarding).not.toHaveBeenCalled();
    expect(mockOpenExternalUrl).toHaveBeenCalledWith(
      "https://connect.stripe.com/express/test"
    );
  });

  it.each([
    "https://example.com/not-stripe",
    "https://accounts.stripe.com.example.com/r/test",
    "https://connect.stripe.com.example.com/setup/test",
    "https://accounts.stripe.com@evil.example/r/test",
    "https://evil.example@accounts.stripe.com/r/test",
    "https://user:password@connect.stripe.com/setup/test",
    "https://accounts.stripe.com:444/r/test",
    "http://accounts.stripe.com/r/test",
    "http://connect.stripe.com/setup/test",
    "javascript:alert(1)",
    "/relative-link",
    null
  ])("refuses an untrusted payout-management URL: %s", async (url) => {
    mockStartOnboarding.mockResolvedValue({
      url,
      status: connectStatus(),
      payoutManagement: "stripe_connect_dashboard"
    });

    const screen = await render(<StripeConnectPayoutCard />);
    await screen.findByText("Set up Stripe payouts");
    await fireEvent(screen.getByLabelText("Seller country"), "valueChange", "US");
    await fireEvent.press(screen.getByText("Set up Stripe payouts"));

    expect(
      await screen.findByText("Stripe returned an invalid payout-management link.")
    ).toBeTruthy();
    expect(mockOpenExternalUrl).not.toHaveBeenCalled();
  });

  it("does not load or render outside the caller's entitlement boundary", async () => {
    const screen = await render(<StripeConnectPayoutCard enabled={false} />);

    expect(screen.toJSON()).toBeNull();
    expect(mockGetStatus).not.toHaveBeenCalled();
  });

  it("requires a country choice without defaulting to the United States", async () => {
    const screen = await render(<StripeConnectPayoutCard />);
    await screen.findByText("Set up Stripe payouts");
    expect(sellerCountryProps(screen).selectedValue).toBe("");
    expect(
      screen.getByTestId("stripe-connect-provider-action").props.accessibilityState
        .disabled
    ).toBe(true);
    await fireEvent.press(screen.getByText("Set up Stripe payouts"));
    expect(mockStartOnboarding).not.toHaveBeenCalled();
    await fireEvent(screen.getByLabelText("Seller country"), "valueChange", "ZZ");
    await fireEvent.press(screen.getByText("Set up Stripe payouts"));
    expect(mockStartOnboarding).not.toHaveBeenCalled();
  });

  it("keeps country selection after failed setup and locks it while opening", async () => {
    let rejectSetup!: (error: Error) => void;
    mockStartOnboarding.mockReturnValue(
      new Promise((_resolve, reject) => {
        rejectSetup = reject;
      })
    );
    const screen = await render(<StripeConnectPayoutCard />);
    await screen.findByText("Set up Stripe payouts");
    await fireEvent(screen.getByLabelText("Seller country"), "valueChange", "GB");
    await fireEvent.press(screen.getByText("Set up Stripe payouts"));
    expect(sellerCountryProps(screen).enabled).toBe(false);
    await act(async () => rejectSetup(new Error("Setup verification failed")));
    await screen.findByText("Setup verification failed");
    expect(sellerCountryProps(screen).selectedValue).toBe("GB");
    expect(mockStartOnboarding).toHaveBeenCalledTimes(1);
  });

  it("offers named unique ISO country choices", () => {
    expect(SELLER_COUNTRIES).toHaveLength(249);
    expect(new Set(SELLER_COUNTRIES.map((item) => item.code)).size).toBe(249);
    expect(SELLER_COUNTRIES).toEqual(
      expect.arrayContaining([
        { code: "US", label: "United States" },
        { code: "GB", label: "United Kingdom" },
        { code: "CA", label: "Canada" }
      ])
    );
  });
});
