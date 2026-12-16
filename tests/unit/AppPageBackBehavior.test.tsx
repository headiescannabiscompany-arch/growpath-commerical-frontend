import React from "react";
import { Text } from "react-native";
import { render } from "@testing-library/react-native";

import AppPage from "@/components/layout/AppPage";

jest.mock("@/components/nav/BackButton", () => {
  const React = require("react");
  const { Text } = require("react-native");
  return function MockBackButton(props: { fallbackHref?: string }) {
    return <Text>Shared Back {props.fallbackHref || "default"}</Text>;
  };
});

jest.mock("@/components/feed/FeedBanner", () => () => null);
jest.mock("@/components/feed/FeedRail", () => () => null);

jest.mock("@/entitlements", () => ({
  useEntitlements: () => ({
    mode: "commercial",
    plan: "commercial"
  })
}));

jest.mock("@/utils/feedPolicy", () => ({
  getFeedPolicy: () => ({ slots: 0 }),
  getFeedBannerPolicy: () => ({
    top: false,
    middle: false,
    bottom: false,
    slotsByPlacement: { top: 0, middle: 0, bottom: 0 },
    railMode: "compact"
  })
}));

describe("AppPage back behavior", () => {
  it("shows the shared back button on workspace root pages", async () => {
    const screen = await render(
      <AppPage routeKey="commercial-products">
        <Text>Products root</Text>
      </AppPage>
    );

    expect(screen.getByText("Shared Back /account/workspace")).toBeTruthy();
    expect(screen.getByText("Products root")).toBeTruthy();
  });

  it("shows the shared back button on the commercial dashboard", async () => {
    const screen = await render(
      <AppPage routeKey="commercial_home">
        <Text>Commercial dashboard</Text>
      </AppPage>
    );

    expect(screen.getByText("Shared Back /account/workspace")).toBeTruthy();
    expect(screen.getByText("Commercial dashboard")).toBeTruthy();
  });

  it("shows the shared back button on commercial orders root page", async () => {
    const screen = await render(
      <AppPage routeKey="orders">
        <Text>Orders root</Text>
      </AppPage>
    );

    expect(screen.getByText("Shared Back /account/workspace")).toBeTruthy();
    expect(screen.getByText("Orders root")).toBeTruthy();
  });

  it("shows the shared back button on the canonical evidence-runs root page", async () => {
    const screen = await render(
      <AppPage routeKey="commercial-evidence-runs">
        <Text>Evidence runs root</Text>
      </AppPage>
    );

    expect(screen.getByText("Shared Back /account/workspace")).toBeTruthy();
    expect(screen.getByText("Evidence runs root")).toBeTruthy();
  });

  it("shows the shared back button on nested pages by default", async () => {
    const screen = await render(
      <AppPage routeKey="commercial-product-detail">
        <Text>Product detail</Text>
      </AppPage>
    );

    expect(screen.getByText("Shared Back /account/workspace")).toBeTruthy();
    expect(screen.getByText("Product detail")).toBeTruthy();
  });

  it("passes nested fallback destinations into the shared back button", async () => {
    const screen = await render(
      <AppPage
        routeKey="commercial-product-detail"
        backFallbackHref="/home/commercial/products"
      >
        <Text>Product detail</Text>
      </AppPage>
    );

    expect(screen.getByText("Shared Back /home/commercial/products")).toBeTruthy();
  });

  it("shows the shared back button on commercial create pages", async () => {
    const productScreen = await render(
      <AppPage routeKey="commercial-product-create">
        <Text>Create product</Text>
      </AppPage>
    );
    expect(productScreen.getByText("Shared Back /account/workspace")).toBeTruthy();

    const evidenceRunScreen = await render(
      <AppPage routeKey="commercial-evidence-run-create">
        <Text>Create evidence run</Text>
      </AppPage>
    );
    expect(evidenceRunScreen.getByText("Shared Back /account/workspace")).toBeTruthy();
  });
});
