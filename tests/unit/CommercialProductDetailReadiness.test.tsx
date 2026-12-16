import React from "react";
import { act, fireEvent, render } from "@testing-library/react-native";
import CommercialProductDetailRoute from "@/app/home/commercial/products/[productId]";

const mockFetch = jest.fn();
const mockUpdate = jest.fn();
let mockProductId = "qa-one";
jest.mock("@/api/products", () => ({
  fetchProduct: (...args: any[]) => mockFetch(...args),
  fetchProductEffectiveness: async () => ({ summary: {}, linked: {} }),
  updateProduct: (...args: any[]) => mockUpdate(...args)
}));
jest.mock("@/api/commercialWorkflows", () => ({ fetchProductLines: async () => [] }));
jest.mock("@/utils/photoUploads", () => ({
  persistImageUri: async (uri: string) => uri || null,
  resolveImageUri: (uri: string) => uri
}));
jest.mock("expo-router", () => ({
  Link: ({ children }: any) => children,
  useLocalSearchParams: () => ({ productId: mockProductId })
}));
jest.mock("@/components/commercial/CommercialContextualTools", () => {
  const React = require("react");
  const { Text } = require("react-native");
  return function MockTools() {
    return React.createElement(Text, null, "Record-specific tools");
  };
});
jest.mock("@/components/layout/AppPage", () => {
  const React = require("react");
  const { View } = require("react-native");
  return function MockPage({ header, children }: any) {
    return React.createElement(View, null, header, children);
  };
});
jest.mock("@/components/layout/AppCard", () => {
  const React = require("react");
  const { View } = require("react-native");
  return function MockCard({ children }: any) {
    return React.createElement(View, null, children);
  };
});
const saved = { id: "qa-one", name: "QA saved product", status: "draft", price: 10 };

describe("Commercial product detail readiness", () => {
  beforeEach(() => {
    mockProductId = "qa-one";
    mockFetch.mockReset();
    mockUpdate.mockReset();
  });
  it("withholds blank editing, publication, and contextual tools until the saved record loads", async () => {
    let resolve!: (value: any) => void;
    mockFetch.mockReturnValue(
      new Promise((done) => {
        resolve = done;
      })
    );
    const screen = await render(<CommercialProductDetailRoute />);
    expect(screen.getByText("Loading product...")).toBeTruthy();
    expect(screen.queryByLabelText("Save commercial product detail")).toBeNull();
    expect(screen.queryByLabelText("Publish commercial product")).toBeNull();
    expect(screen.queryByText("Record-specific tools")).toBeNull();
    expect(screen.queryByText("Private draft")).toBeNull();
    await act(async () => {
      resolve(saved);
    });
    expect(screen.getByLabelText("Save commercial product detail")).toBeEnabled();
    expect(screen.getByLabelText("Commercial product detail price").props.value).toBe(
      "10"
    );
    expect(mockUpdate).not.toHaveBeenCalled();
  });
  it("offers a single-flight read-only retry after initial failure", async () => {
    let resolve!: (value: any) => void;
    mockFetch.mockRejectedValueOnce(new Error("offline")).mockImplementationOnce(
      () =>
        new Promise((done) => {
          resolve = done;
        })
    );
    const screen = await render(<CommercialProductDetailRoute />);
    await screen.findByText("offline");
    expect(screen.queryByLabelText("Save commercial product detail")).toBeNull();
    const retry = screen.getByRole("button", { name: "Retry product unavailable" });
    await fireEvent.press(retry);
    await fireEvent.press(retry);
    expect(mockFetch).toHaveBeenCalledTimes(2);
    await act(async () => {
      resolve(saved);
    });
    expect(screen.getByLabelText("Save commercial product detail")).toBeEnabled();
    expect(mockUpdate).not.toHaveBeenCalled();
  });
  it.each([null, {}, { id: "wrong" }, { id: "qa-one", _id: "wrong" }])(
    "keeps invalid or wrong records read-only: %j",
    async (record) => {
      mockFetch.mockResolvedValue(record);
      const screen = await render(<CommercialProductDetailRoute />);
      await screen.findAllByText("Product unavailable");
      expect(screen.queryByLabelText("Save commercial product detail")).toBeNull();
      expect(screen.queryByText("Record-specific tools")).toBeNull();
      expect(mockUpdate).not.toHaveBeenCalled();
    }
  );
  it("ignores a previous product's late response after navigation", async () => {
    let finishOld!: (value: any) => void;
    let finishNew!: (value: any) => void;
    mockFetch
      .mockImplementationOnce(
        () =>
          new Promise((done) => {
            finishOld = done;
          })
      )
      .mockImplementationOnce(
        () =>
          new Promise((done) => {
            finishNew = done;
          })
      );
    const screen = await render(<CommercialProductDetailRoute />);
    mockProductId = "qa-two";
    await screen.rerender(<CommercialProductDetailRoute />);
    await act(async () => {
      finishOld(saved);
    });
    expect(screen.queryByLabelText("Save commercial product detail")).toBeNull();
    await act(async () => {
      finishNew({ id: "qa-two", name: "QA second product", status: "draft", price: 25 });
    });
    expect(screen.getByLabelText("Commercial product detail price").props.value).toBe(
      "25"
    );
    expect(screen.queryByText("QA saved product")).toBeNull();
  });

  const labelFields = [
    ["size or weight", "unitSize", "1 bag", ""],
    ["label N-P2O5-K2O", "npk", "3-1-1", ""],
    ["guaranteed analysis", "guaranteedAnalysis", "N 3", ""],
    ["ingredients", "ingredients", ["Compost"], []],
    ["application rate", "applicationRate", "1 cup", ""],
    ["directions", "directions", "Mix evenly", ""],
    ["warnings", "warnings", ["Keep dry"], []],
    ["document URLs", "documentUrls", ["https://example.com/label.pdf"], []],
    ["batch or lot", "batchLot", "LOT-OLD", ""]
  ] as const;

  // The current API persists these label values in specs and unitSize separately.
  // A JSON round trip also models omission of undefined PATCH fields.
  function savedLabelFixture() {
    let stored: any = {
      ...saved,
      unitSize: "1 bag",
      specs: {
        ...Object.fromEntries(labelFields.map(([, key, value]) => [key, value])),
        labelNpk: "3-1-1",
        labReference: "preserve this unedited specification"
      }
    };
    mockFetch.mockImplementation(async () => stored);
    mockUpdate.mockImplementation(async (_id, draft) => {
      const wire = JSON.parse(JSON.stringify(draft));
      stored = {
        ...stored,
        ...(wire.status !== undefined ? { status: wire.status } : {}),
        ...(wire.unitSize !== undefined ? { unitSize: wire.unitSize } : {}),
        ...(wire.specs !== undefined ? { specs: wire.specs } : {})
      };
      return { product: stored };
    });
    return () => stored;
  }

  it.each(labelFields)(
    "keeps cleared %s empty after saving and reopening",
    async (label, key, _previous, empty) => {
      const readStored = savedLabelFixture();
      let screen = await render(<CommercialProductDetailRoute />);
      const fieldLabel = `Commercial product detail ${label}`;
      await screen.findByLabelText(fieldLabel);
      expect(screen.getByLabelText(fieldLabel).props.value).not.toBe("");
      await fireEvent.changeText(screen.getByLabelText(fieldLabel), "  ");
      await act(async () => {
        await fireEvent.press(screen.getByLabelText("Save commercial product detail"));
      });
      expect(mockUpdate).toHaveBeenCalledTimes(1);
      expect(screen.getByText("Product details saved.")).toBeTruthy();
      expect(screen.getByLabelText(fieldLabel).props.value).toBe("");
      expect(readStored().specs[key]).toEqual(empty);
      if (key === "unitSize") expect(readStored().unitSize).toBe("");
      if (key === "npk") expect(readStored().specs.labelNpk).toBe("");
      expect(readStored().specs.labReference).toBe(
        "preserve this unedited specification"
      );
      expect(readStored().name).toBe(saved.name);
      expect(readStored().price).toBe(saved.price);
      expect(readStored().status).toBe("draft");
      await screen.unmount();
      screen = await render(<CommercialProductDetailRoute />);
      await screen.findByLabelText(fieldLabel);
      expect(screen.getByLabelText(fieldLabel).props.value).toBe("");
    }
  );

  it("preserves untouched label details while saving a replacement value", async () => {
    const readStored = savedLabelFixture();
    const before = JSON.parse(JSON.stringify(readStored()));
    const screen = await render(<CommercialProductDetailRoute />);
    const label = "Commercial product detail directions";
    await screen.findByLabelText(label);
    await fireEvent.changeText(screen.getByLabelText(label), "  Fresh directions  ");
    await act(async () => {
      await fireEvent.press(screen.getByLabelText("Save commercial product detail"));
    });
    expect(readStored().specs).toEqual({
      ...before.specs,
      directions: "Fresh directions"
    });
    expect(readStored().unitSize).toBe(before.unitSize);
    expect(screen.getByLabelText(label).props.value).toBe("Fresh directions");
  });

  it("retains a cleared field after save failure for an explicit retry", async () => {
    const readStored = savedLabelFixture();
    mockUpdate.mockRejectedValueOnce(new Error("Save unavailable"));
    const screen = await render(<CommercialProductDetailRoute />);
    const label = "Commercial product detail directions";
    await screen.findByLabelText(label);
    await fireEvent.changeText(screen.getByLabelText(label), "");
    await act(async () => {
      await fireEvent.press(screen.getByLabelText("Save commercial product detail"));
    });
    expect(screen.getByText("Save unavailable")).toBeTruthy();
    expect(screen.getByLabelText(label).props.value).toBe("");
    expect(readStored().specs.directions).toBe("Mix evenly");
    await act(async () => {
      await fireEvent.press(screen.getByLabelText("Save commercial product detail"));
    });
    expect(mockUpdate).toHaveBeenCalledTimes(2);
    expect(readStored().specs.directions).toBe("");
    expect(screen.getByLabelText(label).props.value).toBe("");
  });

  it("does not reuse the old size to approve publishing a cleared form", async () => {
    const readStored = savedLabelFixture();
    mockFetch.mockResolvedValue({
      ...readStored(),
      imageUrl: "https://example.com/product.jpg",
      shortDescription: "Product description",
      growInterests: ["gardening"]
    });
    const screen = await render(<CommercialProductDetailRoute />);
    const label = "Commercial product detail size or weight";
    await screen.findByLabelText(label);
    await fireEvent.changeText(screen.getByLabelText(label), "");
    await act(async () => {
      await fireEvent.press(screen.getByLabelText("Publish commercial product"));
    });
    expect(
      screen.getByText("Product publish blocked: missing size/weight.")
    ).toBeTruthy();
    expect(mockUpdate).not.toHaveBeenCalled();
    expect(screen.getByLabelText(label).props.value).toBe("");
  });

  it("blocks clearing the size of a published product while retaining the unsaved form", async () => {
    const readStored = savedLabelFixture();
    readStored().status = "published";
    const screen = await render(<CommercialProductDetailRoute />);
    const sizeLabel = "Commercial product detail size or weight";
    const directionsLabel = "Commercial product detail directions";
    await screen.findByLabelText(sizeLabel);
    await fireEvent.changeText(screen.getByLabelText(sizeLabel), "");
    await fireEvent.changeText(screen.getByLabelText(directionsLabel), "Unsaved directions");
    await act(async () => {
      await fireEvent.press(screen.getByLabelText("Save commercial product detail"));
    });
    expect(mockUpdate).not.toHaveBeenCalled();
    expect(
      screen.getByText(
        "Restore size/weight or unpublish this product before clearing it."
      )
    ).toBeTruthy();
    expect(screen.getByLabelText(sizeLabel).props.value).toBe("");
    expect(screen.getByLabelText(directionsLabel).props.value).toBe("Unsaved directions");
    expect(readStored().unitSize).toBe("1 bag");
    expect(readStored().status).toBe("published");
  });

  it("allows explicit unpublish with a cleared size and preserves the draft on reopen", async () => {
    const readStored = savedLabelFixture();
    readStored().status = "published";
    let screen = await render(<CommercialProductDetailRoute />);
    const label = "Commercial product detail size or weight";
    await screen.findByLabelText(label);
    await fireEvent.changeText(screen.getByLabelText(label), "");
    await fireEvent.press(screen.getByLabelText("Unpublish commercial product"));
    expect(mockUpdate).not.toHaveBeenCalled();
    await act(async () => {
      await fireEvent.press(screen.getByLabelText("Confirm unpublish commercial product"));
    });
    expect(mockUpdate).toHaveBeenCalledTimes(1);
    expect(readStored()).toEqual(
      expect.objectContaining({
        status: "draft",
        unitSize: "",
        specs: expect.objectContaining({ unitSize: "" })
      })
    );
    expect(screen.getByText("Product saved as a private draft.")).toBeTruthy();
    await screen.unmount();
    screen = await render(<CommercialProductDetailRoute />);
    await screen.findByLabelText(label);
    expect(screen.getByLabelText(label).props.value).toBe("");
    expect(screen.getByText("Private draft")).toBeTruthy();
  });

  it("preserves unrelated edits to a grandfathered published product already missing size", async () => {
    const readStored = savedLabelFixture();
    readStored().status = "published";
    readStored().unitSize = "";
    readStored().specs.unitSize = "";
    const screen = await render(<CommercialProductDetailRoute />);
    const label = "Commercial product detail directions";
    await screen.findByLabelText(label);
    await fireEvent.changeText(screen.getByLabelText(label), "Updated directions");
    await act(async () => {
      await fireEvent.press(screen.getByLabelText("Save commercial product detail"));
    });
    expect(mockUpdate).toHaveBeenCalledTimes(1);
    expect(readStored().status).toBe("published");
    expect(readStored().specs.directions).toBe("Updated directions");
    expect(readStored().unitSize).toBe("");
  });

  it.each(["ingredients", "warnings"])(
    "preserves legacy %s on an unrelated save, then permits a deliberate clear",
    async (key) => {
      const readStored = savedLabelFixture();
      readStored()[key] = [];
      const original = [...readStored().specs[key]];
      let screen = await render(<CommercialProductDetailRoute />);
      const label = `Commercial product detail ${key}`;
      await screen.findByLabelText(label);
      const initiallyDisplayed = screen.getByLabelText(label).props.value;
      await fireEvent.changeText(
        screen.getByLabelText("Commercial product detail directions"),
        "Updated directions"
      );
      await act(async () => {
        await fireEvent.press(screen.getByLabelText("Save commercial product detail"));
      });
      expect(readStored().specs[key]).toEqual(original);
      expect(initiallyDisplayed).toBe(original.join(", "));
      expect(screen.getByLabelText(label).props.value).toBe(original.join(", "));
      await fireEvent.changeText(screen.getByLabelText(label), "");
      await act(async () => {
        await fireEvent.press(screen.getByLabelText("Save commercial product detail"));
      });
      expect(readStored().specs[key]).toEqual([]);
      expect(readStored()[key]).toEqual([]);
      expect(readStored().specs.directions).toBe("Updated directions");
      await screen.unmount();
      screen = await render(<CommercialProductDetailRoute />);
      await screen.findByLabelText(label);
      expect(screen.getByLabelText(label).props.value).toBe("");
    }
  );

  const specLabelFields = labelFields.filter(([, key]) => key !== "unitSize");
  it.each(specLabelFields)(
    "keeps canonical %s cleared despite a nonempty stale legacy value after reopen",
    async (label, key, previous, empty) => {
      const readStored = savedLabelFixture();
      readStored()[key] = previous;
      let screen = await render(<CommercialProductDetailRoute />);
      const fieldLabel = `Commercial product detail ${label}`;
      await screen.findByLabelText(fieldLabel);
      await fireEvent.changeText(screen.getByLabelText(fieldLabel), "");
      await act(async () => {
        await fireEvent.press(screen.getByLabelText("Save commercial product detail"));
      });
      expect(readStored().specs[key]).toEqual(empty);
      expect(readStored()[key]).toEqual(previous);
      expect(screen.getByLabelText(fieldLabel).props.value).toBe("");
      await screen.unmount();
      screen = await render(<CommercialProductDetailRoute />);
      await screen.findByLabelText(fieldLabel);
      expect(screen.getByLabelText(fieldLabel).props.value).toBe("");
      const previousText = Array.isArray(previous) ? previous.join(", ") : previous;
      expect(screen.queryByText(previousText as string)).toBeNull();
      await act(async () => {
        await fireEvent.press(screen.getByLabelText("Save commercial product detail"));
      });
      expect(readStored().specs[key]).toEqual(empty);
    }
  );

  it.each(specLabelFields)(
    "shows and preserves legacy %s only when its canonical key is absent",
    async (label, key, previous) => {
      const readStored = savedLabelFixture();
      delete readStored().specs[key];
      if (key === "npk") delete readStored().specs.labelNpk;
      readStored()[key] = previous;
      const screen = await render(<CommercialProductDetailRoute />);
      const fieldLabel = `Commercial product detail ${label}`;
      await screen.findByLabelText(fieldLabel);
      const previousText = Array.isArray(previous) ? previous.join(", ") : previous;
      expect(screen.getByLabelText(fieldLabel).props.value).toBe(previousText);
      expect(screen.getByText(previousText as string)).toBeTruthy();
      await act(async () => {
        await fireEvent.press(screen.getByLabelText("Save commercial product detail"));
      });
      expect(readStored().specs[key]).toEqual(previous);
    }
  );

  it("keeps the independently persisted size ahead of an old specs copy", async () => {
    const readStored = savedLabelFixture();
    readStored().unitSize = "2 bags";
    const screen = await render(<CommercialProductDetailRoute />);
    await screen.findByLabelText("Commercial product detail size or weight");
    expect(
      screen.getByLabelText("Commercial product detail size or weight").props.value
    ).toBe("2 bags");
    expect(screen.getByText("2 bags")).toBeTruthy();
    await act(async () => {
      await fireEvent.press(screen.getByLabelText("Save commercial product detail"));
    });
    expect(readStored().unitSize).toBe("2 bags");
    expect(readStored().specs.unitSize).toBe("2 bags");
  });
});
