import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get("q") || "").trim();

  // Far East only — see /api/geo for rationale. Search and the popular-chip
  // cloud both pull from the same FE-restricted set.
  const where = q
    ? {
        isFarEast: true,
        name: { contains: q, mode: "insensitive" as const },
      }
    : { isFarEast: true };

  const cities = await db.city.findMany({
    where,
    select: {
      id: true,
      slug: true,
      name: true,
      region: true,
      isPopular: true,
      isFarEast: true,
      cdekCode: true,
    },
    orderBy: [{ isFarEast: "desc" }, { isPopular: "desc" }, { population: "desc" }, { name: "asc" }],
    take: q ? 20 : 80,
  });

  return NextResponse.json({ cities });
}
