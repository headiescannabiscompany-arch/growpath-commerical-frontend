import React from "react";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";

import RegisterScreen from "@/app/register";
import GuildOnboardingScreen from "@/app/onboarding/guilds";

const PRODUCT_PATH = "/store/growpathai/products/6a90f76bf113936857750634";
const OTHER_PRODUCT = "/store/growpathai/products/6a90f76bf113936857750635";
const mockSignup = jest.fn();
const mockApiRequest = jest.fn();
const mockRemember = jest.fn();
const mockReplace = jest.fn();
const mockListGuilds = jest.fn();
const mockJoinGuild = jest.fn();
const mockUpdateInterests = jest.fn();
const mockRetryMe = jest.fn();
let mockParams: Record<string, string | string[]> = {};
let mockAuthState: any;

jest.mock("expo-router", () => ({
  useLocalSearchParams: () => mockParams,
  useRouter: () => ({ replace: mockReplace })
}));

jest.mock("@/auth/AuthContext", () => ({
  useAuth: () => mockAuthState
}));
jest.mock("@/api/apiRequest", () => ({
  ...jest.requireActual("@/api/apiRequest"),
  apiRequest: (...args: any[]) => mockApiRequest(...args)
}));

jest.mock("@/utils/shopperProductContinuation", () => ({
  ...jest.requireActual("@/utils/shopperProductContinuation"),
  rememberShopperSignupContinuation: (...args: any[]) => mockRemember(...args)
}));

jest.mock("@/api/communitySocial", () => ({
  listGuilds: (...args: any[]) => mockListGuilds(...args),
  joinGuild: (...args: any[]) => mockJoinGuild(...args)
}));

jest.mock("@/api/users", () => ({
  updateGrowInterests: (...args: any[]) => mockUpdateInterests(...args)
}));

jest.mock("@/components/forms/CalendarDateField", () => {
  const React = require("react");
  const { TextInput } = require("react-native");
  return function MockCalendarDateField({ accessibilityLabel, onChange, value }: any) {
    return React.createElement(TextInput, {
      accessibilityLabel,
      onChangeText: onChange,
      value
    });
  };
});

function deferred() {
  let resolve!: (value: any) => void;
  const promise = new Promise<any>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

async function fillSignup(screen: Awaited<ReturnType<typeof render>>) {
  await fireEvent.changeText(screen.getByLabelText("Register name"), "Shopper User");
  await fireEvent.changeText(screen.getByLabelText("Register email"), " Shopper@Example.com ");
  await fireEvent.changeText(screen.getByLabelText("Register password"), "test-password");
  await fireEvent.changeText(screen.getByLabelText("Register date of birth"), "1990-01-01");
}

function pressHandler(screen: Awaited<ReturnType<typeof render>>, label: string) {
  // Follow the labeled host to its Pressable so the test can leave its request pending.
  for (
    let fiber = screen.getByLabelText(label).unstable_fiber;
    fiber;
    fiber = fiber.return
  ) {
    const props = fiber.memoizedProps;
    if (props?.accessibilityLabel === label && typeof props.onPress === "function") {
      return props.onPress;
    }
  }
  throw new Error("Missing press handler for " + label);
}

describe("registration from a Free plan link", () => {
  beforeEach(() => {
    jest.resetAllMocks();
    mockParams = { plan: "free" };
    mockAuthState = { signup: mockSignup };
    mockSignup.mockResolvedValue({ token: "new-session" });
  });

  async function fillPublicSignup(screen: Awaited<ReturnType<typeof render>>) {
    await fireEvent.changeText(screen.getByLabelText("Register name"), "Shopper User");
    await fireEvent.changeText(screen.getByLabelText("Register email"), " Shopper@Example.com ");
    await fireEvent.changeText(screen.getByLabelText("Register password"), "test-password");
    await fireEvent.changeText(screen.getByLabelText("Register date of birth"), "1990-01-01");
  }

  it("shows the Free limits and submits directly to personal onboarding", async () => {
    const screen = await render(<RegisterScreen />);
    expect(screen.getByText(/Track 1 grow and 1 plant/)).toBeTruthy();
    expect(screen.queryByLabelText("Select Pro account")).toBeNull();
    await fillPublicSignup(screen);
    await fireEvent.press(screen.getByLabelText("Create Free account"));
    await waitFor(() =>
      expect(mockReplace).toHaveBeenCalledWith({
        pathname: "/onboarding/guilds",
        params: { next: "/home/personal", mode: "personal", plan: "free" }
      })
    );
    expect(mockSignup).toHaveBeenCalledWith(expect.objectContaining({ plan: "free" }));
  });

  it("lets a grower change plans without discarding the form", async () => {
    const screen = await render(<RegisterScreen />);
    await fillPublicSignup(screen);
    await fireEvent.press(screen.getByRole("button", { name: "Change plan" }));
    expect(screen.getByLabelText("Select Free account")).toBeSelected();
    await fireEvent.press(screen.getByLabelText("Select Commercial account"));
    expect(screen.queryByText(/Track 1 grow and 1 plant/)).toBeNull();
    expect(screen.getByLabelText("Register name")).toHaveProp("value", "Shopper User");
    await fireEvent.press(screen.getByLabelText("Create Commercial account"));
    await waitFor(() =>
      expect(mockSignup).toHaveBeenCalledWith(
        expect.objectContaining({ plan: "commercial", mode: "commercial" })
      )
    );
  });

  it.each([{}, { plan: "pro" }, { plan: "free", next: PRODUCT_PATH }])(
    "retains the full plan chooser for other entry paths: %p",
    async (params) => {
      mockParams = params as Record<string, string>;
      const screen = await render(<RegisterScreen />);
      expect(screen.queryByRole("button", { name: "Change plan" })).toBeNull();
      for (const label of ["Free", "Pro", "Commercial", "Facility"]) {
        expect(screen.getByLabelText(`Select ${label} account`)).toBeTruthy();
      }
      if (params.plan === "pro") {
        expect(screen.getByLabelText("Select Pro account")).toBeSelected();
      }
    }
  );
});

describe.each([
  ["product", PRODUCT_PATH],
  ["shared course", "/courses?courseId=6aa2f5c5d339157652995f10"],
  ["storefront course", "/store/growpathai/courses/6aa2f5c5d339157652995f10"]
])("%s Free signup handoff", (_kind, destination) => {
  const otherDestination =
    destination === PRODUCT_PATH
      ? OTHER_PRODUCT
      : destination.replace("6aa2f5c5d339157652995f10", "6aa2f5c5d339157652995f11");
  beforeEach(() => {
    jest.resetAllMocks();
    mockParams = { next: destination };
    mockAuthState = {
      signup: (...args: any[]) => mockSignup(...args),
      retryMe: (...args: any[]) => mockRetryMe(...args),
      token: "current-session",
      user: { id: "shopper-1", growInterests: { crops: ["Herbs"] } }
    };
    mockSignup.mockResolvedValue({ emailVerificationRequired: true, emailSent: true });
    mockRemember.mockReturnValue(true);
    mockListGuilds.mockResolvedValue([
      { id: "herb-group", name: "Herbs group", description: "Herbs", memberCount: 3 }
    ]);
    mockJoinGuild.mockResolvedValue({});
    mockUpdateInterests.mockResolvedValue({});
    mockRetryMe.mockResolvedValue({});
  });

  afterEach(() => {
    // Only the separately mocked signup and deliberate guild saves are allowed;
    // no course enrollment/checkout or interest API is part of this handoff.
    expect(mockApiRequest).not.toHaveBeenCalled();
  });

  it.each([true, false])(
    "remembers only a successful Free verification-required signup when emailSent is %s",
    async (emailSent: boolean) => {
      mockSignup.mockResolvedValue({ emailVerificationRequired: true, emailSent });
      const screen = await render(<RegisterScreen />);
      await fillSignup(screen);
      await fireEvent.press(screen.getByLabelText("Create Free account"));

      await waitFor(() => expect(mockRemember).toHaveBeenCalledTimes(1));
      expect(mockRemember).toHaveBeenCalledWith("shopper@example.com", destination);
      expect(mockSignup).toHaveBeenCalledWith({
        name: "Shopper User",
        displayName: "Shopper User",
        email: "shopper@example.com",
        password: "test-password",
        plan: "free",
        mode: "personal",
        dateOfBirth: "1990-01-01",
        showCannabisContent: false,
        shopperReturnPath: destination
      });
      expect(screen.getByLabelText("Register password")).toHaveProp("value", "");
      expect(screen.getByText(/Account created\./)).toBeTruthy();
      expect(mockReplace).not.toHaveBeenCalled();
      await fireEvent.press(screen.getByLabelText("Back to login"));
      expect(mockReplace).toHaveBeenCalledWith(
        `/login?email=shopper%40example.com&next=${encodeURIComponent(destination)}`
      );
    }
  );

  it("keeps the successful verification message when browser storage is unavailable", async () => {
    mockRemember.mockReturnValue(false);
    const screen = await render(<RegisterScreen />);
    await fillSignup(screen);
    await fireEvent.press(screen.getByLabelText("Create Free account"));
    expect(await screen.findByText(/Account created\. Check your email/)).toBeTruthy();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it.each(["Free", "Pro", "Commercial", "Facility"])(
    "does not create a second local continuation when %s signup stored it on the account",
    async (label) => {
      mockSignup.mockResolvedValue({
        emailVerificationRequired: true,
        emailSent: true,
        shopperContinuationStored: true
      });
      const screen = await render(<RegisterScreen />);
      await fillSignup(screen);
      await fireEvent.press(screen.getByLabelText(`Select ${label} account`));
      await fireEvent.press(screen.getByLabelText(`Create ${label} account`));
      await screen.findByText(/Account created\./);
      expect(mockSignup).toHaveBeenCalledWith(
        expect.objectContaining({ shopperReturnPath: destination })
      );
      expect(mockRemember).not.toHaveBeenCalled();
      expect(mockReplace).not.toHaveBeenCalled();
      await fireEvent.press(screen.getByLabelText("Back to login"));
      expect(mockReplace).toHaveBeenCalledWith("/login?email=shopper%40example.com");
    }
  );

  it("does not remember failed signup and retains the destination on Back to login", async () => {
    mockSignup.mockRejectedValue(new Error("Signup unavailable"));
    const screen = await render(<RegisterScreen />);
    await fillSignup(screen);
    await fireEvent.press(screen.getByLabelText("Create Free account"));
    await screen.findByText("Signup unavailable");
    expect(mockRemember).not.toHaveBeenCalled();
    expect(mockReplace).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByLabelText("Back to login"));
    expect(mockReplace).toHaveBeenCalledWith(
      `/login?email=shopper%40example.com&next=${encodeURIComponent(destination)}`
    );
  });

  it("keeps immediate-token Free signup on guild onboarding before returning to the destination", async () => {
    mockSignup.mockResolvedValue({
      token: "new-session",
      emailVerificationRequired: true
    });
    const screen = await render(<RegisterScreen />);
    await fillSignup(screen);
    await fireEvent.press(screen.getByLabelText("Create Free account"));
    await waitFor(() =>
      expect(mockReplace).toHaveBeenCalledWith({
        pathname: "/onboarding/guilds",
        params: { next: destination, mode: "personal", plan: "free" }
      })
    );
    expect(mockRemember).not.toHaveBeenCalled();
  });

  it("allows the signup operation's own session transition before guild onboarding", async () => {
    const pending = deferred();
    mockSignup.mockReturnValue(pending.promise);
    mockAuthState = { ...mockAuthState, token: null, user: null };
    const screen = await render(<RegisterScreen />);
    await fillSignup(screen);
    await act(() => {
      void pressHandler(screen, "Create Free account")();
    });
    mockAuthState = {
      ...mockAuthState,
      token: "new-session",
      user: { id: "new-shopper" }
    };
    await screen.rerender(<RegisterScreen />);
    await act(async () => pending.resolve({ token: "new-session" }));
    expect(mockReplace).toHaveBeenCalledWith({
      pathname: "/onboarding/guilds",
      params: { next: destination, mode: "personal", plan: "free" }
    });
    expect(mockRemember).not.toHaveBeenCalled();
  });

  it.each([{}, { next: "/courses?courseId=6aa2f5c5d339157652995f10&buy=true" }])(
    "keeps ordinary Free onboarding when no valid shopper continuation exists: %p",
    async (params) => {
      mockParams = params.next ? { next: params.next } : {};
      mockSignup.mockResolvedValue({ token: "new-session" });
      const screen = await render(<RegisterScreen />);
      await fillSignup(screen);
      await fireEvent.press(screen.getByLabelText("Create Free account"));
      await waitFor(() =>
        expect(mockReplace).toHaveBeenCalledWith({
          pathname: "/onboarding/guilds",
          params: { next: "/home/personal", mode: "personal", plan: "free" }
        })
      );
      expect(mockRemember).not.toHaveBeenCalled();
    }
  );

  it.each([
    ["Pro", "pro", "personal"],
    ["Commercial", "commercial", "commercial"],
    ["Facility", "facility", "facility"]
  ])(
    "preserves %s signup and walkthrough routing without a shopper record",
    async (label, plan, mode) => {
      const screen = await render(<RegisterScreen />);
      await fillSignup(screen);
      await fireEvent.press(screen.getByLabelText(`Select ${label} account`));
      await fireEvent.press(screen.getByLabelText(`Create ${label} account`));
      await screen.findByText(/Account created\./);
      expect(mockSignup).toHaveBeenCalledWith(expect.objectContaining({ plan, mode }));
      expect(mockRemember).not.toHaveBeenCalled();
      expect(mockReplace).not.toHaveBeenCalled();

      mockSignup.mockResolvedValue({ token: "paid-plan-session" });
      await fireEvent.changeText(screen.getByLabelText("Register password"), "test-password");
      await fireEvent.press(screen.getByLabelText(`Create ${label} account`));
      await waitFor(() =>
        expect(mockReplace).toHaveBeenCalledWith({
          pathname: "/onboarding/guilds",
          params: {
            next: "/onboarding/walkthroughs",
            mode,
            plan,
            shopperNext: destination
          }
        })
      );
      expect(mockRemember).not.toHaveBeenCalled();
    }
  );

  it.each([
    { next: [destination] },
    { next: `${destination}?buy=true` },
    { next: "https://example.com/product" },
    { next: "/courses?courseId=6aa2f5c5d339157652995f10&buy=true" },
    { next: "/home/commercial/storefront" },
    { next: "/subscribe/success?session_id=cs_123" }
  ])("does not persist or forward an unsupported signup return %p", async ({ next }) => {
    mockParams = { next };
    const screen = await render(<RegisterScreen />);
    await fillSignup(screen);
    await fireEvent.press(screen.getByLabelText("Create Free account"));
    await screen.findByText(/Account created\./);
    expect(mockRemember).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByLabelText("Back to login"));
    expect(mockReplace).toHaveBeenCalledWith("/login?email=shopper%40example.com");
  });

  it.each(["/claim-gift?token=private-gift-token", "/claim-complimentary-access"])(
    "preserves claim precedence for %s without writing shopper continuation",
    async (next: string) => {
      mockParams = { next };
      const expected = next.split("?")[0];
      const screen = await render(<RegisterScreen />);
      await fillSignup(screen);
      expect(screen.queryByLabelText("Select Commercial account")).toBeNull();
      await fireEvent.press(screen.getByLabelText("Create Free account"));
      await screen.findByText(/Account created\./);
      expect(mockRemember).not.toHaveBeenCalled();
      await fireEvent.press(screen.getByLabelText("Back to login"));
      expect(mockReplace).toHaveBeenCalledWith(
        `/login?email=shopper%40example.com&next=${encodeURIComponent(expected)}`
      );
      mockReplace.mockClear();
      mockSignup.mockResolvedValue({ token: "claim-session" });
      await fireEvent.changeText(screen.getByLabelText("Register password"), "test-password");
      await fireEvent.press(screen.getByLabelText("Create Free account"));
      await waitFor(() => expect(mockReplace).toHaveBeenCalledWith(expected));
      expect(mockRemember).not.toHaveBeenCalled();
    }
  );

  it("guards duplicate submissions in the handler before the continuation write", async () => {
    const pending = deferred();
    mockSignup.mockReturnValue(pending.promise);
    const screen = await render(<RegisterScreen />);
    await fillSignup(screen);
    const submit = pressHandler(screen, "Create Free account");
    await act(() => {
      void submit();
      void submit();
    });
    expect(mockSignup).toHaveBeenCalledTimes(1);
    expect(mockRemember).not.toHaveBeenCalled();
    await act(async () =>
      pending.resolve({ emailVerificationRequired: true, emailSent: true })
    );
    expect(mockRemember).toHaveBeenCalledTimes(1);
  });

  it.each(["unmount", "destination", "opposite-kind destination"])(
    "ignores a stale signup completion after %s",
    async (change: string) => {
      const pending = deferred();
      mockSignup.mockReturnValue(pending.promise);
      const screen = await render(<RegisterScreen />);
      await fillSignup(screen);
      await act(() => {
        void pressHandler(screen, "Create Free account")();
      });
      if (change === "unmount") await screen.unmount();
      else {
        mockParams = {
          next:
            change === "opposite-kind destination" && destination === PRODUCT_PATH
              ? "/courses?courseId=6aa2f5c5d339157652995f10"
              : change === "opposite-kind destination"
                ? OTHER_PRODUCT
                : otherDestination
        };
        await screen.rerender(<RegisterScreen />);
      }
      await act(async () =>
        pending.resolve({ emailVerificationRequired: true, emailSent: true })
      );
      expect(mockRemember).not.toHaveBeenCalled();
      expect(mockReplace).not.toHaveBeenCalled();
    }
  );

  describe("guild onboarding", () => {
    it("returns to the destination only after all existing saves succeed", async () => {
      const pendingJoin = deferred();
      mockJoinGuild.mockReturnValue(pendingJoin.promise);
      const screen = await render(<GuildOnboardingScreen />);
      expect(mockUpdateInterests).not.toHaveBeenCalled();
      expect(mockRetryMe).not.toHaveBeenCalled();
      expect(mockJoinGuild).not.toHaveBeenCalled();
      expect(mockReplace).not.toHaveBeenCalled();
      await fireEvent.press(await screen.findByLabelText("Join Herbs group"));
      await act(() => {
        void pressHandler(screen, "Continue after selecting forum groups")();
      });
      await waitFor(() => expect(mockJoinGuild).toHaveBeenCalledWith("herb-group"));
      expect(mockUpdateInterests).toHaveBeenCalledWith({ crops: ["Herbs"] });
      expect(mockRetryMe).toHaveBeenCalledTimes(1);
      expect(mockReplace).not.toHaveBeenCalled();
      await act(async () => pendingJoin.resolve({}));
      expect(mockReplace).toHaveBeenCalledWith(destination);
      expect(mockRemember).not.toHaveBeenCalled();
    });

    it.each(["interests", "refresh", "membership"])(
      "retains shopper continuation after a failed %s save and retries explicitly",
      async (stage: string) => {
        const operation =
          stage === "interests"
            ? mockUpdateInterests
            : stage === "refresh"
              ? mockRetryMe
              : mockJoinGuild;
        operation.mockRejectedValueOnce(new Error("Onboarding save failed"));
        const screen = await render(<GuildOnboardingScreen />);
        await fireEvent.press(await screen.findByLabelText("Join Herbs group"));
        await fireEvent.press(screen.getByLabelText("Continue after selecting forum groups"));
        await screen.findByText("Onboarding save failed");
        expect(mockReplace).not.toHaveBeenCalled();
        await fireEvent.press(screen.getByLabelText("Continue after selecting forum groups"));
        await waitFor(() => expect(mockReplace).toHaveBeenCalledWith(destination));
      }
    );

    it.each([
      { next: [destination] },
      { next: `${destination}#buy` },
      { next: "/courses?courseId=6aa2f5c5d339157652995f10&buy=true" }
    ])("rejects non-scalar or unsupported shopper return %p", async ({ next }) => {
      mockParams = { next };
      const screen = await render(<GuildOnboardingScreen />);
      await screen.findByLabelText("Join Herbs group");
      await fireEvent.press(screen.getByLabelText("Continue after selecting forum groups"));
      await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/"));
    });

    it.each(["/", "/home/personal", "/claim-gift?token=private-gift-token"])(
      "preserves existing onboarding destination %s",
      async (next: string) => {
        mockParams = { next };
        const screen = await render(<GuildOnboardingScreen />);
        await screen.findByLabelText("Join Herbs group");
        await fireEvent.press(screen.getByLabelText("Continue after selecting forum groups"));
        await waitFor(() => expect(mockReplace).toHaveBeenCalledWith(next.split("?")[0]));
      }
    );

    it("retains paid-plan walkthrough parameters", async () => {
      mockParams = {
        next: "/onboarding/walkthroughs",
        plan: "facility",
        mode: "facility"
      };
      const screen = await render(<GuildOnboardingScreen />);
      await screen.findByLabelText("Join Herbs group");
      await fireEvent.press(screen.getByLabelText("Continue after selecting forum groups"));
      await waitFor(() =>
        expect(mockReplace).toHaveBeenCalledWith({
          pathname: "/onboarding/walkthroughs",
          params: { plan: "facility", mode: "facility" }
        })
      );
    });

    it("carries only a strict browsing destination through paid guild onboarding", async () => {
      mockParams = {
        next: "/onboarding/walkthroughs",
        plan: "pro",
        mode: "personal",
        shopperNext: destination
      };
      const screen = await render(<GuildOnboardingScreen />);
      await screen.findByLabelText("Join Herbs group");
      await fireEvent.press(screen.getByLabelText("Continue after selecting forum groups"));
      await waitFor(() =>
        expect(mockReplace).toHaveBeenCalledWith({
          pathname: "/onboarding/walkthroughs",
          params: { plan: "pro", mode: "personal", shopperNext: destination }
        })
      );
    });

    it("prevents duplicate guild saves through the underlying handler", async () => {
      const pending = deferred();
      mockUpdateInterests.mockReturnValue(pending.promise);
      const screen = await render(<GuildOnboardingScreen />);
      await screen.findByLabelText("Join Herbs group");
      const save = pressHandler(screen, "Continue after selecting forum groups");
      await act(() => {
        void save();
        void save();
      });
      expect(mockUpdateInterests).toHaveBeenCalledTimes(1);
      await act(async () => pending.resolve({}));
      expect(mockReplace).toHaveBeenCalledTimes(1);
    });

    it.each(["unmount", "session", "destination", "opposite-kind destination"])(
      "stops remaining saves and navigation after %s changes",
      async (change: string) => {
        const pending = deferred();
        mockUpdateInterests.mockReturnValue(pending.promise);
        const screen = await render(<GuildOnboardingScreen />);
        await screen.findByLabelText("Join Herbs group");
        await act(() => {
          void pressHandler(screen, "Continue after selecting forum groups")();
        });
        if (change === "unmount") await screen.unmount();
        else {
          if (change === "session")
            mockAuthState = { ...mockAuthState, token: "different-session" };
          else
            mockParams = {
              next:
                change === "opposite-kind destination" && destination === PRODUCT_PATH
                  ? "/courses?courseId=6aa2f5c5d339157652995f10"
                  : change === "opposite-kind destination"
                    ? OTHER_PRODUCT
                    : otherDestination
            };
          await screen.rerender(<GuildOnboardingScreen />);
        }
        await act(async () => pending.resolve({}));
        expect(mockRetryMe).not.toHaveBeenCalled();
        expect(mockJoinGuild).not.toHaveBeenCalled();
        expect(mockReplace).not.toHaveBeenCalled();
      }
    );
  });
});
