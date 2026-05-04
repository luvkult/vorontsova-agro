import type { MetadataRoute } from "next";
import { db } from "@/lib/db";
import { SITE } from "@/lib/site";

// Sitemap is treated as a daily build artefact: ISR caches the result for 24h.
// Without this every crawler hit (Yandex/Google can hit 1-10/min) executes
// two full-table scans against products + categories.
export const revalidate = 86400;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = SITE.url;
  // Build-time prerender runs before the runtime DB exists; ISR refresh
  // at request time will populate product/category entries on first hit.
  let products: { slug: string; updatedAt: Date }[] = [];
  let categories: { slug: string; updatedAt: Date }[] = [];
  try {
    [products, categories] = await Promise.all([
      db.product.findMany({
        where: { isActive: true, deletedAt: null },
        select: { slug: true, updatedAt: true },
      }),
      db.category.findMany({
        where: { isActive: true },
        select: { slug: true, updatedAt: true },
      }),
    ]);
  } catch {
    // Swallow — return static pages only.
  }

  const staticPages: MetadataRoute.Sitemap = [
    { url: `${base}/`, priority: 1, changeFrequency: "daily" },
    { url: `${base}/catalog`, priority: 0.9, changeFrequency: "daily" },
    { url: `${base}/about`, priority: 0.5 },
    { url: `${base}/delivery`, priority: 0.7 },
    { url: `${base}/warranty`, priority: 0.5 },
    { url: `${base}/contacts`, priority: 0.6 },
    { url: `${base}/privacy`, priority: 0.3 },
    { url: `${base}/offer`, priority: 0.3 },
  ];

  const productEntries: MetadataRoute.Sitemap = products.map((p) => ({
    url: `${base}/p/${p.slug}`,
    lastModified: p.updatedAt,
    changeFrequency: "weekly",
    priority: 0.8,
  }));

  const categoryEntries: MetadataRoute.Sitemap = categories.map((c) => ({
    url: `${base}/catalog/${c.slug}`,
    lastModified: c.updatedAt,
    changeFrequency: "daily",
    priority: 0.7,
  }));

  return [...staticPages, ...categoryEntries, ...productEntries];
}
