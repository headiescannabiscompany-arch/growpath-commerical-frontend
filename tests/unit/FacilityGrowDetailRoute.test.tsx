import React from "react";
jest.mock("@/auth/AuthContext", () => ({
  useAuth: () => ({ user: { id: "qa-user" }, token: "qa-session" })
}));
import { RefreshControl } from "react-native";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";

import FacilityGrowDetailRoute from "@/app/home/facility/grows/[id]";

const mockApiRequest = jest.fn();
const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockBack = jest.fn();
let mockBoundaryProps: any;
const mockRouter = { push: mockPush, replace: mockReplace, back: mockBack };

jest.mock("expo-router", () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => ({ id: "grow-1" })
}));
jest.mock("@/api/apiRequest", () => ({
  apiRequest: (...args: any[]) => mockApiRequest(...args)
}));
jest.mock("@/state/useFacility", () => ({
  useFacility: () => ({ selectedId: "facility-1" })
}));
jest.mock("@/entitlements", () => ({
  CAPABILITY_KEYS: { GROWS_WRITE: "GROWS_WRITE" },
  useEntitlements: () => ({ can: () => true })
}));
jest.mock("@/hooks/useApiErrorHandler", () => {
  const clearError = jest.fn();
  const handleApiError = jest.fn();
  return { useApiErrorHandler: () => ({ error: null, clearError, handleApiError }) };
});
jest.mock("@/components/ScreenBoundary", () => {
  const React = require("react");
  const { View } = require("react-native");
  return {
    ScreenBoundary: (props: any) => {
      mockBoundaryProps = props;
      return React.createElement(View, null, props.children);
    }
  };
});
jest.mock("@/components/InlineError", () => ({ InlineError: () => null }));
jest.mock("@/components/facility/FacilityContextualTools", () => {
  const React = require("react");
  const { Text } = require("react-native");
  return () => React.createElement(Text, null, "Contextual grow tools");
});
jest.mock("@/components/integrations/GrowIntegrationBuildPanel", () => {
  const React = require("react");
  const { Text } = require("react-native");
  return () => React.createElement(Text, null, "Grow integrations");
});

describe("FacilityGrowDetailRoute", () => {
  it("returns directly to the grow list instead of a duplicate detail history entry", async () => {
    const screen = await render(<FacilityGrowDetailRoute />);
    await screen.findByText("Grow workspace");
    expect(mockBoundaryProps.backFallbackHref).toBe("/home/facility/grows");
    expect(mockBoundaryProps.preferBackFallback).toBe(true);
  });

  it("labels creation time honestly when no start date is saved", async () => {
    mockApiRequest.mockResolvedValue({
      grow: { id: "grow-1", name: "Summer crop", createdAt: "2026-07-20" }
    });
    const screen = await render(<FacilityGrowDetailRoute />);
    await screen.findByText("Grow workspace");
    expect(screen.getByText("Created")).toBeTruthy();
    expect(screen.getByText("Jul 20, 2026")).toBeTruthy();
    expect(screen.queryByText("Started")).toBeNull();
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockApiRequest.mockResolvedValue({
      grow: {
        id: "grow-1",
        name: "Summer crop",
        roomId: "room-1",
        roomName: "Flower room",
        stage: "Flower",
        status: "Active",
        plantCount: 24
      }
    });
  });

  it("presents one grow workspace and passes context into downstream workflows", async () => {
    const screen = await render(<FacilityGrowDetailRoute />);

    await waitFor(() =>
      expect(screen.getAllByText(/Summer crop/).length).toBeGreaterThan(0)
    );
    expect(
      screen
        .getAllByText("Summer crop")
        .some(
          (node) =>
            node.props.accessibilityRole === "header" && node.props["aria-level"] === 1
        )
    ).toBe(true);
    expect(screen.getByText("Grow workspace").props).toMatchObject({
      accessibilityRole: "header",
      "aria-level": 2
    });
    expect(screen.getByText("Contextual grow tools")).toBeTruthy();
    expect(screen.queryByText(/\{\s*"/)).toBeNull();

    await fireEvent.press(
      screen.getByRole("link", {
        name: "Open Tasks & calendar for Summer crop"
      })
    );

    expect(mockPush).toHaveBeenCalledWith({
      pathname: "/home/facility/tasks",
      params: {
        growId: "grow-1",
        roomId: "room-1",
        contextName: "Summer crop",
        growName: "Summer crop",
        roomName: "Flower room"
      }
    });
  });

  it("names loading progress and serializes pull-to-refresh requests", async () => {
    let finishInitialLoad!: () => void;
    const initialLoad = new Promise<void>((resolve) => {
      finishInitialLoad = resolve;
    });
    const initialRead = mockApiRequest.getMockImplementation()!;
    mockApiRequest.mockImplementationOnce(async (...args: unknown[]) => {
      await initialLoad;
      return initialRead(...args);
    });
    const screen = await render(<FacilityGrowDetailRoute />);

    expect(screen.getByLabelText("Loading facility grow details").props).toMatchObject({
      accessibilityRole: "progressbar"
    });
    await act(async () => {
      finishInitialLoad();
    });
    await waitFor(() => expect(screen.getByText("Grow workspace")).toBeTruthy());

    let finishRefresh: ((value: unknown) => void) | undefined;
    mockApiRequest.mockImplementationOnce(
      () => new Promise((resolve) => (finishRefresh = resolve))
    );
    const refreshHosts = screen.container.queryAll(
      (node) => node.type === "RCTScrollView" &&
        React.isValidElement(node.props.refreshControl) &&
        node.props.refreshControl.type === RefreshControl
    );
    expect(refreshHosts).toHaveLength(1);
    const { onRefresh } = refreshHosts[0].props.refreshControl.props;
    await act(async () => {
      void onRefresh();
      void onRefresh();
    });

    expect(mockApiRequest).toHaveBeenCalledTimes(2);
    await act(async () => {
      finishRefresh?.({ grow: { id: "grow-1", name: "Summer crop" } });
    });
  });

  it("lets an authorized Facility member add structured crop context", async () => {
    const screen = await render(<FacilityGrowDetailRoute />);
    await waitFor(() => expect(screen.getByText("Crop context")).toBeTruthy());

    await fireEvent.press(screen.getByLabelText("Select crop Cannabis"));
    mockApiRequest.mockResolvedValueOnce({
      grow: {
        id: "grow-1",
        name: "Summer crop",
        cropTypes: ["Cannabis"],
        growInterests: { crops: ["Cannabis"] }
      }
    });
    await fireEvent.press(screen.getByLabelText("Save crop context"));

    await waitFor(() =>
      expect(mockApiRequest).toHaveBeenLastCalledWith(expect.stringContaining("grow-1"), {
        method: "PATCH",
        body: {
          cropTypes: ["Cannabis"],
          growInterests: { crops: ["Cannabis"] }
        }
      })
    );
    expect(
      await screen.findByText(
        "Saved. Harvest Readiness is now available in Facility AI Tools."
      )
    ).toBeTruthy();
  });
});
