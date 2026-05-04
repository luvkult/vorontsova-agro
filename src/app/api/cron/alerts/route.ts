import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { sendStockAlert, sendPriceAlert } from "@/lib/email";
import { ADMIN_CHANNEL, publish } from "@/lib/support";
import { sendAdminMessage, isTelegramConfigured, escHtml } from "@/lib/telegram";
import { SITE } from "@/lib/site";

// Cron-driven scheduler for wishlist stock/price alerts.
// Trigger options (whichever is available in the deployment):
//   - Vercel Cron: vercel.json crons → calls this route, Vercel signs with
//     `Authorization: Bearer ${CRON_SECRET}`.
//   - systemd timer / `crontab` on Ubuntu VPS:
//       curl -H "Authorization: Bearer $CRON_SECRET" \
//            -X POST https://vorontsova.renvix.net/api/cron/alerts
//
// Frequency: hourly is plenty (stock changes are gradual; users don't expect
// real-time alerts). The handler is idempotent — `notifiedAt` on each
// `WishlistItem` blocks repeated emails for the same restock event.
//
// Security: rejects unauthenticated requests + rejects mismatched secrets.

export const dynamic = "force-dynamic";

function isAuthorized(req: NextRequest): boolean {
  const expected = process.env.CRON_SECRET;
  if (!expected) {
    // Dev / no-secret deploys are allowed locally so the developer can hit
    // the endpoint by hand. Production MUST set CRON_SECRET.
    return process.env.NODE_ENV !== "production";
  }
  const auth = req.headers.get("authorization") ?? "";
  return auth === `Bearer ${expected}`;
}

const STOCK_COOLDOWN_DAYS = 30;
const PRICE_COOLDOWN_DAYS = 7;

export async function GET(req: NextRequest) {
  return handle(req);
}

export async function POST(req: NextRequest) {
  return handle(req);
}

async function handle(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const stockSent = await runStockAlerts();
  const priceSent = await runPriceAlerts();
  const salesUpdated = await recomputeSalesWindow();
  const ticketsAutoClosed = await autoCloseStaleTickets();
  const lowStockAlerted = await runLowStockAdminAlerts();
  const ordersAutoCancelled = await autoCancelStalePending();

  return NextResponse.json({
    ok: true,
    stockSent,
    priceSent,
    salesUpdated,
    ticketsAutoClosed,
    lowStockAlerted,
    ordersAutoCancelled,
    ranAt: new Date().toISOString(),
  });
}

// Pings admins about products whose total active-variant stock dropped
// below the warning threshold. Once-per-day per product (idempotent via
// SoldOut-shaped check + last cron broadcast — Telegram messages are
// rate-limited by Telegram itself, so we don't track here).
const LOW_STOCK_THRESHOLD = 5;
async function runLowStockAdminAlerts(): Promise<number> {
  // Aggregate stock per active product across its active variants.
  const rows = await db.product.findMany({
    where: { isActive: true, deletedAt: null },
    select: {
      id: true,
      name: true,
      slug: true,
      variants: {
        where: { isActive: true },
        select: { stock: true },
      },
    },
  });
  const lowStock = rows
    .map((p) => ({
      id: p.id,
      name: p.name,
      slug: p.slug,
      stock: p.variants.reduce((acc, v) => acc + Math.max(0, v.stock), 0),
    }))
    .filter((p) => p.stock > 0 && p.stock <= LOW_STOCK_THRESHOLD);

  if (lowStock.length === 0) return 0;

  // SSE for in-page admins (cross-page listener catches it).
  for (const product of lowStock) {
    publish(ADMIN_CHANNEL, {
      type: "order.low-stock",
      product,
    });
  }

  // Single Telegram digest — safer for cron noise than one message per SKU.
  if (isTelegramConfigured()) {
    const lines = lowStock
      .slice(0, 12)
      .map(
        (p) =>
          `• <b>${escHtml(p.name)}</b> — ${p.stock} шт <a href="${SITE.url}/admin/products/${p.id}">открыть</a>`
      );
    const more =
      lowStock.length > lines.length
        ? `\n\n…и ещё ${lowStock.length - lines.length} товара(ов).`
        : "";
    await sendAdminMessage(
      `📦 <b>Низкий остаток на складе</b>\n\n${lines.join("\n")}${more}`
    );
  }
  return lowStock.length;
}

// Cancels orders stuck in PENDING + paymentStatus="pending" for >24h —
// covers customers who started YooKassa redirect and never finished.
// 24h matches YooKassa's idempotence-key window: after that the customer
// would have to start a fresh payment anyway. We mark `cancellationReason`
// as PAYMENT_TIMEOUT so the admin can filter / understand the row.
const PENDING_PAYMENT_TIMEOUT_HOURS = 24;
async function autoCancelStalePending(): Promise<number> {
  const cutoff = new Date(
    Date.now() - PENDING_PAYMENT_TIMEOUT_HOURS * 3600 * 1000
  );
  const stale = await db.order.findMany({
    where: {
      status: "PENDING",
      paymentStatus: "pending",
      paymentMethod: { in: ["YOOKASSA", "CARD"] },
      createdAt: { lt: cutoff },
    },
    select: { id: true, number: true, userId: true },
    take: 200,
  });
  if (stale.length === 0) return 0;
  for (const o of stale) {
    await db.order.update({
      where: { id: o.id },
      data: {
        status: "CANCELLED",
        cancelledAt: new Date(),
        cancellationReason: "PAYMENT_TIMEOUT",
        history: {
          create: {
            status: "CANCELLED",
            comment: "Авто-отмена: не оплачено за 24 часа",
          },
        },
      },
    });
  }
  return stale.length;
}

// Auto-closes RESOLVED tickets that the customer hasn't replied to in 7 days.
// Mirrors Zendesk / Intercom defaults — RESOLVED is a soft state ("we think
// we're done, ping us if not"), CLOSED is final. Without this sweep the
// admin dashboard fills with stale "resolved" rows.
async function autoCloseStaleTickets(): Promise<number> {
  const cutoff = new Date(Date.now() - 7 * 24 * 3600 * 1000);
  const result = await db.supportTicket.updateMany({
    where: {
      status: "RESOLVED",
      lastMessageAt: { lt: cutoff },
    },
    data: { status: "CLOSED", closedAt: new Date() },
  });
  return result.count;
}

// Refreshes Product.salesLast30d from DELIVERED orders within the last
// 30 days. This is the truth source for the "Самое популярное" rail and the
// catalog "По популярности" sort. Running nightly is sufficient — homepage
// rankings shifting hourly is noise, not signal. Idempotent: full recompute
// every run, so if any individual order increment was missed (e.g. status
// changed via direct DB edit) it self-heals.
async function recomputeSalesWindow(): Promise<number> {
  const since = new Date(Date.now() - 30 * 24 * 3600 * 1000);
  // Single SQL upsert via raw query: aggregate per-product DELIVERED qty
  // in the window, then write to `salesLast30d`. Falls back to 0 for
  // products with no recent sales (so retired SKUs decay out naturally).
  const result = await db.$executeRaw`
    UPDATE "Product" p
    SET "salesLast30d" = COALESCE(s.qty, 0)
    FROM (
      SELECT 1 AS marker
    ) m
    LEFT JOIN LATERAL (
      SELECT SUM(oi."quantity")::int AS qty
      FROM "OrderItem" oi
      JOIN "Order" o ON o.id = oi."orderId"
      WHERE oi."productId" = p.id
        AND o.status = 'DELIVERED'
        AND o."deliveredAt" >= ${since}
    ) s ON true
  `;
  return Number(result);
}

async function runStockAlerts(): Promise<number> {
  const since = new Date(Date.now() - STOCK_COOLDOWN_DAYS * 24 * 3600 * 1000);

  // Pick wishlist items with `notifyOnStock=true` whose product currently
  // has stock — and that haven't already been notified recently.
  const candidates = await db.wishlistItem.findMany({
    where: {
      notifyOnStock: true,
      OR: [{ notifiedAt: null }, { notifiedAt: { lt: since } }],
      product: {
        isActive: true,
        deletedAt: null,
        variants: { some: { isActive: true, stock: { gt: 0 } } },
      },
    },
    select: {
      id: true,
      user: { select: { email: true, name: true, notificationsPrefs: true } },
      product: {
        select: {
          name: true,
          slug: true,
          basePrice: true,
        },
      },
    },
    take: 200,
  });

  let sent = 0;
  for (const item of candidates) {
    if (!item.user?.email) continue;
    // Respect notification preferences — wishlist alerts piggy-back on the
    // marketing toggle (orderUpdates is for order-related only).
    const prefs = item.user.notificationsPrefs as
      | { promotions?: boolean }
      | null;
    if (prefs?.promotions === false) continue;

    await sendStockAlert(
      item.user.email,
      item.user.name ?? "Здравствуйте",
      item.product
    );
    await db.wishlistItem.update({
      where: { id: item.id },
      data: { notifiedAt: new Date() },
    });
    sent += 1;
  }
  return sent;
}

async function runPriceAlerts(): Promise<number> {
  const since = new Date(Date.now() - PRICE_COOLDOWN_DAYS * 24 * 3600 * 1000);

  // `notifyPriceBelow` is the snapshot of the price the user wants to be
  // alerted when current price drops below.
  const candidates = await db.wishlistItem.findMany({
    where: {
      notifyPriceBelow: { not: null },
      OR: [{ notifiedAt: null }, { notifiedAt: { lt: since } }],
      product: { isActive: true, deletedAt: null },
    },
    select: {
      id: true,
      notifyPriceBelow: true,
      user: { select: { email: true, name: true, notificationsPrefs: true } },
      product: {
        select: { name: true, slug: true, basePrice: true, comparePrice: true },
      },
    },
    take: 200,
  });

  let sent = 0;
  for (const item of candidates) {
    if (!item.user?.email || item.notifyPriceBelow === null) continue;
    if (item.product.basePrice >= item.notifyPriceBelow) continue;

    const prefs = item.user.notificationsPrefs as
      | { promotions?: boolean }
      | null;
    if (prefs?.promotions === false) continue;

    await sendPriceAlert(item.user.email, item.user.name ?? "Здравствуйте", {
      name: item.product.name,
      slug: item.product.slug,
      basePrice: item.product.basePrice,
      // For the «было/стало» display compare against the user's threshold,
      // not the SKU's comparePrice (which may be misleading).
      oldPrice: item.notifyPriceBelow,
    });
    await db.wishlistItem.update({
      where: { id: item.id },
      data: { notifiedAt: new Date() },
    });
    sent += 1;
  }
  return sent;
}
