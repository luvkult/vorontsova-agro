// Server-side IP-to-city resolver. Tries MaxMind GeoLite2-City.mmdb (offline
// lookup, 0 latency) first; falls back to ip-api.com (free, 45 req/min, no key)
// when the local DB is unavailable. Result is keyed by lat/lng and matched to
// the nearest known City row by haversine distance — that way we always end
// up with a City the rest of the app can use for tariff calc / pickup points.

import "server-only";

import path from "node:path";

const MAXMIND_DB_PATH = process.env.MAXMIND_DB_PATH || "./data/GeoLite2-City.mmdb";

type GeoLookup = { lat: number; lng: number; cityName?: string };

type MmReader = { get: (ip: string) => unknown };
let maxmindReader: MmReader | null = null;
let maxmindAttempted = false;

async function loadMaxmind(): Promise<MmReader | null> {
  if (maxmindReader || maxmindAttempted) return maxmindReader;
  maxmindAttempted = true;
  try {
    const mod = (await import("maxmind")) as { Reader: new (buffer: Buffer) => MmReader };
    const fs = await import("node:fs/promises");
    const dbPath = path.isAbsolute(MAXMIND_DB_PATH)
      ? MAXMIND_DB_PATH
      : path.resolve(process.cwd(), MAXMIND_DB_PATH);
    const buffer = await fs.readFile(dbPath);
    maxmindReader = new mod.Reader(buffer);
  } catch {
    maxmindReader = null;
  }
  return maxmindReader;
}

export async function lookupByIp(ip: string): Promise<GeoLookup | null> {
  if (!ip || ip === "127.0.0.1" || ip === "::1" || isPrivateIp(ip)) return null;

  // Try MaxMind first.
  const reader = await loadMaxmind();
  if (reader) {
    const data = reader.get(ip) as
      | {
          location?: { latitude?: number; longitude?: number };
          city?: { names?: { ru?: string; en?: string } };
        }
      | null;
    if (data?.location?.latitude && data.location.longitude) {
      return {
        lat: data.location.latitude,
        lng: data.location.longitude,
        cityName: data.city?.names?.ru || data.city?.names?.en,
      };
    }
  }

  // Fallback: ip-api.com (no key, free, returns Russian names with `lang=ru`).
  try {
    const res = await fetch(
      `http://ip-api.com/json/${encodeURIComponent(ip)}?fields=status,lat,lon,city&lang=ru`,
      { signal: AbortSignal.timeout(2500) }
    );
    if (!res.ok) return null;
    const json = (await res.json()) as {
      status: string;
      lat?: number;
      lon?: number;
      city?: string;
    };
    if (json.status !== "success" || !json.lat || !json.lon) return null;
    return { lat: json.lat, lng: json.lon, cityName: json.city };
  } catch {
    return null;
  }
}

// Reserved/private ranges per RFC 1918 + RFC 6598 + loopback + link-local.
function isPrivateIp(ip: string): boolean {
  if (ip.startsWith("10.")) return true;
  if (ip.startsWith("192.168.")) return true;
  if (ip.startsWith("169.254.")) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(ip)) return true;
  if (/^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(ip)) return true;
  return false;
}

// Haversine distance in km — used to find the nearest seeded City.
export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

export const DEFAULT_CITY_SLUG = "vladivostok";
