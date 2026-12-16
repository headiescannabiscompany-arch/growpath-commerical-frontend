import React from "react";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";

import CommercialFeedRoute from "@/app/feed";

const mockApiRequest = jest.fn();
const mockPersistImageUri = jest.fn();
const mockSharePublicLink = jest.fn();
const mockPush = jest.fn();
const mockBack = jest.fn();
const mockReplace = jest.fn();
const mockProducts = jest.fn();
const mockStorefront = jest.fn();
jest.mock("@/api/storefront", () => ({
  fetchStorefront: (...args: any[]) => mockStorefront(...args)
}));
let mockUserId = "seller-1";
jest.mock("@/utils/feedCampaignSchedule", () => ({
  ...jest.requireActual("@/utils/feedCampaignSchedule"),
  getFeedCampaignTimeZone: () => "America/New_York"
}));
jest.mock("@/api/products", () => ({
  fetchProducts: (...args: any[]) => mockProducts(...args)
}));
jest.mock("@/auth/AuthContext", () => ({
  useAuth: () => ({ user: { id: mockUserId }, isAuthed: true, isHydrating: false })
}));
let mockMode = "commercial";
let mockFacilityRole = "OWNER";
let mockRouteParams: Record<string, string> = { campaignId: "campaign-1" };

async function chooseDateTime(screen: Awaited<ReturnType<typeof render>>, label: string, value: string) {
  const [date, time] = value.split("T");
  const [year, month] = date.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  await fireEvent.press(screen.getByLabelText(label));
  await fireEvent(screen.getByLabelText(`${label} year`), "valueChange", year);
  await fireEvent(screen.getByLabelText(`${label} month`), "valueChange", month);
  await fireEvent.press(screen.getByLabelText(`${label} day ${date}`));
  await fireEvent(screen.getByLabelText(`${label} hour`), "valueChange", hour);
  await fireEvent(screen.getByLabelText(`${label} minute`), "valueChange", minute);
  await fireEvent.press(screen.getByLabelText(`${label} use selected date`));
}

jest.mock("expo-router", () => ({
  Redirect: () => null,
  useLocalSearchParams: () => mockRouteParams,
  useRouter: () => ({
    push: mockPush,
    back: mockBack,
    replace: mockReplace,
    canGoBack: () => true
  })
}));

jest.mock("@/api/apiRequest", () => ({
  apiRequest: (...args: any[]) => mockApiRequest(...args)
}));

jest.mock("@/utils/photoUploads", () => ({
  persistImageUri: (...args: any[]) => mockPersistImageUri(...args),
  resolveImageUri: (uri: string) => uri
}));

jest.mock("@/utils/publicLinks", () => ({
  sharePublicLink: (...args: any[]) => mockSharePublicLink(...args)
}));

jest.mock("@/entitlements", () => ({
  useEntitlements: () => ({
    ready: true,
    mode: mockMode,
    plan: mockMode,
    facilityId: mockMode === "facility" ? "facility-1" : null,
    facilityRole: mockMode === "facility" ? mockFacilityRole : null,
    can: () => true
  })
}));

jest.mock("@/components/InlineError", () => ({
  InlineError: () => null
}));

jest.mock("expo-image-picker", () => ({
  MediaTypeOptions: { Images: "Images" },
  requestMediaLibraryPermissionsAsync: jest.fn(async () => ({ granted: true })),
  launchImageLibraryAsync: jest.fn(async () => ({ canceled: true, assets: [] }))
}));

describe("CommercialFeedRoute", () => {
  beforeEach(() => {
    mockMode = "commercial";
    mockUserId = "seller-1";
    mockProducts.mockReset();
    mockStorefront
      .mockReset()
      .mockResolvedValue({ slug: "saved-store", isPublished: true });
    mockFacilityRole = "OWNER";
    mockRouteParams = { campaignId: "campaign-1" };
    mockApiRequest.mockReset();
    mockPersistImageUri.mockReset();
    mockSharePublicLink.mockReset();
    mockPush.mockReset();
    mockBack.mockReset();
    mockReplace.mockReset();
    mockPersistImageUri.mockImplementation(async (uri) => uri);
    mockSharePublicLink.mockResolvedValue({ method: "web-share" });
    mockApiRequest.mockImplementation((path: string, options?: any) => {
      if (path === "/api/commercial/feed") {
        return Promise.resolve({
          items: [
            {
              id: "campaign-1",
              type: "drop",
              title: "Live soil demo",
              body: "RSVP for the live mixing demo.",
              tags: ["living soil"],
              growInterests: ["living soil", "dry amendments"],
              linkedProductLineId: "line-1",
              linkedLiveId: "live-1",
              linkedTrialId: "trial-1",
              linkedGrowId: "grow-1",
              linkedForumThreadId: "thread-1",
              engagementCount: 12,
              startsAt: "2026-07-17T21:00:00Z",
              endsAt: "2026-07-24T21:00:00Z",
              imageUrl: "https://example.com/live.jpg",
              contentLabels: ["cannabis"],
              socialPreviewUrl:
                "https://api.growpathai.com/api/commercial/feed/campaign-1/share?v=abc123",
              author: { displayName: "Living Soil Labs" },
              createdAt: "2026-07-07T12:00:00Z"
            }
          ]
        });
      }
      if (path === "/api/commercial/feed" && options?.method === "POST") {
        return Promise.resolve({ post: { id: "campaign-new", ...options.body } });
      }
      if (path === "/api/tasks" && options?.method === "POST") {
        return Promise.resolve({ task: { id: "task-new", ...options.body } });
      }
      return Promise.resolve({});
    });
  });

  it("loads owner campaigns only on request without private-list impressions or public shares", async () => {
    const baseRequest = mockApiRequest.getMockImplementation()!;
    mockApiRequest.mockImplementation((path: string, options?: any) => {
      if (path === "/api/commercial/feed/mine")
        return Promise.resolve({
          items: [
            {
              id: "private-campaign",
              type: "update",
              title: "Unpublished workshop",
              body: "Retained record",
              sourceType: "standard",
              status: "cancelled"
            }
          ],
          nextCursor: null
        });
      return baseRequest(path, options);
    });
    const screen = await render(<CommercialFeedRoute />);
    await screen.findByLabelText("Hide Live soil demo");
    expect(
      mockApiRequest.mock.calls.some(([path]) => path === "/api/commercial/feed/mine")
    ).toBe(false);
    expect(screen.queryByText("Unpublished workshop")).toBeNull();
    await fireEvent.press(screen.getByLabelText("Open your campaigns"));
    await screen.findByText("Unpublished workshop");
    expect(screen.getByText("Unpublished")).toBeTruthy();
    expect(
      mockApiRequest.mock.calls.some(
        ([path]) => path === "/api/commercial/feed/private-campaign/events"
      )
    ).toBe(false);
    expect(screen.queryByLabelText("Share Unpublished workshop")).toBeNull();
    expect(screen.queryByLabelText("Hide Unpublished workshop")).toBeNull();
    expect(mockSharePublicLink).not.toHaveBeenCalled();
  });

  it("withdraws only after named confirmation, keeps the unsaved draft and suppresses late public cards", async () => {
    const baseRequest = mockApiRequest.getMockImplementation()!;
    const saved = {
      id: "campaign-1",
      type: "update",
      title: "Live soil demo",
      body: "Saved workshop",
      sourceType: "standard",
      status: "active"
    };
    let resolvePublic!: (value: any) => void;
    let holdPublic = false;
    mockApiRequest.mockImplementation((path: string, options?: any) => {
      if (path === "/api/commercial/feed/mine")
        return Promise.resolve({ items: [saved], nextCursor: null });
      if (path === "/api/commercial/feed/campaign-1/unpublish")
        return Promise.resolve({ item: { ...saved, status: "cancelled" } });
      if (path === "/api/commercial/feed" && holdPublic)
        return new Promise((resolve) => {
          resolvePublic = resolve;
        });
      return baseRequest(path, options);
    });
    const screen = await render(<CommercialFeedRoute />);
    await screen.findByLabelText("Hide Live soil demo");
    await fireEvent.changeText(
      screen.getByLabelText("Feed campaign title"),
      "Keep this unfinished draft"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Feed campaign body"),
      "Draft details stay here"
    );
    await fireEvent.press(screen.getByLabelText("Open your campaigns"));
    await screen.findByLabelText("Unpublish Live soil demo");
    await fireEvent.press(screen.getByLabelText("Unpublish Live soil demo"));
    await fireEvent.press(screen.getByLabelText("Cancel unpublish"));
    expect(mockApiRequest.mock.calls.some(([path]) => path.endsWith("/unpublish"))).toBe(
      false
    );
    holdPublic = true;
    await fireEvent.press(screen.getByLabelText("Refresh campaigns"));
    await fireEvent.press(screen.getByLabelText("Unpublish Live soil demo"));
    await fireEvent.press(screen.getByLabelText("Confirm unpublish Live soil demo"));
    await screen.findByText("Unpublished");
    expect(screen.queryByLabelText("Hide Live soil demo")).toBeNull();
    expect(screen.queryByLabelText("Share Live soil demo")).toBeNull();
    expect(screen.getByText("Live soil demo")).toBeTruthy();
    await act(async () => resolvePublic({ items: [saved] }));
    expect(screen.queryByLabelText("Hide Live soil demo")).toBeNull();
    expect(screen.queryByLabelText("Share Live soil demo")).toBeNull();
    expect(screen.getByLabelText("Feed campaign title").props.value).toBe(
      "Keep this unfinished draft"
    );
    expect(screen.getByLabelText("Feed campaign body").props.value).toBe(
      "Draft details stay here"
    );
    expect(
      mockApiRequest.mock.calls.filter(([path]) => path.endsWith("/unpublish"))
    ).toHaveLength(1);
    expect(
      mockApiRequest.mock.calls.some(
        ([path, options]) => path === "/api/commercial/feed" && options?.method === "POST"
      )
    ).toBe(false);
  });

  it("offers owner withdrawal to a personal viewer without adding authoring controls", async () => {
    mockMode = "personal";
    const baseRequest = mockApiRequest.getMockImplementation()!;
    mockApiRequest.mockImplementation((path: string, options?: any) => {
      if (path === "/api/commercial/feed/mine")
        return Promise.resolve({
          items: [
            {
              id: "campaign-1",
              type: "update",
              title: "Prior campaign",
              body: "Retained",
              status: "active"
            }
          ],
          nextCursor: null
        });
      return baseRequest(path, options);
    });
    const screen = await render(<CommercialFeedRoute />);
    await screen.findByLabelText("Hide Live soil demo");
    expect(screen.queryByLabelText("Feed campaign title")).toBeNull();
    expect(screen.queryByLabelText("Publish feed campaign")).toBeNull();
    await fireEvent.press(screen.getByLabelText("Open your campaigns"));
    await screen.findByLabelText("Unpublish Prior campaign");
    expect(
      mockApiRequest.mock.calls.some(
        ([path]) => path === "/api/commercial/feed-analytics"
      )
    ).toBe(false);
  });

  it("does not expose an author's private email as a public display-name fallback", async () => {
    mockMode = "personal";
    mockApiRequest.mockImplementation((path: string) =>
      Promise.resolve(
        path === "/api/commercial/feed"
          ? {
              items: [
                {
                  id: "campaign-private-author",
                  type: "update",
                  title: "Public workshop",
                  body: "Public body",
                  author: {
                    id: "owner-private",
                    email: "private-owner@example.invalid",
                    role: "admin",
                    plan: "commercial"
                  }
                }
              ]
            }
          : {}
      )
    );
    const screen = await render(<CommercialFeedRoute />);
    await screen.findByText("Public workshop");
    expect(screen.queryByText(/private-owner@example.invalid/)).toBeNull();
    expect(screen.getByText("Commercial account")).toBeTruthy();
  });

  it("starts an unsaved product campaign from current owned published data without writing", async () => {
    mockRouteParams = { productId: "product-1" };
    const products = [
      {
        id: "product-1",
        status: "published",
        name: "Saved basil kit",
        shortDescription: "Saved description",
        imageUrl: "/uploads/basil.jpg",
        growInterests: ["vegetables"],
        price: 10
      }
    ];
    let resolveProducts!: (value: typeof products) => void;
    mockProducts.mockResolvedValue(products).mockReturnValueOnce(
      new Promise<typeof products>((resolve) => {
        resolveProducts = resolve;
      })
    );
    const screen = await render(<CommercialFeedRoute />);
    expect(screen.queryByLabelText("Publish feed campaign")).toBeNull();
    await act(async () => resolveProducts(products));
    await screen.findByText(/Started from Saved basil kit/);
    expect(screen.getByLabelText("Feed campaign title").props.value).toBe(
      "Saved basil kit"
    );
    expect(screen.getByLabelText("Feed campaign body").props.value).toBe(
      "Saved description"
    );
    expect(screen.getByLabelText("Linked product").props.value).toBe("product-1");
    expect(screen.getByLabelText("Linked storefront slug").props.value).toBe(
      "saved-store"
    );
    expect(screen.getByLabelText("Feed campaign image URL").props.value).toBe(
      "/uploads/basil.jpg"
    );
    expect(screen.getByLabelText("Feed campaign grow interests").props.value).toBe(
      "vegetables"
    );
    expect(screen.getByLabelText("External link URL").props.value).toBe("");
    // Public cards keep their accepted impression event; opening a product
    // handoff must not create a campaign or perform any other write.
    expect(
      mockApiRequest.mock.calls.some(
        ([path, options]) =>
          options?.method === "POST" &&
          !(
            path === "/api/commercial/feed/campaign-1/events" &&
            options.body?.eventType === "impression"
          )
      )
    ).toBe(false);
    await fireEvent.changeText(
      screen.getByLabelText("Feed campaign title"),
      "My edited campaign"
    );
    await fireEvent.press(screen.getByLabelText("Refresh campaigns"));
    await act(async () => {});
    expect(screen.getByLabelText("Feed campaign title").props.value).toBe(
      "My edited campaign"
    );
    expect(mockProducts).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getByLabelText("Back"));
    expect(mockReplace).toHaveBeenCalledWith("/home/commercial/products");
    expect(mockBack).not.toHaveBeenCalled();
  });

  it("blocks missing artwork, retries without writes and ignores obsolete image callbacks", async () => {
    mockRouteParams = { productId: "product-1" };
    mockApiRequest.mockResolvedValue({ items: [] });
    mockProducts.mockResolvedValue([
      {
        id: "product-1",
        status: "published",
        name: "Synthetic kit",
        shortDescription: "Keep this draft",
        imageUrl: "/uploads/missing.jpg"
      }
    ]);
    const screen = await render(<CommercialFeedRoute />);
    await screen.findByText(/Started from Synthetic kit/);
    const publish = () => screen.getByLabelText("Publish feed campaign");
    expect(publish().props.accessibilityState.disabled).toBe(true);
    const oldLoad = screen.getByLabelText("Feed campaign image preview").props.onLoad;
    await fireEvent(screen.getByLabelText("Feed campaign image preview"), "error");
    expect(
      screen.getAllByText(/The campaign image could not load/).length
    ).toBeGreaterThan(0);
    expect(screen.queryByText("Ready to publish.")).toBeNull();
    await fireEvent.press(publish());
    await fireEvent.press(screen.getByLabelText("Retry campaign image preview"));
    expect(publish().props.accessibilityState.disabled).toBe(true);
    await act(() => oldLoad());
    expect(publish().props.accessibilityState.disabled).toBe(true);
    await fireEvent(screen.getByLabelText("Feed campaign image preview"), "load");
    expect(publish().props.accessibilityState.disabled).toBe(false);
    const retryError = screen.getByLabelText("Feed campaign image preview").props.onError;
    await fireEvent.changeText(
      screen.getByLabelText("Feed campaign image URL"),
      "/uploads/other.jpg"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Feed campaign image URL"),
      "/uploads/missing.jpg"
    );
    expect(publish().props.accessibilityState.disabled).toBe(true);
    await act(() => {
      oldLoad();
      retryError();
    });
    expect(screen.queryByLabelText("Retry campaign image preview")).toBeNull();
    expect(publish().props.accessibilityState.disabled).toBe(true);
    await fireEvent(screen.getByLabelText("Feed campaign image preview"), "load");
    expect(publish().props.accessibilityState.disabled).toBe(false);
    await fireEvent.press(screen.getByLabelText("Clear feed campaign image"));
    expect(publish().props.accessibilityState.disabled).toBe(true);
    expect(screen.getByLabelText("Feed campaign body").props.value).toBe(
      "Keep this draft"
    );
    expect(
      mockApiRequest.mock.calls.some(([, options]) => options?.method === "POST")
    ).toBe(false);
  });

  it("retries unavailable selected-product reads without opening an unverified publish form", async () => {
    mockRouteParams = { productId: "product-1" };
    mockProducts
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce([
        { id: "product-1", status: "published", name: "Recovered kit" }
      ]);
    const screen = await render(<CommercialFeedRoute />);
    await screen.findByText(/Unable to load the selected product/);
    expect(screen.queryByLabelText("Publish feed campaign")).toBeNull();
    await fireEvent.press(screen.getByLabelText("Retry selected product"));
    await screen.findByText(/Started from Recovered kit/);
    expect(mockProducts).toHaveBeenCalledTimes(2);
  });

  it.each([
    { products: [] },
    { products: [{ id: "product-1", status: "draft", name: "Private kit" }] }
  ])("rejects absent or unpublished selected products", async ({ products }) => {
    mockRouteParams = { productId: "product-1" };
    mockProducts.mockResolvedValue(products);
    const screen = await render(<CommercialFeedRoute />);
    await screen.findByText(/no longer published in your catalog/);
    expect(screen.queryByLabelText("Publish feed campaign")).toBeNull();
  });

  it("rejects invalid product references without a catalog read", async () => {
    mockRouteParams = { productId: "../other" };
    const screen = await render(<CommercialFeedRoute />);
    await screen.findByText(/selected product link is invalid/);
    expect(mockProducts).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByLabelText("Back"));
    expect(mockReplace).toHaveBeenCalledWith("/home/commercial/products");
  });

  it("discards a late product response after the signed-in seller changes", async () => {
    mockRouteParams = { productId: "product-1" };
    let finish!: (items: any[]) => void;
    mockProducts
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finish = resolve;
          })
      )
      .mockResolvedValueOnce([]);
    const screen = await render(<CommercialFeedRoute />);
    mockUserId = "seller-2";
    await screen.rerender(<CommercialFeedRoute />);
    await screen.findByText(/no longer published in your catalog/);
    await act(async () => {
      finish([{ id: "product-1", status: "published", name: "Other seller kit" }]);
    });
    expect(screen.queryByLabelText("Feed campaign title")).toBeNull();
  });

  it("carries explicit content flags and legacy saved imagery without adding price claims", async () => {
    mockRouteParams = { productId: "product-1" };
    mockProducts.mockResolvedValue([
      {
        _id: "product-1",
        status: "published",
        name: "Saved product",
        description: "Original description",
        thumbnailUrl: "https://example.com/saved.jpg",
        regulatedCannabis: true,
        price: 25
      }
    ]);
    const screen = await render(<CommercialFeedRoute />);
    await screen.findByText(/Started from Saved product/);
    expect(screen.getByLabelText("Feed campaign body").props.value).toBe(
      "Original description"
    );
    expect(screen.getByLabelText("Feed campaign image URL").props.value).toBe(
      "https://example.com/saved.jpg"
    );
    expect(
      screen.getByLabelText("Mark campaign as cannabis content").props.accessibilityState
        .checked
    ).toBe(true);
  });

  it("does not apply Commercial product handoff to Facility outreach", async () => {
    mockRouteParams = { productId: "product-1" };
    mockMode = "facility";
    const screen = await render(<CommercialFeedRoute />);
    await screen.findByText("Facility Outreach");
    expect(mockProducts).not.toHaveBeenCalled();
  });

  it("does not seed an unreachable unpublished storefront destination", async () => {
    mockRouteParams = { productId: "product-1" };
    mockProducts.mockResolvedValue([
      { id: "product-1", status: "published", name: "Kit" }
    ]);
    mockStorefront.mockResolvedValue({ slug: "private-store", isPublished: false });
    const screen = await render(<CommercialFeedRoute />);
    await screen.findByText(/A published storefront is needed/);
    expect(screen.queryByLabelText("Publish feed campaign")).toBeNull();
  });

  it("keeps the handoff closed when the storefront cannot be verified", async () => {
    mockRouteParams = { productId: "product-1" };
    mockProducts.mockResolvedValue([
      { id: "product-1", status: "published", name: "Kit" }
    ]);
    mockStorefront.mockRejectedValue(new Error("offline"));
    const screen = await render(<CommercialFeedRoute />);
    await screen.findByText(/Unable to load the selected product/);
    expect(screen.queryByLabelText("Publish feed campaign")).toBeNull();
  });

  it("does not call a pending initial feed empty", async () => {
    mockApiRequest.mockImplementation(() => new Promise(() => {}));
    const screen = await render(<CommercialFeedRoute />);
    expect(screen.getByText("Loading feed...")).toBeTruthy();
    expect(screen.queryByText("No campaigns yet")).toBeNull();
    expect(
      screen.getByLabelText("Refresh campaigns").props.accessibilityState.disabled
    ).toBe(true);
    await screen.unmount();
  });

  it("shows read failure rather than empty and retries without clearing a draft or publishing", async () => {
    mockApiRequest.mockRejectedValueOnce(new Error("Synthetic feed failure"));
    const screen = await render(<CommercialFeedRoute />);
    await fireEvent.changeText(screen.getByLabelText("Feed campaign title"), "Keep my draft");
    await waitFor(() =>
      expect(screen.getByText("Unable to load campaigns")).toBeTruthy()
    );
    expect(screen.queryByText("No campaigns yet")).toBeNull();
    await fireEvent.press(screen.getByLabelText("Retry campaigns"));
    await waitFor(() => expect(screen.getByText("Live soil demo")).toBeTruthy());
    expect(screen.queryByText("Unable to load campaigns")).toBeNull();
    expect(screen.getByLabelText("Feed campaign title").props.value).toBe(
      "Keep my draft"
    );
    expect(
      mockApiRequest.mock.calls.some(
        ([path, options]) => path === "/api/commercial/feed" && options?.method === "POST"
      )
    ).toBe(false);
  });

  it("retains labeled saved results after a failed refresh", async () => {
    const screen = await render(<CommercialFeedRoute />);
    await waitFor(() => expect(screen.getByText("Live soil demo")).toBeTruthy());
    await waitFor(() =>
      expect(
        screen.getByLabelText("Refresh campaigns").props.accessibilityState.disabled
      ).toBe(false)
    );
    mockApiRequest.mockRejectedValueOnce(new Error("Synthetic refresh failure"));
    await fireEvent.press(screen.getByLabelText("Refresh campaigns"));
    await waitFor(() =>
      expect(screen.getByText("Unable to load campaigns")).toBeTruthy()
    );
    expect(screen.getByText("Live soil demo")).toBeTruthy();
    expect(
      screen.getByText(
        "Showing previously loaded campaign results. Retry to check for updates."
      )
    ).toBeTruthy();
    expect(screen.queryByText("No campaigns yet")).toBeNull();
  });

  it("does not present an old empty result as current after refresh failure", async () => {
    mockApiRequest.mockResolvedValue({ items: [] });
    const screen = await render(<CommercialFeedRoute />);
    await waitFor(() => expect(screen.getByText("No campaigns yet")).toBeTruthy());
    mockApiRequest.mockRejectedValueOnce(new Error("Synthetic refresh failure"));
    await fireEvent.press(screen.getByLabelText("Refresh campaigns"));
    await waitFor(() =>
      expect(screen.getByText("Unable to load campaigns")).toBeTruthy()
    );
    expect(screen.queryByText("No campaigns yet")).toBeNull();
  });

  it("labels a successful filtered empty read as no matches", async () => {
    mockApiRequest.mockResolvedValue({ items: [] });
    const screen = await render(<CommercialFeedRoute />);
    await waitFor(() => expect(screen.getByText("No campaigns yet")).toBeTruthy());
    await fireEvent.changeText(
      screen.getByLabelText("Search campaigns"),
      "No matching synthetic title"
    );
    await waitFor(() => expect(screen.getByText("No matching campaigns")).toBeTruthy());
    expect(screen.queryByText("No campaigns yet")).toBeNull();
    expect(screen.getByText("Try a different search or filter.")).toBeTruthy();
  });

  it("keeps retry single-flight even for repeated immediate presses", async () => {
    mockApiRequest.mockRejectedValueOnce(new Error("Synthetic feed failure"));
    const screen = await render(<CommercialFeedRoute />);
    await waitFor(() =>
      expect(screen.getByText("Unable to load campaigns")).toBeTruthy()
    );
    mockApiRequest.mockImplementation(() => new Promise(() => {}));
    const before = mockApiRequest.mock.calls.length;
    const retry = screen.getByLabelText("Retry campaigns");
    await act(async () => {
      await fireEvent.press(retry);
      await fireEvent.press(retry);
    });
    expect(mockApiRequest.mock.calls.length).toBe(before + 1);
    await screen.unmount();
  });

  it("ignores a late result from an older filter", async () => {
    let finishOld: (value: unknown) => void = () => {};
    mockApiRequest.mockImplementation((path: string, options?: any) => {
      if (path === "/api/commercial/feed") {
        if (!options?.params?.q)
          return new Promise((resolve) => {
            finishOld = resolve;
          });
        return Promise.resolve({ items: [] });
      }
      return Promise.resolve({});
    });
    const screen = await render(<CommercialFeedRoute />);
    await fireEvent.changeText(screen.getByLabelText("Search campaigns"), "new query");
    await waitFor(() => expect(screen.getByText("No matching campaigns")).toBeTruthy());
    await act(async () =>
      finishOld({ items: [{ id: "old", title: "Stale campaign", body: "Old result" }] })
    );
    expect(screen.queryByText("Stale campaign")).toBeNull();
    expect(screen.getByText("No matching campaigns")).toBeTruthy();
  });

  it("does not start analytics after an unmounted read completes", async () => {
    let finishRead: (value: unknown) => void = () => {};
    mockApiRequest.mockImplementation(
      () =>
        new Promise((resolve) => {
          finishRead = resolve;
        })
    );
    const screen = await render(<CommercialFeedRoute />);
    await screen.unmount();
    await act(async () => finishRead({ items: [] }));
    expect(
      mockApiRequest.mock.calls.some(
        ([path]) => path === "/api/commercial/feed-analytics"
      )
    ).toBe(false);
  });

  it("keeps a visible Back control on the campaign workspace", async () => {
    const screen = await render(<CommercialFeedRoute />);

    await waitFor(() => expect(screen.getByText("Feed / Campaigns")).toBeTruthy());
    expect(screen.getByLabelText("Back")).toBeTruthy();
  });

  it("renders an owner-reviewed Harvest post with its bounded public photo gallery", async () => {
    mockApiRequest.mockImplementation((path: string) => {
      if (path === "/api/commercial/feed") {
        return Promise.resolve({
          items: [
            {
              id: "64c000000000000000000001",
              type: "education",
              sourceType: "harvest_readiness",
              title: "Harvest Readiness — Deep Review",
              body: "Owner-reviewed analysis of visible sampled areas.",
              tags: ["harvest-readiness"],
              growInterests: [],
              contentLabels: ["cannabis", "education", "ai-assisted", "owner-reviewed"],
              media: [
                {
                  kind: "harvest_inspection_view",
                  url: "/api/commercial/feed/64c000000000000000000001/harvest-media/opaque-1.jpg",
                  label: "Supplemental inspected zoom 1",
                  altText: "Supplemental inspected view; not an independent sample.",
                  width: 800,
                  height: 800,
                  mimeType: "image/jpeg"
                },
                {
                  kind: "harvest_inspection_view",
                  url: "/api/commercial/feed/64c000000000000000000001/harvest-media/opaque-2.jpg",
                  label: "Supplemental inspected zoom 2",
                  altText: "Supplemental inspected view; not an independent sample.",
                  width: 640,
                  height: 640,
                  mimeType: "image/jpeg"
                }
              ],
              engagementCount: 0,
              author: { displayName: "Grower" },
              createdAt: "2026-09-04T12:00:00.000Z"
            }
          ]
        });
      }
      return Promise.resolve({});
    });

    const screen = await render(<CommercialFeedRoute />);

    await waitFor(() =>
      expect(screen.getByText("Owner-reviewed Harvest Readiness")).toBeTruthy()
    );
    expect(screen.getAllByText("Cannabis content").length).toBeGreaterThan(0);
    expect(
      screen.getByLabelText("Harvest Readiness — Deep Review image").props.source.uri
    ).toBe("/api/commercial/feed/64c000000000000000000001/harvest-media/opaque-1.jpg");
    expect(
      screen.getByLabelText("Harvest Readiness — Deep Review photo gallery")
    ).toBeTruthy();
    expect(
      screen.getByLabelText("Harvest Readiness — Deep Review supplemental photo 2").props
        .source.uri
    ).toBe("/api/commercial/feed/64c000000000000000000001/harvest-media/opaque-2.jpg");
  });

  it("keeps a Facility viewer in read-only outreach mode", async () => {
    mockMode = "facility";
    mockFacilityRole = "VIEWER";
    const screen = await render(<CommercialFeedRoute />);

    await waitFor(() => expect(screen.getByText("Facility Outreach")).toBeTruthy());
    expect(screen.queryByText("Create Campaign")).toBeNull();
    expect(screen.queryByLabelText("Upload feed campaign image")).toBeNull();
  });

  it("creates live feed campaigns as outreach with live and Forum/Q&A links", async () => {
    const screen = await render(<CommercialFeedRoute />);

    await waitFor(() => expect(screen.getByText("Feed / Campaigns")).toBeTruthy());

    expect(screen.getByText(/Feed is advertising and outreach/i)).toBeTruthy();
    expect(
      screen.getByRole("radio", {
        name: "Select Product ad campaign type"
      }).props.accessibilityState?.checked
    ).toBe(true);
    expect(
      screen.getByRole("checkbox", {
        name: "Remove All Feed placements placement"
      }).props.accessibilityState?.checked
    ).toBe(true);
    expect(screen.getByLabelText("Campaign placements").props.role).toBe("group");
    expect(
      screen.getByRole("radio", {
        name: "Filter campaigns by All campaigns"
      }).props.accessibilityState?.checked
    ).toBe(true);
    expect(screen.getByText("All campaigns")).toBeTruthy();
    expect(screen.getByText("Updates")).toBeTruthy();
    expect(screen.getByText("Product listings")).toBeTruthy();
    expect(screen.getByText("Launches & live events")).toBeTruthy();
    expect(screen.getByText("Education")).toBeTruthy();
    expect(screen.getByText(/CTA: Open .* Will publish as: Active/)).toBeTruthy();
    expect(
      screen.getByRole("button", {
        name: "Publish feed campaign"
      })
    ).toBeTruthy();
    expect(
      screen.getByPlaceholderText(
        "Campaign message, offer, announcement, or educational promotion"
      )
    ).toBeTruthy();
    expect(screen.getByLabelText("Search campaigns")).toBeTruthy();
    expect(screen.getAllByText("Live event ad").length).toBeGreaterThan(0);
    expect(screen.queryByText("question")).toBeNull();
    expect(screen.queryByText("iso")).toBeNull();
    expect(screen.getByText("12 campaign engagements")).toBeTruthy();
    expect(screen.getAllByText("Cannabis content").length).toBeGreaterThan(0);
    expect(screen.getByLabelText("Selected feed campaign campaign-1")).toBeTruthy();
    expect(screen.getByText("Interests: living soil, dry amendments")).toBeTruthy();
    expect(screen.getByText("Product line: line-1")).toBeTruthy();
    expect(screen.queryByText("0 likes")).toBeNull();
    expect(screen.getByText("Live: live-1")).toBeTruthy();
    expect(screen.getByText("Evidence run: trial-1")).toBeTruthy();
    expect(screen.getByText("Forum/Q&A: thread-1")).toBeTruthy();
    expect(screen.getByText("Starts: 2026-07-17T21:00:00Z")).toBeTruthy();
    expect(screen.getByText("Ends: 2026-07-24T21:00:00Z")).toBeTruthy();
    expect(
      screen.getByLabelText("Publish feed campaign").props.accessibilityState?.disabled
    ).toBe(true);

    await fireEvent.press(screen.getByLabelText("Share Live soil demo"));
    await waitFor(() =>
      expect(mockSharePublicLink).toHaveBeenCalledWith(
        "Live soil demo",
        "/feed?campaignId=campaign-1",
        {
          description: "Cannabis content. RSVP for the live mixing demo.",
          socialPreviewUrl:
            "https://api.growpathai.com/api/commercial/feed/campaign-1/share?v=abc123"
        }
      )
    );

    await fireEvent.press(screen.getByLabelText("View Live for Live soil demo"));

    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith(
        "/api/commercial/feed/campaign-1/events",
        expect.objectContaining({
          method: "POST",
          body: expect.objectContaining({ eventType: "click", placement: "feed" })
        })
      )
    );

    expect(mockPush).toHaveBeenCalledWith("/live-session?sessionId=live-1");
    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith(
        "/api/commercial/analytics/events",
        expect.objectContaining({
          method: "POST",
          body: expect.objectContaining({
            eventType: "feed_campaign_click",
            objectType: "feed_campaign",
            objectId: "campaign-1",
            targetUrl: "/live-session?sessionId=live-1",
            source: "commercial_feed",
            metadata: expect.objectContaining({
              campaignKind: "Live event ad",
              destinationLabel: "View Live",
              growInterests: ["living soil", "dry amendments"],
              linkedProductLineId: "line-1",
              linkedLiveId: "live-1",
              linkedTrialId: "trial-1",
              linkedGrowId: "grow-1",
              linkedForumThreadId: "thread-1",
              startsAt: "2026-07-17T21:00:00Z",
              endsAt: "2026-07-24T21:00:00Z"
            })
          })
        })
      )
    );

    await fireEvent.press(screen.getByLabelText("Select Live event ad campaign type"));
    await fireEvent.changeText(screen.getByLabelText("Feed campaign title"), "Friday mix demo");
    await fireEvent.changeText(
      screen.getByLabelText("Feed campaign body"),
      "RSVP for the live dry amendment recipe build."
    );
    await fireEvent.changeText(
      screen.getByLabelText("Feed campaign grow interests"),
      "living soil, recipe building"
    );
    await chooseDateTime(screen, "Feed campaign schedule start", "2026-07-17T21:00");
    await chooseDateTime(screen, "Feed campaign schedule end", "2026-07-24T21:00");
    await fireEvent.changeText(
      screen.getByLabelText("Feed campaign reminder"),
      "1 hour before"
    );
    await fireEvent.changeText(screen.getByLabelText("Feed campaign recurrence"), "weekly");
    await fireEvent.changeText(screen.getByLabelText("Linked evidence run"), "trial-demo-1");
    expect(
      screen.getByLabelText("Publish feed campaign").props.accessibilityState?.disabled
    ).toBe(true);
    await fireEvent.press(screen.getByLabelText("Create feed campaign setup task"));

    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith(
        "/api/tasks",
        expect.objectContaining({
          method: "POST",
          body: expect.objectContaining({
            workspaceType: "commercial",
            title: "Complete feed campaign setup: Friday mix demo",
            sourceType: "feed_campaign",
            sourceId: "Friday mix demo",
            sourceObjectId: "Friday mix demo",
            campaignKind: "live_ad",
            campaignTitle: "Friday mix demo",
            linkedTrialId: "trial-demo-1",
            linkedGrowId: "trial-demo-1",
            growInterests: ["living soil", "recipe building"],
            campaignStartsAt: "2026-07-18T01:00:00.000Z",
            campaignEndsAt: "2026-07-25T01:00:00.000Z",
            recurrenceRule: "weekly",
            allDay: true,
            calendarType: "commercial_feed_campaign_setup",
            sourceStage: "live_ad_campaign_readiness",
            dueAt: "2026-07-17",
            priority: "high",
            status: "open",
            reminderPlan: { label: "1 hour before", channels: ["in_app"] }
          })
        })
      )
    );
    expect(
      screen.getByText("Created campaign setup task for Friday mix demo.")
    ).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText("Feed campaign tags"), "dry amendments");
    await fireEvent.changeText(
      screen.getByLabelText("Feed campaign grow interests"),
      "living soil, recipe building"
    );
    await fireEvent.changeText(screen.getByLabelText("Linked live"), "live-demo-1");
    await fireEvent.changeText(screen.getByLabelText("Linked product line"), "line-demo-1");
    await fireEvent.changeText(screen.getByLabelText("Linked forum thread"), "thread-q-and-a");
    await fireEvent.press(screen.getByLabelText("Mark campaign as cannabis content"));
    expect(
      screen.getByLabelText("Mark campaign as cannabis content").props.accessibilityState
        ?.checked
    ).toBe(true);
    await fireEvent.changeText(
      screen.getByLabelText("Feed campaign image URL"),
      "https://example.com/demo.jpg"
    );
    await fireEvent(screen.getByLabelText("Feed campaign image preview"), "load");
    await waitFor(() =>
      expect(screen.getByText("Campaign has destination and creative.")).toBeTruthy()
    );
    await fireEvent.press(screen.getByLabelText("Add Tools placement"));
    await fireEvent.changeText(screen.getByLabelText("Campaign CTA label"), "Reserve seat");
    expect(screen.getByLabelText("Campaign review")).toBeTruthy();
    expect(screen.getByText(/Live event ad · 2 placements/)).toBeTruthy();
    expect(screen.getByText(/CTA: Reserve seat/)).toBeTruthy();
    expect(
      screen.getByLabelText("Publish feed campaign").props.accessibilityState?.disabled
    ).toBe(false);

    await fireEvent.press(screen.getByLabelText("Publish feed campaign"));

    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith("/api/commercial/feed", {
        method: "POST",
        body: expect.objectContaining({
          type: "drop",
          campaignKind: "live_ad",
          authorType: "commercial",
          workspaceType: "commercial",
          title: "Friday mix demo",
          body: "RSVP for the live dry amendment recipe build.",
          tags: ["dry amendments"],
          growInterests: ["living soil", "recipe building"],
          contentLabels: ["cannabis"],
          cannabisSpecific: true,
          linkedLiveId: "live-demo-1",
          linkedProductLineId: "line-demo-1",
          linkedTrialId: "trial-demo-1",
          linkedGrowId: "trial-demo-1",
          linkedForumThreadId: "thread-q-and-a",
          imageUrl: "https://example.com/demo.jpg",
          creativeImageUrl: "https://example.com/demo.jpg",
          startsAt: "2026-07-18T01:00:00.000Z",
          endsAt: "2026-07-25T01:00:00.000Z",
          reminderPreference: "1 hour before",
          recurrenceRule: "weekly",
          placements: ["feed", "tool"],
          cta: { label: "Reserve seat", kind: "open" }
        })
      })
    );
  });

  it.each(["commercial", "facility"])(
    "submits the selected local expiry as an explicit instant for %s",
    async (mode) => {
      mockMode = mode;
      const screen = await render(<CommercialFeedRoute />);
      await screen.findByText(
        mode === "facility" ? "Facility Outreach" : "Feed / Campaigns"
      );
      if (mode === "facility") {
        await fireEvent.press(screen.getByLabelText("Show advanced destination references"));
      } else {
        await fireEvent.press(screen.getByLabelText("Select General campaign campaign type"));
      }
      await fireEvent.changeText(
        screen.getByLabelText("Feed campaign title"),
        "Local education event"
      );
      await fireEvent.changeText(
        screen.getByLabelText("Feed campaign body"),
        "Learn together."
      );
      await fireEvent.changeText(
        screen.getByLabelText("External link URL"),
        "https://example.com/education"
      );
      await fireEvent.changeText(
        screen.getByLabelText("Feed campaign image URL"),
        "https://example.com/education.jpg"
      );
      await fireEvent(screen.getByLabelText("Feed campaign image preview"), "load");
      await chooseDateTime(screen, "Feed campaign schedule end", "2026-10-09T12:58");
      expect(screen.getByText("Ready to publish.")).toBeTruthy();
      await fireEvent.press(
        screen.getByLabelText(
          mode === "facility" ? "Publish facility outreach" : "Publish feed campaign"
        )
      );
      await waitFor(() =>
        expect(mockApiRequest).toHaveBeenCalledWith(
          "/api/commercial/feed",
          expect.objectContaining({
            method: "POST",
            body: expect.objectContaining({
              workspaceType: mode,
              startsAt: undefined,
              endsAt: "2026-10-09T16:58:00.000Z",
              status: "active"
            })
          })
        )
      );
    }
  );

  it.each([
    ["2026-03-08T02:30", /does not exist/],
    ["2026-11-01T01:30", /occurs twice/]
  ])(
    "keeps the draft and blocks both writes for clock-change time %s",
    async (value, warning) => {
      const screen = await render(<CommercialFeedRoute />);
      await screen.findByText("Feed / Campaigns");
      await fireEvent.changeText(
        screen.getByLabelText("Feed campaign title"),
        "Keep this schedule draft"
      );
      await chooseDateTime(screen, "Feed campaign schedule start", value);
      expect(screen.getAllByText(warning).length).toBeGreaterThan(0);
      expect(
        screen.getByLabelText("Publish feed campaign").props.accessibilityState?.disabled
      ).toBe(true);
      expect(
        screen.getByLabelText("Create feed campaign setup task").props.accessibilityState
          ?.disabled
      ).toBe(true);
      await fireEvent.press(screen.getByLabelText("Publish feed campaign"));
      await fireEvent.press(screen.getByLabelText("Create feed campaign setup task"));
      expect(
        mockApiRequest.mock.calls.some(
          ([path, options]) =>
            ["/api/commercial/feed", "/api/tasks"].includes(path) &&
            options?.method === "POST"
        )
      ).toBe(false);
      expect(screen.getByLabelText("Feed campaign title").props.value).toBe(
        "Keep this schedule draft"
      );
      expect(screen.getAllByText(warning).length).toBeGreaterThan(0);
    }
  );

  it("focuses a linked live campaign from live reminder route params", async () => {
    mockRouteParams = { liveId: "live-1" };

    const screen = await render(<CommercialFeedRoute />);

    await waitFor(() => expect(screen.getByText("Live soil demo")).toBeTruthy());

    expect(screen.getByLabelText("Selected feed live live-1")).toBeTruthy();
  });

  it("blocks publishing when destination or schedule setup is broken", async () => {
    const screen = await render(<CommercialFeedRoute />);

    await waitFor(() => expect(screen.getByText("Feed / Campaigns")).toBeTruthy());
    await fireEvent.press(screen.getByLabelText("Select General campaign campaign type"));
    await fireEvent.changeText(screen.getByLabelText("Feed campaign title"), "Workshop");
    await fireEvent.changeText(screen.getByLabelText("Feed campaign body"), "Join us live.");
    await fireEvent.changeText(
      screen.getByLabelText("Feed campaign image URL"),
      "https://example.com/workshop.jpg"
    );
    await fireEvent(screen.getByLabelText("Feed campaign image preview"), "load");
    await fireEvent.changeText(screen.getByLabelText("External link URL"), "not-a-url");
    await chooseDateTime(screen, "Feed campaign schedule start", "2099-07-25T12:00");
    await chooseDateTime(screen, "Feed campaign schedule end", "2099-07-24T12:00");

    expect(
      screen.getAllByText(/External destination must start with/).length
    ).toBeGreaterThan(0);
    expect(
      screen.getAllByText(/Campaign end must be after its start/).length
    ).toBeGreaterThan(0);
    expect(
      screen.getByLabelText("Publish feed campaign").props.accessibilityState?.disabled
    ).toBe(true);

    await fireEvent.changeText(
      screen.getByLabelText("External link URL"),
      "https://example.com/workshop"
    );
    await chooseDateTime(screen, "Feed campaign schedule end", "2099-07-26T12:00");

    expect(screen.getByText("Ready to publish.")).toBeTruthy();
    expect(screen.getByText(/Will publish as: Scheduled/)).toBeTruthy();
    expect(
      screen.getByLabelText("Publish feed campaign").props.accessibilityState?.disabled
    ).toBe(false);
  });

  it("focuses exact campaign routes when the API returns campaign id aliases", async () => {
    mockRouteParams = { campaignId: "campaign-alias-1" };
    mockApiRequest.mockImplementation((path: string) => {
      if (path === "/api/commercial/feed") {
        return Promise.resolve({
          items: [
            {
              campaignId: "campaign-alias-1",
              type: "update",
              campaignKind: "storefront_ad",
              title: "Alias storefront campaign",
              body: "Campaign id came back under a campaign alias.",
              tags: ["storefront"],
              growInterests: ["education"],
              storefrontSlug: "living-soil-labs",
              authorType: "commercial"
            }
          ]
        });
      }
      return Promise.resolve({});
    });

    const screen = await render(<CommercialFeedRoute />);

    await waitFor(() =>
      expect(screen.getByText("Alias storefront campaign")).toBeTruthy()
    );

    expect(screen.getByLabelText("Selected feed campaign campaign-alias-1")).toBeTruthy();
  });

  it("limits facility feed creation to facility outreach", async () => {
    mockMode = "facility";
    const screen = await render(<CommercialFeedRoute />);

    await waitFor(() => expect(screen.getByText("Facility Outreach")).toBeTruthy());

    expect(screen.getByText("Facility outreach")).toBeTruthy();
    expect(screen.queryByText("Product ad")).toBeNull();
    expect(
      screen.getByText(/Facility feed campaigns are outreach placements/i)
    ).toBeTruthy();
    await waitFor(() =>
      expect(screen.getByText("No public course records are available yet.")).toBeTruthy()
    );
    expect(screen.queryByLabelText("Linked course")).toBeNull();
    expect(screen.getByLabelText("Show advanced destination references")).toBeTruthy();
  });

  it("lets personal users view campaigns without campaign creation controls", async () => {
    mockMode = "personal";
    const screen = await render(<CommercialFeedRoute />);

    await waitFor(() => expect(screen.getByText("Campaigns")).toBeTruthy());

    expect(screen.getByText("Promoted Outreach")).toBeTruthy();
    expect(
      screen.getByText(/Personal grow updates, questions, and replies/)
    ).toBeTruthy();
    expect(screen.getByText("Live soil demo")).toBeTruthy();
    expect(screen.queryByText("Create Campaign")).toBeNull();
    expect(screen.queryByLabelText("Publish feed campaign")).toBeNull();
  });

  it("uses commercial or facility account labels when campaign author data is missing", async () => {
    mockMode = "personal";
    mockApiRequest.mockImplementation((path: string) => {
      if (path === "/api/commercial/feed") {
        return Promise.resolve({
          items: [
            {
              id: "facility-outreach",
              type: "education",
              campaignKind: "facility_outreach",
              title: "Facility IPM training",
              body: "Public training session for IPM scouting.",
              tags: ["IPM"],
              authorType: "facility",
              workspaceType: "facility",
              createdAt: "2026-07-07T12:00:00Z"
            },
            {
              id: "storefront-campaign",
              type: "update",
              campaignKind: "storefront_ad",
              title: "Storefront launch",
              body: "New storefront is live.",
              tags: ["storefront"],
              authorType: "commercial",
              workspaceType: "commercial",
              createdAt: "2026-07-07T13:00:00Z"
            }
          ]
        });
      }
      return Promise.resolve({});
    });

    const screen = await render(<CommercialFeedRoute />);

    await waitFor(() => expect(screen.getByText("Facility IPM training")).toBeTruthy());

    expect(screen.getByText(/Facility account/)).toBeTruthy();
    expect(screen.getByText(/Commercial account/)).toBeTruthy();
    expect(screen.queryByText(/GrowPath member/)).toBeNull();
    expect(screen.getAllByText("View Outreach")).toHaveLength(2);
    await fireEvent.press(screen.getByLabelText("View Outreach for Facility IPM training"));
    expect(mockPush).toHaveBeenCalledWith("/feed?campaignId=facility-outreach");
  });

  it("creates facility outreach campaigns with facility author identity", async () => {
    mockMode = "facility";
    const screen = await render(<CommercialFeedRoute />);

    await waitFor(() => expect(screen.getByText("Facility Outreach")).toBeTruthy());

    await fireEvent.changeText(screen.getByLabelText("Feed campaign title"), "IPM training");
    await fireEvent.changeText(
      screen.getByLabelText("Feed campaign body"),
      "Public facility training on scout records."
    );
    await fireEvent.changeText(
      screen.getByLabelText("Feed campaign grow interests"),
      "IPM, facility training"
    );
    expect(
      screen.getByLabelText("Publish facility outreach").props.accessibilityState
        ?.disabled
    ).toBe(true);
    await fireEvent.press(screen.getByLabelText("Show advanced destination references"));
    await fireEvent.changeText(screen.getByLabelText("Linked course"), "course-ipm-1");
    await fireEvent.changeText(
      screen.getByLabelText("Feed campaign image URL"),
      "https://example.com/ipm-training.jpg"
    );
    await fireEvent(screen.getByLabelText("Feed campaign image preview"), "load");
    expect(screen.getByLabelText("Campaign review")).toBeTruthy();
    expect(screen.getByText("Ready to publish.")).toBeTruthy();
    await fireEvent.press(screen.getByLabelText("Publish facility outreach"));

    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith("/api/commercial/feed", {
        method: "POST",
        body: expect.objectContaining({
          type: "education",
          campaignKind: "facility_outreach",
          authorType: "facility",
          workspaceType: "facility",
          ownerType: "facility",
          facilityId: "facility-1",
          campaignType: "facility",
          title: "IPM training",
          body: "Public facility training on scout records.",
          growInterests: ["IPM", "facility training"],
          linkedCourseId: "course-ipm-1",
          placements: ["facility"],
          imageUrl: "https://example.com/ipm-training.jpg"
        })
      })
    );
  });

  it("selects named public Facility outreach destinations without exposing raw ids", async () => {
    mockMode = "facility";
    mockApiRequest.mockImplementation((path: string) => {
      if (path === "/api/courses") {
        return Promise.resolve({
          courses: [
            {
              _id: "course-public-ipm-1",
              title: "Integrated Pest Management Basics",
              shortDescription: "Scouting and prevention training"
            }
          ]
        });
      }
      if (path === "/api/lives") {
        return Promise.resolve({
          lives: [
            {
              id: "live-public-1",
              title: "Weekly Facility Safety Review",
              status: "scheduled"
            }
          ]
        });
      }
      if (path === "/api/commercial/courses/public") {
        return Promise.resolve({
          courses: [
            {
              id: "course-commercial-safety-1",
              title: "Commercial Facility Safety",
              status: "published"
            }
          ]
        });
      }
      if (path === "/api/forum/feed/latest") {
        return Promise.resolve({
          posts: [
            {
              id: "thread-public-1",
              title: "Ask an IPM Scout",
              categoryName: "IPM"
            }
          ]
        });
      }
      if (path === "/api/commercial/feed") {
        return Promise.resolve({ items: [] });
      }
      return Promise.resolve({});
    });

    const screen = await render(<CommercialFeedRoute />);

    await waitFor(() =>
      expect(screen.getByText("Integrated Pest Management Basics")).toBeTruthy()
    );
    expect(screen.getByText("Weekly Facility Safety Review")).toBeTruthy();
    expect(screen.getByText("Commercial Facility Safety")).toBeTruthy();
    expect(screen.getByText("Ask an IPM Scout")).toBeTruthy();
    expect(screen.queryByText("course-public-ipm-1")).toBeNull();
    expect(screen.queryByLabelText("Linked course")).toBeNull();

    await fireEvent.press(
      screen.getByLabelText("Select Course Integrated Pest Management Basics")
    );
    expect(
      screen.getByText("Selected course: Integrated Pest Management Basics")
    ).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText("Feed campaign title"), "IPM training");
    await fireEvent.changeText(
      screen.getByLabelText("Feed campaign body"),
      "Public facility training on scout records."
    );
    await fireEvent.changeText(
      screen.getByLabelText("Feed campaign image URL"),
      "https://example.com/ipm-training.jpg"
    );
    await fireEvent(screen.getByLabelText("Feed campaign image preview"), "load");
    expect(screen.getByText("Ready to publish.")).toBeTruthy();

    await fireEvent.press(screen.getByLabelText("Publish facility outreach"));

    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith(
        "/api/commercial/feed",
        expect.objectContaining({
          method: "POST",
          body: expect.objectContaining({ linkedCourseId: "course-public-ipm-1" })
        })
      )
    );
  });

  it("renders a CTA for external-link-only campaigns", async () => {
    mockApiRequest.mockImplementation((path: string) => {
      if (path === "/api/commercial/feed") {
        return Promise.resolve({
          items: [
            {
              id: "campaign-external",
              type: "update",
              campaignKind: "general_campaign",
              title: "Partner workshop",
              body: "Register for the partner soil workshop.",
              tags: ["education"],
              externalLinks: [{ label: "Register", url: "https://example.com/workshop" }],
              author: { displayName: "Living Soil Labs" },
              createdAt: "2026-07-07T12:00:00Z"
            }
          ]
        });
      }
      return Promise.resolve({});
    });

    const screen = await render(<CommercialFeedRoute />);

    await waitFor(() => expect(screen.getByText("Partner workshop")).toBeTruthy());

    await fireEvent.press(screen.getByLabelText("Register for Partner workshop"));

    expect(mockPush).toHaveBeenCalledWith("https://example.com/workshop");
  });

  it("shows campaign analytics and records hide/report actions", async () => {
    mockApiRequest.mockImplementation((path: string) => {
      if (path === "/api/commercial/feed") {
        return Promise.resolve({
          items: [
            {
              id: "campaign-metrics",
              type: "update",
              title: "Analytics campaign",
              body: "Measure this outreach campaign.",
              tags: [],
              growInterests: ["vegetables"]
            }
          ]
        });
      }
      if (path === "/api/commercial/feed-analytics") {
        return Promise.resolve({
          analytics: {
            totals: { impressions: 12, clicks: 4, conversions: 2, hides: 1, reports: 1 },
            campaigns: [],
            placements: [
              {
                key: "feed",
                impressions: 12,
                clicks: 4,
                conversions: 2,
                hides: 1,
                reports: 1
              }
            ],
            growInterests: [
              {
                key: "vegetables",
                impressions: 8,
                clicks: 3,
                conversions: 1,
                hides: 0,
                reports: 0
              }
            ]
          }
        });
      }
      return Promise.resolve({});
    });

    const screen = await render(<CommercialFeedRoute />);
    await waitFor(() =>
      expect(screen.getByLabelText("Feed campaign analytics")).toBeTruthy()
    );
    expect(screen.getByText(/Grow interest vegetables: 8 impressions/)).toBeTruthy();

    await fireEvent.press(screen.getByLabelText("Report Analytics campaign"));
    await waitFor(() => expect(screen.queryByText("Analytics campaign")).toBeNull());
    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith(
        "/api/reports",
        expect.objectContaining({
          method: "POST",
          auth: true,
          body: expect.objectContaining({
            contentType: "commercialPost",
            contentId: "campaign-metrics"
          })
        })
      )
    );
    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith(
        "/api/commercial/feed/campaign-metrics/events",
        expect.objectContaining({
          body: expect.objectContaining({ eventType: "report" })
        })
      )
    );
  });

  it("routes campaign Q&A CTAs through the shared forum route", async () => {
    mockApiRequest.mockImplementation((path: string) => {
      if (path === "/api/commercial/feed") {
        return Promise.resolve({
          items: [
            {
              id: "campaign-forum",
              type: "education",
              campaignKind: "course_ad",
              title: "NPK recipe workshop Q&A",
              body: "Ask questions before the recipe workshop.",
              tags: ["NPK"],
              linkedForumThreadId: "thread-qna",
              author: { displayName: "Living Soil Labs" },
              createdAt: "2026-07-07T12:00:00Z"
            }
          ]
        });
      }
      return Promise.resolve({});
    });

    const screen = await render(<CommercialFeedRoute />);

    await waitFor(() => expect(screen.getByText("NPK recipe workshop Q&A")).toBeTruthy());

    await fireEvent.press(screen.getByLabelText("Open Forum Q&A for NPK recipe workshop Q&A"));

    expect(mockPush).toHaveBeenCalledWith("/forum/post?id=thread-qna");
  });

  it("routes product and course campaigns through storefront slug aliases when present", async () => {
    mockMode = "personal";
    mockApiRequest.mockImplementation((path: string) => {
      if (path === "/api/commercial/feed") {
        return Promise.resolve({
          items: [
            {
              id: "campaign-product",
              type: "listing",
              campaignKind: "product_ad",
              title: "3-1-1 Veg Mix",
              body: "A product ad with a brand slug opens the storefront product page.",
              linkedProductId: "veg-mix-1",
              brandSlug: "living-soil-labs",
              author: { displayName: "Living Soil Labs" },
              createdAt: "2026-07-07T12:00:00Z"
            },
            {
              id: "campaign-course",
              type: "education",
              campaignKind: "course_ad",
              title: "NPK Recipe Builder",
              body: "A course ad with a linked storefront slug opens the storefront course page.",
              linkedCourseId: "course-npk-1",
              linkedStorefrontSlug: "living-soil-labs",
              author: { displayName: "Living Soil Labs" },
              createdAt: "2026-07-07T13:00:00Z"
            },
            {
              id: "campaign-storefront-course",
              type: "education",
              campaignKind: "course_ad",
              title: "Soil Builder Masterclass",
              body: "A course ad with a storefront slug opens the brand course page.",
              linkedCourseId: "course-soil-1",
              storefrontSlug: "living-soil-labs",
              author: { displayName: "Living Soil Labs" },
              createdAt: "2026-07-07T14:00:00Z"
            }
          ]
        });
      }
      return Promise.resolve({});
    });

    const screen = await render(<CommercialFeedRoute />);

    await waitFor(() => expect(screen.getByText("3-1-1 Veg Mix")).toBeTruthy());
    expect(screen.getAllByText("Store: living-soil-labs").length).toBeGreaterThan(0);

    await fireEvent.press(screen.getByLabelText("View Product for 3-1-1 Veg Mix"));
    await fireEvent.press(screen.getByLabelText("View Course for NPK Recipe Builder"));
    await fireEvent.press(screen.getByLabelText("View Course for Soil Builder Masterclass"));

    expect(mockPush).toHaveBeenCalledWith("/store/living-soil-labs/products/veg-mix-1");
    expect(mockPush).toHaveBeenCalledWith("/store/living-soil-labs/courses/course-npk-1");
    expect(mockPush).toHaveBeenCalledWith(
      "/store/living-soil-labs/courses/course-soil-1"
    );
    expect(mockPush).not.toHaveBeenCalledWith("/home/commercial/products/veg-mix-1");
    expect(mockPush).not.toHaveBeenCalledWith("/home/commercial/courses/course-npk-1");
  });
});
