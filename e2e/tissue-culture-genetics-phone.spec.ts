import { expect, test } from "@playwright/test";

test("Personal Tissue Culture offers and reopens an owned genetics entry at 390 px", async ({
  page,
  baseURL
}) => {
  const origin = new URL(baseURL!).origin;
  const id = "507f1f77bcf86cd799439011";
  const growId = "507f1f77bcf86cd799439012";
  const runId = "507f1f77bcf86cd799439013";
  const title = "Synthetic owned genetics entry for phone review";
  const item = {
    id,
    title,
    payload: { catalog: "cannabis", kind: "genetics_catalog_entry", schemaVersion: 1 }
  };
  const toolRun = {
    id: runId,
    growId,
    toolType: "tissue_culture",
    inputs: { linkedGeneticsRecordId: id },
    outputs: { projectName: "Synthetic batch" }
  };
  const context = {
    mode: "personal",
    plan: "pro",
    subscriptionStatus: "active",
    capabilities: { GROWS_PERSONAL_VIEW: true },
    limits: {}
  };
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    localStorage.setItem("auth_token_v1", "synthetic-tc-test");
    localStorage.setItem("seenOnboardingCarousel", "true");
    localStorage.setItem("seenAppIntro", "true");
    Object.assign(window, { global: window });
  });
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin && url.origin !== "http://localhost:5002") {
      return route.abort();
    }
    if (!url.pathname.startsWith("/api/")) return route.continue();
    const headers = {
      "access-control-allow-origin": origin,
      "access-control-allow-headers":
        route.request().headers()["access-control-request-headers"] ||
        "authorization, content-type",
      "access-control-allow-methods": "GET, OPTIONS"
    };
    if (route.request().method() === "OPTIONS") {
      return route.fulfill({ status: 204, headers });
    }
    if (route.request().method() !== "GET") return route.abort();
    let json: unknown = {};
    if (["/api/me", "/api/auth/me"].includes(url.pathname)) {
      json = {
        user: {
          id,
          email: "tc-fixture@example.test",
          emailVerified: true,
          plan: "pro",
          subscriptionStatus: "active",
          cannabisVisibility: "show"
        },
        ctx: context
      };
    } else if (url.pathname === "/api/personal/grows") {
      json = { grows: [{ id: growId, name: "Synthetic grow", cropTypes: ["cannabis"] }] };
    } else if (url.pathname === "/api/personal/plants") {
      json = { plants: [] };
    } else if (url.pathname === "/api/growpath-modules") {
      json = { items: [item] };
    } else if (url.pathname === `/api/growpath-modules/${id}`) {
      json = { item };
    } else if (url.pathname === "/api/tools") {
      json = { tools: [toolRun], items: [toolRun] };
    } else if (url.pathname === `/api/tools/runs/${runId}`) {
      json = { toolRun };
    }
    return route.fulfill({ json, headers });
  });
  await page.goto(`/home/personal/tools/tissue-culture?growId=${growId}`);
  const choice = page.getByRole("radio", { name: new RegExp(title) });
  await choice.click();
  await expect(choice).toHaveAttribute("aria-checked", "true");
  expect(
    await choice.evaluate((element) => element.getBoundingClientRect().right)
  ).toBeLessThanOrEqual(390);

  await page.goto(`/home/personal/tools/saved-runs?toolRunId=${runId}`);
  const resolved = page.getByText(`Linked genetics: ${title}`, { exact: true });
  await expect(resolved).toBeVisible();
  expect(
    await resolved.evaluate((element) => element.getBoundingClientRect().right)
  ).toBeLessThanOrEqual(390);
});
