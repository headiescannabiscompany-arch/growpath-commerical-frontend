import React from "react";
import { Text } from "react-native";
import { render } from "@testing-library/react-native";
import ProductScreenshots from "@/components/marketing/ProductScreenshots";
import shots from "@/components/marketing/productScreenshots.json";

describe("reviewed public product screenshots", () => {
  const router = jest.requireMock<typeof import("expo-router")>("expo-router");

  beforeEach(() => {
    jest.spyOn(router, "Link").mockImplementation(({ children }) => <Text>{children}</Text>);
  });

  afterEach(() => {
    jest.mocked(router.Link).mockRestore();
  });

  it.each([
    "features",
    "personal-grower",
    "facility-management",
    "commercial-cultivation",
    "grow-stores",
    "demo",
    "about",
    "pricing"
  ])("shows only the reviewed images for %s", async (page) => {
    const screen = await render(<ProductScreenshots page={page} />);
    for (const shot of shots) {
      if (shot.pages.includes(page)) {
        expect(screen.getByLabelText(shot.alt)).toBeTruthy();
        expect(screen.getByText(shot.caption)).toBeTruthy();
      } else expect(screen.queryByText(shot.title)).toBeNull();
    }
  });
  it.each(["features", "commercial-cultivation", "grow-stores"])(
    "opens only the bundled screenshots shown on %s, never private app routes or supplied IDs",
    async (page) => {
      const screen = await render(<ProductScreenshots page={page} />);
      const destinations = jest.mocked(router.Link).mock.calls.map(([props]) => props);
      expect(destinations.map((destination) => destination.href)).toEqual(
        shots.filter((shot) => shot.pages.includes(page)).map((shot) => shot.image)
      );
      expect(destinations.every((destination) => destination.target === "_blank")).toBe(true);
      expect(screen.queryByText("Run Diagnosis")).toBeNull();
      expect(screen.queryByText("Refresh")).toBeNull();
    }
  );
});
