import { expect, test } from "@playwright/test";

for (const viewport of [
  { width: 320, height: 720 },
  { width: 390, height: 844 },
  { width: 1280, height: 850 }
]) {
  test(`Updates keeps keyboard focus visible when Overview returns at ${viewport.width}px`, async ({
    page
  }) => {
    await page.setViewportSize(viewport);
    await page.goto("/updates");
    const overview = page.getByRole("tab", { name: "Overview", exact: true });
    const courses = page.getByRole("tab", { name: "Courses", exact: true });
    await expect(overview).toHaveAttribute("aria-selected", "true");

    // Keep the latest note open so returning to Overview moves the entire tab list.
    const latest = page.getByRole("button", { expanded: false }).first();
    await latest.click();
    await expect(page.getByRole("button", { expanded: true })).toHaveCount(1);
    await courses.click();
    await expect(courses).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("Tab");
    const history = page.getByRole("button", { name: /Courses detailed history/ });
    await expect(history).toBeFocused();
    await page.keyboard.press("Space");
    await expect(history).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.press("Shift+Tab");
    await expect(courses).toBeFocused();
    await page.keyboard.press("Home");
    await expect(overview).toHaveAttribute("aria-selected", "true");
    await expect(overview).toBeFocused();
    await expect(overview).toBeInViewport({ ratio: 0.99 });

    await page.keyboard.press("ArrowRight");
    const inventory = page.getByRole("tab", { name: "Inventory", exact: true });
    await expect(inventory).toBeFocused();
    await expect(inventory).toBeInViewport({ ratio: 0.99 });
    await page.keyboard.press("ArrowLeft");
    await expect(overview).toBeFocused();
    await expect(overview).toBeInViewport({ ratio: 0.99 });
  });
}
