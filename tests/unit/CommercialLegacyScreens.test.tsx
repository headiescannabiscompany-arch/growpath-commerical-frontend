import React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";

import CampaignsScreen from "@/screens/CampaignsScreen";
import CommercialOrdersScreen from "@/screens/CommercialOrdersScreen";

const mockCreateCampaign = jest.fn();
const mockRefetchOrders = jest.fn();
const mockMutateOrder = jest.fn();

jest.mock("@/hooks/useCampaigns", () => ({
  useCampaigns: () => ({
    data: [
      {
        id: "plan-1",
        name: "Soil launch ad",
        status: "active",
        adClicks: 42,
        linkClicks: 19,
        impressions: 1000
      }
    ],
    isLoading: false,
    error: null,
    createCampaign: (...args: any[]) => mockCreateCampaign(...args),
    creating: false
  })
}));

jest.mock("@/hooks/useOrders", () => ({
  useOrders: () => ({
    data: [],
    isLoading: false,
    error: null,
    refetch: (...args: any[]) => mockRefetchOrders(...args),
    isRefetching: false
  }),
  useUpdateOrderFulfillment: () => ({
    mutateAsync: (...args: any[]) => mockMutateOrder(...args),
    isPending: false
  })
}));

describe("commercial legacy screens", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockCreateCampaign.mockResolvedValue({});
    mockMutateOrder.mockResolvedValue({});
  });

  it("frames campaigns as a marketing planner and saves linked content context", async () => {
    const screen = await render(<CampaignsScreen />);

    expect(screen.getByText("Marketing Planner")).toBeTruthy();
    expect(screen.getByText(/Feed \/ Campaigns/i)).toBeTruthy();
    expect(screen.getByText("Ad clicks")).toBeTruthy();
    expect(screen.getByText("42")).toBeTruthy();
    expect(screen.getByText("Link clicks")).toBeTruthy();
    expect(screen.getByText("19")).toBeTruthy();

    await fireEvent.changeText(screen.getByPlaceholderText("Plan name"), "Spring soil drop");
    await fireEvent.changeText(
      screen.getByPlaceholderText("Linked product, course, evidence run, or store URL"),
      "product-1"
    );
    await fireEvent.press(screen.getByLabelText("Marketing plan launch date"));
    await fireEvent(
      screen.getByLabelText("Marketing plan launch date year"),
      "valueChange",
      2026
    );
    await fireEvent(
      screen.getByLabelText("Marketing plan launch date month"),
      "valueChange",
      4
    );
    await fireEvent.press(screen.getByLabelText("Marketing plan launch date day 2026-04-15"));
    await fireEvent.press(
      screen.getByLabelText("Marketing plan launch date use selected date")
    );
    await fireEvent.changeText(
      screen.getByPlaceholderText("Content notes, platform notes, budget notes, or CTA"),
      "Announce trial results through a feed campaign"
    );
    await fireEvent.press(screen.getByText("Add Marketing Plan"));

    await waitFor(() =>
      expect(mockCreateCampaign).toHaveBeenCalledWith(
        expect.objectContaining({
          name: "Spring soil drop",
          objective: "content_plan",
          linkedTarget: "product-1",
          launchDate: "2026-04-15",
          notes: "Announce trial results through a feed campaign"
        })
      )
    );
  });

  it("frames orders as internal checkout plus external tracking context", async () => {
    const screen = await render(<CommercialOrdersScreen />);

    expect(screen.getByText("Orders")).toBeTruthy();
    expect(screen.getByText(/Internal checkout orders appear here/i)).toBeTruthy();
    expect(screen.getByText(/No internal orders yet/i)).toBeTruthy();
  });
});
