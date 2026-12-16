import React from "react";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import { findEventHandler } from "@testing-library/react-native/dist/events/propagation";
import { isInstanceMounted } from "@testing-library/react-native/dist/helpers/component-tree";

import CommercialInventoryCreateRoute from "@/app/home/commercial/inventory/new";

const mockApiRequest = jest.fn();
const mockReplace = jest.fn();

jest.mock("@/api/apiRequest", () => ({
  apiRequest: (...args: any[]) => mockApiRequest(...args)
}));

jest.mock("@/api/endpoints", () => ({
  endpoints: {
    commercial: {
      inventory: "/api/commercial/inventory",
      products: "/api/commercial/products"
    }
  }
}));

jest.mock("expo-router", () => {
  const React = require("react");
  return {
    Link: ({ children, href }: any) =>
      React.cloneElement(React.Children.only(children), { href }),
    useRouter: () => ({
      replace: mockReplace
    })
  };
});

jest.mock("@/components/layout/AppPage", () => {
  const React = require("react");
  const { Text, View } = require("react-native");
  return ({ children, header, backFallbackHref, routeKey }: any) =>
    React.createElement(
      View,
      { accessibilityLabel: `app-page-${routeKey}` },
      React.createElement(Text, null, `Shared Back ${backFallbackHref}`),
      header,
      children
    );
});

jest.mock("@/components/layout/AppCard", () => {
  const React = require("react");
  const { View } = require("react-native");
  return ({ children }: any) => React.createElement(View, null, children);
});

describe("CommercialInventoryCreateRoute", () => {
  beforeEach(() => {
    jest.resetAllMocks();
    mockApiRequest.mockImplementation((path: string, options?: any) => {
      if (path === "/api/commercial/products" && !options) {
        return Promise.resolve({
          products: [{ id: "product-1", name: "Living Soil Base" }]
        });
      }
      if (path === "/api/commercial/grows" && !options) {
        return Promise.resolve({
          grows: [{ id: "grow-1", name: "Bloom Formula Trial" }]
        });
      }
      if (path === "/api/commercial/inventory" && options?.method === "POST") {
        return Promise.resolve({ id: "inventory-1" });
      }
      return Promise.resolve({});
    });
  });

  it("creates commercial inventory with only supported canonical fields", async () => {
    const screen = await render(<CommercialInventoryCreateRoute />);

    expect(screen.getByText("Shared Back /home/commercial/inventory")).toBeTruthy();
    expect(screen.getByText("Create Inventory Support Record")).toBeTruthy();
    expect(screen.getByText("Create Inventory Record")).toBeTruthy();
    expect(screen.getByText(/Track a real stock record/)).toBeTruthy();
    expect(screen.queryByText("Create Support Item")).toBeNull();

    await fireEvent.changeText(
      screen.getByLabelText("Commercial inventory item name"),
      "Veg Mix Bag"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial inventory item SKU"),
      "VEG-001"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial inventory item quantity"),
      "12"
    );
    await fireEvent.changeText(screen.getByLabelText("Commercial inventory item unit"), "bags");
    await fireEvent.changeText(
      screen.getByLabelText("Commercial inventory item reorder point"),
      "4"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial inventory item vendor"),
      "Living Soil Labs"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial inventory item category"),
      "soil"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial inventory item location"),
      "Rack A"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial inventory item authorized unit cost"),
      "18.25"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial inventory item currency"),
      "USD"
    );
    await fireEvent.changeText(screen.getByLabelText("Commercial inventory item notes"), "Dry");

    await fireEvent.press(screen.getByLabelText("Create commercial inventory item"));

    await waitFor(() => {
      expect(mockApiRequest).toHaveBeenCalledWith("/api/commercial/inventory", {
        method: "POST",
        body: expect.objectContaining({
          name: "Veg Mix Bag",
          sku: "VEG-001",
          quantity: 12,
          unit: "bags",
          reorderPoint: 4,
          vendor: "Living Soil Labs",
          category: "soil",
          locationId: "Rack A",
          authorizedUnitCost: 18.25,
          currency: "usd",
          notes: "Dry"
        })
      });
      const payload = mockApiRequest.mock.calls.find(
        ([path, options]) =>
          path === "/api/commercial/inventory" && options?.method === "POST"
      )?.[1]?.body;
      expect(payload).not.toHaveProperty("itemType");
      expect(payload).not.toHaveProperty("linkedProductId");
      expect(mockReplace).toHaveBeenCalledWith("/home/commercial/inventory");
    });
  });

  it("requires an explicit currency when authorized cost is recorded", async () => {
    const screen = await render(<CommercialInventoryCreateRoute />);

    await fireEvent.changeText(
      screen.getByLabelText("Commercial inventory item name"),
      "Private Cost"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial inventory item authorized unit cost"),
      "12"
    );
    await fireEvent.press(screen.getByLabelText("Create commercial inventory item"));

    expect(
      screen.getByText("Choose a currency when recording an authorized unit cost.")
    ).toBeTruthy();
    expect(mockApiRequest).not.toHaveBeenCalledWith(
      "/api/commercial/inventory",
      expect.objectContaining({ method: "POST" })
    );
  });

  it("rejects invalid negative stock values without silently changing them to zero", async () => {
    const screen = await render(<CommercialInventoryCreateRoute />);

    await fireEvent.changeText(
      screen.getByLabelText("Commercial inventory item name"),
      "Invalid Stock"
    );
    await fireEvent.changeText(
      screen.getByLabelText("Commercial inventory item quantity"),
      "-2"
    );
    await fireEvent.press(screen.getByLabelText("Create commercial inventory item"));

    expect(
      screen.getByText("Quantity must be a number that is zero or greater.")
    ).toBeTruthy();
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(mockApiRequest).not.toHaveBeenCalledWith(
      "/api/commercial/inventory",
      expect.objectContaining({ method: "POST" })
    );
  });

  it("shows create failures in page and preserves the owner's draft", async () => {
    mockApiRequest.mockImplementation((path: string, options?: any) => {
      if (path === "/api/commercial/inventory" && options?.method === "POST") {
        return Promise.reject(new Error("Inventory service unavailable"));
      }
      return Promise.resolve({});
    });
    const screen = await render(<CommercialInventoryCreateRoute />);

    await fireEvent.changeText(
      screen.getByLabelText("Commercial inventory item name"),
      "Retained Draft"
    );
    await fireEvent.press(screen.getByLabelText("Create commercial inventory item"));

    await waitFor(() =>
      expect(screen.getByText("Inventory service unavailable")).toBeTruthy()
    );
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(screen.getByLabelText("Commercial inventory item name").props.value).toBe(
      "Retained Draft"
    );
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("submits once, locks fields, and announces progress while creating", async () => {
    let resolveCreate: ((value: { id: string }) => void) | undefined;
    mockApiRequest.mockImplementation((path: string, options?: any) => {
      if (path === "/api/commercial/inventory" && options?.method === "POST") {
        return new Promise((resolve) => {
          resolveCreate = resolve;
        });
      }
      return Promise.resolve({});
    });
    const screen = await render(<CommercialInventoryCreateRoute />);
    await fireEvent.changeText(
      screen.getByLabelText("Commercial inventory item name"),
      "Single Flight"
    );
    const createAction = screen.getByLabelText("Create commercial inventory item");

    let firstCompletion: unknown;
    await act(() => {
      const handler = isInstanceMounted(createAction)
        ? findEventHandler(createAction, "press", { bubbles: true }).handler
        : null;
      if (!handler) throw new Error("Expected the first inventory press before settlement.");
      firstCompletion = handler();
    });
    const secondCompletion = fireEvent.press(createAction);

    expect(
      mockApiRequest.mock.calls.filter(
        ([path, options]) =>
          path === "/api/commercial/inventory" && options?.method === "POST"
      )
    ).toHaveLength(1);
    expect(
      screen.getByLabelText("Creating Commercial inventory record in progress")
    ).toBeTruthy();
    expect(screen.getByLabelText("Commercial inventory item name").props.editable).toBe(
      false
    );

    await act(async () => {
      resolveCreate?.({ id: "inventory-2" });
      await Promise.all([firstCompletion, secondCompletion]);
    });

    await waitFor(() =>
      expect(mockReplace).toHaveBeenCalledWith("/home/commercial/inventory")
    );
  });
});
