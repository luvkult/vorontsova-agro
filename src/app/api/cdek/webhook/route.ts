import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import { db } from "@/lib/db";
import { CDEK_STATUS_TO_ORDER, trackingUrlFor } from "@/lib/cdek";
import { sendOrderStatusChange } from "@/lib/email";
import { createNotification } from "@/lib/notifications";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// CDEK signs webhooks with a shared secret (configured per webhook subscription
// in the CDEK personal account). The signature lives in the `X-Service-Token`
// header. In production we *require* the secret — accepting unsigned events
// would let anyone forge order status updates. In dev we accept unsigned for
// the public test sandbox where signing isn't configurable.
function verifySignature(body: string, headerToken: string | null): {
  ok: boolean;
  reason?: string;
} {
  const secret = process.env.CDEK_WEBHOOK_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV === "production") {
      return { ok: false, reason: "CDEK_WEBHOOK_SECRET is required in production" };
    }
    return { ok: true };
  }
  if (!headerToken) return { ok: false, reason: "missing X-Service-Token" };
  const expected = crypto.createHmac("sha256", secret).update(body).digest("hex");
  try {
    const equal = crypto.timingSafeEqual(
      Buffer.from(expected, "hex"),
      Buffer.from(headerToken, "hex")
    );
    return equal ? { ok: true } : { ok: false, reason: "signature mismatch" };
  } catch {
    return { ok: false, reason: "signature decode failed" };
  }
}

export async function POST(req: NextRequest) {
  const raw = await req.text();
  const sig = verifySignature(raw, req.headers.get("X-Service-Token"));
  if (!sig.ok) {
    return NextResponse.json(
      { error: "Invalid signature", reason: sig.reason },
      { status: 401 }
    );
  }

  let payload: {
    type?: string;
    uuid?: string;
    attributes?: {
      uuid?: string;
      cdek_number?: string;
      code?: string;
      name?: string;
    };
  };
  try {
    payload = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const cdekUuid = payload.attributes?.uuid || payload.uuid;
  const statusCode = payload.attributes?.code;
  if (!cdekUuid || !statusCode) {
    return NextResponse.json({ ok: true, ignored: true });
  }

  // Idempotency — store every event so a retry can't double-apply.
  const eventId = `cdek:${cdekUuid}:${statusCode}:${payload.attributes?.name ?? ""}`;
  try {
    await db.webhookEvent.create({
      data: {
        source: "cdek",
        externalId: eventId,
        type: payload.type || statusCode,
        payload: payload as object,
      },
    });
  } catch {
    // Unique violation → already processed.
    return NextResponse.json({ ok: true, duplicate: true });
  }

  const mapped = CDEK_STATUS_TO_ORDER[statusCode];
  if (!mapped) {
    return NextResponse.json({ ok: true, unmapped: statusCode });
  }

  const order = await db.order.findUnique({
    where: { cdekUuid },
    include: { user: true },
  });
  if (!order) {
    return NextResponse.json({ ok: true, missing: true });
  }
  if (order.status === mapped) {
    return NextResponse.json({ ok: true, noop: true });
  }

  const updated = await db.order.update({
    where: { id: order.id },
    data: {
      status: mapped,
      ...(mapped === "SHIPPED" && !order.shippedAt ? { shippedAt: new Date() } : {}),
      ...(mapped === "DELIVERED" && !order.deliveredAt ? { deliveredAt: new Date() } : {}),
      ...(payload.attributes?.cdek_number && !order.trackingNumber
        ? {
            trackingNumber: payload.attributes.cdek_number,
            trackingUrl: trackingUrlFor(cdekUuid, payload.attributes.cdek_number),
          }
        : {}),
      history: {
        create: {
          status: mapped,
          comment: `CDEK: ${payload.attributes?.name ?? statusCode}`,
        },
      },
    },
  });

  // Best-effort customer notification — non-blocking.
  if (order.userId) {
    void createNotification({
      userId: order.userId,
      type: "ORDER",
      title: `Заказ ${updated.number}: ${payload.attributes?.name ?? statusCode}`,
      body: "Подробности и трекинг — в карточке заказа.",
      link: `/account/orders/${updated.number}`,
    });
  }
  const email = order.user?.email || order.guestEmail;
  if (email) {
    void sendOrderStatusChange(
      email,
      updated.number,
      mapped,
      order.user?.name ?? "Клиент",
      updated.trackingNumber ?? undefined
    );
  }

  return NextResponse.json({ ok: true });
}
