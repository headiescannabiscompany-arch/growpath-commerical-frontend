import React from "react";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import ProductCatalog, { publicCatalogRows } from "@/app/products";
import { getRoutePolicy } from "@/navigation/routeAccess";
import { metadataForPathname } from "@/seo/publicRouteMetadata";

const mockDiscover = jest.fn();
const mockSetParams = jest.fn();
let mockParams: Record<string, string> = {};
jest.mock("@/api/storefront", () => ({
  discoverPublicProductsAndTrials: (...args: any[]) => mockDiscover(...args)
}));
jest.mock("expo-router", () => ({
  useLocalSearchParams: () => mockParams,
  useRouter: () => ({ setParams: mockSetParams }),
  Link: ({ children, href }: any) => require("react").cloneElement(children, { href })
}));
jest.mock("@/components/layout/AppPage", () => ({
  __esModule: true,
  default: ({ children, header }: any) => (
    <>
      {header}
      {children}
    </>
  )
}));
jest.mock("@/components/layout/AppCard", () => ({
  __esModule: true,
  default: ({ children }: any) => <>{children}</>
}));
jest.mock("@/theme/appTheme", () => {
  const actual = jest.requireActual("@/theme/appTheme");
  return {
    ...actual,
    useAppTheme: () => ({ palette: actual.getThemePalette("day", "light") })
  };
});
const hats = Array.from({ length: 24 }, (_, index) => ({
  id: String(index).padStart(24, "0"),
  name: `Published hat ${index + 1}`,
  discoveryType: "product",
  storefrontSlug: "growpathai",
  storefrontName: "GrowPathAI",
  purchaseIntentEnabled: true
}));
beforeEach(() => {
  mockDiscover.mockReset();
  mockSetParams.mockReset();
  mockParams = {};
});

it("is public without granting seller permissions", () => {
  expect(getRoutePolicy("/products")).toBeNull();
  expect(metadataForPathname("/products").title).toBe(
    "Products, Offers & Trials | GrowPathAI"
  );
  expect(getRoutePolicy("/home/commercial/products/new")).not.toBeNull();
});

it("uses all returned public products rather than the shortened discovery mix", async () => {
  mockDiscover.mockResolvedValue({
    success: true,
    nextCursor: null,
    products: hats,
    trials: [],
    items: hats.slice(0, 12)
  });
  const screen = render(<ProductCatalog />);
  await waitFor(() => expect(screen.getByText("24 results")).toBeTruthy());
  expect(screen.getByText("Published hat 24")).toBeTruthy();
  expect(screen.getByLabelText("Open Published hat 24").props.href).toBe(
    "/store/growpathai/products/000000000000000000000023"
  );
  expect(screen.getAllByText("All products from GrowPathAI")).toHaveLength(24);
  expect(screen.getAllByText("Interest only · Not for sale")).toHaveLength(24);
  expect(screen.queryByText("Buy now")).toBeNull();
  fireEvent.changeText(screen.getByLabelText("Search products"), "sage");
  fireEvent.press(screen.getByRole("button", { name: "Search products" }));
  await waitFor(() =>
    expect(mockDiscover).toHaveBeenLastCalledWith({ q: "sage", limit: 50, view: "paged" })
  );
  expect(mockSetParams).toHaveBeenLastCalledWith({ q: "sage" });
  fireEvent.press(screen.getByText("Clear search"));
  expect(mockSetParams).toHaveBeenLastCalledWith({ q: "" });
  await waitFor(() => expect(screen.getByText("24 results")).toBeTruthy());
});

it("restores a catalog search from its navigation URL", async () => {
  mockParams = { q: "sage" };
  mockDiscover.mockResolvedValue(catalogPage([], null));
  const screen = render(<ProductCatalog />);
  expect(screen.getByDisplayValue("sage")).toBeTruthy();
  await waitFor(() =>
    expect(screen.getByText(/No matching products or trials/)).toBeTruthy()
  );
  await waitFor(() =>
    expect(mockDiscover).toHaveBeenCalledWith({ q: "sage", limit: 50, view: "paged" })
  );
});

it("offers recovery on failure and a distinct empty search state", async () => {
  mockParams = { q: "sage" };
  mockDiscover
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValue(catalogPage([], null));
  const screen = render(<ProductCatalog />);
  await waitFor(() => expect(screen.getByRole("alert")).toBeTruthy());
  fireEvent.press(screen.getByText("Retry products"));
  await waitFor(() =>
    expect(screen.getByText(/No matching products or trials/)).toBeTruthy()
  );
});

it("deduplicates records without confusing a trial with a product", () => {
  expect(
    publicCatalogRows({
      products: [hats[0], hats[0]],
      trials: [{ ...hats[0], discoveryType: "trial" }]
    })
  ).toHaveLength(2);
});

it("labels one result and opens its exact trial", async () => {
  mockDiscover.mockResolvedValue({
    success: true,
    nextCursor: null,
    products: [],
    trials: [{ ...hats[0], discoveryType: "trial" }]
  });
  const screen = render(<ProductCatalog />);
  await waitFor(() => expect(screen.getByText("1 result")).toBeTruthy());
  expect(screen.getByLabelText("Open Published hat 1").props.href).toBe(
    "/store/growpathai?trialId=" + hats[0].id
  );
  expect(screen.getByText("Concept trial · Not for sale")).toBeTruthy();
});

const catalogPage = (products: any[], nextCursor: string | null, trials: any[] = []) =>
  ({ success: true, products, trials, nextCursor, items: [] });

function savedPress(element: any): () => void {
  for (let node = element; node; node = node.parent) {
    if (typeof node.props.onPress === "function") return node.props.onPress;
  }
  throw new Error("Load more is missing its press handler");
}

function pendingPage() {
  let resolve!: (value: any) => void;
  let reject!: (error: Error) => void;
  const request = new Promise<any>((ok, fail) => { resolve = ok; reject = fail; });
  return { request, resolve, reject };
}

it("loads one more page per click, retains the exact trial and preserves the mounted search on Back", async () => {
  mockParams = { q: "sage" };
  const next = pendingPage();
  const trial = { ...hats[1], discoveryType: "trial", name: "Sage trial" };
  mockDiscover
    .mockResolvedValueOnce(catalogPage([hats[0]], "after_A-1"))
    .mockReturnValueOnce(next.request);
  const screen = render(<ProductCatalog />);
  await waitFor(() => expect(screen.getByText("Load more")).toBeTruthy());
  expect(screen.getByText(/1 result shown/)).toBeTruthy();
  const loadMore = savedPress(screen.getByText("Load more"));
  act(() => { loadMore(); loadMore(); });
  expect(mockDiscover).toHaveBeenCalledTimes(2);
  expect(mockDiscover).toHaveBeenLastCalledWith({
    q: "sage", limit: 50, view: "paged", cursor: "after_A-1"
  });
  expect(screen.getByText("Loading more…")).toBeTruthy();
  expect(screen.getByText("Published hat 1")).toBeTruthy();
  await act(async () => next.resolve(catalogPage([hats[0], hats[1]], null, [trial, trial])));
  expect(screen.getAllByText("Published hat 1")).toHaveLength(1);
  expect(screen.getByText("Published hat 2")).toBeTruthy();
  expect(screen.getAllByText("Sage trial")).toHaveLength(1);
  expect(screen.getByLabelText("Open Sage trial").props.href).toBe(
    "/store/growpathai?trialId=" + hats[1].id
  );
  expect(screen.queryByText("Load more")).toBeNull();
  mockParams = { q: "sage" };
  screen.rerender(<ProductCatalog />);
  expect(screen.getByDisplayValue("sage")).toBeTruthy();
  expect(screen.getByText(/3 results for/)).toBeTruthy();
  expect(screen.getByText("Sage trial")).toBeTruthy();
  expect(mockDiscover).toHaveBeenCalledTimes(2);
  expect(mockSetParams).not.toHaveBeenCalled();
});

it("does not replace a newer search with a late page or a late failure for the same query", async () => {
  const oldPage = pendingPage();
  const oldSearch = pendingPage();
  mockParams = { q: "sage" };
  mockDiscover
    .mockResolvedValueOnce(catalogPage([hats[0]], "first"))
    .mockReturnValueOnce(oldPage.request)
    .mockReturnValueOnce(oldSearch.request)
    .mockResolvedValueOnce(catalogPage([hats[2]], null));
  const screen = render(<ProductCatalog />);
  await waitFor(() => expect(screen.getByText("Load more")).toBeTruthy());
  const stale = savedPress(screen.getByText("Load more"));
  fireEvent.press(screen.getByText("Load more"));
  mockParams = { q: "mint" };
  screen.rerender(<ProductCatalog />);
  mockParams = { q: "sage" };
  screen.rerender(<ProductCatalog />);
  await waitFor(() => expect(screen.getByText("Published hat 3")).toBeTruthy());
  await act(async () => {
    oldPage.resolve(catalogPage([hats[1]], "second"));
    oldSearch.reject(new Error("late"));
  });
  act(() => stale());
  expect(mockDiscover.mock.calls.map(([options]) => [options.q, options.cursor])).toEqual([
    ["sage", undefined], ["sage", "first"], ["mint", undefined], ["sage", undefined]
  ]);
  expect(screen.getByText("Published hat 3")).toBeTruthy();
  expect(screen.queryByText("Published hat 2")).toBeNull();
  expect(screen.queryByText("Published hat 1")).toBeNull();
  expect(screen.queryByText("Load more")).toBeNull();
  expect(screen.queryByRole("alert")).toBeNull();
});

it("retries only the failed page of the submitted search while preserving visible results", async () => {
  mockParams = { q: "sage" };
  mockDiscover
    .mockResolvedValueOnce(catalogPage([hats[0]], "continue"))
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce(catalogPage([hats[1]], null));
  const screen = render(<ProductCatalog />);
  await waitFor(() => expect(screen.getByText("Load more")).toBeTruthy());
  fireEvent.press(screen.getByText("Load more"));
  await waitFor(() => expect(screen.getByText("Retry loading more")).toBeTruthy());
  expect(screen.getByText("Published hat 1")).toBeTruthy();
  expect(screen.queryByText(/No matching/)).toBeNull();
  fireEvent.changeText(screen.getByLabelText("Search products"), "unsubmitted edit");
  fireEvent.press(screen.getByText("Retry loading more"));
  await waitFor(() => expect(screen.getByText("Published hat 2")).toBeTruthy());
  expect(mockDiscover.mock.calls[2]).toEqual(mockDiscover.mock.calls[1]);
  expect(mockDiscover).toHaveBeenCalledTimes(3);
  expect(screen.getByDisplayValue("unsubmitted edit")).toBeTruthy();
  expect(screen.getByText(/2 results for/)).toBeTruthy();
});

it.each(["CATALOG_CURSOR_STALE", "CATALOG_CURSOR_INVALID", "repeated"])(
  "keeps the existing cards and requires a fresh first page on %s",
  async (code) => {
    mockParams = { q: "sage" };
    mockDiscover.mockResolvedValueOnce(catalogPage([hats[0]], "page2"));
    if (code === "repeated") mockDiscover.mockResolvedValueOnce(catalogPage([hats[2]], "page2"));
    else mockDiscover.mockRejectedValueOnce({ code });
    mockDiscover.mockResolvedValueOnce(catalogPage([hats[1]], null));
    const screen = render(<ProductCatalog />);
    await waitFor(() => expect(screen.getByText("Load more")).toBeTruthy());
    fireEvent.press(screen.getByText("Load more"));
    await waitFor(() => expect(screen.getByText("Start again")).toBeTruthy());
    expect(mockDiscover).toHaveBeenCalledTimes(2);
    expect(screen.getByText("Published hat 1")).toBeTruthy();
    expect(screen.queryByText("Published hat 3")).toBeNull();
    fireEvent.press(screen.getByText("Start again"));
    await waitFor(() => expect(screen.getByText("Published hat 2")).toBeTruthy());
    expect(screen.queryByText("Published hat 1")).toBeNull();
    expect(mockDiscover).toHaveBeenLastCalledWith({ q: "sage", limit: 50, view: "paged" });
  }
);

it("clears a search without reusing the previous page or its cursor", async () => {
  mockParams = { q: "sage" };
  const old = pendingPage();
  mockDiscover
    .mockResolvedValueOnce(catalogPage([hats[0]], "prior"))
    .mockReturnValueOnce(old.request)
    .mockResolvedValueOnce(catalogPage([], null));
  const screen = render(<ProductCatalog />);
  await waitFor(() => expect(screen.getByText("Load more")).toBeTruthy());
  fireEvent.press(screen.getByText("Load more"));
  fireEvent.press(screen.getByText("Clear search"));
  await waitFor(() => expect(screen.getByText(/no public products or trials/)).toBeTruthy());
  await act(async () => old.resolve(catalogPage([hats[0]], "next")));
  expect(mockSetParams).toHaveBeenCalledWith({ q: "" });
  expect(mockDiscover).toHaveBeenLastCalledWith({ q: undefined, limit: 50, view: "paged" });
  expect(screen.queryByText("Published hat 1")).toBeNull();
  expect(screen.queryByText("Load more")).toBeNull();
  expect(screen.queryByText(/up to 50|complete collection|recent listings/)).toBeNull();
});

it("refuses incomplete or oversized pages without claiming an empty result", async () => {
  mockParams = { q: "sage" };
  const invalid = [
    { products: [], trials: [], success: true },
    { success: true, items: [], nextCursor: null },
    { ...catalogPage([], null), success: false },
    catalogPage([], "unexpected"),
    catalogPage([hats[0]], "cursor?"),
    catalogPage([hats[0]], "a".repeat(513)),
    catalogPage([{ ...hats[0], storefrontSlug: "../" }], null),
    catalogPage([], null, [{ ...hats[0], discoveryType: "trial", id: "wrong" }]),
    catalogPage(Array(51).fill(hats[0]), null)
  ];
  for (const response of invalid) mockDiscover.mockResolvedValueOnce(response);
  const screen = render(<ProductCatalog />);
  for (let index = 0; index < invalid.length; index++) {
    if (index) fireEvent.press(screen.getByText("Retry products"));
    await waitFor(() => expect(screen.getByRole("alert")).toBeTruthy());
    expect(screen.queryByText(/No matching/)).toBeNull();
    expect(screen.queryByText("Load more")).toBeNull();
    expect(screen.queryByText("Published hat 1")).toBeNull();
  }
  expect(mockDiscover).toHaveBeenCalledTimes(invalid.length);
});

it("keeps each stream reachable past the first hundred matches", async () => {
  const products = Array.from({ length: 50 }, (_, i) => ({
    ...hats[0], id: String(i + 1).padStart(24, "0"), name: "Item " + (i + 1)
  }));
  const trials = products.map((item) => ({
    ...item, discoveryType: "trial", name: "Trial " + item.name
  }));
  mockDiscover
    .mockResolvedValueOnce(catalogPage(products, "cursor_A", trials))
    .mockResolvedValueOnce(catalogPage([products[49], hats[0]], "cursor_B"))
    .mockResolvedValueOnce(catalogPage([], null, [
      { ...hats[0], discoveryType: "trial", name: "Last public trial" }
    ]));
  const screen = render(<ProductCatalog />);
  await waitFor(() => expect(screen.getByText("100 results shown")).toBeTruthy());
  fireEvent.press(screen.getByText("Load more"));
  await waitFor(() => expect(screen.getByText("101 results shown")).toBeTruthy());
  expect(screen.getByText("Published hat 1")).toBeTruthy();
  fireEvent.press(screen.getByText("Load more"));
  await waitFor(() => expect(screen.getByText("102 results")).toBeTruthy());
  expect(screen.getByLabelText("Open Last public trial").props.href).toBe(
    "/store/growpathai?trialId=" + hats[0].id
  );
  expect(screen.getAllByText("Item 50")).toHaveLength(1);
  expect(screen.queryByText("Load more")).toBeNull();
  expect(mockDiscover.mock.calls.map(([o]) => o.cursor)).toEqual([undefined, "cursor_A", "cursor_B"]);
});

it("reads fresh pages on browser Back after an unmount and stops at the previous depth", async () => {
  const prior = ["location", "addEventListener", "removeEventListener"].map(
    (key) => [key, Object.getOwnPropertyDescriptor(window, key)] as const
  );
  let activate: ((event: any) => void) | undefined;
  const listener = (name: string, handler: () => void) => {
    if (name === "click") activate = handler;
  };
  try {
    Object.defineProperties(window, {
      location: { configurable: true, value: { href: "/products?q=hat" } },
      addEventListener: { configurable: true, value: listener },
      removeEventListener: { configurable: true, value: jest.fn() }
    });
    mockParams = { q: "hat" };
    mockDiscover
      .mockResolvedValueOnce(catalogPage([hats[0]], "old"))
      .mockResolvedValueOnce(catalogPage([hats[1]], null))
      .mockResolvedValueOnce(catalogPage([hats[2]], "fresh"))
      .mockResolvedValueOnce(catalogPage([hats[1]], "unseen"));
    const first = render(<ProductCatalog />);
    fireEvent.press(await first.findByText("Load more"));
    await first.findByLabelText("Open Published hat 2");
    const card = { id: "catalog-product-" + hats[1].id };
    const target = { closest: () => ({ closest: () => card }) };
    activate!({ button: 0, target });
    first.unmount();
    const back = render(<ProductCatalog />);
    expect(await back.findByText("Published hat 2")).toBeTruthy();
    expect(back.getByText("Published hat 3")).toBeTruthy();
    expect(back.queryByText("Published hat 1")).toBeNull();
    expect(back.getByText("Load more")).toBeTruthy();
    expect(mockDiscover).toHaveBeenCalledTimes(4);
    expect(mockDiscover.mock.calls[3][0].cursor).toBe("fresh");
    back.unmount();
  } finally {
    for (const [key, descriptor] of prior) {
      if (descriptor) Object.defineProperty(window, key, descriptor);
      else Reflect.deleteProperty(window, key);
    }
  }
});
