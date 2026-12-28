import React from "react";
import { act, fireEvent, render } from "@testing-library/react-native";

import GrowPlantsScreen from "@/app/home/personal/(tabs)/grows/[growId]/plants";

const mockListWorkspacePlants = jest.fn();
const mockCreateWorkspacePlant = jest.fn();
let mockFocused = true;
let mockAccount = "account-1";

jest.mock("@/auth/AuthContext", () => ({
  ...jest.requireActual("@/auth/AuthContext"),
  useAuth: () => ({ user: { id: mockAccount } })
}));

jest.mock("@/entitlements", () => ({
  CAPABILITY_KEYS: { PLANTS_PERSONAL_WRITE: "PLANTS_PERSONAL_WRITE" },
  useEntitlements: () => ({
    can: () => false,
    limits: { maxPlants: 1 }
  })
}));

jest.mock("@/features/grows/workspaceData", () => ({
  listWorkspacePlants: (...args: unknown[]) => mockListWorkspacePlants(...args),
  createWorkspacePlant: (...args: unknown[]) => mockCreateWorkspacePlant(...args),
  growWorkspaceBasePath: (workspace: string) => `/home/${workspace}`
}));

jest.mock("expo-router", () => ({
  useLocalSearchParams: () => ({ growId: "grow-1" }),
  useRouter: () => ({ back: jest.fn(), canGoBack: () => false, replace: jest.fn() }),
  Link: ({ children }: { children: React.ReactNode }) => children
}));

jest.mock("@react-navigation/native", () => {
  const React = require("react");
  return {
    useFocusEffect: (callback: () => (() => void) | undefined) => {
      const focused = mockFocused;
      React.useEffect(() => (focused ? callback() : undefined), [callback, focused]);
    }
  };
});

jest.mock("@/components/feed/PersonalFeedPlacement", () => () => null);
jest.mock("@/components/personal/GrowWorkspaceNav", () => () => null);

const savedPlant = { id: "plant-1", name: "Saved blueberry", stage: "vegetative" };

function pendingPlants() {
  let finish!: (rows: unknown[]) => void;
  const request = new Promise<unknown[]>((resolve) => { finish = resolve; });
  return {
    request,
    resolve: (rows: unknown[]) => act(async () => { finish(rows); await request; })
  };
}

describe("Grow Plants read recovery", () => {
  beforeEach(() => {
    jest.resetAllMocks();
    mockFocused = true;
    mockAccount = "account-1";
  });

  it("offers lifecycle actions only to a verified plant in the current Personal grow", async () => {
    const personalLoad = pendingPlants();
    const commercialLoad = pendingPlants();
    mockListWorkspacePlants.mockReturnValueOnce(personalLoad.request).mockReturnValueOnce(commercialLoad.request);
    const records = [
      { ...savedPlant, growId: "grow-1", lifecycleStatus: "active", isActive: true },
      { id: "other-plant", name: "Other grow", growId: "grow-2", lifecycleStatus: "active", isActive: true }
    ];
    const personal = await render(<GrowPlantsScreen />);
    await personalLoad.resolve(records);
    const manage = await personal.findByRole("button", { name: "Manage lifecycle for Saved blueberry" });
    expect(personal.queryByRole("button", { name: "Manage lifecycle for Other grow" })).toBeNull();
    expect(mockListWorkspacePlants).toHaveBeenCalledWith("personal", "grow-1", { verifyRecords: true });
    await fireEvent.press(manage);
    expect(personal.getByRole("button", { name: "Manicure / partial harvest" })).toBeTruthy();
    expect(personal.getByRole("button", { name: "Whole-plant harvest" })).toBeTruthy();
    expect(personal.getByRole("button", { name: "Plant destruction" })).toBeTruthy();
    await personal.unmount();
    const commercial = await render(<GrowPlantsScreen workspace="commercial" />);
    await commercialLoad.resolve(records);
    await commercial.findByText("Saved blueberry");
    expect(commercial.queryByRole("button", { name: "Manage lifecycle for Saved blueberry" })).toBeNull();
  });

  it("drops an earlier account's late plant list before offering lifecycle actions", async () => {
    let finish!: (value: unknown[]) => void;
    const pending = new Promise<unknown[]>((resolve) => { finish = resolve; });
    const active = { ...savedPlant, growId: "grow-1", lifecycleStatus: "active", isActive: true };
    const accountLoad = pendingPlants();
    mockListWorkspacePlants.mockReturnValueOnce(pending).mockReturnValueOnce(accountLoad.request);
    const view = await render(<GrowPlantsScreen />);
    expect(mockListWorkspacePlants).toHaveBeenCalledTimes(1);
    mockAccount = "account-2";
    await view.rerender(<GrowPlantsScreen />);
    await accountLoad.resolve([{ ...active, name: "New account plant", id: "plant-2" }]);
    await view.findByRole("button", { name: "Manage lifecycle for New account plant" });
    await act(async () => { finish([active]); await pending; });
    expect(view.queryByText("Saved blueberry")).toBeNull();
    expect(view.getByRole("button", { name: "Manage lifecycle for New account plant" })).toBeTruthy();
    expect(mockListWorkspacePlants).toHaveBeenCalledTimes(2);
    expect(mockCreateWorkspacePlant).not.toHaveBeenCalled();
  });
});
