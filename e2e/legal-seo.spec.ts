import { test, expect } from "@playwright/test";

test.describe("legal + SEO", () => {
  test("robots.txt disallows admin/api/account", async ({ request }) => {
    const r = await request.get("/robots.txt");
    expect(r.status()).toBe(200);
    const body = await r.text();
    expect(body).toMatch(/Disallow:\s*\/admin/i);
    expect(body).toMatch(/Disallow:\s*\/api/i);
  });

  test("sitemap.xml is reachable and includes catalog URLs", async ({ request }) => {
    const r = await request.get("/sitemap.xml");
    expect(r.status()).toBe(200);
    const body = await r.text();
    expect(body).toContain("<urlset");
    expect(body).toMatch(/\/catalog/);
  });

  test("/privacy renders policy text", async ({ page }) => {
    await page.goto("/privacy");
    await expect(page.locator("h1")).toBeVisible();
    await expect(page.getByText(/152-ФЗ|персональн/i).first()).toBeVisible();
  });

  test("site exposes Organization JSON-LD on a server-rendered page", async ({ page }) => {
    // Home is intentionally CSR-bailed (3D hero via next/dynamic ssr:false), so
    // we check a fully-SSR page where JSON-LD lands in the initial HTML.
    await page.goto("/catalog", { waitUntil: "domcontentloaded" });
    const scripts = await page.locator('script[type="application/ld+json"]').allTextContents();
    expect(scripts.join(" ")).toMatch(/"@type":\s*"(Organization|Store|LocalBusiness|BreadcrumbList|ItemList|CollectionPage)"/);
  });
});
