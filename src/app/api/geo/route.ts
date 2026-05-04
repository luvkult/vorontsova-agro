import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { DEFAULT_CITY_SLUG, distanceKm, lookupByIp } from "@/lib/geo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]!.trim();
  const real = req.headers.get("x-real-ip");
  if (real) return real.trim();
  return "";
}

// Far East-only delivery zone for ИП Воронцова. Geo lookups outside the
// FE region snap to the regional default (Vladivostok) — visitors from
// Moscow / Novosibirsk shouldn't see those cities pre-selected because the
// shop doesn't ship there.
const MAX_MATCH_DISTANCE_KM = 1000;

export async function GET(req: NextRequest) {
  const ip = getClientIp(req);
  const lookup = await lookupByIp(ip);

  // Restrict the candidate set to Far East cities. ~50 entries covering
  // Приморье / Хабаровский / Амурская / Сахалин / Камчатка / Магадан /
  // Чукотка / Якутия / ЕАО / Бурятия / Забайкалье — fits in memory.
  const cities = await db.city.findMany({
    where: { lat: { not: null }, lng: { not: null }, isFarEast: true },
    select: {
      id: true,
      slug: true,
      name: true,
      region: true,
      lat: true,
      lng: true,
      cdekCode: true,
      isFarEast: true,
    },
  });

  if (lookup && cities.length > 0) {
    let best: typeof cities[number] | null = null;
    let bestDist = Infinity;
    for (const c of cities) {
      if (c.lat == null || c.lng == null) continue;
      const d = distanceKm(lookup, { lat: c.lat, lng: c.lng });
      if (d < bestDist) {
        bestDist = d;
        best = c;
      }
    }
    // Far East spans ~3000km west-to-east; raise the snap radius accordingly
    // (small populated FE settlements are sparse). Beyond 1000km we treat
    // the visitor as out-of-region and pin to Vladivostok.
    if (best && bestDist < MAX_MATCH_DISTANCE_KM) {
      return NextResponse.json({
        detected: true,
        city: { ...best, distanceKm: Math.round(bestDist) },
        source: lookup.cityName ? "ip-api" : "geo-coords",
      });
    }
  }

  const fallback = cities.find((c) => c.slug === DEFAULT_CITY_SLUG) ?? cities[0] ?? null;
  return NextResponse.json({
    detected: false,
    city: fallback,
    source: "default",
  });
}
