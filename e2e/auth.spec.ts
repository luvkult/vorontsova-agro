import { test, expect } from "@playwright/test";

test.describe("auth — sign-in / sign-up surface", () => {
  test("/sign-in renders email + password fields", async ({ page }) => {
    await page.goto("/sign-in");
    await expect(page.locator('input[type="email"]')).toBeVisible();
    await expect(page.locator('input[type="password"]')).toBeVisible();
  });

  test("/sign-up shows the FZ-152 personal-data consent (separate from marketing)", async ({ page }) => {
    await page.goto("/sign-up");
    const consentCheckbox = page.locator('input[name="consentPersonalData"]');
    await expect(consentCheckbox).toBeVisible();
    await expect(consentCheckbox).not.toBeChecked();
  });

  test("/sign-up rejects missing FZ-152 consent with an explicit message", async ({ page }) => {
    await page.goto("/sign-up");
    await page.locator('input[name="name"]').fill("Тестовый Пользователь");
    await page.locator('input[name="email"]').fill(`smoke-${Date.now()}@example.com`);
    await page.locator('input[name="password"]').fill("Test1234!");
    await page.getByRole("button", { name: /Создать аккаунт|Зарегистрироваться/i }).click();
    // The top-of-form alert now includes the actual issue, not the generic
    // "Проверьте корректность полей" debug message.
    const alert = page.getByText(/Без согласия|обработк/i).first();
    await expect(alert).toBeVisible({ timeout: 5000 });
  });

  test("/account behind auth — redirects unauthenticated requests", async ({ page }) => {
    const res = await page.goto("/account");
    // Either a server-side 307 redirect or a client redirect to /sign-in.
    expect([307, 200]).toContain(res?.status() ?? 200);
    await expect(page).toHaveURL(/\/sign-in/);
  });
});
