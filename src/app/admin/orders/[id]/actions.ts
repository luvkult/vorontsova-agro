"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { CancellationReason, OrderStatus } from "@/generated/prisma/enums";
import { sendOrderStatusChange } from "@/lib/email";
import { createNotification } from "@/lib/notifications";
import { audit } from "@/lib/audit";
import * as cdek from "@/lib/cdek";
import { SITE } from "@/lib/site";
import {
  describeBlockedTransition,
  isAllowedTransition,
} from "@/lib/order-state-machine";

// Higher-impact transitions are gated to ADMIN only — STAFF can move an
// order through fulfilment but cannot refund it or cancel a paid one.
// This is a defence against an internal threat (refund-fraud by support).
const ADMIN_ONLY_STATUSES = new Set(["REFUNDED"]);

export type ChangeStatusState = {
  ok?: boolean;
  error?: string;
};

export async function changeOrderStatus(
  _prev: ChangeStatusState,
  formData: FormData
): Promise<ChangeStatusState> {
  const session = await auth();
  if (!session?.user || (session.user.role !== "ADMIN" && session.user.role !== "STAFF")) {
    return { error: "Доступ запрещён" };
  }
  const parsed = z
    .object({
      orderId: z.string().min(1).max(40),
      status: z.nativeEnum(OrderStatus),
      comment: z.string().trim().max(500).optional(),
    })
    .safeParse({
      orderId: formData.get("orderId"),
      status: formData.get("status"),
      comment: formData.get("comment") ?? undefined,
    });
  if (!parsed.success) {
    return { error: "Неверные параметры запроса" };
  }
  const data = parsed.data;

  if (
    session.user.role === "STAFF" &&
    ADMIN_ONLY_STATUSES.has(data.status)
  ) {
    return {
      error: "Только администратор может менять статус на «Возврат завершён».",
    };
  }
  // Validate transition + STAFF/ADMIN paid-cancel rule via a single fetch.
  const existing = await db.order.findUnique({
    where: { id: data.orderId },
    select: { status: true, paymentStatus: true },
  });
  if (!existing) {
    return { error: "Заказ не найден" };
  }
  if (
    session.user.role === "STAFF" &&
    data.status === "CANCELLED" &&
    existing.paymentStatus === "paid"
  ) {
    return {
      error: "Отмена оплаченного заказа доступна только администратору.",
    };
  }
  if (!isAllowedTransition(existing.status, data.status)) {
    return { error: describeBlockedTransition(existing.status, data.status) };
  }

  const updated = await db.$transaction(async (tx) => {
    const u = await tx.order.update({
      where: { id: data.orderId },
      data: {
        status: data.status,
        ...(data.status === "SHIPPED" ? { shippedAt: new Date() } : {}),
        ...(data.status === "DELIVERED" ? { deliveredAt: new Date() } : {}),
        ...(data.status === "CANCELLED" ? { cancelledAt: new Date() } : {}),
        ...(data.status === "PAID"
          ? { paidAt: new Date(), paymentStatus: "paid" }
          : {}),
        history: {
          create: {
            status: data.status,
            comment: data.comment || `Статус изменён на ${data.status}`,
            changedBy: session.user.id,
          },
        },
      },
      include: {
        user: { select: { email: true, name: true, notificationsPrefs: true } },
        items: { select: { productId: true, quantity: true } },
      },
    });

    // Sales-count is the trust-anchor for the "Самое популярное" rail and
    // the catalog "По популярности" sort. We only credit a product's
    // `salesCount` / `salesLast30d` once the order genuinely reaches
    // DELIVERED — never on PENDING / PAID — so a fraudster who creates
    // and abandons orders can't push their item to the homepage.
    // Idempotent guard: only run on the *first* transition to DELIVERED
    // (existing.status check above prevents re-firing on subsequent edits
    // since DELIVERED → DELIVERED is blocked by the state machine).
    if (data.status === "DELIVERED" && existing.status !== "DELIVERED") {
      for (const item of u.items) {
        await tx.product.update({
          where: { id: item.productId },
          data: {
            salesCount: { increment: item.quantity },
            salesLast30d: { increment: item.quantity },
          },
        });
      }
    }
    return u;
  });

  // Notify only if user opted into order updates (or anonymous order with guestEmail).
  const recipientEmail = updated.user?.email ?? updated.guestEmail ?? null;
  const prefs = updated.user?.notificationsPrefs as
    | { orderUpdates?: boolean }
    | null;
  const wantsUpdates = updated.user ? prefs?.orderUpdates !== false : true;
  if (recipientEmail && wantsUpdates) {
    void sendOrderStatusChange(
      recipientEmail,
      updated.number,
      data.status,
      updated.user?.name ?? "Клиент",
      updated.trackingNumber
    );
  }
  if (updated.userId && wantsUpdates) {
    const titleByStatus: Record<string, string> = {
      PAID: "Заказ оплачен",
      PROCESSING: "Заказ собирается",
      SHIPPED: "Заказ отправлен",
      DELIVERED: "Заказ доставлен",
      CANCELLED: "Заказ отменён",
      REFUNDED: "Возврат завершён",
    };
    void createNotification({
      userId: updated.userId,
      type: "ORDER",
      title: titleByStatus[data.status] ?? "Статус заказа изменён",
      body: `Заказ ${updated.number}${updated.trackingNumber ? ` · трек ${updated.trackingNumber}` : ""}`,
      link: `/account/orders/${updated.number}`,
    });
  }

  await audit({
    type: data.status === "REFUNDED" ? "admin.order.refund" : "admin.order.status",
    actorId: session.user.id,
    userId: updated.userId,
    meta: {
      orderId: data.orderId,
      orderNumber: updated.number,
      newStatus: data.status,
    },
  });

  revalidatePath(`/admin/orders/${data.orderId}`);
  revalidatePath("/admin/orders");
  revalidatePath("/admin");
  return { ok: true };
}

// =============================================================================
// Tracking number — manual entry by admin (used when courier was not the CDEK
// integration, or when admin wants to override the auto-generated number).
// =============================================================================

export type TrackingState = { ok?: boolean; error?: string };

export async function updateTrackingAction(
  _prev: TrackingState,
  formData: FormData
): Promise<TrackingState> {
  const session = await auth();
  if (!session?.user || (session.user.role !== "ADMIN" && session.user.role !== "STAFF")) {
    return { error: "Доступ запрещён" };
  }
  const parsed = z
    .object({
      orderId: z.string().min(1).max(40),
      trackingNumber: z.string().trim().max(80).optional().or(z.literal("").transform(() => undefined)),
      trackingUrl: z.string().trim().max(300).url().optional().or(z.literal("").transform(() => undefined)),
    })
    .safeParse({
      orderId: formData.get("orderId"),
      trackingNumber: formData.get("trackingNumber"),
      trackingUrl: formData.get("trackingUrl"),
    });
  if (!parsed.success) return { error: "Неверный формат поля" };

  await db.order.update({
    where: { id: parsed.data.orderId },
    data: {
      trackingNumber: parsed.data.trackingNumber ?? null,
      trackingUrl: parsed.data.trackingUrl ?? null,
    },
  });
  await audit({
    type: "admin.order.tracking",
    actorId: session.user.id,
    meta: { orderId: parsed.data.orderId, trackingNumber: parsed.data.trackingNumber },
  });
  revalidatePath(`/admin/orders/${parsed.data.orderId}`);
  return { ok: true };
}

// =============================================================================
// Create CDEK order — calls real CDEK API, saves uuid + tracking on the order.
// =============================================================================

export type CreateCdekState = { ok?: boolean; error?: string; uuid?: string };

export async function createCdekOrderAction(
  _prev: CreateCdekState,
  formData: FormData
): Promise<CreateCdekState> {
  const session = await auth();
  if (!session?.user || (session.user.role !== "ADMIN" && session.user.role !== "STAFF")) {
    return { error: "Доступ запрещён" };
  }
  const orderId = formData.get("orderId");
  if (typeof orderId !== "string") return { error: "Нет ID заказа" };

  const order = await db.order.findUnique({
    where: { id: orderId },
    include: {
      items: { include: { product: true } },
      city: true,
      shippingAddress: true,
    },
  });
  if (!order) return { error: "Заказ не найден" };
  if (order.cdekUuid) return { error: "Заказ уже создан в СДЭК", uuid: order.cdekUuid };
  if (order.deliveryMethod !== "CDEK") return { error: "Способ доставки не СДЭК" };
  if (!order.city?.cdekCode) return { error: "У города нет кода СДЭК" };

  const totalWeight = order.items.reduce(
    (s, i) => s + (i.product.weightGrams ?? 1500) * i.quantity,
    0
  );

  try {
    const res = await cdek.createOrder({
      type: 1,
      number: order.number,
      tariffCode: cdek.TARIFF.DOOR_TO_PVZ,
      recipient: {
        name: order.shippingAddress?.fullName ?? "Получатель",
        phones: [{ number: order.shippingAddress?.phone ?? order.guestPhone ?? "" }],
        email: order.guestEmail ?? undefined,
      },
      fromLocation: {
        code: cdek.SENDER_CITY_CODE,
        address: SITE.address,
      },
      toLocation: {
        code: order.city.cdekCode,
        postal_code: order.shippingAddress?.postalCode ?? undefined,
        address: order.pickupPointAddress ?? order.shippingAddress?.street ?? "—",
      },
      pickupPointCode: order.pickupPointId?.startsWith("cdek-")
        ? order.pickupPointId.slice("cdek-".length)
        : undefined,
      packages: [
        {
          number: order.number,
          weight: Math.max(500, totalWeight),
          length: 30,
          width: 20,
          height: 15,
          items: order.items.map((it) => {
            // Cash-on-delivery: distribute `codAmount` (kopecks) over items
            // proportionally to each line's gross — so the sum СДЭК collects
            // at the PVZ exactly matches what the customer owes.
            const isCod = order.codAmount && order.codAmount > 0;
            const lineGross = it.unitPrice * it.quantity;
            const codShare = isCod
              ? Math.round((it.unitPrice * order.codAmount!) / order.total)
              : 0;
            // Avoid showing 0₽ COD on one of the items when rounding eats kopecks.
            const perUnitCod = isCod && codShare > 0 ? codShare : 0;
            // payment.value is in RUB (СДЭК API uses major units there).
            return {
              name: it.productName,
              ware_key: it.productSku,
              cost: Math.round(it.unitPrice / 100),
              amount: it.quantity,
              payment: { value: Math.round(perUnitCod / 100) },
              weight: it.product.weightGrams ?? 1500,
            };
            void lineGross; // kept for future tax-rate distribution
          }),
        },
      ],
    });

    const uuid = res.entity?.uuid;
    if (!uuid) {
      const errorMsg = res.requests?.[0]?.errors?.[0]?.message ?? "Не удалось создать в СДЭК";
      return { error: errorMsg };
    }

    await db.order.update({
      where: { id: order.id },
      data: {
        cdekUuid: uuid,
        courier: "CDEK",
        trackingUrl: cdek.trackingUrlFor(uuid),
        history: {
          create: {
            status: order.status,
            comment: `Создан в СДЭК (UUID ${uuid})`,
            internal: true,
            changedBy: session.user.id,
          },
        },
      },
    });
    await audit({
      type: "admin.order.cdek.created",
      actorId: session.user.id,
      meta: { orderId, cdekUuid: uuid },
    });
    revalidatePath(`/admin/orders/${order.id}`);
    return { ok: true, uuid };
  } catch (err) {
    const message = err instanceof Error ? err.message : "СДЭК API недоступен";
    return { error: message };
  }
}

// =============================================================================
// Cancel with reason
// =============================================================================

export type CancelState = { ok?: boolean; error?: string };

export async function cancelOrderAction(
  _prev: CancelState,
  formData: FormData
): Promise<CancelState> {
  const session = await auth();
  if (!session?.user || session.user.role !== "ADMIN") {
    return { error: "Только администратор" };
  }
  const parsed = z
    .object({
      orderId: z.string().min(1).max(40),
      reason: z.nativeEnum(CancellationReason),
      comment: z.string().trim().max(500).optional(),
    })
    .safeParse({
      orderId: formData.get("orderId"),
      reason: formData.get("reason"),
      comment: formData.get("comment") ?? undefined,
    });
  if (!parsed.success) return { error: "Неверные параметры" };

  const order = await db.order.findUnique({
    where: { id: parsed.data.orderId },
    select: { status: true, paymentStatus: true },
  });
  if (!order) return { error: "Заказ не найден" };
  if (!isAllowedTransition(order.status, "CANCELLED")) {
    return { error: describeBlockedTransition(order.status, "CANCELLED") };
  }

  const reasonLabel: Record<CancellationReason, string> = {
    OUT_OF_STOCK: "Нет на складе",
    CUSTOMER_REQUEST: "По просьбе клиента",
    WRONG_ADDRESS: "Неверный адрес",
    PAYMENT_TIMEOUT: "Не оплачено в срок",
    FRAUD: "Подозрение в мошенничестве",
    OTHER: "Прочее",
  };

  await db.order.update({
    where: { id: parsed.data.orderId },
    data: {
      status: "CANCELLED",
      cancelledAt: new Date(),
      cancellationReason: parsed.data.reason,
      history: {
        create: {
          status: "CANCELLED",
          comment: `Отмена: ${reasonLabel[parsed.data.reason]}${parsed.data.comment ? ` — ${parsed.data.comment}` : ""}`,
          changedBy: session.user.id,
        },
      },
    },
  });
  await audit({
    type: "admin.order.cancel",
    actorId: session.user.id,
    meta: { orderId: parsed.data.orderId, reason: parsed.data.reason },
  });
  revalidatePath(`/admin/orders/${parsed.data.orderId}`);
  revalidatePath("/admin/orders");
  return { ok: true };
}

// =============================================================================
// Manual payment marker — used when a customer paid via bank transfer / cash
// or when the YooKassa webhook never fired. Stamps `paidAt` + transitions
// the order from PENDING → PAID and writes an audited history entry.
// =============================================================================

export type MarkPaidState = { ok?: boolean; error?: string };

export async function markOrderPaidAction(
  _prev: MarkPaidState,
  formData: FormData
): Promise<MarkPaidState> {
  const session = await auth();
  if (!session?.user || (session.user.role !== "ADMIN" && session.user.role !== "STAFF")) {
    return { error: "Доступ запрещён" };
  }
  const parsed = z
    .object({
      orderId: z.string().min(1).max(40),
      note: z.string().trim().max(300).optional(),
    })
    .safeParse({
      orderId: formData.get("orderId"),
      note: formData.get("note") ?? undefined,
    });
  if (!parsed.success) return { error: "Неверные параметры" };

  const order = await db.order.findUnique({
    where: { id: parsed.data.orderId },
    select: { status: true, paymentStatus: true, paymentMethod: true },
  });
  if (!order) return { error: "Заказ не найден" };
  if (order.paymentStatus === "paid") {
    return { error: "Заказ уже оплачен" };
  }
  if (order.status === "CANCELLED" || order.status === "REFUNDED") {
    return { error: "Этот заказ нельзя переоплатить" };
  }

  await db.order.update({
    where: { id: parsed.data.orderId },
    data: {
      paymentStatus: "paid",
      paidAt: new Date(),
      // Move forward to PAID only if still waiting for it. Don't downgrade
      // a PROCESSING / SHIPPED order back to PAID.
      ...(order.status === "PENDING" ? { status: "PAID" } : {}),
      history: {
        create: {
          status: order.status === "PENDING" ? "PAID" : order.status,
          comment: `Оплата подтверждена вручную${parsed.data.note ? ` — ${parsed.data.note}` : ""}`,
          changedBy: session.user.id,
        },
      },
    },
  });

  await audit({
    type: "admin.order.status",
    actorId: session.user.id,
    meta: {
      orderId: parsed.data.orderId,
      action: "manual_paid",
      note: parsed.data.note ?? null,
    },
  });

  revalidatePath(`/admin/orders/${parsed.data.orderId}`);
  revalidatePath("/admin/orders");
  return { ok: true };
}

// =============================================================================
// Internal admin note (history entry with `internal: true`, hidden from
// customer view). Used as a sticky scratchpad alongside the OrderStatusHistory.
// =============================================================================

export type InternalNoteState = { ok?: boolean; error?: string };

export async function addInternalNoteAction(
  _prev: InternalNoteState,
  formData: FormData
): Promise<InternalNoteState> {
  const session = await auth();
  if (!session?.user || (session.user.role !== "ADMIN" && session.user.role !== "STAFF")) {
    return { error: "Доступ запрещён" };
  }
  const parsed = z
    .object({
      orderId: z.string().min(1).max(40),
      note: z.string().trim().min(1, "Заметка не может быть пустой").max(2000),
    })
    .safeParse({
      orderId: formData.get("orderId"),
      note: formData.get("note"),
    });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Неверные параметры" };
  }
  const order = await db.order.findUnique({
    where: { id: parsed.data.orderId },
    select: { status: true },
  });
  if (!order) return { error: "Заказ не найден" };

  await db.orderStatusHistory.create({
    data: {
      orderId: parsed.data.orderId,
      status: order.status,
      comment: parsed.data.note,
      internal: true,
      changedBy: session.user.id,
    },
  });
  revalidatePath(`/admin/orders/${parsed.data.orderId}`);
  return { ok: true };
}
