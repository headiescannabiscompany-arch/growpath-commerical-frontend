import React from "react";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";

import ComplimentaryGrantsAdminCard from "@/features/admin/ComplimentaryGrantsAdminCard";

const mockList = jest.fn();
const mockIssue = jest.fn();
const mockListFacilityWorkspaces = jest.fn();
const mockResend = jest.fn();
const mockRevoke = jest.fn();

jest.mock("@/api/complimentaryGrants", () => ({
  listComplimentaryGrants: (...args: any[]) => mockList(...args),
  issueComplimentaryGrant: (...args: any[]) => mockIssue(...args),
  listComplimentaryFacilityWorkspaces: (...args: any[]) =>
    mockListFacilityWorkspaces(...args),
  resendComplimentaryGrant: (...args: any[]) => mockResend(...args),
  revokeComplimentaryGrant: (...args: any[]) => mockRevoke(...args)
}));

jest.mock("@/components/layout/AppCard", () => {
  const React = require("react");
  const { Text, View } = require("react-native");
  return function MockAppCard({ title, subtitle, children }: any) {
    return (
      <View>
        <Text>{title}</Text>
        <Text>{subtitle}</Text>
        {children}
      </View>
    );
  };
});

const pendingGrant = {
  id: "grant-1",
  recipientEmail: "recipient@example.com",
  recipientName: "Recipient",
  message: "Welcome",
  plan: "pro",
  duration: "month",
  facilityId: null,
  status: "pending",
  reason: "Influencer evaluation",
  issuedAt: "2026-09-03T12:00:00.000Z",
  claimExpiresAt: "2026-09-10T12:00:00.000Z",
  entitlementEndsAt: null,
  revocationReason: "",
  complimentary: true,
  paymentState: "nonpaid",
  renews: false,
  emailDelivery: {
    status: "sent",
    attempts: 1,
    lastAttemptAt: "2026-09-03T12:00:00.000Z",
    sentAt: "2026-09-03T12:00:01.000Z",
    failureKind: null,
    nextAttemptAt: null,
    exhaustedAt: null,
    lastErrorCode: ""
  }
} as const;

describe("ComplimentaryGrantsAdminCard", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockList.mockResolvedValue({ grants: [pendingGrant], nextCursor: null });
    mockListFacilityWorkspaces.mockResolvedValue({
      recipientEmail: "recipient@example.com",
      workspaces: []
    });
  });

  it("loads recent nonpaid grants and states the Stripe boundary", async () => {
    const screen = await render(<ComplimentaryGrantsAdminCard />);

    await waitFor(() =>
      expect(screen.getByText("recipient@example.com · pro · month")).toBeTruthy()
    );
    expect(mockList).toHaveBeenCalledWith({ limit: 5 });
    expect(
      screen.getByText(
        "Grant one non-renewing month or year by email. This never creates a Stripe Customer, Checkout Session, Subscription, Invoice, or PaymentIntent."
      )
    ).toBeTruthy();
    expect(screen.getByText(/pending · nonpaid · does not renew/)).toBeTruthy();
  });

  it("normalizes form text and issues default one-month Pro access", async () => {
    const issued = {
      ...pendingGrant,
      id: "grant-2",
      recipientEmail: "new@example.com"
    };
    mockIssue.mockResolvedValue({ grant: issued, deliveryAccepted: true });
    const screen = await render(<ComplimentaryGrantsAdminCard />);
    await waitFor(() => expect(mockList).toHaveBeenCalled());

    await fireEvent.changeText(
      screen.getByLabelText("Complimentary recipient email"),
      " NEW@Example.com "
    );
    await fireEvent.changeText(
      screen.getByLabelText("Complimentary recipient name"),
      " New Recipient "
    );
    await fireEvent.changeText(
      screen.getByLabelText("Complimentary message"),
      " Welcome aboard "
    );
    await fireEvent.changeText(
      screen.getByLabelText("Complimentary audit reason"),
      " Influencer evaluation "
    );
    await fireEvent.press(screen.getByText("Issue complimentary access"));

    await waitFor(() =>
      expect(mockIssue).toHaveBeenCalledWith({
        recipientEmail: "new@example.com",
        recipientName: "New Recipient",
        message: "Welcome aboard",
        plan: "pro",
        duration: "month",
        reason: "Influencer evaluation"
      })
    );
    expect(
      screen.getByText(
        "Complimentary access was issued and the claim email was accepted."
      )
    ).toBeTruthy();
    expect(screen.getByText("new@example.com · pro · month")).toBeTruthy();
  });

  it("hides paid-period timing when the server does not enable it", async () => {
    const screen = await render(<ComplimentaryGrantsAdminCard />);
    await waitFor(() => expect(screen.getByText(/pending · nonpaid/)).toBeTruthy());
    expect(screen.queryByLabelText("Complimentary start timing")).toBeNull();
  });

  it("issues an explicitly selected paid-period gift and resets timing for Facility", async () => {
    mockList.mockResolvedValue({
      grants: [pendingGrant],
      nextCursor: null,
      paidPeriodGiftsEnabled: true
    });
    mockIssue.mockResolvedValue({
      grant: { ...pendingGrant, startMode: "after_paid_period" },
      deliveryAccepted: true
    });
    const screen = await render(<ComplimentaryGrantsAdminCard />);
    const timing = await screen.findByLabelText("Complimentary start timing");
    expect(screen.queryByText(/The invitation does not stop renewal/)).toBeNull();
    await fireEvent(timing, "valueChange", "after_paid_period");
    expect(screen.getByText(/The invitation does not stop renewal/)).toBeTruthy();
    await fireEvent.changeText(
      screen.getByLabelText("Complimentary recipient email"),
      "recipient@example.com"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Complimentary audit reason"),
      "Approved paid-period gift"
    );
    await fireEvent.press(screen.getByText("Issue complimentary access"));
    await waitFor(() =>
      expect(mockIssue).toHaveBeenCalledWith(
        expect.objectContaining({
          plan: "pro",
          startMode: "after_paid_period"
        })
      )
    );
    await fireEvent(screen.getByLabelText("Complimentary plan"), "valueChange", "facility");
    expect(screen.queryByLabelText("Complimentary start timing")).toBeNull();
    await fireEvent(screen.getByLabelText("Complimentary plan"), "valueChange", "commercial");
    expect(screen.getByLabelText("Complimentary start timing")).toBeTruthy();
    expect(screen.queryByText(/The invitation does not stop renewal/)).toBeNull();
  });

  it("shows scheduled gift timing and cancels only the gift, not Stripe renewal", async () => {
    const scheduled = {
      ...pendingGrant,
      status: "scheduled",
      startMode: "after_paid_period",
      scheduledStartsAt: "2026-10-15T22:15:22.000Z",
      scheduledBlockCode: null
    };
    mockList.mockResolvedValue({
      grants: [scheduled],
      nextCursor: null,
      paidPeriodGiftsEnabled: true
    });
    mockRevoke.mockResolvedValue({ ...scheduled, status: "revoked" });
    const screen = await render(<ComplimentaryGrantsAdminCard />);
    expect(await screen.findByText(/Estimated gift start:/)).toBeTruthy();
    expect(screen.queryByText("Resend claim email")).toBeNull();
    expect(
      screen.getByText(/Canceling this gift does not restart Stripe renewal/)
    ).toBeTruthy();
    await fireEvent.changeText(
      screen.getByLabelText("Action reason for recipient@example.com"),
      "Recipient requested cancellation"
    );
    await fireEvent.press(screen.getByText("Cancel scheduled gift"));
    await waitFor(() =>
      expect(mockRevoke).toHaveBeenCalledWith(
        "grant-1",
        "Recipient requested cancellation"
      )
    );
    expect(
      screen.getByText(
        "The scheduled gift was canceled. Stripe renewal was not restarted."
      )
    ).toBeTruthy();
    expect(mockIssue).not.toHaveBeenCalled();
  });

  it("keeps issuance disabled until email and audit reason are valid", async () => {
    const screen = await render(<ComplimentaryGrantsAdminCard />);
    await waitFor(() => expect(mockList).toHaveBeenCalled());

    expect(
      screen.getByRole("button", { name: "Issue complimentary access" }).props
        .accessibilityState
    ).toEqual({ disabled: true });
    await fireEvent.changeText(
      screen.getByLabelText("Complimentary recipient email"),
      "recipient@example.com"
    );
    await fireEvent.changeText(screen.getByLabelText("Complimentary audit reason"), "short");
    expect(
      screen.getByRole("button", { name: "Issue complimentary access" }).props
        .accessibilityState
    ).toEqual({ disabled: true });
    await fireEvent.changeText(
      screen.getByLabelText("Complimentary audit reason"),
      "Valid reason"
    );
    expect(
      screen.getByRole("button", { name: "Issue complimentary access" }).props
        .accessibilityState
    ).toEqual({ disabled: false });
  });

  it("requires and submits one owned workspace for a Facility grant", async () => {
    const facilityGrant = {
      ...pendingGrant,
      id: "grant-facility",
      plan: "facility",
      facilityId: "507f191e810c19729de86001"
    } as const;
    mockListFacilityWorkspaces.mockResolvedValue({
      recipientEmail: "recipient@example.com",
      workspaces: [
        {
          facilityId: facilityGrant.facilityId,
          name: "North Greenhouse",
          workspaceReference: "FAC-101"
        }
      ]
    });
    mockIssue.mockResolvedValue({ grant: facilityGrant, deliveryAccepted: true });
    const screen = await render(<ComplimentaryGrantsAdminCard />);
    await waitFor(() => expect(mockList).toHaveBeenCalled());

    await fireEvent.changeText(
      screen.getByLabelText("Complimentary recipient email"),
      "recipient@example.com"
    );
    await fireEvent(screen.getByLabelText("Complimentary plan"), "valueChange", "facility");
    await fireEvent.changeText(
      screen.getByLabelText("Complimentary audit reason"),
      "Approved Facility demonstration access"
    );
    expect(screen.getByRole("button", { name: "Issue complimentary access" })).toBeDisabled();

    await fireEvent.press(
      screen.getByLabelText("Find complimentary recipient Facility workspaces")
    );
    await waitFor(() =>
      expect(mockListFacilityWorkspaces).toHaveBeenCalledWith("recipient@example.com")
    );
    await fireEvent(
      screen.getByLabelText("Complimentary Facility workspace"),
      "valueChange",
      facilityGrant.facilityId
    );
    await fireEvent.press(screen.getByText("Issue complimentary access"));

    await waitFor(() =>
      expect(mockIssue).toHaveBeenCalledWith({
        recipientEmail: "recipient@example.com",
        recipientName: "",
        message: "",
        plan: "facility",
        duration: "month",
        facilityId: facilityGrant.facilityId,
        reason: "Approved Facility demonstration access"
      })
    );
  });

  it("discards a workspace lookup when the recipient changes before it resolves", async () => {
    let resolveLookup!: (value: {
      recipientEmail: string;
      workspaces: Array<{
        facilityId: string;
        name: string;
        workspaceReference: string | null;
      }>;
    }) => void;
    mockListFacilityWorkspaces.mockReturnValue(
      new Promise((resolve) => {
        resolveLookup = resolve;
      })
    );
    const screen = await render(<ComplimentaryGrantsAdminCard />);
    await waitFor(() => expect(mockList).toHaveBeenCalled());
    await fireEvent.changeText(
      screen.getByLabelText("Complimentary recipient email"),
      "first@example.com"
    );
    await fireEvent(screen.getByLabelText("Complimentary plan"), "valueChange", "facility");
    await fireEvent.press(
      screen.getByLabelText("Find complimentary recipient Facility workspaces")
    );
    await fireEvent.changeText(
      screen.getByLabelText("Complimentary recipient email"),
      "second@example.com"
    );
    resolveLookup({
      recipientEmail: "first@example.com",
      workspaces: [
        {
          facilityId: "507f191e810c19729de86001",
          name: "Old Recipient Workspace",
          workspaceReference: null
        }
      ]
    });

    await waitFor(() => expect(mockListFacilityWorkspaces).toHaveBeenCalledTimes(1));
    expect(screen.queryByLabelText("Complimentary Facility workspace")).toBeNull();
    expect(screen.getByRole("button", { name: "Issue complimentary access" })).toBeDisabled();
  });

  it.each(["recipient", "plan"] as const)(
    "ignores a stale workspace lookup rejection after the %s changes",
    async (change) => {
      let rejectLookup!: (error: Error) => void;
      mockListFacilityWorkspaces.mockReturnValueOnce(
        new Promise((_resolve, reject) => {
          rejectLookup = reject;
        })
      );
      const screen = await render(<ComplimentaryGrantsAdminCard />);
      await waitFor(() => expect(mockList).toHaveBeenCalled());
      await fireEvent.changeText(
        screen.getByLabelText("Complimentary recipient email"),
        "first@example.com"
      );
      await fireEvent(screen.getByLabelText("Complimentary plan"), "valueChange", "facility");
      await fireEvent.press(
        screen.getByLabelText("Find complimentary recipient Facility workspaces")
      );
      expect(mockListFacilityWorkspaces).toHaveBeenCalledWith("first@example.com");

      if (change === "recipient") {
        await fireEvent.changeText(
          screen.getByLabelText("Complimentary recipient email"),
          "second@example.com"
        );
      } else {
        await fireEvent(screen.getByLabelText("Complimentary plan"), "valueChange", "pro");
      }
      await act(async () => rejectLookup(new Error("Previous recipient lookup failed")));

      expect(screen.queryByText("Previous recipient lookup failed")).toBeNull();
      expect(screen.queryByLabelText("Complimentary Facility workspace")).toBeNull();
      expect(mockListFacilityWorkspaces).toHaveBeenCalledTimes(1);
      expect(mockIssue).not.toHaveBeenCalled();
    }
  );

  it("shows a current workspace lookup failure and permits a successful retry", async () => {
    mockListFacilityWorkspaces
      .mockRejectedValueOnce(new Error("Current recipient lookup failed"))
      .mockResolvedValueOnce({
        recipientEmail: "recipient@example.com",
        workspaces: [
          {
            facilityId: "507f191e810c19729de86001",
            name: "Recipient Greenhouse",
            workspaceReference: "FAC-101"
          }
        ]
      });
    const screen = await render(<ComplimentaryGrantsAdminCard />);
    await waitFor(() => expect(mockList).toHaveBeenCalled());
    await fireEvent.changeText(
      screen.getByLabelText("Complimentary recipient email"),
      "recipient@example.com"
    );
    await fireEvent(screen.getByLabelText("Complimentary plan"), "valueChange", "facility");
    await fireEvent.press(
      screen.getByLabelText("Find complimentary recipient Facility workspaces")
    );

    expect(await screen.findByText("Current recipient lookup failed")).toBeTruthy();
    expect(screen.queryByLabelText("Complimentary Facility workspace")).toBeNull();
    await fireEvent.press(
      screen.getByLabelText("Find complimentary recipient Facility workspaces")
    );

    expect(await screen.findByLabelText("Complimentary Facility workspace")).toBeTruthy();
    expect(screen.queryByText("Current recipient lookup failed")).toBeNull();
    expect(mockListFacilityWorkspaces).toHaveBeenNthCalledWith(
      2,
      "recipient@example.com"
    );
    expect(mockIssue).not.toHaveBeenCalled();
  });

  it("passes an audited reason through resend and revoke actions", async () => {
    mockResend.mockResolvedValue({ grant: pendingGrant, deliveryAccepted: true });
    mockRevoke.mockResolvedValue({ ...pendingGrant, status: "revoked" });
    const screen = await render(<ComplimentaryGrantsAdminCard />);
    await waitFor(() =>
      expect(screen.getByText("recipient@example.com · pro · month")).toBeTruthy()
    );

    const reasonInput = screen.getByLabelText("Action reason for recipient@example.com");
    await fireEvent.changeText(reasonInput, " Retry after delivery repair ");
    await fireEvent.press(screen.getByText("Resend claim email"));

    await waitFor(() =>
      expect(mockResend).toHaveBeenCalledWith("grant-1", "Retry after delivery repair")
    );
    expect(screen.getByText("The claim email was accepted for delivery.")).toBeTruthy();

    await fireEvent.changeText(
      screen.getByLabelText("Action reason for recipient@example.com"),
      " Recipient request "
    );
    await fireEvent.press(screen.getByText("Cancel invitation"));

    await waitFor(() =>
      expect(mockRevoke).toHaveBeenCalledWith("grant-1", "Recipient request")
    );
    expect(
      screen.getByText("Complimentary access was revoked. No Stripe action was taken.")
    ).toBeTruthy();
    expect(screen.queryByText("Resend claim email")).toBeNull();
  });

  it("loads older grants through the server cursor without losing the first page", async () => {
    const olderGrant = {
      ...pendingGrant,
      id: "grant-older",
      recipientEmail: "older@example.com",
      status: "expired"
    } as const;
    mockList
      .mockResolvedValueOnce({ grants: [pendingGrant], nextCursor: "next-cursor" })
      .mockResolvedValueOnce({ grants: [olderGrant], nextCursor: null });

    const screen = await render(<ComplimentaryGrantsAdminCard />);
    await waitFor(() =>
      expect(screen.getByText("recipient@example.com · pro · month")).toBeTruthy()
    );

    await fireEvent.press(
      screen.getByRole("button", { name: "Load more complimentary grants" })
    );

    await waitFor(() =>
      expect(mockList).toHaveBeenNthCalledWith(2, {
        limit: 5,
        cursor: "next-cursor"
      })
    );
    expect(screen.getByText("recipient@example.com · pro · month")).toBeTruthy();
    expect(screen.getByText("older@example.com · pro · month")).toBeTruthy();
  });
});
