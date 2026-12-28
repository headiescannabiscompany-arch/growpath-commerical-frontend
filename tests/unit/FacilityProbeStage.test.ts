/** @jest-environment node */
import { createFacilitySensorTransport } from "@/api/facilitySensorTransport";
import { facilityProbeStage } from "@/api/facilityProbeStage";

const web = "https://growpath-web-staging.onrender.com";
const api = "https://growpath-api-staging.onrender.com";
const original = Object.getOwnPropertyDescriptor(globalThis, "window");
let mockApi: string;
let mockOffer: boolean;
let mockOs: string;
const mockRequest = jest.fn();
jest.mock("react-native", () => ({ Platform: { get OS() { return mockOs; } } }));
jest.mock("@/api/apiRequest", () => ({
  get API_URL() { return mockApi; },
  apiRequest: (...args: unknown[]) => mockRequest(...args),
  ApiError: class extends Error {}
}));
jest.mock("@/config/facilityProbeReview", () => ({
  get allowFacilityProbeReview() { return mockOffer; }
}));

const facilityId = "640000000000000000000001";
const targetRef = "640000000000000000000002";
const session = {
  sessionEpoch: "test", operatorId: "640000000000000000000003", role: "MANAGER",
  bearer: "only-for-fixture", facilityId, canWrite: true,
  grow: { _id: targetRef, facilityId, isActive: true }
};
const read = () => ({
  method: "POST" as const, path: "/api/facility/" + facilityId + "/sensor-import/recent",
  retries: 0 as const, signal: new AbortController().signal,
  body: { targetRef, provider: "grodan" as const, probe: "Probe 2" }
});
function browser(origin: string) {
  Object.defineProperty(globalThis, "window", { configurable: true, value: { location: { origin } } });
}
beforeEach(() => {
  mockApi = api;
  mockOs = "web";
  mockOffer = true;
  browser(web);
  mockRequest.mockReset().mockResolvedValue({ rows: [] });
});
afterEach(() => {
  if (original) Object.defineProperty(globalThis, "window", original);
  else Reflect.deleteProperty(globalThis, "window");
});

describe("Staging probe origin binding", () => {
  it("keeps the actual source policy off at the exact staging pair", async () => {
    mockOffer = jest.requireActual("@/config/facilityProbeReview").allowFacilityProbeReview;
    expect(mockOffer).toBe(false);
    expect(facilityProbeStage()).toBeNull();
    expect((await createFacilitySensorTransport(() => session)(read())).status).toBe(0);
    expect(mockRequest).not.toHaveBeenCalled();
  });
  it.each(["production API", "production web", "other web", "path", "native", "no browser"])(
    "withholds transport on %s even with the test offer", async mode => {
      if (mode === "production API") mockApi = "https://api.growpathai.com";
      if (mode === "production web") browser("https://growpathai.com");
      if (mode === "other web") browser(web + ".invalid");
      if (mode === "path") mockApi = api + "/api";
      if (mode === "native") mockOs = "ios";
      if (mode === "no browser") Reflect.deleteProperty(globalThis, "window");
      const send = createFacilitySensorTransport(() => session);
      expect(facilityProbeStage()).toBeNull();
      mockOs = "web";
      mockApi = api;
      browser(web);
      expect((await send(read())).status).toBe(0);
      expect(mockRequest).not.toHaveBeenCalled();
    }
  );
  it("permits only the same staging window and suppresses late replies on replacement", async () => {
    const send = createFacilitySensorTransport(() => session);
    expect(await send(read())).toEqual({ status: 200, body: { rows: [] } });
    expect(mockRequest.mock.calls[0][0]).toBe(read().path);
    mockRequest.mockImplementationOnce(async () => {
      browser(web);
      return { rows: [] };
    });
    expect((await send(read())).status).toBe(0);
    expect((await send(read())).status).toBe(0);
    expect(mockRequest).toHaveBeenCalledTimes(2);
  });
});

describe("Staging owner removal transport", () => {
  const base = { targetRef, provider: "grodan" as const, probe: "Probe 2" };
  const point = { ts: "2026-12-01T14:15:00.000Z", readings: { waterPct: 54.7 } };
  const root = "/api/facility/" + facilityId + "/sensor-import/";
  const reviewId = "00000000-0000-4000-8000-000000000002";
  const owner = { ...session, role: "OWNER" };
  const operations = () => [
    { ...read(), path: root + "remove-probes", body: { targetRef, provider: base.provider } },
    { ...read(), body: { ...base, purpose: "remove" as const } },
    { ...read(), path: root + "remove-preview", body: { ...base, ...point } },
    { ...read(), path: root + "remove-confirm", body: { ...base, ...point, reviewId } }
  ];

  it.each(["off", "production web", "production API", "production pair", "bad web", "bad API",
    "no window", "native", "manager", "replaced window"])(
    "blocks all four owner operations with %s", async mode => {
      if (mode === "off") {
        mockOffer = jest.requireActual("@/config/facilityProbeReview").allowFacilityProbeReview;
        expect(mockOffer).toBe(false);
      }
      if (mode === "production web" || mode === "production pair") browser("https://growpathai.com");
      if (mode === "production API" || mode === "production pair") mockApi = "https://api.growpathai.com";
      if (mode === "bad web") browser(web + ".invalid");
      if (mode === "bad API") mockApi = api + "/api";
      if (mode === "native") mockOs = "android";
      if (mode === "no window") Reflect.deleteProperty(globalThis, "window");
      const send = createFacilitySensorTransport(() => mode === "manager" ? session : owner);
      if (mode === "replaced window") browser(web);
      for (const request of operations()) {
        expect(await send(request)).toEqual({ status: 0, body: null });
      }
      expect(mockRequest).not.toHaveBeenCalled();
    }
  );

  it("withholds a late preview after losing the bound browser even if its origin still matches", async () => {
    const send = createFacilitySensorTransport(() => owner);
    mockRequest.mockImplementationOnce(async () => {
      browser(web);
      return { ...point, reviewId };
    });
    expect(await send(operations()[2])).toEqual({ status: 0, body: null });
    expect(await send(operations()[3])).toEqual({ status: 0, body: null });
    expect(mockRequest).toHaveBeenCalledTimes(1);
    expect(mockRequest.mock.calls[0][0]).toBe(root + "remove-preview");
  });

  it("refuses a wildcard, a whitespace cursor, a mismatched grow and extra confirmation fields", async () => {
    const send = createFacilitySensorTransport(() => owner);
    for (const [idx, extra] of [[0, { after: "*" }], [0, { after: " A" }], [1, { targetRef: facilityId }],
      [2, { purpose: "remove" }], [3, { csv: "private" }]] as const) {
      const request = operations()[idx];
      expect((await send({ ...request, body: { ...request.body, ...extra } as any })).status).toBe(0);
    }
    expect(mockRequest).not.toHaveBeenCalled();
  });
});
