import React from "react";
import { Text } from "react-native";
import { act, cleanup, fireEvent, render, waitFor } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import PickFacilityScreen from "@/app/onboarding/pick-facility";
import CreateFacilityScreen from "@/app/onboarding/create-facility";
import { resetFacilityStore, useFacility } from "@/state/useFacility";

const mockRequest = jest.fn();
const mockReplace = jest.fn();
const mockLogout = jest.fn();
const mockRouter = { replace: mockReplace };
let mockAuth: {
  isHydrating: boolean;
  token: string | null;
  user: { id: string } | null;
  logout: typeof mockLogout;
};

jest.mock("expo-router", () => ({
  Redirect: () => null,
  useRouter: () => mockRouter
}));
jest.mock("@/auth/AuthContext", () => ({ useAuth: () => mockAuth }));
jest.mock("@/auth/tokenStore", () => ({ getToken: async () => mockAuth.token }));
jest.mock("@/entitlements", () => ({
  useEntitlements: () => ({ ready: true, facilityId: null })
}));
jest.mock("@/facility/FacilityProvider", () => jest.requireActual("@/state/useFacility"));
jest.mock("@/api/apiRequest", () => ({
  API_URL: "https://synthetic.invalid",
  apiRequest: (...args: any[]) => mockRequest(...args)
}));
jest.mock("@/components/layout/AppPage", () => {
  const ReactModule = require("react");
  const { View } = require("react-native");
  return ({ header, children }: any) => ReactModule.createElement(View, null, header, children);
});
jest.mock("@/components/layout/AppCard", () => {
  const ReactModule = require("react");
  const { View } = require("react-native");
  return ({ children }: any) => ReactModule.createElement(View, null, children);
});

const first = { id: "a".repeat(24), name: "First greenhouse", licenseNumber: "FIRST-ONLY" };
const next = { id: "b".repeat(24), name: "Second greenhouse", licenseNumber: "SECOND-ONLY" };
const wait = { timeout: 15000 };
let client: QueryClient;

function changeSession(id: string | null, token: string | null, isHydrating = false) {
  mockAuth = { user: id ? { id } : null, token, isHydrating, logout: mockLogout };
}

function deferred() {
  let resolve!: (value: unknown) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<unknown>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}

function Selection() {
  const { selectedId, facilities } = useFacility();
  return (
    <Text testID="selection">
      {JSON.stringify({ selectedId, ids: facilities.map((row) => row.id) })}
    </Text>
  );
}

function view(route: "pick" | "create" | "away") {
  return (
    <QueryClientProvider client={client}>
      <Selection />
      {route === "pick" ? <PickFacilityScreen /> : null}
      {route === "create" ? <CreateFacilityScreen /> : null}
    </QueryClientProvider>
  );
}

function selection(screen: ReturnType<typeof render>) {
  return JSON.parse(screen.getByTestId("selection").props.children);
}

function expectNoBearerInKeys() {
  const keys = client.getQueryCache().getAll().map((query) => query.queryKey);
  expect(JSON.stringify(keys)).not.toContain("synthetic-session-");
}

async function finishReply(request: ReturnType<typeof deferred>, value: unknown, failed = false) {
  await act(async () => {
    if (failed) request.reject(value);
    else request.resolve(value);
    await request.promise.catch(() => undefined);
  });
  await waitFor(() => {
    expect(client.isFetching()).toBe(0);
    expect(client.isMutating()).toBe(0);
  });
}

describe("Facility onboarding session", () => {
  beforeEach(() => {
    mockRequest.mockReset();
    mockReplace.mockReset();
    mockLogout.mockReset();
    resetFacilityStore();
    changeSession("first-user", "synthetic-session-a");
    client = new QueryClient({
      defaultOptions: {
        queries: { retry: false, staleTime: 300000, gcTime: Infinity },
        mutations: { retry: false, gcTime: Infinity }
      }
    });
  });

  afterEach(async () => {
    await cleanup();
    client.clear();
    resetFacilityStore();
  });

  it("waits for an authenticated session before listing facilities", async () => {
    mockRequest.mockResolvedValue({ facilities: [next] });
    changeSession("first-user", "synthetic-session-a", true);
    const screen = render(view("pick"));
    await act(async () => {});
    expect(mockRequest).not.toHaveBeenCalled();
    changeSession(null, null);
    screen.rerender(view("pick"));
    await act(async () => {});
    expect(mockRequest).not.toHaveBeenCalled();
    changeSession("next-user", "synthetic-session-b");
    screen.rerender(view("pick"));
    expect(await screen.findByText(next.name, {}, wait)).toBeTruthy();
    expect(mockRequest).toHaveBeenCalledTimes(1);
    expect(mockRequest.mock.calls[0][0]).toBe("/api/facilities");
    expectNoBearerInKeys();
  });

  it("does not reuse a fresh facility list when the next account opens the picker", async () => {
    const pending = deferred();
    mockRequest.mockResolvedValueOnce({ facilities: [first] }).mockReturnValueOnce(pending.promise);
    const screen = render(view("pick"));
    expect(await screen.findByText(first.name, {}, wait)).toBeTruthy();
    expect(screen.getByText("License: FIRST-ONLY")).toBeTruthy();
    screen.rerender(view("away"));
    act(() => resetFacilityStore());
    changeSession("next-user", "synthetic-session-b");
    screen.rerender(view("pick"));
    expect(screen.queryByText(first.name)).toBeNull();
    expect(screen.queryByText(/FIRST-ONLY/)).toBeNull();
    await waitFor(() => expect(mockRequest).toHaveBeenCalledTimes(2));
    await finishReply(pending, { facilities: [next] });
    fireEvent.press(await screen.findByText(next.name, {}, wait));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/home/facility"));
    expect(selection(screen)).toEqual({ selectedId: next.id, ids: [next.id] });
    expect(mockReplace).toHaveBeenCalledTimes(1);
    expectNoBearerInKeys();
  });

  it("isolates an outstanding picker read across a same-account session replacement", async () => {
    const pending = deferred();
    mockRequest.mockReturnValueOnce(pending.promise).mockResolvedValueOnce({ facilities: [next] });
    const screen = render(view("pick"));
    await waitFor(() => expect(mockRequest).toHaveBeenCalledTimes(1));
    changeSession("first-user", "synthetic-session-renewed");
    screen.rerender(view("pick"));
    expect(await screen.findByText(next.name, {}, wait)).toBeTruthy();
    await finishReply(pending, { facilities: [first] });
    expect(screen.queryByText(first.name)).toBeNull();
    expect(screen.getByText(next.name)).toBeTruthy();
    expect(mockRequest).toHaveBeenCalledTimes(2);
    expectNoBearerInKeys();
  });

  it("ignores a late unauthorized list error after an account switch", async () => {
    const pending = deferred();
    mockRequest.mockReturnValueOnce(pending.promise).mockResolvedValueOnce({ facilities: [next] });
    const screen = render(view("pick"));
    await waitFor(() => expect(mockRequest).toHaveBeenCalledTimes(1));
    changeSession("next-user", "synthetic-session-b");
    screen.rerender(view("pick"));
    await finishReply(pending, { status: 401, code: "UNAUTHORIZED" }, true);
    expect(await screen.findByText(next.name, {}, wait)).toBeTruthy();
    expect(mockLogout).not.toHaveBeenCalled();
    expect(screen.queryByText("Retry")).toBeNull();
    expect(mockRequest).toHaveBeenCalledTimes(2);
  });

  it("drops an old creation result and accepts only the new account's explicit submission", async () => {
    const pending = deferred();
    mockRequest.mockReturnValueOnce(pending.promise).mockResolvedValueOnce({ facility: next });
    const screen = render(view("create"));
    fireEvent.changeText(await screen.findByPlaceholderText("Facility name", {}, wait), first.name);
    fireEvent.press(screen.getByLabelText("Set facility type to greenhouse"));
    fireEvent.press(screen.getByLabelText("Create facility"));
    await waitFor(() => expect(mockRequest).toHaveBeenCalledTimes(1));
    act(() => resetFacilityStore());
    changeSession("next-user", "synthetic-session-b");
    screen.rerender(view("create"));
    await finishReply(pending, { facility: first });
    expect(selection(screen)).toEqual({ selectedId: null, ids: [] });
    expect(mockReplace).not.toHaveBeenCalled();
    expect(screen.queryByText(/Facility ready/)).toBeNull();
    const input = screen.getByPlaceholderText("Facility name");
    expect(input.props.value).toBe("");
    expect(mockRequest).toHaveBeenCalledTimes(1);
    fireEvent.changeText(input, "  " + next.name + "  ");
    fireEvent.press(screen.getByLabelText("Create facility"));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith("/onboarding/first-setup"));
    expect(mockRequest).toHaveBeenCalledTimes(2);
    expect(mockRequest.mock.calls[1][0]).toBe("/api/facilities");
    expect(mockRequest.mock.calls[1][1]).toMatchObject({
      method: "POST",
      body: { name: next.name, businessType: "indoor cultivation" }
    });
    expect(selection(screen)).toEqual({ selectedId: next.id, ids: [next.id] });
    expect(mockReplace).toHaveBeenCalledTimes(1);
    expectNoBearerInKeys();
  });

  it("never selects an unmounted creator's late save or refreshes another account's picker", async () => {
    const pending = deferred();
    mockRequest.mockImplementation((_url: string, options?: { method?: string }) =>
      options?.method === "POST" ? pending.promise : Promise.resolve({ facilities: [next] })
    );
    const screen = render(view("create"));
    fireEvent.changeText(await screen.findByPlaceholderText("Facility name", {}, wait), first.name);
    fireEvent.press(screen.getByLabelText("Create facility"));
    await waitFor(() => expect(mockRequest).toHaveBeenCalledTimes(1));
    screen.rerender(view("away"));
    act(() => resetFacilityStore());
    changeSession("next-user", "synthetic-session-b");
    screen.rerender(view("pick"));
    expect(await screen.findByText(next.name, {}, wait)).toBeTruthy();
    await finishReply(pending, { facility: first });
    expect(selection(screen)).toEqual({ selectedId: null, ids: [] });
    expect(mockReplace).not.toHaveBeenCalled();
    expect(mockRequest).toHaveBeenCalledTimes(2);
    expect(screen.getByText(next.name)).toBeTruthy();
    expect(screen.queryByText(first.name)).toBeNull();
    expectNoBearerInKeys();
  });
});
