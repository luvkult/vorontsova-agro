import "server-only";

import crypto from "node:crypto";
import { db } from "@/lib/db";

// HMAC-signed guest token. Bound to (ticketId, guestEmail) — knowing the email
// alone is not enough to read the stream / post messages. The server signs on
// ticket creation and the client stores the token alongside ticketId in
// localStorage. Compared with `timingSafeEqual` to avoid leak via wall-clock.
const TOKEN_SECRET = process.env.AUTH_SECRET ?? "dev-fallback-please-set-AUTH_SECRET";

export function signGuestToken(ticketId: string, email: string): string {
  return crypto
    .createHmac("sha256", TOKEN_SECRET)
    .update(`${ticketId}:${email.toLowerCase()}`)
    .digest("hex")
    .slice(0, 40); // 160-bit truncation, more than enough collision-resistance
}

export function verifyGuestToken(
  ticketId: string,
  email: string,
  token: string | undefined | null
): boolean {
  if (!token) return false;
  const expected = signGuestToken(ticketId, email);
  if (token.length !== expected.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(token));
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Ticket numbering — same atomic-counter approach as Order numbers.
// SUP-2026-00001, monotonic per-year, never gaps under concurrent inserts.
// ---------------------------------------------------------------------------
export async function nextTicketNumber(): Promise<string> {
  const year = new Date().getFullYear();
  const counter = await db.supportTicketCounter.upsert({
    where: { year },
    create: { year, lastNumber: 1 },
    update: { lastNumber: { increment: 1 } },
  });
  return `SUP-${year}-${String(counter.lastNumber).padStart(5, "0")}`;
}

// ---------------------------------------------------------------------------
// SSE broker — process-wide pub/sub. Each connected client (customer thread,
// admin dashboard) subscribes to a channel. New messages are published from
// support actions and fan-out to all subscribers.
//
// In-memory only — fine for a single Node process (which we have on the VPS).
// For multi-instance deployments swap for Redis pub/sub or Postgres LISTEN.
// ---------------------------------------------------------------------------

type Subscriber = (event: string) => void;

const subscribers = new Map<string, Set<Subscriber>>();

export function subscribe(channel: string, fn: Subscriber): () => void {
  let set = subscribers.get(channel);
  if (!set) {
    set = new Set();
    subscribers.set(channel, set);
  }
  set.add(fn);
  return () => {
    set!.delete(fn);
    if (set!.size === 0) subscribers.delete(channel);
  };
}

export function publish(channel: string, payload: unknown): void {
  const set = subscribers.get(channel);
  if (!set) return;
  const event = `data: ${JSON.stringify(payload)}\n\n`;
  for (const fn of set) {
    try {
      fn(event);
    } catch {
      // Subscriber errored — drop it on next iteration.
    }
  }
}

// Channel keys.
export function ticketChannel(ticketId: string): string {
  return `support:ticket:${ticketId}`;
}

export const ADMIN_CHANNEL = "support:admin";

// ---------------------------------------------------------------------------
// SSE response helper. Wraps a stream that emits keep-alive pings every 25s
// (proxies kill idle connections after 60s).
// ---------------------------------------------------------------------------
export function sseResponse(opts: {
  onConnect?: (send: (event: string) => void) => void | (() => void);
}): Response {
  const stream = new ReadableStream({
    start(controller) {
      const encoder = new TextEncoder();
      const send = (event: string) => {
        try {
          controller.enqueue(encoder.encode(event));
        } catch {
          // closed
        }
      };
      send(": connected\n\n");
      const cleanup = opts.onConnect?.(send);
      const ping = setInterval(() => send(": ping\n\n"), 25_000);
      return () => {
        clearInterval(ping);
        if (typeof cleanup === "function") cleanup();
      };
    },
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
