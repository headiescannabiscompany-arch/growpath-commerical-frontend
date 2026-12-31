import React from "react";
import { render } from "@testing-library/react-native";

import PrivacyPage from "@/app/privacy";
import TermsPage from "@/app/terms";

jest.mock("expo-router", () => ({
  Link: ({ children, href }: { children: React.ReactNode; href: string }) => {
    const { Text } = require("react-native");
    return (
      <Text accessibilityRole="link" accessibilityHint={href}>
        {children}
      </Text>
    );
  },
  useRouter: () => ({ back: jest.fn(), canGoBack: () => true, replace: jest.fn() })
}));

describe("owner-confirmed policy contacts", () => {
  it.each([
    ["Privacy Policy", PrivacyPage, "December 31, 2026"],
    ["Terms of Service", TermsPage, "December 16, 2026"]
  ] as const)("shows the monitored mailbox on %s", (title, Page, updated) => {
    const screen = render(<Page />);
    expect(screen.getByRole("header", { name: title })).toBeTruthy();
    const contact = Page === TermsPage
      ? /^For terms, legal, or account notices, contact admin@growpathai\.com\./
      : /^For privacy questions or data-rights requests, contact admin@growpathai\.com\. For legal notices, use admin@growpathai\.com\./;
    expect(screen.getByText(contact)).toBeTruthy();
    expect(screen.queryByText(/privacy@growpathai\.com/)).toBeNull();
    expect(screen.queryByText(/legal@growpathai\.com/)).toBeNull();
    expect(screen.getByText(`Last updated: ${updated}`)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Back" })).toBeTruthy();
  });

  it("explains mobile alert delivery and how to keep only the inbox", () => {
    const screen = render(<PrivacyPage />);
    expect(screen.getByRole("header", { name: "Phone notifications" })).toBeTruthy();
    const disclosure = screen.getByText(/links a device token to your account/);
    expect(disclosure).toHaveTextContent(/Expo.*Apple on iPhone and iPad.*Google on Android/);
    expect(disclosure).toHaveTextContent(/device verification alert.*do not need to enter a code/);
    expect(disclosure).toHaveTextContent(/keep inbox alerts.*turn off Device push.*Save notification settings/);
  });

  it("distinguishes local photo drafts from uploads after an interrupted save", () => {
    const screen = render(<PrivacyPage />);
    expect(screen.getByRole("header", { name: "Journal photo drafts" })).toBeTruthy();
    const drafts = screen.getByText(/unsent Journal photo drafts/);
    expect(drafts).toHaveTextContent(/Replacing the device or removing the app can erase/);
    expect(drafts).toHaveTextContent(/Saving a draft does not post it/);
    expect(drafts).toHaveTextContent(/uploaded to GrowPath before the entry finished saving/);
    expect(drafts).toHaveTextContent(/Discarding the draft removes only the copy on your device/);
  });

  it("keeps the LLC, notice contacts and independent course sellers distinct", () => {
    const screen = render(<TermsPage />);
    expect(screen.getByRole("header", { name: "Platform Operator" })).toBeTruthy();
    expect(
      screen.getByText(
        "Triple Bag Genetics, LLC operates GrowPathAI. The mailing address for business correspondence and legal notices is 14328 Twig Rd, Silver Spring, MD 20905, United States. You can reach us at admin@growpathai.com. Independent creators supply their own seller details for their courses."
      )
    ).toBeTruthy();
    expect(screen.queryByText(/sole proprietor|Interactive Framework Builders/i)).toBeNull();
    expect(
      screen.getByRole("link", { name: "Withdraw from a course contract / Vertrag widerrufen" })
    ).toHaveProp("accessibilityHint", "/course-withdrawal");
  });

  it("customer rights clarification separates payment processing from refund rights", () => {
    const fetchGuard = jest.spyOn(global, "fetch").mockImplementation(() => {
      throw new Error("Network forbidden in customer-rights copy checks");
    });
    const screen = render(<TermsPage />);
    try {
      expect(
        screen.getByText(/Payments are processed through the billing provider shown at checkout\./)
      ).toBeTruthy();
      expect(
        screen.getByText(/For billing, cancellation or refund questions, contact billing@growpathai\.com\./)
      ).toBeTruthy();
      expect(
        screen.getByText(/These terms and any manual review do not limit your right to a refund, cancellation or other remedy required by applicable law\./)
      ).toBeTruthy();
      expect(screen.queryByText(/refunds are handled through the billing provider/)).toBeNull();
      expect(fetchGuard).not.toHaveBeenCalled();
    } finally {
      screen.unmount();
      fetchGuard.mockRestore();
    }
  });
});
