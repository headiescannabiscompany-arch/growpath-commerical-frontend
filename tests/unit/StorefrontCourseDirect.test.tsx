import React from "react";
import { act, cleanup, fireEvent, render, waitFor } from "@testing-library/react-native";
import { Linking } from "react-native";
import Page from "@/app/store/[slug]/courses/[courseId]";
import Alias from "@/app/storefront/[slug]/courses/[courseId]";
import { fetchPublicStorefrontCourse } from "@/api/storefront";

const ID = "64f000000000000000000403";
const NEXT_ID = "64f000000000000000000409";
const base = "/api/commercial/storefront/public/direct-fixture";
const mockApiRequest = jest.fn();
let mockClearAccess: jest.Mock | null = null;
let mockExistingPoll: jest.Mock | null = null;
let mockStartedCheckout: jest.Mock | null = null;
let mockRememberCheckout: jest.Mock | null = null;
const mockPayment = jest.fn();
const mockAnalytics = jest.fn();
const mockPending = jest.fn();
const mockWrite = jest.fn();
const mockPush = jest.fn();
let mockParams: any;
const mockAuth = {
  isAuthed: false,
  isHydrating: false,
  token: "" as string,
  user: Object.freeze({ id: "64f000000000000000000411", plan: "free", aiTokens: 37 })
};
let store: any;
let preview: any;
let fetchGuard: jest.SpyInstance;
let openUrl: jest.SpyInstance;
let before: string;
jest.mock("@/api/apiRequest", () => ({
  apiRequest: (...args: any[]) => mockApiRequest(...args)
}));
jest.mock("@/api/coursePayments", () => ({
  pollCourseAccessStatus: (...args: any[]) => (mockExistingPoll || mockPayment)(...args),
  startCourseCheckout: (...args: any[]) => (mockStartedCheckout || mockPayment)(...args)
}));
jest.mock("@/api/commercialAnalytics", () => ({
  recordCommercialAnalyticsEvent: (...args: any[]) => mockAnalytics(...args)
}));
jest.mock("@/auth/AuthContext", () => ({
  useAuth: () => mockAuth,
  useOptionalAuth: () => mockAuth
}));
jest.mock("@/utils/buyerCheckoutRecovery", () => ({
  readPendingBuyerCheckout: (...args: any[]) => mockPending(...args),
  rememberPendingBuyerCheckout: (...args: any[]) => (mockRememberCheckout || mockWrite)(...args),
  clearPendingBuyerCheckout: (...args: any[]) => (mockClearAccess || mockWrite)(...args)
}));
jest.mock("expo-router", () => {
  const React = require("react");
  return {
    useLocalSearchParams: () => mockParams,
    useRouter: () => ({ push: mockPush }),
    Link: ({ children }: any) => React.createElement(React.Fragment, null, children)
  };
});
jest.mock("@/components/layout/AppPage", () => {
  const React = require("react");
  const { View } = require("react-native");
  return ({ header, children }: any) => React.createElement(View, null, header, children);
});
jest.mock("@/components/layout/AppCard", () => {
  const React = require("react");
  const { View } = require("react-native");
  return ({ children }: any) => React.createElement(View, null, children);
});
function deferred() {
  let resolve!: (value: any) => void;
  const promise = new Promise((ready) => {
    resolve = ready;
  });
  return { promise, resolve };
}
function directCalls() {
  return mockApiRequest.mock.calls.filter(([path]) => /\/courses\//.test(path));
}
async function loaded(screen: ReturnType<typeof render>) {
  await waitFor(() => expect(screen.queryByText("Loading course...")).toBeNull());
}
function noActions(screen: ReturnType<typeof render>) {
  expect(screen.queryByLabelText("Buy storefront course")).toBeNull();
  expect(screen.queryByLabelText("Open storefront course")).toBeNull();
  expect(screen.queryByText("Share Course")).toBeNull();
}

describe("R09-04V direct course landing", () => {
  beforeEach(() => {
    mockParams = { slug: "direct-fixture", courseId: ID };
    store = {
      storefront: { name: "Synthetic store", slug: "direct-fixture" },
      courses: [],
      products: [],
      lives: [],
      feedPosts: [],
      forumThreads: []
    };
    preview = {
      id: ID,
      _id: ID,
      title: "Synthetic unlisted course",
      storefrontSlug: "direct-fixture",
      status: "published",
      visibility: "unlisted",
      access: "paid",
      priceCents: 1200,
      lessonCount: 1
    };
    mockApiRequest.mockImplementation((path) =>
      path.includes("/courses/")
        ? Promise.resolve({ course: { ...preview } })
        : Promise.resolve(store)
    );
    mockAnalytics.mockResolvedValue({});
    mockPending.mockResolvedValue(null);
    mockPayment.mockImplementation(() => {
      throw new Error("Payment forbidden");
    });
    mockWrite.mockImplementation(() => {
      throw new Error("Persistence forbidden");
    });
    fetchGuard = jest
      .spyOn(globalThis, "fetch")
      .mockRejectedValue(new Error("Network forbidden"));
    openUrl = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    before = JSON.stringify(mockAuth);
  });
  afterEach(() => {
    cleanup();
    expect(mockPayment).not.toHaveBeenCalled();
    expect(mockWrite).not.toHaveBeenCalled();
    expect(fetchGuard).not.toHaveBeenCalled();
    expect(JSON.stringify(mockAuth)).toBe(before);
    fetchGuard.mockRestore();
    openUrl.mockRestore();
  });

  test("opens an exact unlisted preview absent from the public directory without granting access", async () => {
    const screen = render(<Page />);
    await loaded(screen);
    expect(screen.getAllByText(preview.title).length).toBeGreaterThan(0);
    expect(screen.getByLabelText("Buy storefront course")).toBeTruthy();
    expect(directCalls()).toHaveLength(1);
    expect(store.courses).toEqual([]);
    expect(openUrl).not.toHaveBeenCalled();
  });
  test("storefront alias uses the same exact reader", async () => {
    expect(Alias).toBe(Page);
    const screen = render(<Alias />);
    await loaded(screen);
    expect(screen.getByLabelText("Buy storefront course")).toBeTruthy();
    expect(directCalls()[0][0]).toBe(`${base}/courses/${ID}`);
  });
  test("direct rejection cannot fall back to a stale directory entry", async () => {
    store.courses = [preview];
    mockApiRequest.mockImplementation((path) =>
      path.includes("/courses/")
        ? Promise.reject(new Error("Course not found"))
        : Promise.resolve(store)
    );
    const screen = render(<Page />);
    await loaded(screen);
    expect(screen.getByText("Course not found")).toBeTruthy();
    noActions(screen);
    expect(screen.queryByText(preview.title)).toBeNull();
  });
  test.each([
    ["wrong ID", { id: NEXT_ID, _id: NEXT_ID }],
    ["conflicting IDs", { _id: NEXT_ID }],
    ["wrong store", { storefrontSlug: "other-fixture" }],
    ["private response", { visibility: "private" }],
    ["withdrawn response", { status: "draft" }]
  ])("rejects %s without using directory fallback", async (_label, changes) => {
    store.courses = [{ ...preview }];
    Object.assign(preview, changes);
    const screen = render(<Page />);
    await loaded(screen);
    expect(screen.getByText("Course preview unavailable.")).toBeTruthy();
    noActions(screen);
  });
  test("read-only retry is single-flight and recovers a failed direct read", async () => {
    const pending = deferred();
    let calls = 0;
    mockApiRequest.mockImplementation((path) => {
      if (!path.includes("/courses/")) return Promise.resolve(store);
      calls++;
      return calls === 1 ? Promise.reject(new Error("Offline")) : pending.promise;
    });
    const screen = render(<Page />);
    await loaded(screen);
    const retry = screen.getByLabelText("Retry course preview");
    act(() => {
      fireEvent.press(retry);
      fireEvent.press(retry);
    });
    expect(directCalls()).toHaveLength(2);
    noActions(screen);
    await act(async () => pending.resolve({ course: preview }));
    await loaded(screen);
    expect(screen.getByLabelText("Buy storefront course")).toBeTruthy();
  });
  test.each(["course ID", "store slug"])(
    "late response cannot replace the next %s",
    async (part) => {
      const old = deferred();
      const oldPreview = { ...preview };
      mockApiRequest.mockImplementation((path) => {
        if (path === `${base}/courses/${ID}`) return old.promise;
        return Promise.resolve(
          path.includes("/courses/") ? { course: { ...preview } } : store
        );
      });
      const screen = render(<Page />);
      await waitFor(() => expect(directCalls()).toHaveLength(1));
      preview = {
        ...preview,
        title: "Next preview",
        ...(part === "course ID"
          ? { id: NEXT_ID, _id: NEXT_ID }
          : { storefrontSlug: "other-fixture" })
      };
      mockParams = { slug: preview.storefrontSlug, courseId: preview.id };
      store = {
        ...store,
        storefront: { ...store.storefront, slug: preview.storefrontSlug }
      };
      screen.rerender(<Page />);
      await loaded(screen);
      await act(async () => old.resolve({ course: oldPreview }));
      expect(screen.getAllByText("Next preview").length).toBeGreaterThan(0);
      expect(screen.queryByText(oldPreview.title)).toBeNull();
      expect(
        mockAnalytics.mock.calls.every(
          ([event]) =>
            event.courseId === preview.id &&
            event.storefrontSlug === preview.storefrontSlug
        )
      ).toBe(true);
    }
  );
  test("unmount ignores pending preview and does not start access or analytics", async () => {
    const pending = deferred();
    mockApiRequest.mockReturnValue(pending.promise);
    const screen = render(<Page />);
    screen.unmount();
    await act(async () => pending.resolve({ ...store, course: preview }));
    expect(mockAnalytics).not.toHaveBeenCalled();
    expect(mockPending).not.toHaveBeenCalled();
  });
  test("legacy public title alias still resolves from the directory only", async () => {
    mockParams.courseId = "public-course";
    store.courses = [{ ...preview, title: "Public course", visibility: "public" }];
    const screen = render(<Page />);
    await loaded(screen);
    expect(screen.getAllByText("Public course").length).toBeGreaterThan(0);
    expect(directCalls()).toHaveLength(0);
  });
  test.each(["%E0%A4%A", [ID, NEXT_ID], ""])(
    "invalid route value %j produces no reads or actions",
    async (value) => {
      mockParams.courseId = value;
      const screen = render(<Page />);
      await loaded(screen);
      expect(screen.getByText("Invalid course link.")).toBeTruthy();
      expect(mockApiRequest).not.toHaveBeenCalled();
      noActions(screen);
    }
  );

  test.each(["paid", "zero", "legacy title", "signed in"])(
    "closed storefront course keeps the reader without a new purchase for %s",
    async (kind) => {
      preview.salesClosed = true;
      if (kind === "zero") Object.assign(preview, { access: "free", priceCents: 0, price: 0 });
      if (kind === "legacy title") {
        mockParams.courseId = "synthetic-unlisted-course";
        store.courses = [{ ...preview, visibility: "public" }];
      }
      mockAuth.isAuthed = kind === "signed in";
      mockAuth.token = mockAuth.isAuthed ? "session-one" : "";
      try {
        const screen = render(<Page />);
        await loaded(screen);
        expect(screen.getByText("New sales are closed")).toBeTruthy();
        expect(screen.queryByLabelText("Buy storefront course")).toBeNull();
        expect(screen.queryByText(/^(Free course|Buy Course|\$12\.00)$/)).toBeNull();
        fireEvent.press(screen.getByLabelText("Open storefront course"));
        await waitFor(() => expect(openUrl).toHaveBeenCalledWith(`/courses?courseId=${ID}`));
        expect(mockPush).not.toHaveBeenCalled();
      } finally {
        mockAuth.isAuthed = false;
        mockAuth.token = "";
      }
    }
  );

  test("closed storefront course keeps checking an earlier pending payment after a price change", async () => {
    Object.assign(preview, { salesClosed: true, access: "free", priceCents: 0, price: 0 });
    mockAuth.isAuthed = true;
    mockAuth.token = "session-one";
    mockPending.mockResolvedValue({ itemId: ID });
    mockExistingPoll = jest.fn().mockResolvedValue({ state: "pending" });
    try {
      const screen = render(<Page />);
      await screen.findByText(/Enrollment is still awaiting server confirmation/);
      expect(screen.queryByLabelText("Buy storefront course")).toBeNull();
      fireEvent.press(screen.getByLabelText("Check storefront course payment status"));
      await waitFor(() => expect(mockExistingPoll).toHaveBeenCalledTimes(2));
      expect(mockExistingPoll.mock.calls.map(([id]) => id)).toEqual([ID, ID]);
      expect(mockPending).toHaveBeenCalledWith("course", mockAuth.user.id);
      expect(openUrl).not.toHaveBeenCalled();
    } finally {
      mockAuth.isAuthed = false;
      mockAuth.token = "";
      mockExistingPoll = null;
    }
  });
  test("signed-out paid action retains login return and never starts checkout from a preview", async () => {
    const screen = render(<Page />);
    await loaded(screen);
    fireEvent.press(screen.getByLabelText("Buy storefront course"));
    expect(mockPush).toHaveBeenCalledWith(
      expect.stringContaining(encodeURIComponent(`/store/direct-fixture/courses/${ID}`))
    );
    expect(openUrl).not.toHaveBeenCalled();
  });
  test("free action delegates to the existing course reader rather than granting enrollment", async () => {
    Object.assign(preview, { access: "free", priceCents: 0 });
    const screen = render(<Page />);
    await loaded(screen);
    fireEvent.press(screen.getByLabelText("Open storefront course"));
    await waitFor(() => expect(openUrl).toHaveBeenCalledWith(`/courses?courseId=${ID}`));
  });
  test("direct API read is anonymous, bounded and balance-silent", async () => {
    await fetchPublicStorefrontCourse("direct-fixture", ID);
    expect(mockApiRequest).toHaveBeenCalledWith(`${base}/courses/${ID}`, {
      method: "GET",
      auth: false,
      retries: 0,
      timeoutMs: 15000,
      notifyTokenBalance: false,
      invalidateOn401: false,
      cache: "no-store"
    });
  });
  test("failed storefront context cannot render an actionable direct preview", async () => {
    mockApiRequest.mockImplementation((path) =>
      path.includes("/courses/")
        ? Promise.resolve({ course: preview })
        : Promise.reject(new Error("Store unavailable"))
    );
    const screen = render(<Page />);
    await loaded(screen);
    expect(screen.getByText("Store unavailable")).toBeTruthy();
    noActions(screen);
  });

  test("confirms only access when a storefront enrollment has no purchase", async () => {
    Object.assign(preview, { salesClosed: true, access: "paid", priceCents: 100 });
    mockAuth.isAuthed = true;
    mockAuth.token = "session-one";
    mockPending.mockResolvedValue({ itemId: ID });
    mockExistingPoll = jest.fn().mockResolvedValue({
      state: "confirmed", snapshot: { enrolled: true, recordId: null, paymentStatus: "not_started" }
    });
    mockClearAccess = jest.fn().mockResolvedValue(true);
    try {
      const screen = render(<Page />);
      await screen.findByLabelText("Open enrolled storefront course", {}, { timeout: 7000 });
      expect(screen.queryByText(/Payment and enrollment are confirmed/)).toBeNull();
      expect(screen.getByText("Course access confirmed.")).toBeTruthy();
      expect(screen.queryByLabelText("Buy storefront course")).toBeNull();
      expect(mockClearAccess).toHaveBeenCalledTimes(1);
      expect(mockClearAccess).toHaveBeenCalledWith("course", ID, mockAuth.user.id);
      expect(openUrl).not.toHaveBeenCalled();
    } finally {
      mockAuth.isAuthed = false;
      mockAuth.token = "";
      mockExistingPoll = null;
      mockClearAccess = null;
    }
  });

  describe("storefront checkout session", () => {
    const owner = mockAuth.user;
    const other = "64f000000000000000000412";
    const checkout = { url: "https://synthetic.invalid/checkout" };

    beforeEach(() => {
      Object.assign(mockAuth, { isAuthed: true, token: "session-one" });
    });
    afterEach(() => {
      Object.assign(mockAuth, { isAuthed: false, isHydrating: false, token: "", user: owner });
      mockStartedCheckout = null;
      mockRememberCheckout = null;
      mockExistingPoll = null;
      mockClearAccess = null;
    });

    test.each(["request", "storage"])(
      "drops a late checkout after the account changes during %s",
      async (stage) => {
        const late = deferred();
        mockStartedCheckout = jest.fn().mockResolvedValue(checkout);
        mockRememberCheckout = jest.fn().mockResolvedValue(null);
        if (stage === "request") mockStartedCheckout.mockReturnValueOnce(late.promise);
        else mockRememberCheckout.mockReturnValueOnce(late.promise);
        const screen = render(<Page />);
        fireEvent.press(await screen.findByLabelText("Buy storefront course", {}, { timeout: 7000 }));
        await waitFor(() => expect(mockStartedCheckout).toHaveBeenCalledTimes(1));
        if (stage === "storage") {
          await waitFor(() => expect(mockRememberCheckout).toHaveBeenCalledWith(
            "course", ID, "/store/direct-fixture/courses/" + ID, owner.id
          ));
        }
        Object.assign(mockAuth, { user: { ...owner, _id: " " + other + " " } });
        screen.rerender(<Page />);
        await waitFor(() => expect(mockPending).toHaveBeenCalledWith("course", other));
        await act(async () => {
          late.resolve(stage === "request" ? checkout : null);
          await late.promise;
        });
        expect(mockRememberCheckout).toHaveBeenCalledTimes(stage === "storage" ? 1 : 0);
        expect(mockStartedCheckout).toHaveBeenCalledTimes(1);
        expect(openUrl).not.toHaveBeenCalled();
        expect(screen.queryByText(/Checkout opened|Checkout status pending/)).toBeNull();
        expect(screen.getByLabelText("Buy storefront course")).toBeTruthy();
      }
    );

    test("stops a manual status poll on token replacement", async () => {
      const late = deferred();
      mockPending.mockResolvedValueOnce({ itemId: ID });
      mockExistingPoll = jest.fn()
        .mockResolvedValueOnce({ state: "pending" })
        .mockReturnValueOnce(late.promise);
      mockClearAccess = jest.fn().mockResolvedValue(true);
      const screen = render(<Page />);
      await screen.findByText(/Enrollment is still awaiting server confirmation/, {}, { timeout: 7000 });
      fireEvent.press(screen.getByLabelText("Check storefront course payment status"));
      await waitFor(() => expect(mockExistingPoll).toHaveBeenCalledTimes(2));
      const current = mockExistingPoll.mock.calls[1][1].shouldContinue;
      expect(current()).toBe(true);
      mockAuth.token = "session-two";
      screen.rerender(<Page />);
      await screen.findByLabelText("Buy storefront course");
      expect(current()).toBe(false);
      await act(async () => {
        late.resolve({ state: "confirmed" });
        await late.promise;
      });
      expect(mockClearAccess).not.toHaveBeenCalled();
      expect(screen.queryByText("Course access confirmed.")).toBeNull();
      expect(screen.getByLabelText("Buy storefront course")).toBeTruthy();
      expect(mockExistingPoll).toHaveBeenCalledTimes(2);
    });

    test("does not replay a hydrated checkout return for another viewer", async () => {
      mockParams.checkout = "success";
      mockAuth.isHydrating = true;
      mockRememberCheckout = jest.fn().mockResolvedValue(null);
      mockClearAccess = jest.fn().mockResolvedValue(true);
      mockExistingPoll = jest.fn().mockResolvedValue({ state: "confirmed" });
      const screen = render(<Page />);
      await loaded(screen);
      expect(mockPending).not.toHaveBeenCalled();
      expect(mockRememberCheckout).not.toHaveBeenCalled();
      mockAuth.isHydrating = false;
      screen.rerender(<Page />);
      await screen.findByText("Course access confirmed.", {}, { timeout: 7000 });
      expect(mockRememberCheckout).toHaveBeenCalledWith("course", ID, "", owner.id);
      expect(mockClearAccess).toHaveBeenCalledWith("course", ID, owner.id);
      Object.assign(mockAuth, { user: { userId: other }, token: "session-two" });
      screen.rerender(<Page />);
      await waitFor(() => expect(mockPending).toHaveBeenCalledWith("course", other));
      expect(mockExistingPoll).toHaveBeenCalledTimes(1);
      expect(mockClearAccess).toHaveBeenCalledTimes(1);
      expect(mockRememberCheckout).toHaveBeenCalledTimes(1);
      expect(screen.queryByText(/Course access confirmed|Enrollment confirmed/)).toBeNull();
      expect(screen.getByLabelText("Buy storefront course")).toBeTruthy();
      expect(openUrl).not.toHaveBeenCalled();
    });
  });
});
