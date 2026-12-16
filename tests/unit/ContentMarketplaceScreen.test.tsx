import React from "react";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import { getThemePalette } from "@/theme/appTheme";
import { findEventHandler } from "@testing-library/react-native/dist/events/propagation";

jest.mock("@expo/vector-icons", () => ({
  MaterialCommunityIcons: () => null,
  Ionicons: () => null
}));

const mockBrowseMarketplace = jest.fn();
const mockGetMyUploads = jest.fn();
const mockGetSalesData = jest.fn();
const mockUploadContent = jest.fn();
const mockSetMarketplacePublication = jest.fn();
const mockUploadCourseMedia = jest.fn();
const mockUploadImage = jest.fn();
const mockAttachPhotos = jest.fn();
const mockGetDocumentAsync = jest.fn();
const mockRequestMediaPermission = jest.fn();
const mockLaunchImageLibrary = jest.fn();

jest.mock("@/api/marketplace.js", () => ({
  browseMarketplace: (...args: any[]) => mockBrowseMarketplace(...args),
  getMyUploads: (...args: any[]) => mockGetMyUploads(...args),
  getSalesData: (...args: any[]) => mockGetSalesData(...args),
  uploadContent: (...args: any[]) => mockUploadContent(...args),
  setMarketplacePublication: (...args: any[]) => mockSetMarketplacePublication(...args)
}));

jest.mock("@/api/uploads.js", () => ({
  uploadMarketplaceFile: (...args: any[]) => mockUploadCourseMedia(...args),
  uploadImage: (...args: any[]) => mockUploadImage(...args)
}));

jest.mock("@/utils/growPhotoAttachment", () => ({
  maybePromptAttachPhotosToGrow: (...args: any[]) => mockAttachPhotos(...args)
}));

jest.mock("expo-document-picker", () => ({
  getDocumentAsync: (...args: any[]) => mockGetDocumentAsync(...args)
}));

jest.mock("expo-image-picker", () => ({
  MediaTypeOptions: { Images: "Images" },
  requestMediaLibraryPermissionsAsync: (...args: any[]) =>
    mockRequestMediaPermission(...args),
  launchImageLibraryAsync: (...args: any[]) => mockLaunchImageLibrary(...args)
}));

jest.setTimeout(15000);

async function renderLoadedUploads() {
  const Screen = require("@/screens/commercial/ContentMarketplaceScreen").default;
  const screen = await render(<Screen initialTab="uploads" />);
  // Explicitly await the initial request promises and flush their state updates
  // before asserting readiness; absence-only polling can race React's act scope.
  await act(async () => {
    await Promise.all([
      mockBrowseMarketplace.mock.results.at(-1)?.value,
      mockGetMyUploads.mock.results.at(-1)?.value,
      mockGetSalesData.mock.results.at(-1)?.value
    ]);
  });
  await waitFor(() => {
    expect(mockGetMyUploads).toHaveBeenCalled();
    expect(screen.getByText("Refresh offers")).toBeTruthy();
    expect(screen.queryByText("Refreshing offers...")).toBeNull();
  });
  return screen;
}

describe("ContentMarketplaceScreen storefront offers", () => {
  beforeEach(() => {
    jest.resetAllMocks();
    mockBrowseMarketplace.mockResolvedValue({ data: [] });
    mockGetMyUploads.mockResolvedValue({ data: [] });
    mockGetSalesData.mockResolvedValue({
      data: { summary: {}, monthly: [], recentSales: [] }
    });
    mockUploadContent.mockResolvedValue({ _id: "upload-1" });
    mockUploadCourseMedia.mockResolvedValue({
      assetId: "507f191e810c19729de86001",
      deliveryType: "protected_asset"
    });
    mockUploadImage.mockResolvedValue({ url: "/uploads/thumb.jpg" });
    mockAttachPhotos.mockResolvedValue({ prompted: true, attached: false });
    mockGetDocumentAsync.mockResolvedValue({
      canceled: false,
      assets: [
        {
          uri: "file:///tmp/guide.pdf",
          name: "guide.pdf",
          mimeType: "application/pdf"
        }
      ]
    });
    mockRequestMediaPermission.mockResolvedValue({ granted: true });
    mockLaunchImageLibrary.mockResolvedValue({
      canceled: false,
      assets: [{ uri: "file:///tmp/thumb.jpg", fileName: "thumb.jpg" }]
    });
  });

  it("uploads selected offer content and thumbnail before saving a storefront offer draft", async () => {
    const ContentMarketplaceScreen =
      require("@/screens/commercial/ContentMarketplaceScreen").default;
    const screen = await render(<ContentMarketplaceScreen />);

    await waitFor(() =>
      expect(screen.getByPlaceholderText("Search storefront offers...")).toBeTruthy()
    );
    expect(screen.queryByPlaceholderText("Search marketplace...")).toBeNull();

    await fireEvent.press(screen.getByText("My Offers"));
    await waitFor(() =>
      expect(screen.getAllByText("Create Offer").length).toBeGreaterThan(0)
    );
    await fireEvent.press(screen.getAllByText("Create Offer")[0]);

    await fireEvent.changeText(screen.getByPlaceholderText("Title"), "IPM Guide");
    await fireEvent.changeText(screen.getByPlaceholderText("Description"), "A useful guide");
    await fireEvent.changeText(screen.getByPlaceholderText("Price"), "12");
    await fireEvent.press(screen.getByText("Select Offer File"));
    await waitFor(() => expect(mockGetDocumentAsync).toHaveBeenCalled());
    await fireEvent.press(screen.getByText("Select Thumbnail Image"));
    await waitFor(() => expect(mockLaunchImageLibrary).toHaveBeenCalled());
    await fireEvent.press(screen.getByText("Save Draft"));

    await waitFor(() => expect(mockUploadContent).toHaveBeenCalled());
    expect(mockUploadCourseMedia).toHaveBeenCalledWith(
      expect.objectContaining({ uri: "file:///tmp/guide.pdf" }),
      { signal: expect.any(AbortSignal) }
    );
    expect(mockUploadImage).toHaveBeenCalledWith("file:///tmp/thumb.jpg");
    expect(mockAttachPhotos).not.toHaveBeenCalled();
    expect(mockUploadContent).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "IPM Guide",
        description: "A useful guide",
        price: 12,
        fileAssetId: "507f191e810c19729de86001",
        thumbnailUrl: "/uploads/thumb.jpg"
      })
    );
    expect(mockUploadContent.mock.calls[0][0]).not.toHaveProperty("fileUrl");
    await waitFor(() => expect(screen.getByText(/saved as a draft/)).toBeTruthy());
    expect(mockSetMarketplacePublication).not.toHaveBeenCalled();
  });

  const draft = {
    _id: "offer-1",
    title: "Saved guide",
    description: "Downloadable guide",
    fileAssetId: "507f191e810c19729de86001",
    price: 10,
    isPublished: false
  };

  it("keeps pending owner and browse lists unknown rather than empty", async () => {
    let resolveUploads!: (value: any) => void;
    mockGetMyUploads.mockReturnValue(
      new Promise((resolve) => {
        resolveUploads = resolve;
      })
    );
    const Screen = require("@/screens/commercial/ContentMarketplaceScreen").default;
    const screen = await render(<Screen initialTab="uploads" />);
    expect(screen.getByText("Loading storefront offers...")).toBeTruthy();
    expect(screen.queryByText("No offers yet")).toBeNull();
    expect(screen.getAllByText("Create Offer")).toHaveLength(1);
    expect(
      screen.getByRole("button", { name: "Create Offer" }).props.accessibilityState
        .disabled
    ).toBe(true);
    await fireEvent.press(screen.getByText("Create Offer"));
    expect(screen.queryByPlaceholderText("Title")).toBeNull();
    await fireEvent.press(screen.getByText("Browse"));
    expect(screen.queryByText("No offers found")).toBeNull();
    await fireEvent.press(screen.getByText("My Offers"));
    await act(async () => resolveUploads({ data: [draft] }));
    expect(screen.getByText("Saved guide")).toBeTruthy();
    expect(screen.queryByText("Loading storefront offers...")).toBeNull();
  });

  it("keeps failed initial reads unavailable and retries into a truthful empty result", async () => {
    mockGetMyUploads.mockRejectedValueOnce(new Error("Connection failed"));
    const Screen = require("@/screens/commercial/ContentMarketplaceScreen").default;
    const screen = await render(<Screen initialTab="uploads" />);
    await waitFor(() =>
      expect(screen.getByText("Failed to load storefront offers")).toBeTruthy()
    );
    expect(screen.queryByText("No offers yet")).toBeNull();
    expect(
      screen.getByRole("button", { name: "Create Offer" }).props.accessibilityState
        .disabled
    ).toBe(true);
    let resolveUploads!: (value: any) => void;
    mockGetMyUploads.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveUploads = resolve;
      })
    );
    const retry = screen.getByRole("button", { name: "Try Again" });
    const { handler } = findEventHandler(retry, "press", { bubbles: true });
    if (!handler) throw new Error("Expected the mounted storefront retry handler.");
    const attempts: unknown[] = [];
    try {
      await act(() => {
        attempts.push(handler(), handler());
      });
      expect(mockGetMyUploads).toHaveBeenCalledTimes(2);
      expect(screen.queryByText("No offers yet")).toBeNull();
    } finally {
      await act(async () => {
        resolveUploads({ data: [] });
        await Promise.all(attempts);
      });
    }
    expect(screen.getByText("No offers yet")).toBeTruthy();
    expect(screen.getAllByText("Create Offer")).toHaveLength(2);
    expect(mockUploadContent).not.toHaveBeenCalled();
    expect(mockSetMarketplacePublication).not.toHaveBeenCalled();
  });

  it("retains and labels saved offers after a failed refresh", async () => {
    mockGetMyUploads.mockResolvedValueOnce({ data: [draft] });
    const screen = await renderLoadedUploads();
    mockGetMyUploads.mockRejectedValueOnce(new Error("Refresh failed"));
    await fireEvent.press(screen.getByText("Refresh offers"));
    await waitFor(() => expect(screen.getByText("Refresh failed")).toBeTruthy());
    expect(screen.getByText("Saved guide")).toBeTruthy();
    expect(
      screen.getByText("Showing the last successfully loaded offers and summaries.")
    ).toBeTruthy();
    expect(screen.queryByText("No offers yet")).toBeNull();
  });

  it("hides the empty-state Create action while a known-empty list refreshes", async () => {
    const screen = await renderLoadedUploads();
    let finishRefresh!: (value: { data: [] }) => void;
    mockGetMyUploads.mockReturnValueOnce(new Promise<{ data: [] }>((resolve) => {
      finishRefresh = resolve;
    }));
    const refreshing = fireEvent.press(screen.getByText("Refresh offers"));
    try {
      await screen.findByText("Refreshing offers...");
      expect(screen.getAllByText("Create Offer")).toHaveLength(1);
      expect(
        screen.getByRole("button", { name: "Create Offer" }).props.accessibilityState
          .disabled
      ).toBe(true);
    } finally {
      await screen.unmount();
      await act(async () => {
        finishRefresh({ data: [] });
        await refreshing;
      });
    }
  });

  it("keeps Sales and Analytics unknown until the initial offer requests finish", async () => {
    let resolveUploads!: (value: any) => void;
    mockGetMyUploads.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveUploads = resolve;
      })
    );
    const Screen = require("@/screens/commercial/ContentMarketplaceScreen").default;
    const screen = await render(<Screen initialTab="analytics" />);
    expect(screen.getByText("Loading storefront offers...")).toBeTruthy();
    expect(screen.queryByText("Content Performance")).toBeNull();
    expect(screen.queryByText("Create offers to build analytics.")).toBeNull();
    await fireEvent.press(screen.getByRole("tab", { name: "Sales" }));
    expect(screen.queryByText("Total Earnings")).toBeNull();
    expect(screen.queryByText("No sales yet")).toBeNull();
    await act(async () => resolveUploads({ data: [draft] }));
    expect(screen.getByText("Total Earnings")).toBeTruthy();
    await fireEvent.press(screen.getByRole("tab", { name: "Analytics" }));
    expect(screen.getByText("Content Performance")).toBeTruthy();
    expect(screen.getByText("Saved guide")).toBeTruthy();
    expect(screen.queryByText("Create offers to build analytics.")).toBeNull();
    expect(mockGetMyUploads).toHaveBeenCalledTimes(1);
  });

  it("keeps failed Analytics unavailable and shows an empty result only after retry succeeds", async () => {
    mockGetMyUploads.mockRejectedValueOnce(new Error("Analytics read failed"));
    const Screen = require("@/screens/commercial/ContentMarketplaceScreen").default;
    const screen = await render(<Screen initialTab="analytics" />);
    await screen.findByText("Analytics read failed");
    expect(screen.queryByText("Content Performance")).toBeNull();
    expect(screen.queryByText("Create offers to build analytics.")).toBeNull();
    await fireEvent.press(screen.getByRole("tab", { name: "Sales" }));
    expect(screen.queryByText("No sales yet")).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Try Again" }));
    await screen.findByText("No sales yet");
    await fireEvent.press(screen.getByRole("tab", { name: "Analytics" }));
    expect(screen.getByText("Create offers to build analytics.")).toBeTruthy();
    expect(mockGetMyUploads).toHaveBeenCalledTimes(2);
    expect(mockUploadContent).not.toHaveBeenCalled();
    expect(mockSetMarketplacePublication).not.toHaveBeenCalled();
  });

  it("retains the recorded Sales and Analytics summaries through a failed refresh", async () => {
    mockGetMyUploads.mockResolvedValueOnce({
      data: [{ ...draft, downloads: 3, revenue: 24 }]
    });
    mockGetSalesData.mockResolvedValueOnce({
      data: {
        summary: { totalEarnings: 24, totalDownloads: 3, averageRating: 4 },
        monthly: [{ month: "2026-09", earnings: 24 }],
        recentSales: [
          {
            id: "offer-1",
            title: "Saved guide",
            date: "2026-09-01T12:00:00Z",
            amount: 24
          }
        ]
      }
    });
    const screen = await renderLoadedUploads();
    await fireEvent.press(screen.getByRole("tab", { name: "Sales" }));
    expect(screen.getByText("Offer last updated 2026-09-01")).toBeTruthy();
    expect(
      screen.getByText(/not a payment-date ledger or payout statement/)
    ).toBeTruthy();
    mockGetSalesData.mockRejectedValueOnce(new Error("Summary refresh failed"));
    await fireEvent.press(screen.getByText("Refresh offers"));
    await screen.findByText("Summary refresh failed");
    expect(
      screen.getByText("Showing the last successfully loaded offers and summaries.")
    ).toBeTruthy();
    expect(screen.getByText("Offer last updated 2026-09-01")).toBeTruthy();
    expect(screen.getAllByText("$24.00")).toHaveLength(3);
    await fireEvent.press(screen.getByRole("tab", { name: "Analytics" }));
    expect(screen.getByText("Saved guide")).toBeTruthy();
    expect(screen.getByText("$10.00 - 3 downloads")).toBeTruthy();
    expect(screen.getByText("$24.00")).toBeTruthy();
    expect(mockUploadContent).not.toHaveBeenCalled();
    expect(mockSetMarketplacePublication).not.toHaveBeenCalled();
  });

  it("requires confirmation, publishes the exact saved offer once, and shows persisted visibility", async () => {
    mockGetMyUploads.mockResolvedValue({ data: [draft] });
    let resolveSave: (value: any) => void = () => {};
    mockSetMarketplacePublication.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveSave = resolve;
        })
    );
    const open = jest.fn();
    const Screen = require("@/screens/commercial/ContentMarketplaceScreen").default;
    const screen = await render(<Screen initialTab="uploads" onOpenOffer={open} />);
    await waitFor(() => expect(screen.getByText("Saved guide")).toBeTruthy());
    expect(screen.getByText("Draft")).toBeTruthy();
    expect(screen.queryByText("View public offer")).toBeNull();
    await fireEvent.press(screen.getByLabelText("Publish Saved guide"));
    expect(mockSetMarketplacePublication).not.toHaveBeenCalled();
    expect(screen.getByText(/Make this saved offer visible/)).toBeTruthy();
    const publishing = fireEvent.press(screen.getByText("Confirm publish"));
    try {
      await screen.findByText("Saving publication...");
      await fireEvent.press(screen.getByText("Saving publication..."));
      expect(mockSetMarketplacePublication).toHaveBeenCalledTimes(1);
      expect(mockSetMarketplacePublication).toHaveBeenCalledWith("offer-1", true);
      expect(screen.getByText("Draft")).toBeTruthy();
    } finally {
      await act(async () => {
        resolveSave({ ...draft, isPublished: true });
        await publishing;
      });
    }
    expect(screen.getByText("Published")).toBeTruthy();
    expect(screen.getByText(/is now published/)).toBeTruthy();
    await fireEvent.press(screen.getByText("View public offer"));
    expect(open).toHaveBeenCalledWith("offer-1");
    expect(mockUploadContent).not.toHaveBeenCalled();
  });

  it("retains publication state and review after an error, then permits explicit retry", async () => {
    mockGetMyUploads.mockResolvedValue({ data: [{ ...draft, isPublished: true }] });
    mockSetMarketplacePublication.mockRejectedValueOnce(
      new Error("Saved state unavailable")
    );
    const Screen = require("@/screens/commercial/ContentMarketplaceScreen").default;
    const screen = await render(<Screen initialTab="uploads" />);
    await waitFor(() => expect(screen.getByText("Published")).toBeTruthy());
    await fireEvent.press(screen.getByLabelText("Unpublish Saved guide"));
    expect(screen.getByText(/payment history are retained/)).toBeTruthy();
    await fireEvent.press(screen.getByText("Confirm unpublish"));
    await waitFor(() => expect(screen.getByText("Saved state unavailable")).toBeTruthy());
    expect(screen.getByText("Published")).toBeTruthy();
    expect(screen.getByText("Confirm unpublish")).toBeTruthy();
    mockSetMarketplacePublication.mockResolvedValue({ ...draft, isPublished: false });
    await fireEvent.press(screen.getByText("Confirm unpublish"));
    await waitFor(() => expect(screen.getByText("Draft")).toBeTruthy());
    expect(mockSetMarketplacePublication).toHaveBeenLastCalledWith("offer-1", false);
    expect(screen.getByText(/is now a draft/)).toBeTruthy();
  });

  it("does not claim success for a mismatched publication response", async () => {
    mockGetMyUploads.mockResolvedValue({ data: [draft] });
    mockSetMarketplacePublication.mockResolvedValue({
      ...draft,
      _id: "different",
      isPublished: true
    });
    const Screen = require("@/screens/commercial/ContentMarketplaceScreen").default;
    const screen = await render(<Screen initialTab="uploads" />);
    await waitFor(() => expect(screen.getByText("Draft")).toBeTruthy());
    await fireEvent.press(screen.getByLabelText("Publish Saved guide"));
    await fireEvent.press(screen.getByText("Confirm publish"));
    await waitFor(() =>
      expect(screen.getByText(/publication state could not be verified/)).toBeTruthy()
    );
    expect(screen.getByText("Draft")).toBeTruthy();
    expect(screen.queryByText(/is now published/)).toBeNull();
  });

  it("does not publish after keeping current visibility or for incomplete saved drafts", async () => {
    mockGetMyUploads.mockResolvedValue({
      data: [draft, { ...draft, _id: "missing", title: "Incomplete", fileAssetId: "" }]
    });
    const Screen = require("@/screens/commercial/ContentMarketplaceScreen").default;
    const screen = await render(<Screen initialTab="uploads" />);
    await waitFor(() => expect(screen.getByText("Saved guide")).toBeTruthy());
    await fireEvent.press(screen.getByLabelText("Publish Saved guide"));
    await fireEvent.press(screen.getByText("Keep current visibility"));
    expect(screen.queryByText("Confirm publish")).toBeNull();
    await fireEvent.press(screen.getByLabelText("Publish Incomplete"));
    expect(screen.getByText(/needs a title, description, delivery file/)).toBeTruthy();
    expect(mockSetMarketplacePublication).not.toHaveBeenCalled();
  });

  it("locks a single draft write and retains inputs after failure", async () => {
    let rejectSave: (error: Error) => void = () => {};
    mockUploadContent.mockImplementation(
      () =>
        new Promise((_resolve, reject) => {
          rejectSave = reject;
        })
    );
    const screen = await renderLoadedUploads();
    await fireEvent.press(screen.getAllByText("Create Offer")[0]);
    await fireEvent.changeText(screen.getByPlaceholderText("Title"), "Retained guide");
    await fireEvent.changeText(screen.getByPlaceholderText("Description"), "Retained draft");
    await fireEvent.changeText(screen.getByPlaceholderText("Price"), "10");
    await fireEvent.press(screen.getByText("Select Offer File"));
    await screen.findByText("guide.pdf");
    const saving = fireEvent.press(screen.getByText("Save Draft"));
    try {
      await screen.findByText("Saving...");
      await waitFor(() => expect(mockUploadContent).toHaveBeenCalledTimes(1));
      await fireEvent.press(screen.getByText("Saving..."));
      expect(screen.getByPlaceholderText("Title").props.editable).toBe(false);
      await fireEvent.press(screen.getByLabelText("Close offer draft"));
      expect(screen.getByText("Saving...")).toBeTruthy();
    } finally {
      await act(async () => {
        rejectSave(new Error("Save failed"));
        await saving;
      });
    }
    expect(screen.getByText("Save failed")).toBeTruthy();
    expect(screen.getByPlaceholderText("Title").props.value).toBe("Retained guide");
    expect(mockUploadContent).toHaveBeenCalledTimes(1);
    expect(mockSetMarketplacePublication).not.toHaveBeenCalled();
    mockUploadContent.mockResolvedValueOnce({ ...draft, title: "Retained guide" });
    await fireEvent.press(screen.getByText("Save Draft"));
    await screen.findByText(/saved as a draft/);
    expect(mockUploadCourseMedia).toHaveBeenCalledTimes(1);
    expect(mockUploadContent).toHaveBeenCalledTimes(2);
  });

  it("retains saved offers when refresh fails", async () => {
    mockGetMyUploads.mockResolvedValueOnce({ data: [draft] });
    const Screen = require("@/screens/commercial/ContentMarketplaceScreen").default;
    const screen = await render(<Screen initialTab="uploads" />);
    await waitFor(() => expect(screen.getByText("Saved guide")).toBeTruthy());
    mockGetMyUploads.mockRejectedValueOnce(new Error("Refresh unavailable"));
    await fireEvent.press(screen.getByText("Refresh offers"));
    await waitFor(() => expect(screen.getByText("Refresh unavailable")).toBeTruthy());
    expect(screen.getByText("Saved guide")).toBeTruthy();
  });

  it("does not cache an old file after a sibling failure and a new file choice", async () => {
    let resolveOldFile: (value: any) => void = () => {};
    mockUploadCourseMedia.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveOldFile = resolve;
        })
    );
    mockUploadImage.mockRejectedValueOnce(new Error("Thumbnail failed"));
    const screen = await renderLoadedUploads();
    await fireEvent.press(screen.getAllByText("Create Offer")[0]);
    await fireEvent.changeText(screen.getByPlaceholderText("Title"), "Correct file guide");
    await fireEvent.changeText(
      screen.getByPlaceholderText("Description"),
      "Correct file draft"
    );
    await fireEvent.changeText(screen.getByPlaceholderText("Price"), "10");
    await fireEvent.press(screen.getByText("Select Offer File"));
    await screen.findByText("guide.pdf");
    await fireEvent.press(screen.getByText("Select Thumbnail Image"));
    await screen.findByText("Thumbnail Selected");
    await fireEvent.press(screen.getByText("Save Draft"));
    await screen.findByText("Thumbnail failed");
    expect(mockUploadCourseMedia.mock.calls[0][1].signal.aborted).toBe(true);
    mockGetDocumentAsync.mockResolvedValueOnce({
      canceled: false,
      assets: [{ uri: "file:///new.pdf", name: "new.pdf" }]
    });
    await fireEvent.press(screen.getByText("guide.pdf"));
    await screen.findByText("new.pdf");
    await act(async () => {
      resolveOldFile({
        assetId: "507f191e810c19729de86002",
        deliveryType: "protected_asset"
      });
    });
    await fireEvent.press(screen.getByText("Save Draft"));
    await screen.findByText(/saved as a draft/);
    expect(mockUploadCourseMedia).toHaveBeenCalledTimes(2);
    expect(mockUploadContent).toHaveBeenCalledWith(
      expect.objectContaining({ fileAssetId: "507f191e810c19729de86001" })
    );
    expect(mockUploadContent).not.toHaveBeenCalledWith(
      expect.objectContaining({ fileAssetId: "507f191e810c19729de86002" })
    );
  });

  it("dismisses a stale publication review before refreshing saved title and price", async () => {
    mockGetMyUploads.mockResolvedValueOnce({ data: [draft] });
    const Screen = require("@/screens/commercial/ContentMarketplaceScreen").default;
    const screen = await render(<Screen initialTab="uploads" />);
    await waitFor(() => expect(screen.getByText("Saved guide")).toBeTruthy());
    await fireEvent.press(screen.getByLabelText("Publish Saved guide"));
    mockGetMyUploads.mockResolvedValueOnce({
      data: [{ ...draft, title: "Updated guide", price: 20 }]
    });
    await fireEvent.press(screen.getByText("Refresh offers"));
    await waitFor(() => expect(screen.getByText("Updated guide")).toBeTruthy());
    expect(screen.queryByText("Confirm publish")).toBeNull();
    expect(mockSetMarketplacePublication).not.toHaveBeenCalled();
  });

  it("does not create an offer after the author route unmounts during file upload", async () => {
    let resolveMedia: (value: any) => void = () => {};
    mockUploadCourseMedia.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveMedia = resolve;
        })
    );
    const screen = await renderLoadedUploads();
    await fireEvent.press(screen.getAllByText("Create Offer")[0]);
    await fireEvent.changeText(screen.getByPlaceholderText("Title"), "Original owner's guide");
    await fireEvent.changeText(screen.getByPlaceholderText("Description"), "Original draft");
    await fireEvent.press(screen.getByText("Select Offer File"));
    await waitFor(() => expect(screen.getByText("guide.pdf")).toBeTruthy());
    const saving = fireEvent.press(screen.getByText("Save Draft"));
    try {
      await waitFor(() => expect(mockUploadCourseMedia).toHaveBeenCalledTimes(1));
    } finally {
      await screen.unmount();
      await act(async () => {
        resolveMedia({ url: "/uploads/guide.pdf" });
        await saving;
      });
    }
    expect(mockUploadContent).not.toHaveBeenCalled();
  });

  it.each(["day", "night"] as const)(
    "uses the active %s palette without a white header override",
    (mode) => {
      const {
        createMarketplaceOwnerStyles
      } = require("@/screens/commercial/ContentMarketplaceScreen");
      const palette = getThemePalette(mode, mode === "night" ? "dark" : "light");
      const styles = createMarketplaceOwnerStyles(palette);
      expect(styles.container.backgroundColor).toBe(palette.page);
      expect(styles.tabBar.backgroundColor).toBe(palette.surface);
      expect(styles.input.backgroundColor).toBe(palette.surface);
      expect(styles.input.color).toBe(palette.text);
      expect(styles.primaryBtnText.color).toBe(palette.accentText);
      expect(styles.errorText.color).toBe(palette.danger);
    }
  );
});
