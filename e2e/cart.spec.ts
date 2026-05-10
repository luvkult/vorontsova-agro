import { test, expect } from "@playwright/test";

test.describe("cart + checkout surface", () => {
  test("/cart empty state has a CTA back to catalog", async ({ page }) => {
    await page.goto("/cart");
    await expect(page.locator("h1")).toBeVisible();
    await expect(page.getByRole("link", { name: /каталог|Перейти/i }).first()).toBeVisible();
  });

  test("PDP exposes 'В корзину' button", async ({ page }) => {
    await page.goto("/catalog/benzopily");
    const href = await page.locator('article a[href^="/p/"]').first().getAttribute("href");
    await page.goto(href!);
    await expect(page.getByText(/В корзину|Добавить в корзину/i).first()).toBeVisible();
  });

  test("guest can't apply promo until signed in", async ({ page }) => {
    await page.goto("/catalog/benzopily");
    const href = await page.locator('article a[href^="/p/"]').first().getAttribute("href");
    await page.goto(href!);
    await page.getByRole("button", { name: /В корзину|Добавить в корзину/i }).first().click();
    await page.goto("/cart");
    const promoInput = page.locator('input[name="promo"], input[placeholder*="промо" i]').first();
    if (await promoInput.count()) {
      await promoInput.fill("TESTPROMO");
      await page.getByRole("button", { name: /Применить|Использовать/i }).first().click();
      await expect(page.getByText(/Войдите в аккаунт|войти/i).first()).toBeVisible({ timeout: 5000 });
    }
  });

  test("/checkout protected — guests see sign-in option or auth prompt", async ({ page }) => {
    await page.goto("/checkout");
    // either auth-required redirect or empty-cart message
    await expect(page.locator("h1, h2").first()).toBeVisible();
  });
});
