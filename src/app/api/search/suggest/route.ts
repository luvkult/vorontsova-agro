import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { rateLimitWithCleanup } from "@/lib/rate-limit";
import { extractClientIp } from "@/lib/yookassa-webhook-guard";

export const dynamic = "force-dynamic";

const MIN_QUERY = 2;

const POPULAR_QUERIES = [
  "Бензопила",
  "Мотоблок",
  "Теплица",
  "Секатор Fiskars",
  "Триммер",
  "Удобрение",
  "Газонокосилка",
  "Шуруповёрт Makita",
  "Семена огурцов",
];

export async function GET(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get("q") ?? "").trim();

  if (!q) {
    return NextResponse.json({
      query: "",
      popular: POPULAR_QUERIES,
      products: [],
      categories: [],
      brands: [],
    });
  }
  // Below 2 chars the search runs three full-table ILIKEs that match almost
  // everything — a cheap DoS vector. Reject before hitting the DB.
  if (q.length < MIN_QUERY) {
    return NextResponse.json({
      query: q,
      popular: [],
      products: [],
      categories: [],
      brands: [],
    });
  }
  // 60 search-suggest hits per minute per IP — well above any human typing
  // speed but stops automated scrapers/DoS.
  const ip = extractClientIp(req.headers) || "unknown";
  const rl = rateLimitWithCleanup(`suggest:${ip}`, 60, 60);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Слишком много запросов" },
      { status: 429 }
    );
  }

  const [products, categories, brands] = await Promise.all([
    db.product.findMany({
      where: {
        isActive: true,
        deletedAt: null,
        OR: [
          { name: { contains: q, mode: "insensitive" } },
          { sku: { contains: q, mode: "insensitive" } },
          { shortDesc: { contains: q, mode: "insensitive" } },
        ],
      },
      take: 6,
      orderBy: [{ isHit: "desc" }, { ratingAvg: "desc" }],
      select: {
        id: true,
        slug: true,
        name: true,
        basePrice: true,
        comparePrice: true,
        brand: { select: { name: true } },
        images: {
          where: { isPrimary: true },
          take: 1,
          select: { url: true },
        },
      },
    }),
    db.category.findMany({
      where: {
        isActive: true,
        name: { contains: q, mode: "insensitive" },
      },
      take: 4,
      select: { name: true, slug: true },
    }),
    db.brand.findMany({
      where: {
        isActive: true,
        name: { contains: q, mode: "insensitive" },
      },
      take: 3,
      select: { name: true, slug: true },
    }),
  ]);

  const suggested = POPULAR_QUERIES.filter((p) =>
    p.toLowerCase().startsWith(q.toLowerCase())
  ).slice(0, 4);

  return NextResponse.json({
    query: q,
    popular: suggested,
    products,
    categories,
    brands,
  });
}
