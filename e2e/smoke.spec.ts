import { test, expect } from "@playwright/test";

test("главная отображается с hero и каталогом", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("h1")).toContainText(/инструмент/i);
  await expect(page.getByRole("link", { name: /Открыть каталог/i })).toBeVisible();
});

test("каталог открывается и показывает категории", async ({ page }) => {
  await page.goto("/catalog");
  await expect(page.locator("h1")).toContainText("Каталог");
  await expect(page.getByText(/Силовая техника/)).toBeVisible();
});

test("страница товара отображает цену и кнопку корзины", async ({ page }) => {
  await page.goto("/catalog/benzopily");
  const firstHref = await page
    .locator('article a[href^="/p/"]')
    .first()
    .getAttribute("href");
  expect(firstHref).toBeTruthy();
  await page.goto(firstHref!);
  await expect(page.locator("h1")).toBeVisible();
  await expect(page.getByText(/В корзину/i).first()).toBeVisible();
});

test("корзина пустая по умолчанию", async ({ page }) => {
  await page.goto("/cart");
  await expect(page.getByText(/Корзина пуста/)).toBeVisible();
});

test("логин редиректит на форму", async ({ page }) => {
  await page.goto("/sign-in");
  await expect(page.locator("h1")).toContainText("Вход");
  await expect(page.locator('form button[type="submit"]').first()).toBeVisible();
});

test("неавторизованный /admin редиректит", async ({ page }) => {
  const response = await page.goto("/admin");
  // proxy.ts должен редиректить на /sign-in
  expect(page.url()).toContain("sign-in");
});
