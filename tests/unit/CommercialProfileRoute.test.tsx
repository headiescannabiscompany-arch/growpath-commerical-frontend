import React from "react";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";

import CommercialProfileRoute from "@/app/home/commercial/profile";

const mockApiRequest = jest.fn();
const mockPush = jest.fn();
let mockAuthUser: any = {
  id: "brand-user-1",
  email: "brand@example.com",
  displayName: "Brand Owner"
};

jest.mock("expo-router", () => {
  const React = require("react");
  const { Text } = require("react-native");
  return {
    Link: ({ asChild, children, href }: any) =>
      asChild
        ? React.createElement(React.Fragment, null, children)
        : React.createElement(Text, { accessibilityRole: "link", href }, children),
    useRouter: () => ({ push: mockPush }),
    usePathname: () => "/home/commercial/profile"
  };
});

jest.mock("@/auth/AuthContext", () => ({
  useAuth: () => ({
    user: mockAuthUser
  })
}));

jest.mock("@/api/apiRequest", () => ({
  apiRequest: (...args: any[]) => mockApiRequest(...args)
}));

jest.mock("@/components/InlineError", () => ({
  InlineError: () => null
}));

jest.mock("@/entitlements", () => ({
  CAPABILITY_KEYS: {
    COURSES_SELL_PAID: "COURSES_SELL_PAID"
  },
  useEntitlements: () => ({
    ready: true,
    plan: "commercial",
    mode: "commercial",
    can: (capability: string) => capability === "COURSES_SELL_PAID"
  })
}));

jest.mock("@/components/account/StripeConnectPayoutCard", () => {
  const React = require("react");
  const { Text } = require("react-native");
  return function MockStripeConnectPayoutCard() {
    return React.createElement(Text, null, "Stripe seller payouts");
  };
});

jest.mock("@/components/layout/AppPage", () => {
  const React = require("react");
  const { View } = require("react-native");
  return ({ children, header }: any) => React.createElement(View, null, header, children);
});

jest.mock("@/components/layout/AppCard", () => {
  const React = require("react");
  const { View } = require("react-native");
  return ({ children }: any) => React.createElement(View, null, children);
});

function holdNextStorefrontRead() {
  const respond = mockApiRequest.getMockImplementation()!;
  let finish!: () => void;
  mockApiRequest.mockImplementationOnce((...args: unknown[]) =>
    new Promise((resolve) => {
      finish = () => resolve(respond(...args));
    })
  );
  return () => finish();
}

describe("CommercialProfileRoute", () => {
  beforeEach(() => {
    mockApiRequest.mockReset();
    mockPush.mockReset();
    mockAuthUser = {
      id: "brand-user-1",
      email: "brand@example.com",
      displayName: "Brand Owner"
    };
    mockApiRequest.mockImplementation((path: string, options?: any) => {
      if (path === "/api/commercial/storefront" && !options) {
        return Promise.resolve({
          storefront: {
            id: "storefront-1",
            businessName: "Living Soil Labs",
            name: "Living Soil Labs",
            slug: "living-soil-labs",
            accountType: "soil_nutrient_brand",
            bio: "Purpose-built soil and nutrient lines",
            websiteUrl: "https://example.com",
            supportEmail: "support@growpathai.com",
            socialLinks: ["https://instagram.com/livingsoil"],
            forumDisplayName: "Living Soil Support",
            storefrontStatus: "published",
            status: "published"
          }
        });
      }
      if (path === "/api/commercial/storefront" && options?.method === "PATCH") {
        return Promise.resolve({ storefront: { id: "storefront-1", ...options.body } });
      }
      return Promise.resolve({});
    });
  });

  it("separates brand identity from account controls", async () => {
    const finishRead = holdNextStorefrontRead();
    const screen = await render(<CommercialProfileRoute />);

    expect(screen.getByText("Brand Profile & Billing")).toBeTruthy();
    expect(screen.getByText("Brand identity checklist")).toBeTruthy();
    expect(screen.getByText("Public storefront discovery")).toBeTruthy();
    expect(screen.getByText("Brand support and education")).toBeTruthy();
    expect(screen.getByText("Billing and account controls")).toBeTruthy();
    expect(
      screen.getByText("Public storefront: Waiting for saved brand details.")
    ).toBeTruthy();
    expect(screen.queryByText(/Legacy brand profile:/)).toBeNull();
    expect(
      screen.getByText("Public product detail: Waiting for saved brand details.")
    ).toBeTruthy();
    expect(screen.queryByText(/your-brand-slug/)).toBeNull();
    expect(screen.queryByText(/Public storefront alias:/)).toBeNull();
    expect(screen.queryByText(/Public product alias:/)).toBeNull();
    expect(screen.getByText("Switch Workspace")).toBeTruthy();
    expect(screen.getByText("Open Account Profile")).toBeTruthy();
    expect(screen.getByText("Stripe seller payouts")).toBeTruthy();
    expect(screen.queryByText("Report Bug")).toBeNull();
    await act(async () => finishRead());
    await waitFor(() => expect(screen.getByText("Living Soil Labs")).toBeTruthy());
    expect(screen.getByDisplayValue("support@growpathai.com")).toBeTruthy();
    expect(screen.getByText("Public storefront: /store/living-soil-labs")).toBeTruthy();
    expect(
      screen.getByText(
        "Public product detail: Save and publish a product to create its URL under /store/living-soil-labs."
      )
    ).toBeTruthy();
    expect(screen.queryByText(/Legacy brand profile:/)).toBeNull();

    await fireEvent.changeText(
      screen.getByLabelText("Commercial brand name"),
      "Triple Bag Genetics"
    );
    await fireEvent.changeText(screen.getByLabelText("Commercial public slug"), "triple-bag");
    await fireEvent.changeText(screen.getByLabelText("Commercial brand type"), "breeder");
    await fireEvent.changeText(
      screen.getByLabelText("Commercial storefront visibility"),
      "published"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial website URL"),
      "https://triple.example"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial support email"),
      "help@triple.example"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial forum display name"),
      "Triple Bag Support"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial external links"),
      "https://instagram.com/triple, https://youtube.com/triple"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial public bio"),
      "Seed line and evidence run support"
    );
    await fireEvent.press(screen.getByLabelText("Save commercial brand profile"));

    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith(
        "/api/commercial/storefront",
        expect.objectContaining({
          method: "PATCH",
          body: expect.objectContaining({
            name: "Triple Bag Genetics",
            businessName: "Triple Bag Genetics",
            slug: "triple-bag",
            accountType: "breeder",
            bio: "Seed line and evidence run support",
            websiteUrl: "https://triple.example",
            supportEmail: "help@triple.example",
            forumDisplayName: "Triple Bag Support",
            storefrontStatus: "published",
            status: "published",
            socialLinks: ["https://instagram.com/triple", "https://youtube.com/triple"]
          })
        })
      )
    );
  });

  it("shows the Living Soil Labs starter draft when no storefront exists", async () => {
    mockAuthUser = {
      ...mockAuthUser,
      businessName: "Living Soil Labs"
    };
    mockApiRequest.mockImplementation((path: string, options?: any) => {
      if (path === "/api/commercial/storefront" && !options) {
        return Promise.resolve({ storefront: null });
      }
      return Promise.resolve({});
    });

    const screen = await render(<CommercialProfileRoute />);

    await waitFor(() => expect(screen.getByText("Living Soil Labs")).toBeTruthy());
    expect(screen.getAllByDisplayValue("Living Soil Labs").length).toBeGreaterThanOrEqual(
      2
    );
    expect(screen.getByText(/authenticated business name/i)).toBeTruthy();
    expect(
      screen.getByDisplayValue(
        "Rooted in Science. Grown by Nature. Pre-launch placeholder brand. All inventory starts at zero and prices stay TBD until the owner edits them."
      )
    ).toBeTruthy();
  });

  it("never inserts Living Soil Labs into an unrelated empty commercial profile", async () => {
    mockApiRequest.mockImplementation((path: string, options?: any) => {
      if (path === "/api/commercial/storefront" && !options) {
        return Promise.resolve({ storefront: null });
      }
      return Promise.resolve({});
    });

    const screen = await render(<CommercialProfileRoute />);

    await waitFor(() => expect(screen.getByText("Not set")).toBeTruthy());
    expect(screen.queryByText(/Living Soil Labs/i)).toBeNull();
    expect(screen.queryByDisplayValue("Living Soil Labs")).toBeNull();
    expect(screen.getByText(/never inserted/i)).toBeTruthy();
  });

  it("keeps pending and failed reads unknown and blocks editing until Retry succeeds", async () => {
    let rejectRead!: (error: Error) => void;
    mockApiRequest.mockImplementationOnce(
      () =>
        new Promise((_, reject) => {
          rejectRead = reject;
        })
    );
    const screen = await render(<CommercialProfileRoute />);
    expect(screen.queryByText("Not set")).toBeNull();
    expect(screen.queryByText("draft")).toBeNull();
    expect(screen.getByLabelText("Commercial brand name").props.editable).toBe(false);
    await act(async () => rejectRead(new Error("offline")));
    expect(screen.queryByText("Not set")).toBeNull();
    await fireEvent.changeText(screen.getByLabelText("Commercial brand name"), "Unsaved test");
    await fireEvent.press(screen.getByLabelText("Save commercial brand profile"));
    expect(mockApiRequest).toHaveBeenCalledTimes(1);
    const retry = screen.getByLabelText("Retry brand profile");
    const finishRead = holdNextStorefrontRead();
    await act(async () => {
      await fireEvent.press(retry);
      await fireEvent.press(retry);
    });
    await act(async () => finishRead());
    await waitFor(() => expect(screen.getByText("Living Soil Labs")).toBeTruthy());
    expect(mockApiRequest).toHaveBeenCalledTimes(2);
    expect(screen.getByLabelText("Commercial brand name").props.editable).toBe(true);
  });

  it.each([true, false])(
    "uses canonical publication %s ahead of legacy status",
    async (isPublished) => {
      mockApiRequest.mockResolvedValueOnce({
        storefront: {
          id: "storefront-1",
          name: "Saved brand",
          isPublished,
          status: isPublished ? "draft" : "published"
        }
      });
      const screen = await render(<CommercialProfileRoute />);
      await waitFor(() => expect(screen.getByText("Saved brand")).toBeTruthy());
      expect(screen.getByText(isPublished ? "published" : "draft")).toBeTruthy();
    }
  );

  it("keeps public address and summary tied to the saved record, not the unfinished draft", async () => {
    const screen = await render(<CommercialProfileRoute />);
    await waitFor(() => expect(screen.getByText("Living Soil Labs")).toBeTruthy());
    await fireEvent.changeText(screen.getByLabelText("Commercial public slug"), "not-saved");
    await fireEvent.changeText(
      screen.getByLabelText("Commercial brand name"),
      "Not saved name"
    );
    expect(screen.getByText("Public storefront: /store/living-soil-labs")).toBeTruthy();
    expect(screen.getByText("Living Soil Labs")).toBeTruthy();
    expect(screen.queryByText("Public storefront: /store/not-saved")).toBeNull();
    expect(mockApiRequest).toHaveBeenCalledTimes(1);
  });

  it("prevents duplicate saves and preserves the draft when a write fails", async () => {
    const screen = await render(<CommercialProfileRoute />);
    await waitFor(() => expect(screen.getByText("Living Soil Labs")).toBeTruthy());
    let rejectWrite!: (error: Error) => void;
    mockApiRequest.mockImplementationOnce(
      () =>
        new Promise((_, reject) => {
          rejectWrite = reject;
        })
    );
    await fireEvent.changeText(screen.getByLabelText("Commercial public bio"), "Unsaved bio");
    const saving = fireEvent.press(screen.getByLabelText("Save commercial brand profile"));
    await screen.findByText("Saving...");
    await fireEvent.press(screen.getByLabelText("Save commercial brand profile"));
    expect(mockApiRequest).toHaveBeenCalledTimes(2);
    expect(screen.getByLabelText("Commercial public bio").props.editable).toBe(false);
    await act(async () => {
      rejectWrite(new Error("write failed"));
      await saving;
    });
    expect(screen.getByDisplayValue("Unsaved bio")).toBeTruthy();
    expect(screen.getByLabelText("Commercial public bio").props.editable).toBe(true);
  });

  it("distinguishes confirmed save from failed refresh and requires read-only recovery", async () => {
    const screen = await render(<CommercialProfileRoute />);
    await waitFor(() => expect(screen.getByText("Living Soil Labs")).toBeTruthy());
    mockApiRequest.mockResolvedValueOnce({ storefront: { id: "storefront-1" } });
    mockApiRequest.mockRejectedValueOnce(new Error("refresh failed"));
    await fireEvent.changeText(
      screen.getByLabelText("Commercial public bio"),
      "Retained draft"
    );
    await fireEvent.press(screen.getByLabelText("Save commercial brand profile"));
    await waitFor(() =>
      expect(screen.getByLabelText("Retry brand profile")).toBeTruthy()
    );
    expect(screen.getByText("Brand profile saved.")).toBeTruthy();
    expect(screen.getByText(/Showing previously loaded brand details/)).toBeTruthy();
    expect(screen.getByDisplayValue("Retained draft")).toBeTruthy();
    expect(screen.getByLabelText("Commercial public bio").props.editable).toBe(false);
    await fireEvent.press(screen.getByLabelText("Save commercial brand profile"));
    expect(
      mockApiRequest.mock.calls.filter(([, options]) => options?.method === "PATCH")
    ).toHaveLength(1);
    await fireEvent.press(screen.getByLabelText("Retry brand profile"));
    await waitFor(() =>
      expect(screen.queryByText(/Showing previously loaded brand details/)).toBeNull()
    );
    expect(
      mockApiRequest.mock.calls.filter(([, options]) => options?.method === "PATCH")
    ).toHaveLength(1);
  });

  it("ignores a completed write after unmount without starting another read", async () => {
    const screen = await render(<CommercialProfileRoute />);
    await waitFor(() => expect(screen.getByText("Living Soil Labs")).toBeTruthy());
    let resolveWrite!: (value: unknown) => void;
    mockApiRequest.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveWrite = resolve;
        })
    );
    const saving = fireEvent.press(screen.getByLabelText("Save commercial brand profile"));
    await screen.findByText("Saving...");
    await screen.unmount();
    await act(async () => {
      resolveWrite({ storefront: { id: "storefront-1" } });
      await saving;
    });
    expect(mockApiRequest).toHaveBeenCalledTimes(2);
  });
});
