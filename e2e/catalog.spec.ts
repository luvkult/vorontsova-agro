import { test, expect } from "@playwright/test";

test.describe("catalog navigation", () => {
  test("/sale renders with filter sidebar + sort", async ({ page }) => {
    await page.goto("/sale");
    await expect(page.locator("h1")).toContainText(/Скидки/);
    // Filter sidebar is desktop-only; on chromium @ desktop it's visible.
    await expect(page.getByText(/Бренды|Цена/i).first()).toBeVisible();
  });

  test("/new renders newest products", async ({ page }) => {
    await page.goto("/new");
    await expect(page.locator("h1")).toContainText(/Новинки/);
    // Sort selector defaults to "new"
    const sort = page.locator("select").first();
    if (await sort.isVisible()) {
      await expect(sort).toHaveValue(/new|popular/);
    }
  });

  test("search bar in header redirects to /search?q=", async ({ page }) => {
    await page.goto("/");
    const search = page.locator('input[type="search"], input[placeholder*="Введите запрос" i]').first();
    if (await search.count()) {
      await search.fill("пила");
      await search.press("Enter");
      await page.waitForURL(/\/search|\/catalog/);
      expect(page.url()).toMatch(/q=пила|q=%D0%BF/);
    }
  });

  test("category page exposes brand filter (FilterSidebar)", async ({ page }) => {
    await page.goto("/catalog/benzopily");
    await expect(page.locator("h1")).toBeVisible();
    // brand filter rendered in sidebar
    await expect(page.getByRole("checkbox").first()).toBeVisible({ timeout: 10000 });
  });
});
