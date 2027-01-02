import React from "react";
import { render } from "@testing-library/react-native";

import PrivacyPage from "@/app/privacy";
import TermsPage from "@/app/terms";

jest.mock("expo-router", () => ({
  useRouter: () => ({ back: jest.fn(), canGoBack: () => true, replace: jest.fn() })
}));

describe("owner-confirmed policy contacts", () => {
  it.each([
    ["Privacy Policy", PrivacyPage, "January 1, 2027"],
    ["Terms of Service", TermsPage, "September 21, 2026"]
  ] as const)("shows the monitored mailbox on %s", (title, Page, updated) => {
    const screen = render(<Page />);
    expect(screen.getByRole("header", { name: title })).toBeTruthy();
    expect(screen.getByText(/admin@growpathai\.com/)).toBeTruthy();
    expect(screen.queryByText(/privacy@growpathai\.com/)).toBeNull();
    expect(screen.queryByText(/legal@growpathai\.com/)).toBeNull();
    expect(screen.getByText(`Last updated: ${updated}`)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Back" })).toBeTruthy();
  });

  it("keeps AI processing visible beside the mobile notices", () => {
    const screen = render(<PrivacyPage />);
    expect(screen.getByRole("header", { name: "External AI Processing" })).toBeTruthy();
    expect(screen.getByText(/OpenAI processes requests/)).toBeTruthy();
  });

  it("explains legacy Android storage access and the photo choice", () => {
    const screen = render(<PrivacyPage />);
    expect(screen.getByRole("header", { name: "Plant ID camera on Android" })).toBeTruthy();
    const camera = screen.getByText(/Android 9 and earlier/);
    expect(camera).toHaveTextContent(/Camera and Storage.*read and write files in shared storage/);
    expect(camera).toHaveTextContent(/Add Photos instead.*Confirming a camera photo uploads/);
    expect(camera).toHaveTextContent(/decide when to run identification/);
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
});
