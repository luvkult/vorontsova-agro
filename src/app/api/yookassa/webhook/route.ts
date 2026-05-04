import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { extractClientIp, isYooKassaIp } from "@/lib/yookassa-webhook-guard";
import { createNotification } from "@/lib/notifications";
import { ADMIN_CHANNEL, publish } from "@/lib/support";
import { sendOrderStatusChange } from "@/lib/email";

// YooKassa webhook handler. Security model:
// 1. IP whitelist — YooKassa doesn't sign payloads, IP filter is the official
//    primary defense (https://yookassa.ru/developers/using-api/webhooks#ip).
//    Skipped in development to allow local testing via curl/postman.
// 2. Idempotency — re-fetch the order and short-circuit if already in the
//    target state, so retried webhooks don't overwrite paidAt timestamps or
//    pile up duplicate history rows.
export async function POST(req: NextRequest) {
  if (process.env.NODE_ENV === "production") {
    const ip = extractClientIp(req.headers);
    if (!ip || !isYooKassaIp(ip)) {
      return NextResponse.json({ ok: false }, { status: 403 });
    }
  }

  let body: {
    event?: string;
    object?: {
      id?: string;
      status?: string;
      metadata?: { orderId?: string; orderNumber?: string };
    };
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  const { event, object } = body;
  const orderId = object?.metadata?.orderId;
  const externalId = object?.id;
  if (!event || !orderId || !externalId) {
    return NextResponse.json({ ok: true });
  }

  // Persistent idempotency: even when the in-memory state matches we still
  // record every event id. ЮKassa retries for 24 h on non-2xx — the unique
  // (source, externalId) constraint guarantees a single accept.
  try {
    await db.webhookEvent.create({
      data: {
        source: "yookassa",
        externalId,
        type: event,
        payload: body as never,
      },
    });
  } catch (e) {
    // P2002 = unique constraint violation = already processed.
    if (
      e instanceof Error &&
      "code" in e &&
      (e as { code?: string }).code === "P2002"
    ) {
      return NextResponse.json({ ok: true, idempotent: true });
    }
    throw e;
  }

  try {
    const order = await db.order.findUnique({
      where: { id: orderId },
      select: {
        id: true,
        number: true,
        userId: true,
        guestEmail: true,
        paymentStatus: true,
        status: true,
        total: true,
      },
    });
    if (!order) return NextResponse.json({ ok: true });

    if (event === "payment.succeeded") {
      if (order.paymentStatus === "paid") {
        return NextResponse.json({ ok: true, idempotent: true });
      }
      // PENDING → PAID. Admin picks up from there and moves to PROCESSING
      // when assembly starts. Earlier code skipped straight to PROCESSING
      // — that bypassed the "ready to assemble" queue admins use.
      const nextStatus = order.status === "PENDING" ? "PAID" : order.status;
      await db.order.update({
        where: { id: orderId },
        data: {
          paymentStatus: "paid",
          status: nextStatus,
          paidAt: new Date(),
          history: {
            create: {
              status: "PAID",
              comment: "Оплата подтверждена ЮKassa (webhook)",
            },
          },
        },
      });
      // Customer notification + email so the customer sees the paid state
      // even if they closed the tab during YooKassa redirect.
      if (order.userId) {
        void createNotification({
          userId: order.userId,
          type: "ORDER",
          title: `Оплата по заказу ${order.number} получена`,
          body: "Передаём заказ в сборку — пришлём уведомление при отправке.",
          link: `/account/orders/${order.number}`,
        });
      }
      const email = order.guestEmail;
      if (email) {
        void sendOrderStatusChange(email, order.number, "PAID", "Здравствуйте");
      }
      // Real-time admin push so any admin on /admin/* sees the paid
      // confirmation immediately (cross-page listener catches order.paid).
      void publish(ADMIN_CHANNEL, {
        type: "order.paid",
        order: { id: order.id, number: order.number, total: order.total },
      });
    } else if (event === "payment.canceled") {
      if (order.status === "CANCELLED") {
        return NextResponse.json({ ok: true, idempotent: true });
      }
      await db.order.update({
        where: { id: orderId },
        data: {
          paymentStatus: "failed",
          status: "CANCELLED",
          cancelledAt: new Date(),
          history: {
            create: {
              status: "CANCELLED",
              comment: "Оплата отменена ЮKassa (webhook)",
            },
          },
        },
      });
      if (order.userId) {
        void createNotification({
          userId: order.userId,
          type: "ORDER",
          title: `Заказ ${order.number} отменён — оплата не прошла`,
          body: "Можете оформить заказ заново из корзины (товары вернутся при создании).",
          link: `/account/orders/${order.number}`,
        });
      }
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    // Log only the message — full Error/payload may include card metadata
    // or transaction tokens we don't want in stdout.
    console.error("[yookassa] webhook error:", e instanceof Error ? e.message : "unknown");
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
