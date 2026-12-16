jest.mock("expo-router", () => ({
  Link: ({ children, style }: import("react-native").TextProps) => {
    const React = require("react");
    const { Text } = require("react-native");
    return React.createElement(Text, { accessibilityRole: "link", style }, children);
  },
  Redirect: () => null,
  Stack: () => null,
  useLocalSearchParams: () => ({}),
  usePathname: () => "/home/personal/tools"
}));

jest.mock("@/auth/AuthContext", () => ({
  useAuth: () => ({ user: { growInterests: {} } })
}));

import { render } from "@testing-library/react-native";
import React from "react";

import {
  canOpenCannabisTool,
  CannabisToolAccessNotice,
  isCannabisToolPath
} from "@/app/home/personal/(tabs)/tools/_layout";

describe("cannabis tool gate", () => {
  it("blocks cannabis tools without a Cannabis Tier 1 interest", () => {
    expect(
      canOpenCannabisTool("/home/personal/tools/harvest-readiness", {
        crops: ["Vegetables"]
      })
    ).toBe(false);
    expect(
      canOpenCannabisTool("/home/personal/tools/harvest-readiness", {
        crops: ["Cannabis"]
      })
    ).toBe(true);
  });

  it("does not block general horticulture tools", () => {
    expect(
      canOpenCannabisTool("/home/personal/tools/vpd", { crops: ["Vegetables"] })
    ).toBe(true);
  });

  it("keeps the plant genetics catalog available when cannabis is hidden", () => {
    const path = "/home/personal/tools/plant-genetics";
    expect(isCannabisToolPath(path)).toBe(false);
    expect(canOpenCannabisTool(path, { crops: ["Vegetables"] }, "hide")).toBe(true);
  });

  it("allows cannabis tools when the account explicitly enables cannabis content", () => {
    expect(
      canOpenCannabisTool("/home/personal/tools/harvest-readiness", {}, "show")
    ).toBe(true);
  });

  it("recognizes Cannabis in a tiered or migrated interest field", () => {
    expect(
      canOpenCannabisTool("/home/personal/tools/harvest-readiness", {
        tier1: ["Cannabis"]
      })
    ).toBe(true);
  });

  it("keeps the crop-neutral calendar available without cannabis access", () => {
    const pathname = "/home/personal/tools/auto-grow-calendar";
    expect(isCannabisToolPath(pathname)).toBe(false);
    expect(canOpenCannabisTool(pathname, {}, "hide")).toBe(true);
    expect(
      canOpenCannabisTool(pathname, { crops: ["Herbs"] }, "hide", {
        id: "basil-grow",
        cropCommonName: "Basil",
        scientificName: "Ocimum basilicum"
      } as any)
    ).toBe(true);
  });

  it("still gates legacy harvest aliases and genetics routes", () => {
    for (const pathname of [
      "/home/personal/tools/harvest-estimator",
      "/home/personal/tools/genetics-inventory",
      "/home/personal/tools/cannabis-genetics"
    ]) {
      expect(canOpenCannabisTool(pathname, { crops: ["Vegetables"] })).toBe(false);
    }
  });

  it("allows a cannabis tool from structured grow context without guessing from its name", () => {
    expect(
      canOpenCannabisTool(
        "/home/personal/tools/harvest-readiness",
        { crops: ["Vegetables"] },
        "hide",
        {
          id: "grow-cannabis",
          name: "My garden",
          growInterests: { crops: ["Cannabis"] }
        } as any
      )
    ).toBe(true);
    expect(
      canOpenCannabisTool("/home/personal/tools/harvest-readiness", {}, "hide", {
        id: "grow-name-only",
        name: "Cannabis words only"
      } as any)
    ).toBe(false);
  });

  it("keeps crop identification general even when the submitted crop is cannabis", () => {
    expect(
      canOpenCannabisTool("/home/personal/tools/species-crop-id", {
        crops: ["Vegetables"]
      })
    ).toBe(true);
  });

  it("renders a stable access notice instead of redirecting a gated route", async () => {
    const { getByTestId, getByText } = await render(
      React.createElement(CannabisToolAccessNotice)
    );

    expect(getByTestId("cannabis-tool-access-notice")).toBeTruthy();
    expect(getByText("Cannabis tool access is off")).toBeTruthy();
  });
});
