const mockInit = jest.fn();
const mockCaptureException = jest.fn();
const mockSetExtra = jest.fn();
const mockWithScope = jest.fn();
const mockWrap = jest.fn((component) => component);

jest.mock("@sentry/react-native", () => ({
  init: (...args: any[]) => mockInit.apply(null, args),
  captureException: (...args: any[]) => mockCaptureException.apply(null, args),
  withScope: (...args: any[]) => mockWithScope.apply(null, args),
  wrap: (...args: any[]) => mockWrap.apply(null, args)
}));
jest.mock("@/theme/appTheme", () => ({
  useAppTheme: () => ({ palette: { page: "white", text: "black", textMuted: "gray" } })
}));
jest.mock("@/components/nav/BackButton", () => ({
  __esModule: true,
  default: () => null
}));

describe("frontend native monitoring", () => {
  function mockConfig(sentryDsn = "") {
    jest.doMock("@/config/config", () => ({
      config: {
        env: "test",
        sentryDsn
      }
    }));
  }

  beforeEach(() => {
    jest.resetModules();
    mockInit.mockReset();
    mockCaptureException.mockReset();
    mockSetExtra.mockReset();
    mockWithScope.mockReset();
    mockWithScope.mockImplementation((callback) => callback({ setExtra: mockSetExtra }));
    mockWrap.mockClear();
    expect(globalThis.window).toBe(globalThis);
    expect("location" in globalThis.window).toBe(false);
    expect(typeof document).toBe("undefined");
  });

  it("stays disabled when no public Sentry DSN is configured", () => {
    mockConfig();
    const monitoring = require("@/utils/monitoring");

    expect(monitoring.initMonitoring()).toEqual({
      initialized: true,
      enabled: false,
      provider: "none"
    });
    expect(monitoring.captureException(new Error("no-dsn"))).toBe(false);
    expect(mockInit).not.toHaveBeenCalled();
  });

  it("initializes Sentry and captures boundary exceptions when configured", () => {
    mockConfig("https://public@example.ingest.sentry.io/1");
    const monitoring = require("@/utils/monitoring");

    expect(monitoring.initMonitoring()).toEqual({
      initialized: true,
      enabled: true,
      provider: "sentry"
    });
    expect(mockInit).toHaveBeenCalledWith(
      expect.objectContaining({
        dsn: "https://public@example.ingest.sentry.io/1",
        enableAutoSessionTracking: true
      })
    );

    const err = new Error("screen crash");
    expect(monitoring.captureException(err, { screen: "Profile" })).toBe(true);
    expect(mockWithScope).toHaveBeenCalled();
  });

  it.each(["web", "unknown"])("web without location or unknown host stays private (%s)", (os) => {
    const { Platform } = require("react-native");
    const replacement = jest.replaceProperty(Platform, "OS", os);
    try {
      expect(globalThis.window.location).toBeUndefined();
      const privacy = require("@/utils/courseGiftDiagnosticPrivacy");
      expect(privacy.filterCourseGiftDiagnostic({ message: "ordinary" })).toBeNull();
    } finally {
      replacement.restore();
    }
  });

  it("uncertain native URL access keeps diagnostics private", () => {
    const { Platform } = require("react-native");
    const replacement = jest.replaceProperty(Platform, "OS", "android");
    const previous = Object.getOwnPropertyDescriptor(globalThis, "location");
    try {
      const privacy = require("@/utils/courseGiftDiagnosticPrivacy");
      Object.defineProperty(globalThis, "location", {
        configurable: true,
        get() {
          throw Error("unavailable");
        }
      });
      expect(privacy.filterCourseGiftDiagnostic("ordinary")).toBeNull();
      Object.defineProperty(globalThis, "location", {
        configurable: true,
        value: { href: "https://example.invalid/claim-course-gift" }
      });
      expect(privacy.filterCourseGiftDiagnostic("ordinary")).toBeNull();
    } finally {
      if (previous) Object.defineProperty(globalThis, "location", previous);
      else Reflect.deleteProperty(globalThis, "location");
      replacement.restore();
    }
  });

  it("native console logging stays suppressed without a location", () => {
    const { Platform } = require("react-native");
    const replacement = jest.replaceProperty(Platform, "OS", "ios");
    const spy = jest.spyOn(console, "error").mockImplementation(() => {});
    try {
      const privacy = require("@/utils/courseGiftDiagnosticPrivacy");
      expect(privacy.privateSafeConsole("error", "synthetic test")).toBe(false);
      expect(spy).not.toHaveBeenCalled();
    } finally {
      spy.mockRestore();
      replacement.restore();
    }
  });

  describe.each(["android", "ios"])("native diagnostics on %s", (platform) => {
    let restorePlatform: (() => void) | undefined;

    function makeError(message: string) {
      return Object.assign(new Error(message), {
        stack: `Error: ${message}\n at native-screen.js:1:1`
      });
    }

    beforeEach(() => {
      const { Platform } = require("react-native");
      const replacement = jest.replaceProperty(Platform, "OS", platform);
      restorePlatform = () => replacement.restore();
      // Use the actual native Jest window alias without adding a browser location.
      expect(globalThis.window).toBe(globalThis);
      expect(globalThis.window.location).toBeUndefined();
      mockConfig("https://synthetic@monitoring.invalid/1");
    });

    afterEach(() => {
      restorePlatform?.();
      restorePlatform = undefined;
    });

    it("captures an ordinary error and keeps ordinary monitoring hook payloads", () => {
      const monitoring = require("@/utils/monitoring");
      expect(monitoring.initMonitoring().enabled).toBe(true);

      const error = makeError("Ordinary native error");
      expect(monitoring.captureException(error, { screen: "Profile" })).toBe(true);
      expect(mockWithScope).toHaveBeenCalledTimes(1);
      expect(mockSetExtra).toHaveBeenCalledWith("screen", "Profile");
      expect(mockCaptureException).toHaveBeenCalledWith(error);

      const options = mockInit.mock.calls[0][0];
      const event = Object.freeze({ message: "Ordinary native diagnostic" });
      expect(options.beforeSend(event)).toBe(event);
      expect(options.beforeSendTransaction(event)).toBe(event);
      expect(options.beforeBreadcrumb(event)).toBe(event);
      expect(options.beforeSendLog(event)).toBe(event);
    });

    it("filters private payloads and active private scopes before SDK capture", () => {
      const monitoring = require("@/utils/monitoring");
      const privacy = require("@/utils/courseGiftDiagnosticPrivacy");
      expect(monitoring.initMonitoring().enabled).toBe(true);

      const options = mockInit.mock.calls[0][0];
      const privateEvent = { message: "Synthetic course gift diagnostic" };
      const ordinaryEvent = { message: "Ordinary native diagnostic" };
      const ordinaryError = makeError("Ordinary native error");
      expect(monitoring.captureException(makeError(privateEvent.message))).toBe(false);
      expect(monitoring.captureException(ordinaryError, privateEvent)).toBe(false);
      expect(options.beforeSend(privateEvent)).toBeNull();
      expect(options.beforeSendTransaction(privateEvent)).toBeNull();
      expect(options.beforeBreadcrumb(privateEvent)).toBeNull();
      expect(options.beforeSendLog(privateEvent)).toBeNull();

      const exitScope = privacy.enterCourseGiftDiagnosticScope();
      try {
        expect(monitoring.captureException(ordinaryError)).toBe(false);
        expect(options.beforeSend(ordinaryEvent)).toBeNull();
        expect(options.beforeSendTransaction(ordinaryEvent)).toBeNull();
        expect(options.beforeBreadcrumb(ordinaryEvent)).toBeNull();
        expect(options.beforeSendLog(ordinaryEvent)).toBeNull();
      } finally {
        exitScope();
      }
      expect(mockWithScope).not.toHaveBeenCalled();
      expect(mockSetExtra).not.toHaveBeenCalled();
      expect(mockCaptureException).not.toHaveBeenCalled();
      expect(options.beforeSend(ordinaryEvent)).toBe(ordinaryEvent);
      expect(monitoring.captureException(ordinaryError)).toBe(true);
      expect(mockCaptureException).toHaveBeenCalledWith(ordinaryError);
    });

    it.each(["ScreenBoundary", "ErrorBoundary"])(
      "%s hides private errors and captures ordinary errors",
      (boundaryName) => {
        const monitoring = require("@/utils/monitoring");
        const privacy = require("@/utils/courseGiftDiagnosticPrivacy");
        expect(monitoring.initMonitoring().enabled).toBe(true);

        const isScreenBoundary = boundaryName === "ScreenBoundary";
        const element = isScreenBoundary
          ? require("@/components/ScreenBoundary").ScreenBoundary({
              name: "Profile",
              showBack: false,
              children: null
            })
          : require("@/components/system/ErrorBoundary").ErrorBoundary({
              label: "Profile",
              children: null
            });
        // Both SDK58 wrappers return their boundary class directly.
        const Boundary = element.type;
        const boundary = new Boundary(element.props);
        const errorLog = jest.spyOn(console, "error").mockImplementation(() => {});
        const info = { componentStack: "ProfileScreen" };

        try {
          const privateError = makeError("Synthetic course gift diagnostic");
          boundary.state = Boundary.getDerivedStateFromError(privateError);
          boundary.componentDidCatch(privateError, info);
          const privateState = isScreenBoundary
            ? boundary.state.error.message
            : boundary.state.message;
          expect(privateState).toBe(privacy.PRIVATE_PAGE_ERROR);
          expect(JSON.stringify(boundary.render())).not.toContain(privateError.message);
          expect(errorLog).not.toHaveBeenCalled();
          expect(mockWithScope).not.toHaveBeenCalled();
          expect(mockCaptureException).not.toHaveBeenCalled();

          const ordinaryError = makeError("Ordinary native boundary error");
          boundary.state = Boundary.getDerivedStateFromError(ordinaryError);
          boundary.componentDidCatch(ordinaryError, info);
          if (isScreenBoundary) {
            expect(boundary.state.error).toBe(ordinaryError);
            expect(mockSetExtra).toHaveBeenCalledWith("screen", "Profile");
          } else {
            expect(boundary.state.message).toBe(ordinaryError.message);
            expect(JSON.stringify(boundary.render())).toContain(ordinaryError.message);
            expect(mockSetExtra).toHaveBeenCalledWith("boundary", "Profile");
          }
          expect(errorLog).toHaveBeenCalledTimes(1);
          expect(mockCaptureException).toHaveBeenCalledTimes(1);
          expect(mockCaptureException).toHaveBeenCalledWith(ordinaryError);
        } finally {
          errorLog.mockRestore();
        }
      }
    );
  });
});
