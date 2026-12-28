import { discoverPublicProductsAndTrials } from "@/api/storefront";

const mockApiRequest = jest.fn();
jest.mock("@/api/apiRequest", () => ({
  apiRequest: (...args: any[]) => mockApiRequest(...args)
}));

beforeEach(() => { mockApiRequest.mockReset(); });

it("sends a public paged request with the exact query and opaque continuation", async () => {
  const options = { q: "sage & mint", limit: 50, view: "paged" as const };
  await discoverPublicProductsAndTrials(options);
  await discoverPublicProductsAndTrials({ ...options, cursor: "page_2-A" });
  const url = "/api/commercial/storefront/public/discover?q=sage+%26+mint&limit=50&view=paged";
  const request = {
    method: "GET",
    auth: false,
    expectedStatus: 200,
    retries: 0,
    cache: "no-store",
    timeoutMs: 15000,
    notifyTokenBalance: false,
    notifyTransport: false
  };
  expect(mockApiRequest.mock.calls).toEqual([
    [url, request],
    [url + "&cursor=page_2-A", request]
  ]);
});

it("leaves unpaged Discover requests unchanged", async () => {
  await discoverPublicProductsAndTrials({ q: "sage", limit: 12 });
  expect(mockApiRequest.mock.calls).toEqual([
    ["/api/commercial/storefront/public/discover?q=sage&limit=12", { method: "GET" }]
  ]);
});
