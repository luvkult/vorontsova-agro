// IP whitelist for YooKassa webhook callbacks.
// Source: https://yookassa.ru/developers/using-api/webhooks#ip
// IP-whitelisting is the official YooKassa recommendation — they don't sign
// webhook bodies. Block any POST that comes from outside these ranges.
const ALLOWLIST_V4_RANGES: ReadonlyArray<readonly [string, number]> = [
  ["185.71.76.0", 27],
  ["185.71.77.0", 27],
  ["77.75.153.0", 25],
  ["77.75.154.128", 25],
  ["77.75.156.11", 32],
  ["77.75.156.35", 32],
];

function ipv4ToInt(ip: string): number | null {
  const parts = ip.split(".");
  if (parts.length !== 4) return null;
  let n = 0;
  for (const p of parts) {
    const x = Number(p);
    if (!Number.isInteger(x) || x < 0 || x > 255) return null;
    n = (n << 8) + x;
  }
  return n >>> 0;
}

function inV4Cidr(ip: string, base: string, prefix: number): boolean {
  const ipN = ipv4ToInt(ip);
  const baseN = ipv4ToInt(base);
  if (ipN === null || baseN === null) return false;
  if (prefix === 0) return true;
  const mask = (~0 << (32 - prefix)) >>> 0;
  return (ipN & mask) === (baseN & mask);
}

export function isYooKassaIp(ip: string): boolean {
  // IPv6: YooKassa publishes 2a02:5180::/32. Conservative — accept any address
  // in that prefix without full IPv6 parsing.
  if (ip.startsWith("2a02:5180:") || ip.startsWith("2a02:5180::"))
    return true;
  return ALLOWLIST_V4_RANGES.some(([base, prefix]) =>
    inV4Cidr(ip, base, prefix)
  );
}

export function extractClientIp(headers: Headers): string {
  // Prefer the platform-signed header on Vercel — `x-forwarded-for` is set
  // by the deploy proxy but can be forged when running behind a different
  // proxy that doesn't strip it. `x-vercel-forwarded-for` is set by Vercel's
  // edge and cannot be spoofed by external clients.
  const vercel = headers.get("x-vercel-forwarded-for");
  if (vercel) return vercel.split(",")[0]!.trim();
  const xff = headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0]!.trim();
  return headers.get("x-real-ip") ?? "";
}
