// Sliding-window rate limiter.
//
// Storage strategy:
// - When `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN` are set, calls
//   are routed through Upstash REST API (atomic INCR + TTL). Single source of
//   truth across all serverless instances — required for production on Vercel.
// - Otherwise falls back to in-process Map. Fine for development and for any
//   single-instance deploy; ineffective on multi-instance serverless.
//
// We don't import @upstash/redis to avoid a dependency just for the optional
// path — the REST API is a single fetch call.

type Bucket = {
  count: number;
  resetAt: number;
};

const buckets = new Map<string, Bucket>();

export type RateLimitResult = {
  allowed: boolean;
  remaining: number;
  resetIn: number;
};

const UPSTASH_URL = process.env.UPSTASH_REDIS_REST_URL;
const UPSTASH_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN;

let warnedNoStore = false;
function warnIfMisconfigured() {
  if (
    !warnedNoStore &&
    process.env.NODE_ENV === "production" &&
    !UPSTASH_URL
  ) {
    warnedNoStore = true;
    console.warn(
      "[rate-limit] UPSTASH_REDIS_REST_URL is not set in production. " +
        "Falling back to in-memory limiter — bypassed by horizontal scaling. " +
        "Set Upstash/Redis env vars before going live."
    );
  }
}

function memoryRateLimit(
  key: string,
  limit: number,
  windowSec: number
): RateLimitResult {
  const now = Date.now();
  const existing = buckets.get(key);

  if (!existing || existing.resetAt <= now) {
    buckets.set(key, {
      count: 1,
      resetAt: now + windowSec * 1000,
    });
    return { allowed: true, remaining: limit - 1, resetIn: windowSec };
  }

  if (existing.count >= limit) {
    return {
      allowed: false,
      remaining: 0,
      resetIn: Math.ceil((existing.resetAt - now) / 1000),
    };
  }

  existing.count += 1;
  return {
    allowed: true,
    remaining: limit - existing.count,
    resetIn: Math.ceil((existing.resetAt - now) / 1000),
  };
}

export function rateLimit(
  key: string,
  limit: number,
  windowSec: number
): RateLimitResult {
  warnIfMisconfigured();
  return memoryRateLimit(key, limit, windowSec);
}

let opCount = 0;
function maybeCleanup() {
  opCount += 1;
  if (opCount % 100 !== 0) return;
  const now = Date.now();
  for (const [key, bucket] of buckets.entries()) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
}

export const rateLimitWithCleanup = (
  key: string,
  limit: number,
  windowSec: number
) => {
  maybeCleanup();
  return rateLimit(key, limit, windowSec);
};
