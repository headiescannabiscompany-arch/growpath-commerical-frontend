import React, { useContext, useLayoutEffect } from "react";
import { Platform } from "react-native";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import { apiRequest } from "@/api/apiRequest";
import { InternalCourseGiftTransportContext } from "@/components/courseGifts/CourseGiftTransportContext";
import { InternalCourseGiftWebBoundary } from "@/components/courseGifts/CourseGiftWebBoundary";
import CourseGiftWebScreen, {
  InternalCourseGiftWebContext
} from "@/components/courseGifts/CourseGiftWebScreen";

// Set up a scoped DOM after the native Jest preset has installed its globals.
const { createRequire } = require("node:module");
const requireFromEnvironment = createRequire(require.resolve("jest-environment-jsdom"));
const { JSDOM } = require("node:module").prototype.require(requireFromEnvironment.resolve("jsdom"));
const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
const originalDocument = Object.getOwnPropertyDescriptor(globalThis, "document");
const dom = new JSDOM("<!doctype html><html><head></head><body></body></html>", {
  url: "http://localhost/"
});
Object.defineProperties(globalThis, {
  window: { configurable: true, writable: true, value: dom.window },
  document: { configurable: true, writable: true, value: dom.window.document }
});
afterAll(() => {
  dom.window.close();
  if (originalWindow) Object.defineProperty(globalThis, "window", originalWindow);
  else Reflect.deleteProperty(globalThis, "window");
  if (originalDocument) Object.defineProperty(globalThis, "document", originalDocument);
  else Reflect.deleteProperty(globalThis, "document");
});

const mockRouter = { push: jest.fn(), setParams: jest.fn() };
const mockNavigation = { isReady: () => true, addListener: () => () => undefined };
const mockAuth = {
  token: "synthetic-offline-session",
  user: { id: "1".repeat(24), emailVerified: true },
  isAuthed: true,
  isHydrating: false,
  meStatus: "ready"
};
jest.mock("expo-router", () => ({
  useRouter: () => mockRouter,
  useNavigationContainerRef: () => mockNavigation,
  usePathname: () => globalThis.window.location.pathname,
  useGlobalSearchParams: () => ({}),
  useUnstableGlobalHref: () =>
    globalThis.window.location.pathname + globalThis.window.location.search + globalThis.window.location.hash
}));
jest.mock("@/auth/AuthContext", () => ({ useAuth: () => mockAuth }));
jest.mock("@/theme/appTheme", () => {
  const actual = jest.requireActual("@/theme/appTheme");
  return {
    ...actual,
    useAppTheme: () => ({ palette: actual.getThemePalette("day", "light") })
  };
});
jest.mock("@/api/apiRequest", () => ({
  apiRequest: jest.fn(),
  ApiError: class extends Error {}
}));

type GiftOwner = React.ContextType<typeof InternalCourseGiftWebContext>;
type Invoke = NonNullable<React.ContextType<typeof InternalCourseGiftTransportContext>>;

function ObserveOwner({ observe }: { observe: (owner: GiftOwner) => void }) {
  const owner = useContext(InternalCourseGiftWebContext);
  useLayoutEffect(() => {
    observe(owner);
  }, [observe, owner]);
  return null;
}

test("retains the mounted gift owner for the same transport and disposes it on replacement", async () => {
  jest.replaceProperty(Platform, "OS", "web");
  const denyExternal = () => {
    throw new Error("External I/O is unavailable in this fixture.");
  };
  jest.mocked(apiRequest).mockImplementation(denyExternal);
  const fetch = jest.spyOn(globalThis, "fetch").mockImplementation(denyExternal);
  const preview = {
    giftId: "2".repeat(24),
    courseId: "3".repeat(24),
    courseTitle: "Synthetic late course preview",
    recipient: "r***@example.invalid",
    claimExpiresAt: "2099-01-01T00:00:00.000Z",
    code: "COURSE_GIFT_TRANSACTION_REQUIRED"
  };
  let finishReview!: (value: unknown) => void;
  const originalTransport = jest.fn<ReturnType<Invoke>, Parameters<Invoke>>(
    () =>
      new Promise((resolve) => {
        finishReview = resolve;
      })
  );
  const replacementTransport = jest.fn<ReturnType<Invoke>, Parameters<Invoke>>(
    async () => preview
  );
  const observe = jest.fn<void, [GiftOwner]>();
  const tree = (invoke: Invoke) => (
    <InternalCourseGiftTransportContext.Provider value={invoke}>
      <InternalCourseGiftWebBoundary>
        <ObserveOwner observe={observe} />
        <CourseGiftWebScreen />
      </InternalCourseGiftWebBoundary>
    </InternalCourseGiftTransportContext.Provider>
  );
  const observedOwner = () => observe.mock.lastCall?.[0];

  window.history.replaceState(null, "", `/claim-course-gift#token=${"a".repeat(64)}`);
  const view = await render(tree(originalTransport));
  try {
    const owner = observedOwner();
    expect(owner?.session).toBeDefined();
    expect(owner?.snapshot?.hasInvitation).toBe(true);
    expect(globalThis.window.location.hash).toBe("");
    expect(originalTransport).not.toHaveBeenCalled();

    await fireEvent.press(view.getByText("Review course gift"));
    await waitFor(() => expect(originalTransport).toHaveBeenCalledTimes(1));
    const request = originalTransport.mock.calls[0][0];
    expect(request.operation).toBe("recipient_review");
    expect(request.signal.aborted).toBe(false);

    await view.rerender(tree(originalTransport));
    expect(observedOwner()?.session).toBe(owner?.session);
    expect(observedOwner()?.snapshot?.hasInvitation).toBe(true);
    expect(request.signal.aborted).toBe(false);
    expect(originalTransport).toHaveBeenCalledTimes(1);

    await view.rerender(tree(replacementTransport));
    expect(observedOwner()?.session).toBeDefined();
    expect(observedOwner()?.session).not.toBe(owner?.session);
    expect(observedOwner()?.snapshot?.hasInvitation).toBe(false);
    expect(request.signal.aborted).toBe(true);
    expect(view.queryByText("Review course gift")).toBeNull();
    expect(view.getByText(/Reopen the original invitation or checkout-return link/)).toBeTruthy();
    expect(replacementTransport).not.toHaveBeenCalled();

    await act(async () => {
      finishReview(preview);
    });
    expect(view.queryByText(preview.courseTitle)).toBeNull();
    expect(view.queryByText("Claim course gift")).toBeNull();
    expect(originalTransport).toHaveBeenCalledTimes(1);
    expect(replacementTransport).not.toHaveBeenCalled();
    expect(mockRouter.push).not.toHaveBeenCalled();
    expect(apiRequest).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  } finally {
    await view.unmount();
    fetch.mockRestore();
  }
});
