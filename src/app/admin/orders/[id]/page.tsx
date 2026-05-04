import Link from "next/link";
import { notFound } from "next/navigation";
import { Separator } from "@/components/ui/separator";
import { db } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { formatPrice } from "@/lib/money";
import { requireAdmin } from "@/lib/admin-guard";
import {
  ORDER_STATUS_LABEL,
  ORDER_STATUS_TONE,
  PAYMENT_METHOD_LABEL,
  DELIVERY_METHOD_LABEL,
  paymentStatusLabel,
} from "@/lib/enum-labels";
import { InvoiceButton } from "@/components/invoice-button";
import { StatusForm } from "./status-form";

type Props = { params: Promise<{ id: string }> };

export default async function AdminOrderPage({ params }: Props) {
  await requireAdmin();
  const { id } = await params;
  const order = await db.order.findUnique({
    where: { id },
    include: {
      user: true,
      items: true,
      shippingAddress: true,
      city: true,
      history: { orderBy: { createdAt: "desc" } },
    },
  });
  if (!order) notFound();

  // Customer history — last 5 orders excluding the current one.
  const customerOrders = order.userId
    ? await db.order.findMany({
        where: { userId: order.userId, id: { not: order.id } },
        orderBy: { createdAt: "desc" },
        select: { id: true, number: true, status: true, total: true, createdAt: true },
        take: 5,
      })
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-bold">{order.number}</h1>
          <p className="text-sm text-muted-foreground">
            {formatDateTime(order.createdAt)}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold ${ORDER_STATUS_TONE[order.status]}`}
          >
            {ORDER_STATUS_LABEL[order.status]}
          </span>
          <InvoiceButton
            data={{
              number: order.number,
              createdAt: order.createdAt.toISOString(),
              customerName: order.user?.name ?? order.shippingAddress?.fullName ?? "Гость",
              customerEmail: order.user?.email ?? order.guestEmail ?? "",
              customerPhone: order.user?.phone ?? order.guestPhone ?? undefined,
              city: order.city?.name,
              address: order.shippingAddress
                ? `${order.shippingAddress.street}${order.shippingAddress.house ? `, ${order.shippingAddress.house}` : ""}${order.shippingAddress.apartment ? `, кв. ${order.shippingAddress.apartment}` : ""}`
                : undefined,
              pickupPointAddress: order.pickupPointAddress ?? undefined,
              trackingNumber: order.trackingNumber ?? undefined,
              deliveryMethod: DELIVERY_METHOD_LABEL[order.deliveryMethod],
              paymentMethod: PAYMENT_METHOD_LABEL[order.paymentMethod],
              items: order.items.map((it) => ({
                productName: it.productName,
                productSku: it.productSku,
                unitPrice: it.unitPrice,
                quantity: it.quantity,
                totalPrice: it.totalPrice,
              })),
              subtotal: order.subtotal,
              discount: order.discount,
              deliveryCost: order.deliveryCost,
              total: order.total,
            }}
          />
        </div>
      </div>

      <StatusForm
        orderId={order.id}
        orderNumber={order.number}
        currentStatus={order.status}
        deliveryMethod={order.deliveryMethod}
        paymentStatus={order.paymentStatus}
        paymentMethod={order.paymentMethod}
        cdekUuid={order.cdekUuid}
        trackingNumber={order.trackingNumber}
        trackingUrl={order.trackingUrl}
      />

      {/* Items */}
      <section className="rounded-3xl border border-border bg-card p-6">
        <h2 className="font-heading text-lg font-semibold">Позиции</h2>
        <ul className="mt-4 divide-y divide-border">
          {order.items.map((it) => (
            <li
              key={it.id}
              className="flex items-start justify-between gap-3 py-3 text-sm"
            >
              <div>
                <p className="font-medium">{it.productName}</p>
                <p className="text-xs text-muted-foreground">
                  {it.productSku} · {it.quantity} × {formatPrice(it.unitPrice)}
                </p>
              </div>
              <span className="font-heading font-semibold">
                {formatPrice(it.totalPrice)}
              </span>
            </li>
          ))}
        </ul>
        <Separator className="my-4" />
        <dl className="space-y-2 text-sm">
          <div className="flex justify-between">
            <dt>Товары</dt>
            <dd>{formatPrice(order.subtotal)}</dd>
          </div>
          <div className="flex justify-between">
            <dt>Доставка</dt>
            <dd>{formatPrice(order.deliveryCost)}</dd>
          </div>
          <div className="flex justify-between font-heading text-lg font-bold">
            <dt>Итог</dt>
            <dd>{formatPrice(order.total)}</dd>
          </div>
        </dl>
      </section>

      {/* Customer */}
      <section className="grid gap-4 md:grid-cols-2">
        <div className="rounded-3xl border border-border bg-card p-6">
          <h3 className="font-heading text-base font-semibold">Клиент</h3>
          <dl className="mt-3 space-y-1.5 text-sm">
            <p>{order.user?.name ?? "Гость"}</p>
            <p className="text-muted-foreground">
              {order.user?.email ?? order.guestEmail}
            </p>
            <p className="text-muted-foreground">
              {order.user?.phone ?? order.guestPhone}
            </p>
          </dl>
        </div>
        {order.shippingAddress && (
          <div className="rounded-3xl border border-border bg-card p-6">
            <h3 className="font-heading text-base font-semibold">Адрес</h3>
            <p className="mt-3 text-sm">
              {order.shippingAddress.cityName}, {order.shippingAddress.street}
              {order.shippingAddress.house ? `, ${order.shippingAddress.house}` : ""}
              {order.shippingAddress.apartment
                ? `, кв. ${order.shippingAddress.apartment}`
                : ""}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              {order.shippingAddress.fullName}, {order.shippingAddress.phone}
            </p>
          </div>
        )}
      </section>

      {/* Способ оплаты + доставки */}
      <section className="grid gap-4 md:grid-cols-2">
        <div className="rounded-3xl border border-border bg-card p-6">
          <h3 className="font-heading text-base font-semibold">Оплата</h3>
          <dl className="mt-3 space-y-1.5 text-sm">
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Способ</dt>
              <dd>{PAYMENT_METHOD_LABEL[order.paymentMethod]}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Статус</dt>
              <dd>{paymentStatusLabel(order.paymentStatus)}</dd>
            </div>
          </dl>
        </div>
        <div className="rounded-3xl border border-border bg-card p-6">
          <h3 className="font-heading text-base font-semibold">Доставка</h3>
          <dl className="mt-3 space-y-1.5 text-sm">
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Способ</dt>
              <dd>{DELIVERY_METHOD_LABEL[order.deliveryMethod]}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Стоимость</dt>
              <dd>{formatPrice(order.deliveryCost)}</dd>
            </div>
          </dl>
        </div>
      </section>

      {/* Customer order history */}
      {customerOrders.length > 0 && (
        <section className="rounded-3xl border border-border bg-card p-6">
          <h3 className="font-heading text-base font-semibold">Прошлые заказы клиента</h3>
          <ul className="mt-3 divide-y divide-border text-sm">
            {customerOrders.map((co) => (
              <li key={co.id} className="flex items-center justify-between gap-3 py-2">
                <Link href={`/admin/orders/${co.id}`} className="font-mono text-brand hover:underline">
                  {co.number}
                </Link>
                <span className="text-xs text-muted-foreground">
                  {formatDateTime(co.createdAt)}
                </span>
                <span className="font-medium">{formatPrice(co.total)}</span>
                <span className={`rounded-full px-2 py-0.5 text-[10px] ${ORDER_STATUS_TONE[co.status]}`}>
                  {ORDER_STATUS_LABEL[co.status]}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* History */}
      <section className="rounded-3xl border border-border bg-card p-6">
        <h3 className="font-heading text-base font-semibold">История</h3>
        <ol className="mt-3 space-y-3 text-sm">
          {order.history.map((h) => (
            <li key={h.id} className="flex gap-4">
              <span
                className={`size-2 mt-1.5 rounded-full ${h.internal ? "bg-amber-500" : "bg-brand"}`}
              />
              <div>
                <p className="font-medium">
                  {h.internal ? "📝 Заметка" : ORDER_STATUS_LABEL[h.status]}
                </p>
                <p className="text-xs text-muted-foreground">
                  {formatDateTime(h.createdAt)}
                </p>
                {h.comment && (
                  <p className="mt-0.5 text-xs whitespace-pre-wrap">{h.comment}</p>
                )}
              </div>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
