"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { createPayment } from "@/lib/yookassa";
import { SITE } from "@/lib/site";

export type OrderActionState = {
  ok?: boolean;
  error?: string;
};

const CANCELLABLE_STATUSES = new Set([
  "PENDING",
  "PAID",
  "PROCESSING",
] as const);

export async function cancelOrderAction(
  orderId: string
): Promise<OrderActionState> {
  const session = await auth();
  if (!session?.user?.id) return { error: "Требуется вход" };

  const order = await db.order.findUnique({ where: { id: orderId } });
  if (!order || order.userId !== session.user.id) {
    return { error: "Заказ не найден" };
  }
  if (!CANCELLABLE_STATUSES.has(order.status as never)) {
    return { error: "Этот заказ уже нельзя отменить" };
  }

  await db.order.update({
    where: { id: orderId },
    data: { status: "CANCELLED" },
  });
  await db.orderStatusHistory.create({
    data: {
      orderId,
      status: "CANCELLED",
      comment: "Отменён пользователем",
    },
  });

  revalidatePath("/account/orders");
  revalidatePath(`/account/orders/${order.number}`);
  return { ok: true };
}

// Re-launch the YooKassa payment for a still-pending order. Used when:
//   - the customer dropped the YooKassa redirect midway
//   - the webhook never landed and they want to try again
//   - the test card returned to /checkout/success but webhook hasn't fired yet
// We pass the same `orderId` metadata so YooKassa's idempotence-key reuses
// the existing payment for 24h, then mints a fresh one — both paths end up
// pointing the same order at a valid confirmation_url.
export async function resumePaymentAction(orderNumber: string) {
  const session = await auth();
  if (!session?.user?.id) return { error: "Требуется вход" };

  const order = await db.order.findUnique({
    where: { number: orderNumber },
    select: {
      id: true,
      userId: true,
      number: true,
      total: true,
      status: true,
      paymentMethod: true,
      paymentStatus: true,
      currency: true,
      guestEmail: true,
      guestPhone: true,
    },
  });
  if (!order || order.userId !== session.user.id) {
    return { error: "Заказ не найден" };
  }
  if (order.paymentMethod !== "YOOKASSA" && order.paymentMethod !== "CARD") {
    return { error: "Этот заказ оплачивается не картой" };
  }
  if (order.paymentStatus === "paid") {
    return { error: "Заказ уже оплачен" };
  }
  if (order.status !== "PENDING") {
    return { error: "Заказ уже не ждёт оплату" };
  }

  const payment = await createPayment({
    orderId: order.id,
    orderNumber: order.number,
    amount: order.total,
    currency: order.currency,
    description: `Заказ ${order.number} — Воронцова Агро`,
    returnUrl: `${SITE.url}/checkout/success?orderId=${order.id}`,
    customerEmail: order.guestEmail ?? session.user.email ?? undefined,
    customerPhone: order.guestPhone ?? undefined,
    // Fresh attempt key per retry — YooKassa rejects the original
    // `order:${id}` key for 24h after the abandoned payment.
    idempotenceKey: `order:${order.id}:retry:${Date.now()}`,
  });
  await db.order.update({
    where: { id: order.id },
    data: { paymentId: payment.paymentId },
  });
  if (payment.confirmationUrl) {
    redirect(payment.confirmationUrl);
  }
  return { error: "Не удалось получить ссылку на оплату" };
}

// Returns line items so the client can push them into the cart store.
export async function getOrderItemsForRepeat(orderId: string) {
  const session = await auth();
  if (!session?.user?.id) return null;

  const order = await db.order.findUnique({
    where: { id: orderId },
    include: {
      items: {
        select: {
          productId: true,
          variantId: true,
          productName: true,
          productSku: true,
          unitPrice: true,
          quantity: true,
        },
      },
    },
  });
  if (!order || order.userId !== session.user.id) return null;

  // Look up current product data (image + slug + stock + active status) so the
  // cart entry has fresh links and we skip products that are no longer sold.
  const productIds = order.items.map((i) => i.productId);
  const products = await db.product.findMany({
    where: { id: { in: productIds }, isActive: true, deletedAt: null },
    select: {
      id: true,
      slug: true,
      brand: { select: { name: true } },
      images: { where: { isPrimary: true }, take: 1, select: { url: true } },
      variants: { take: 1, select: { stock: true } },
    },
  });
  const byId = new Map(products.map((p) => [p.id, p]));

  return order.items
    .map((it) => {
      const p = byId.get(it.productId);
      if (!p) return null;
      return {
        productId: it.productId,
        variantId: it.variantId ?? undefined,
        slug: p.slug,
        name: it.productName,
        brand: p.brand?.name ?? undefined,
        imageUrl: p.images[0]?.url ?? undefined,
        unitPrice: it.unitPrice,
        quantity: it.quantity,
        maxStock: p.variants[0]?.stock,
      };
    })
    .filter(Boolean) as Array<{
    productId: string;
    variantId?: string;
    slug: string;
    name: string;
    brand?: string;
    imageUrl?: string;
    unitPrice: number;
    quantity: number;
    maxStock?: number;
  }>;
}
