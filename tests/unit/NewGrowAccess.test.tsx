import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { Platform } from "react-native";

import NewGrowScreen from "@/app/home/personal/(tabs)/grows/new";

const mockReplace = jest.fn();
const mockPush = jest.fn();
const mockApiRequest = jest.fn();
const mockAppendGrowPhotos = jest.fn();
const mockListCropProfiles = jest.fn();
const mockListPersonalGrows = jest.fn();
const mockPersistImageUris = jest.fn();
const mockEntitlementsCan = jest.fn();
let mockLimits: Record<string, number> = {};
let mockPlan = "pro";
let mockSearchParams: Record<string, string> = {};
let mockGrowInterests: Record<string, string[]> = {};

async function chooseDate(
  screen: Awaited<ReturnType<typeof render>>,
  accessibilityLabel: string,
  value: string
) {
  const [year, month] = value.split("-").map(Number);
  await fireEvent.press(screen.getByLabelText(accessibilityLabel));
  await fireEvent(screen.getByLabelText(`${accessibilityLabel} year`), "valueChange", year);
  await fireEvent(screen.getByLabelText(`${accessibilityLabel} month`), "valueChange", month);
  await fireEvent.press(screen.getByLabelText(`${accessibilityLabel} day ${value}`));
  await fireEvent.press(screen.getByLabelText(`${accessibilityLabel} use selected date`));
}

jest.mock("expo-router", () => ({
  useRouter: () => ({
    replace: mockReplace,
    push: mockPush
  }),
  useLocalSearchParams: () => mockSearchParams,
  usePathname: () => "/home/personal/grows/new",
  Link: ({ children }: any) => children
}));

jest.mock("@/auth/AuthContext", () => ({
  useAuth: () => ({
    user: {
      id: "personal-pro-user",
      growInterests: mockGrowInterests
    }
  })
}));

jest.mock("expo-image-picker", () => ({
  MediaTypeOptions: { Images: "Images" },
  requestMediaLibraryPermissionsAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn()
}));

jest.mock("@/api/apiRequest", () => ({
  apiRequest: (...args: any[]) => mockApiRequest(...args)
}));

jest.mock("@/api/grows", () => ({
  appendGrowPhotos: (...args: any[]) => mockAppendGrowPhotos(...args),
  listPersonalGrows: (...args: any[]) => mockListPersonalGrows(...args)
}));

jest.mock("@/api/cropKnowledge", () => ({
  listCropProfiles: (...args: any[]) => mockListCropProfiles(...args)
}));

jest.mock("@/utils/photoUploads", () => ({
  isPersistedImageUri: (uri: string) => /^https?:\/\//.test(uri) || uri.startsWith("/"),
  persistImageUris: (...args: any[]) => mockPersistImageUris(...args),
  resolveImageUri: (uri: string) => uri
}));

jest.mock("@/entitlements", () => ({
  CAPABILITY_KEYS: {
    GROWS_PERSONAL_WRITE: "GROWS_PERSONAL_WRITE"
  },
  useEntitlements: () => ({
    can: mockEntitlementsCan,
    limits: mockLimits,
    plan: mockPlan,
    ready: true,
    bootstrapError: null
  })
}));

jest.mock("@/components/ScreenBoundary", () => {
  const React = require("react");
  const { Text, View } = require("react-native");
  return {
    ScreenBoundary: ({ children, showBack, backFallbackHref, preferBackFallback }: any) =>
      React.createElement(
        View,
        null,
        showBack
          ? React.createElement(
              Text,
              null,
              `Shared Back ${backFallbackHref} ${preferBackFallback ? "preferred" : "history"}`
            )
          : null,
        children
      )
  };
});

describe("NewGrowScreen access", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockEntitlementsCan.mockReturnValue(true);
    mockSearchParams = {};
    mockGrowInterests = {
      crops: ["Fruit Trees & Bushes"],
      environment: ["Outdoor"],
      methods: ["Organic (Amended Soil)"],
      experience: ["Intermediate"]
    };
    mockLimits = {};
    mockPlan = "pro";
    mockListPersonalGrows.mockResolvedValue([]);
    mockPersistImageUris.mockResolvedValue([]);
    mockApiRequest.mockResolvedValue({ grow: { id: "grow-bruce-banner" } });
    mockListCropProfiles.mockResolvedValue([]);
  });

  it("locks grow creation after the free one-grow limit is used", async () => {
    mockEntitlementsCan.mockReturnValue(true);
    mockLimits = { maxGrows: 1 };
    mockListPersonalGrows.mockResolvedValue([{ id: "grow-1" }]);

    await render(<NewGrowScreen />);

    await waitFor(() => expect(screen.getByText("Free grow limit reached")).toBeTruthy());
    expect(screen.getByText("Shared Back /home/personal/grows history")).toBeTruthy();
    expect(
      screen.getByText(
        "Free includes one active grow. Upgrade to Pro to create up to 10 active grows."
      )
    ).toBeTruthy();
    expect(mockListPersonalGrows).toHaveBeenCalled();
    expect(screen.queryByText("Back to grows")).toBeNull();
    expect(screen.getAllByText("Shared Back /home/personal/grows history")).toHaveLength(
      1
    );
    expect(mockReplace).not.toHaveBeenCalled();
    expect(mockApiRequest).not.toHaveBeenCalled();
  });

  it.each([1, 0])(
    "shows a retryable loading error, not a full limit (%s), and recovers",
    async (maxGrows) => {
      mockLimits = { maxGrows };
      mockPlan = "free";
      mockListPersonalGrows.mockRejectedValueOnce(new Error("Network unavailable"));
      await render(<NewGrowScreen />);

      await waitFor(() =>
        expect(screen.getByRole("alert")).toHaveTextContent(
          "Could not check your grows. Your grow limit has not been confirmed."
        )
      );
      expect(screen.queryByText("Free grow limit reached")).toBeNull();
      expect(screen.queryByText("Grow limit reached")).toBeNull();
      expect(screen.queryByRole("button", { name: "Compare plans" })).toBeNull();
      expect(screen.queryByLabelText("Create grow")).toBeNull();
      expect(mockApiRequest).not.toHaveBeenCalled();

      await fireEvent.press(screen.getByLabelText("Try checking grow limit again"));
      await waitFor(() => expect(screen.getByLabelText("Grow name")).toBeTruthy());
      expect(mockListPersonalGrows).toHaveBeenCalledTimes(2);
      expect(mockListPersonalGrows).toHaveBeenCalledWith({ throwOnError: true });
      expect(screen.queryByRole("alert")).toBeNull();
    }
  );

  it.each([true, false])(
    "offers plan comparison from a full Free account with create permission=%s",
    async (canCreate) => {
      const os = jest.replaceProperty(Platform, "OS", "web");
      try {
        mockPlan = "free";
        mockLimits = { maxGrows: 1 };
        mockEntitlementsCan.mockReturnValue(canCreate);
        mockListPersonalGrows.mockResolvedValue([{ id: "grow-1" }]);
        await render(<NewGrowScreen />);
        await screen.findByText("Free grow limit reached");

        if (canCreate) {
          await fireEvent.press(screen.getByRole("button", { name: "Compare plans" }));
          expect(mockPush).toHaveBeenCalledWith("/offers");
        } else {
          expect(screen.queryByRole("button", { name: "Compare plans" })).toBeNull();
          expect(mockPush).not.toHaveBeenCalled();
        }
        expect(mockApiRequest).not.toHaveBeenCalled();
      } finally {
        os.restore();
      }
    }
  );

  it("still enforces a confirmed full grow limit after retry", async () => {
    mockLimits = { maxGrows: 1 };
    mockListPersonalGrows
      .mockRejectedValueOnce(new Error("Network unavailable"))
      .mockResolvedValueOnce([{ id: "existing-grow" }]);
    await render(<NewGrowScreen />);

    await waitFor(() => expect(screen.getByRole("alert")).toBeTruthy());
    await fireEvent.press(screen.getByLabelText("Try checking grow limit again"));
    await waitFor(() => expect(screen.getByText("Free grow limit reached")).toBeTruthy());
    expect(screen.queryByLabelText("Create grow")).toBeNull();
    expect(mockApiRequest).not.toHaveBeenCalled();
  });

  it("lets free personal users create their first grow within the limit", async () => {
    mockEntitlementsCan.mockReturnValue(true);
    mockLimits = { maxGrows: 1 };
    mockListPersonalGrows.mockResolvedValue([]);

    await render(<NewGrowScreen />);

    await waitFor(() => expect(screen.getByLabelText("Grow name")).toBeTruthy());
    expect(screen.getByRole("header", { name: "New Grow" })).toHaveProp("aria-level", 1);
    expect(screen.getByText("Shared Back /home/personal/grows history")).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText("Grow name"), "First Free Grow");
    await chooseDate(screen, "Anchor date", "2026-01-01");
    await fireEvent.press(screen.getByLabelText("Create grow"));

    await waitFor(() => expect(mockApiRequest).toHaveBeenCalled());
    expect(mockApiRequest).toHaveBeenCalledWith(
      "/api/personal/grows",
      expect.objectContaining({
        method: "POST",
        body: expect.objectContaining({
          name: "First Free Grow",
          anchorDate: "2026-01-01"
        })
      })
    );
  });

  it("lets pro personal users create a grow record", async () => {
    mockGrowInterests = {
      crops: ["Cannabis / Hemp"],
      environment: ["Indoor"],
      methods: ["Living Soil / No-Till"]
    };
    await render(<NewGrowScreen />);

    expect(screen.getByText("Shared Back /home/personal/grows history")).toBeTruthy();
    await waitFor(() =>
      expect(screen.getByText("Grow Planner / Auto Calendar")).toBeTruthy()
    );
    expect(screen.getByLabelText("Plant count")).toBeTruthy();
    expect(screen.getByLabelText("Veg length (weeks)")).toBeTruthy();
    expect(screen.getByLabelText("Expected flower days")).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText("Grow name"), "Bruce Banner Auto");
    await chooseDate(screen, "Anchor date", "2026-01-01");
    await fireEvent.press(screen.getByLabelText("Show advanced fields"));
    await chooseDate(screen, "Start date", "2026-01-01");
    await chooseDate(screen, "Germination date", "2026-01-03");
    await chooseDate(screen, "Clone cut date", "2026-01-04");
    await chooseDate(screen, "Transplant date", "2026-01-15");
    await chooseDate(screen, "Flip date", "2026-02-14");
    await chooseDate(screen, "Flower day 1", "2026-02-15");
    await chooseDate(screen, "Expected harvest date", "2026-04-15");
    await chooseDate(screen, "Actual harvest date", "2026-04-20");
    await chooseDate(screen, "Dry start date", "2026-04-20");
    await chooseDate(screen, "Cure start date", "2026-04-30");
    await fireEvent.press(screen.getByLabelText("Create grow"));

    await waitFor(() => expect(mockApiRequest).toHaveBeenCalled());
    expect(mockApiRequest).toHaveBeenCalledWith(
      "/api/personal/grows",
      expect.objectContaining({
        method: "POST",
        body: expect.objectContaining({
          name: "Bruce Banner Auto",
          anchorDate: "2026-01-01",
          startDate: "2026-01-01",
          germinationDate: "2026-01-03",
          cloneCutDate: "2026-01-04",
          transplantDate: "2026-01-15",
          flipDate: "2026-02-14",
          flowerDay1Date: "2026-02-15",
          expectedHarvestDate: "2026-04-15",
          actualHarvestDate: "2026-04-20",
          dryStartDate: "2026-04-20",
          cureStartDate: "2026-04-30"
        })
      })
    );
    await waitFor(() =>
      expect(screen.getByText("Grow created: Bruce Banner Auto")).toBeTruthy()
    );
    await fireEvent.press(screen.getByText("Open Grow Dashboard"));
    expect(mockReplace).toHaveBeenCalledWith("/home/personal/grows/grow-bruce-banner");
    expect(screen.queryByText("Grow created: Bruce Banner Auto")).toBeNull();
  });

  it.each(
    (["personal", "commercial"] as const).flatMap((workspace) =>
      [
        ["Add Plants", `/home/${workspace}/grows/grow-bruce-banner/plants`],
        [
          "Create First Journal Entry",
          `/home/${workspace}/logs/new?growId=grow-bruce-banner`
        ],
        ["Create Grow Calendar", `/home/${workspace}/tools/auto-grow-calendar`],
        [
          "Run Diagnosis / Ask AI",
          `/home/${workspace}/${workspace === "commercial" ? "tools/diagnose" : "diagnose"}?growId=grow-bruce-banner`
        ],
        ["Open Grow Dashboard", `/home/${workspace}/grows/grow-bruce-banner`]
      ].map(([action, destination]) => ({ workspace, action, destination }))
    )
  )(
    "dismisses the retained $workspace success popup when choosing $action",
    async ({ workspace, action, destination }) => {
      await render(<NewGrowScreen workspace={workspace} />);

      await waitFor(() => expect(screen.getByLabelText("Grow name")).toBeTruthy());
      await fireEvent.changeText(screen.getByLabelText("Grow name"), "Journal handoff grow");
      await chooseDate(screen, "Anchor date", "2026-01-01");
      await fireEvent.press(screen.getByLabelText("Create grow"));

      await waitFor(() =>
        expect(screen.getByText("Grow created: Journal handoff grow")).toBeTruthy()
      );
      await fireEvent.press(screen.getByRole("button", { name: action }));

      if (action === "Create Grow Calendar") {
        const target = new URL(mockReplace.mock.calls[0][0], "https://growpathai.com");
        expect(target.pathname).toBe(destination);
        expect(target.searchParams.get("growId")).toBe("grow-bruce-banner");
        expect(target.searchParams.get("source")).toBe("start_grow");
        expect(target.searchParams.get("startDate")).toBe("2026-01-01");
      } else {
        expect(mockReplace).toHaveBeenCalledWith(destination);
      }
      expect(mockReplace).toHaveBeenCalledTimes(1);
      // The mocked router deliberately leaves the old screen mounted.
      expect(screen.queryByText("Grow created: Journal handoff grow")).toBeNull();
      expect(screen.queryByRole("button", { name: "Add Plants" })).toBeNull();
      expect(
        mockApiRequest.mock.calls.filter(
          ([path, options]) =>
            path === `/api/${workspace}/grows` && options?.method === "POST"
        )
      ).toHaveLength(1);
    }
  );

  it("keeps the saved grow available when its photo update fails", async () => {
    const photo = "/uploads/synthetic-grow-setup.jpg";
    mockPersistImageUris.mockResolvedValueOnce([photo]);
    mockAppendGrowPhotos.mockRejectedValueOnce(new Error("Photo update unavailable"));

    await render(<NewGrowScreen />);
    await waitFor(() => expect(screen.getByLabelText("Grow name")).toBeTruthy());
    await fireEvent.changeText(screen.getByLabelText("Grow name"), "Patio seedlings");
    await chooseDate(screen, "Anchor date", "2026-01-01");
    await fireEvent.changeText(screen.getByLabelText("Grow photo URL"), photo);
    await fireEvent.press(screen.getByLabelText("Add grow photo URL"));
    await fireEvent.press(screen.getByLabelText("Create grow"));

    await waitFor(() =>
      expect(screen.getByText("Grow created: Patio seedlings")).toBeTruthy()
    );
    expect(mockAppendGrowPhotos).toHaveBeenCalledWith("grow-bruce-banner", [photo]);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "We couldn’t confirm the photo update. Open the Grow Dashboard to check your photos."
    );
    expect(screen.queryByText("Photo update unavailable")).toBeNull();

    await fireEvent.press(screen.getByRole("button", { name: "Open Grow Dashboard" }));
    expect(mockReplace).toHaveBeenCalledWith("/home/personal/grows/grow-bruce-banner");
    expect(screen.getByLabelText("Create grow")).toBeDisabled();
    await fireEvent.press(screen.getByLabelText("Create grow"));
    expect(
      mockApiRequest.mock.calls.filter(
        ([path, options]) => path === "/api/personal/grows" && options?.method === "POST"
      )
    ).toHaveLength(1);
  });

  it("keeps the created-grow popup available when navigation fails immediately", async () => {
    await render(<NewGrowScreen />);
    await waitFor(() => expect(screen.getByLabelText("Grow name")).toBeTruthy());
    await fireEvent.changeText(screen.getByLabelText("Grow name"), "Retry navigation grow");
    await chooseDate(screen, "Anchor date", "2026-01-01");
    await fireEvent.press(screen.getByLabelText("Create grow"));
    await waitFor(() =>
      expect(screen.getByText("Grow created: Retry navigation grow")).toBeTruthy()
    );
    mockReplace.mockImplementationOnce(() => {
      throw new Error("Navigation unavailable");
    });

    await expect(
      fireEvent.press(screen.getByText("Create First Journal Entry"))
    ).rejects.toThrow("Navigation unavailable");
    expect(screen.getByText("Grow created: Retry navigation grow")).toBeTruthy();
    await fireEvent.press(screen.getByText("Create First Journal Entry"));
    expect(mockReplace).toHaveBeenLastCalledWith(
      "/home/personal/logs/new?growId=grow-bruce-banner"
    );
    expect(screen.queryByText("Grow created: Retry navigation grow")).toBeNull();
    expect(
      mockApiRequest.mock.calls.filter(
        ([path, options]) => path === "/api/personal/grows" && options?.method === "POST"
      )
    ).toHaveLength(1);
  });

  it("keeps an ordinary crop grow neutral until reviewed crop guidance is chosen", async () => {
    await render(<NewGrowScreen />);

    await waitFor(() => expect(screen.getByLabelText("Grow name")).toBeTruthy());
    expect(screen.getByLabelText("Establishment weeks").props.value).toBe("");
    expect(screen.getByLabelText("Expected days to first harvest").props.value).toBe("");
    expect(screen.getByLabelText("Anchor type Grow / establishment start")).toBeTruthy();
    expect(
      screen.getByLabelText("Anchor type First flowering / fruiting stage")
    ).toBeTruthy();
    expect(screen.queryByLabelText("Veg length (weeks)")).toBeNull();
    expect(screen.queryByLabelText("Expected flower days")).toBeNull();
    expect(screen.queryByText("Feminization")).toBeNull();
    expect(screen.queryByText("Terpene Optimization")).toBeNull();
    expect(
      screen.getByLabelText("Grow start type culture / spawn / inoculated block")
    ).toBeTruthy();

    await fireEvent.press(screen.getByLabelText("Show advanced fields"));
    expect(screen.queryByLabelText("Flip date")).toBeNull();
    expect(screen.queryByLabelText("Flower day 1")).toBeNull();
    expect(screen.queryByLabelText("Cure start date")).toBeNull();
    expect(screen.getByLabelText("Expected harvest date")).toBeTruthy();
  });

  it("preserves a confirmed Plant ID when it creates the grow", async () => {
    mockSearchParams = {
      source: "ai",
      name: "Tomato grow",
      cropCommonName: "Tomato",
      scientificName: "Solanum lycopersicum",
      commonNames: "tomato,garden tomato",
      cultivar: "Brandywine",
      cropProfileId: "crop-profile-tomato",
      sourceToolRunId: "plant-id-run-1"
    };

    await render(<NewGrowScreen />);

    await waitFor(() => expect(screen.getByDisplayValue("Tomato grow")).toBeTruthy());
    expect(
      screen.getByText(
        "Shared Back /home/personal/tools/saved-runs?toolRunId=plant-id-run-1 preferred"
      )
    ).toBeTruthy();
    expect(screen.getByDisplayValue("Tomato")).toBeTruthy();
    expect(screen.getByDisplayValue("Solanum lycopersicum")).toBeTruthy();
    expect(screen.getByLabelText("Establishment weeks")).toBeTruthy();
    expect(screen.getByLabelText("Expected days to first harvest")).toBeTruthy();
    await chooseDate(screen, "Anchor date", "2026-08-14");
    await fireEvent.press(screen.getByLabelText("Create grow"));

    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenCalledWith(
        "/api/personal/grows",
        expect.objectContaining({
          method: "POST",
          body: expect.objectContaining({
            cropCommonName: "Tomato",
            scientificName: "Solanum lycopersicum",
            commonNames: ["tomato", "garden tomato"],
            cultivar: "Brandywine",
            cropProfileId: "crop-profile-tomato",
            cropIdentity: expect.objectContaining({
              commonName: "Tomato",
              scientificName: "Solanum lycopersicum",
              sourceToolRunId: "plant-id-run-1",
              userConfirmed: true
            })
          })
        })
      )
    );
  });
});
