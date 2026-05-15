import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import * as cdek from "@/lib/cdek";
import * as boxberry from "@/lib/boxberry";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Source = "OWN" | "CDEK" | "BOXBERRY";

// Cache CDEK responses in-memory for 1h. Saves test-API quota and avoids
// hammering on every checkout key-press.
const cache = new Map<string, { at: number; data: unknown }>();
const TTL_MS = 60 * 60 * 1000;
const CACHE_MAX_KEYS = 200;

function purgeStale() {
  const now = Date.now();
  for (const [k, v] of cache.entries()) {
    if (v.at + TTL_MS <= now) cache.delete(k);
  }
  // Hard ceiling: drop oldest entries if cache somehow grows beyond cap.
  if (cache.size > CACHE_MAX_KEYS) {
    const sorted = [...cache.entries()].sort((a, b) => a[1].at - b[1].at);
    for (let i = 0; i < cache.size - CACHE_MAX_KEYS; i++) {
      cache.delete(sorted[i][0]);
    }
  }
}

export async function GET(req: NextRequest) {
  purgeStale();
  const cityId = req.nextUrl.searchParams.get("cityId");
  const source = (req.nextUrl.searchParams.get("source") || "OWN") as Source;

  if (!cityId) {
    return NextResponse.json({ error: "cityId required" }, { status: 400 });
  }

  const city = await db.city.findUnique({
    where: { id: cityId },
    select: {
      id: true,
      name: true,
      cdekCode: true,
      boxberryCode: true,
      lat: true,
      lng: true,
    },
  });
  // Stale city in client persisted store (re-seed, soft delete) — fail soft
  // with empty points + a hint flag rather than 404. The client treats this
  // as "no points" and prompts re-selection via the city picker.
  if (!city) {
    return NextResponse.json(
      { points: [], stale: true },
      { status: 200 }
    );
  }

  if (source === "OWN") {
    const points = await db.pickupPoint.findMany({
      where: { cityId, source: "OWN", isActive: true },
      orderBy: { id: "asc" },
    });
    return NextResponse.json({ points: points.map(serialize) });
  }

  if (source === "CDEK") {
    if (!city.cdekCode) return NextResponse.json({ points: [] });
    const cacheKey = `cdek:${city.cdekCode}`;
    const hit = cache.get(cacheKey);
    if (hit && hit.at + TTL_MS > Date.now()) {
      return NextResponse.json({ points: hit.data });
    }
    try {
      const list = await cdek.getPickupPoints(city.cdekCode, {
        cityName: city.name,
        lat: city.lat,
        lng: city.lng,
      });
      const points = list.slice(0, 200).map((p) => ({
        id: `cdek-${p.code}`,
        externalCode: p.code,
        source: "CDEK" as const,
        name: p.name,
        address: p.location.address_full || p.location.address,
        latitude: p.location.latitude,
        longitude: p.location.longitude,
        schedule: p.work_time,
        phone: p.phones?.[0]?.number,
        hasCardPayment: p.have_cashless,
        hasCashOnly: p.have_cash && !p.have_cashless,
        isPostamat: p.type === "POSTAMAT",
        imageUrls: (p.office_image_list ?? []).map((img) => img.url).slice(0, 3),
      }));
      cache.set(cacheKey, { at: Date.now(), data: points });
      return NextResponse.json({ points });
    } catch (err) {
      return NextResponse.json(
        { points: [], error: err instanceof Error ? err.message : "CDEK API error" },
        { status: 200 }
      );
    }
  }

  if (source === "BOXBERRY") {
    if (!city.boxberryCode || !boxberry.isBoxberryConfigured()) {
      return NextResponse.json({ points: [] });
    }
    const cacheKey = `boxberry:${city.boxberryCode}`;
    const hit = cache.get(cacheKey);
    if (hit && hit.at + TTL_MS > Date.now()) {
      return NextResponse.json({ points: hit.data });
    }
    try {
      const list = await boxberry.getPickupPoints(city.boxberryCode);
      const points = list.slice(0, 200).map((p) => {
        const [latStr, lngStr] = (p.GPS || ",").split(",");
        return {
          id: `boxberry-${p.Code}`,
          externalCode: p.Code,
          source: "BOXBERRY" as const,
          name: p.Name,
          address: p.Address,
          latitude: Number(latStr) || 0,
          longitude: Number(lngStr) || 0,
          schedule: p.WorkShedule,
          phone: p.Phone,
          hasCardPayment: p.AcquiringTerminal === "1",
          hasCashOnly: p.AcquiringTerminal !== "1",
          isPostamat: false,
          imageUrls: [],
        };
      });
      cache.set(cacheKey, { at: Date.now(), data: points });
      return NextResponse.json({ points });
    } catch (err) {
      return NextResponse.json(
        { points: [], error: err instanceof Error ? err.message : "Boxberry API error" },
        { status: 200 }
      );
    }
  }

  return NextResponse.json({ error: "Unknown source" }, { status: 400 });
}

function serialize(p: {
  id: string;
  source: string;
  externalCode: string | null;
  name: string | null;
  address: string;
  latitude: number | null;
  longitude: number | null;
  schedule: string | null;
  phone: string | null;
  hasCardPayment: boolean;
  hasCashOnly: boolean;
  isPostamat: boolean;
  imageUrls: string[];
}) {
  return {
    id: p.id,
    externalCode: p.externalCode,
    source: p.source,
    name: p.name ?? "Пункт самовывоза",
    address: p.address,
    latitude: p.latitude ?? 0,
    longitude: p.longitude ?? 0,
    schedule: p.schedule,
    phone: p.phone,
    hasCardPayment: p.hasCardPayment,
    hasCashOnly: p.hasCashOnly,
    isPostamat: p.isPostamat,
    imageUrls: p.imageUrls,
  };
}
