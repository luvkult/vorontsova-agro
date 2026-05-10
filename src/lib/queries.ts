import { cache } from "react";
import { unstable_cache } from "next/cache";
import { db } from "@/lib/db";

const PRODUCT_INCLUDE = {
  brand: { select: { name: true, slug: true } },
  category: { select: { name: true } },
  images: { where: { isPrimary: true }, take: 1 },
  variants: { take: 1, select: { stock: true } },
} as const;

// All three home-page sections cache for 5 minutes with the `products` tag
// — admin product edits should `revalidateTag("products")` afterwards. This
// turns repeated home renders from N db queries into a single one per cycle.
// "Самое популярное" — rolling 30-day bestseller rail (Amazon/WB/Ozon
// convention). Ranks by `salesLast30d` first so retired or out-of-trend SKUs
// don't squat on the homepage indefinitely. Lifetime `salesCount` and rating
// break ties (so brand-new launches aren't penalised when they have zero
// 30-day sales but solid lifetime numbers from import seed).
export const getHitProducts = (limit = 4) =>
  unstable_cache(
    async () =>
      db.product.findMany({
        where: { isActive: true, deletedAt: null },
        take: limit,
        orderBy: [
          { salesLast30d: "desc" },
          { salesCount: "desc" },
          { ratingAvg: "desc" },
        ],
        include: PRODUCT_INCLUDE,
      }),
    ["hit-products", String(limit)],
    { revalidate: 300, tags: ["products"] }
  )();

// "Только что в продаже" — newest SKUs ranked by createdAt, scoped to the
// last 90 days so the rail stays fresh. Tie-break by salesLast30d so a
// recently-added bestseller floats above zero-sales releases of the same
// day.
const NEW_WINDOW_DAYS = 90;
export const getNewProducts = (limit = 4) =>
  unstable_cache(
    async () => {
      const since = new Date(Date.now() - NEW_WINDOW_DAYS * 24 * 3600 * 1000);
      return db.product.findMany({
        where: {
          isActive: true,
          deletedAt: null,
          createdAt: { gte: since },
        },
        take: limit,
        orderBy: [{ createdAt: "desc" }, { salesLast30d: "desc" }],
        include: PRODUCT_INCLUDE,
      });
    },
    ["new-products", String(limit)],
    { revalidate: 300, tags: ["products"] }
  )();

export const getFeaturedProducts = (limit = 6) =>
  unstable_cache(
    async () =>
      db.product.findMany({
        where: { isActive: true, isFeatured: true, deletedAt: null },
        take: limit,
        orderBy: { createdAt: "desc" },
        include: PRODUCT_INCLUDE,
      }),
    ["featured-products", String(limit)],
    { revalidate: 300, tags: ["products"] }
  )();

// Wrapped with `unstable_cache` (revalidate=600s) — categories barely change
// and this is the home/catalog index N+1 hot path. Tag-invalidate via
// `revalidateTag("categories")` after admin edits.
export const getRootCategories = unstable_cache(
  async () => {
    const cats = await db.category.findMany({
      where: { isActive: true, parentId: null },
      orderBy: { sortOrder: "asc" },
      include: {
        _count: { select: { products: true, children: true } },
        children: {
          where: { isActive: true },
          orderBy: { sortOrder: "asc" },
          select: {
            id: true,
            slug: true,
            name: true,
            sortOrder: true,
            _count: { select: { products: true } },
          },
        },
      },
    });

    // Single groupBy across the whole product table replaces the N×count
    // round-trips that the previous implementation issued.
    const allCategoryIds = cats.flatMap((c) => [
      c.id,
      ...c.children.map((ch) => ch.id),
    ]);
    const productCounts = await db.product.groupBy({
      by: ["categoryId"],
      where: {
        isActive: true,
        deletedAt: null,
        categoryId: { in: allCategoryIds },
      },
      _count: { _all: true },
    });
    const countByCategoryId = new Map(
      productCounts.map((row) => [row.categoryId, row._count._all])
    );

    return cats.map((c) => {
      const direct = countByCategoryId.get(c.id) ?? 0;
      const fromChildren = c.children.reduce(
        (s, ch) => s + (countByCategoryId.get(ch.id) ?? 0),
        0
      );
      return { ...c, productsCount: direct + fromChildren };
    });
  },
  ["root-categories-with-counts"],
  { revalidate: 600, tags: ["categories"] }
);

export const getCategoryBySlug = cache(async (slug: string) => {
  return db.category.findUnique({
    where: { slug },
    include: {
      parent: true,
      children: {
        where: { isActive: true },
        orderBy: { sortOrder: "asc" },
        include: { _count: { select: { products: true } } },
      },
    },
  });
});

// React `cache()` dedups within a single request — `generateMetadata` and the
// page render both call this, but the underlying query runs only once per
// request. Without it, the unbounded include below executed twice per PDP.
export const getProductBySlug = cache(async (slug: string) => {
  return db.product.findUnique({
    where: { slug },
    include: {
      brand: true,
      category: { include: { parent: true } },
      images: { orderBy: { sortOrder: "asc" } },
      variants: {
        where: { isActive: true },
        include: {
          attributeValues: {
            include: { value: { include: { attribute: true } } },
          },
        },
      },
      attributes: {
        include: { attribute: true, value: true },
      },
      reviews: {
        where: { isApproved: true },
        orderBy: { createdAt: "desc" },
        take: 6,
        include: {
          images: {
            orderBy: { sortOrder: "asc" },
            select: {
              id: true,
              fullKey: true,
              thumbKey: true,
              width: true,
              height: true,
            },
          },
        },
      },
    },
  });
});

export async function getRelatedProducts(
  categoryId: string,
  excludeId: string,
  limit = 4
) {
  return db.product.findMany({
    where: {
      categoryId,
      isActive: true,
      deletedAt: null,
      NOT: { id: excludeId },
    },
    take: limit,
    orderBy: { ratingAvg: "desc" },
    include: PRODUCT_INCLUDE,
  });
}

export type CatalogFilters = {
  categorySlug?: string;
  brand?: string[];
  minPrice?: number;
  maxPrice?: number;
  inStock?: boolean;
  query?: string; // free-text search across name / shortDesc / sku
  sort?: "popular" | "price-asc" | "price-desc" | "new" | "rating";
  // Only items with a compareAtPrice (a discount) — used by /sale.
  onSale?: boolean;
  page?: number;
  perPage?: number;
};

export async function getCatalog(filters: CatalogFilters) {
  const perPage = filters.perPage ?? 24;
  const page = Math.max(1, filters.page ?? 1);

  const category = filters.categorySlug
    ? await db.category.findUnique({
        where: { slug: filters.categorySlug },
      })
    : null;

  // Include subcategory IDs when a root category is selected.
  let categoryIds: string[] | undefined;
  if (category) {
    const children = await db.category.findMany({
      where: { parentId: category.id },
      select: { id: true },
    });
    categoryIds = [category.id, ...children.map((c) => c.id)];
  }

  const trimmedQuery = filters.query?.trim();
  const where = {
    isActive: true,
    deletedAt: null,
    ...(categoryIds ? { categoryId: { in: categoryIds } } : {}),
    ...(filters.brand && filters.brand.length > 0
      ? { brand: { slug: { in: filters.brand } } }
      : {}),
    ...(filters.minPrice !== undefined || filters.maxPrice !== undefined
      ? {
          basePrice: {
            ...(filters.minPrice !== undefined ? { gte: filters.minPrice } : {}),
            ...(filters.maxPrice !== undefined ? { lte: filters.maxPrice } : {}),
          },
        }
      : {}),
    ...(trimmedQuery && trimmedQuery.length >= 2
      ? {
          OR: [
            { name: { contains: trimmedQuery, mode: "insensitive" as const } },
            { shortDesc: { contains: trimmedQuery, mode: "insensitive" as const } },
            { sku: { contains: trimmedQuery, mode: "insensitive" as const } },
          ],
        }
      : {}),
    ...(filters.onSale ? { compareAtPrice: { not: null } } : {}),
  };

  const orderBy = (() => {
    switch (filters.sort) {
      case "price-asc":
        return { basePrice: "asc" as const };
      case "price-desc":
        return { basePrice: "desc" as const };
      case "new":
        return { createdAt: "desc" as const };
      case "rating":
        return { ratingAvg: "desc" as const };
      case "popular":
      default:
        return { salesCount: "desc" as const };
    }
  })();

  // Bounds for the category (ignoring price filters, but respecting brand/category)
  // so the slider always shows the full available range for the user's other choices.
  const boundsWhere = { ...where };
  if ("basePrice" in boundsWhere) delete (boundsWhere as Record<string, unknown>).basePrice;

  const [items, total, priceBounds] = await Promise.all([
    db.product.findMany({
      where,
      orderBy,
      skip: (page - 1) * perPage,
      take: perPage,
      include: {
        brand: { select: { name: true, slug: true } },
        category: { select: { name: true } },
        images: { where: { isPrimary: true }, take: 1 },
        variants: { select: { stock: true } },
      },
    }),
    db.product.count({ where }),
    db.product.aggregate({
      where: boundsWhere,
      _min: { basePrice: true },
      _max: { basePrice: true },
    }),
  ]);

  return {
    items,
    total,
    page,
    perPage,
    totalPages: Math.ceil(total / perPage),
    category,
    priceMin: priceBounds._min.basePrice ?? 0,
    priceMax: priceBounds._max.basePrice ?? 0,
  };
}

export const getAllBrands = unstable_cache(
  async () =>
    db.brand.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
    }),
  ["all-brands"],
  { revalidate: 3600, tags: ["brands"] }
);
