import { notFound } from "next/navigation";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { formatPrice } from "@/lib/money";
import { OrderActions } from "../order-actions";
import { ResumePaymentButton } from "../resume-payment-button";
import { TrackingTimeline } from "./tracking-timeline";
import { InvoiceButton } from "@/components/invoice-button";
import {
  ORDER_STATUS_LABEL,
  ORDER_STATUS_TONE,
  PAYMENT_METHOD_LABEL,
  DELIVERY_METHOD_LABEL,
  paymentStatusLabel,
} from "@/lib/enum-labels";

const CANCELLABLE_STATUSES = new Set(["PENDING", "PAID", "PROCESSING"]);

type Props = { params: Promise<{ number: string }> };

export async function generateMetadata({ params }: Props) {
  const { number } = await params;
  return { title: `Заказ ${number}` };
}

export default async function OrderDetailPage({ params }: Props) {
  const session = await auth();
  if (!session?.user?.id) return null;
  const { number } = await params;

  const order = await db.order.findUnique({
    where: { number },
    include: {
      items: { include: { product: { select: { slug: true } } } },
      shippingAddress: true,
      city: true,
      user: { select: { name: true, email: true, phone: true } },
      history: {
        where: { internal: false },
        orderBy: { createdAt: "desc" },
      },
    },
  });
  if (!order || order.userId !== session.user.id) notFound();

  return (
    <div className="space-y-6">
      <div className="rounded-3xl border border-border bg-card p-6 md:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="font-heading text-2xl font-bold">
              Заказ {order.number}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {formatDateTime(order.createdAt)}
            </p>
          </div>
          <Badge
            className={`rounded-full px-3 py-1 ${ORDER_STATUS_TONE[order.status]} border-0`}
          >
            {ORDER_STATUS_LABEL[order.status]}
          </Badge>
        </div>

        {order.status === "PENDING" &&
          order.paymentStatus !== "paid" &&
          (order.paymentMethod === "YOOKASSA" ||
            order.paymentMethod === "CARD") && (
            <div className="mt-5 flex flex-wrap items-center gap-3 rounded-2xl border border-warning/30 bg-warning/5 p-4">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">
                  Заказ ждёт оплату
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Сессия в ЮKassa могла прерваться. Запустите оплату заново —
                  откроется форма с этим же заказом.
                </p>
              </div>
              <ResumePaymentButton orderNumber={order.number} />
            </div>
          )}

        <div className="mt-4 flex flex-wrap gap-2">
          <OrderActions
            orderId={order.id}
            orderNumber={order.number}
            canCancel={CANCELLABLE_STATUSES.has(order.status)}
          />
          <InvoiceButton
            data={{
              number: order.number,
              createdAt: order.createdAt.toISOString(),
              customerName: order.shippingAddress?.fullName ?? order.user?.name ?? "Клиент",
              customerEmail: order.user?.email ?? order.guestEmail ?? "",
              customerPhone: order.shippingAddress?.phone ?? order.user?.phone ?? undefined,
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
            label="Накладная (PDF)"
          />
        </div>

        <Separator className="my-6" />

        <TrackingTimeline status={order.status} />

        {order.status !== "CANCELLED" && order.status !== "REFUNDED" && (
          <Separator className="my-6" />
        )}

        <ul className="space-y-3">
          {order.items.map((it) => (
            <li
              key={it.id}
              className="flex items-start justify-between gap-4 text-sm"
            >
              <div>
                <p className="font-medium">{it.productName}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Артикул: {it.productSku} · {it.quantity} ×{" "}
                  {formatPrice(it.unitPrice)}
                </p>
              </div>
              <p className="font-heading font-semibold">
                {formatPrice(it.totalPrice)}
              </p>
            </li>
          ))}
        </ul>

        <Separator className="my-6" />

        <dl className="space-y-3 text-sm">
          <Row label="Товары" value={formatPrice(order.subtotal)} />
          <Row label="Доставка" value={formatPrice(order.deliveryCost)} />
          {order.discount > 0 && (
            <Row label="Скидка" value={`-${formatPrice(order.discount)}`} />
          )}
          <Row
            label="Итого"
            value={formatPrice(order.total)}
            big
          />
        </dl>
      </div>

      {order.shippingAddress && (
        <div className="rounded-3xl border border-border bg-card p-6 md:p-8">
          <h3 className="font-heading text-lg font-semibold">Доставка</h3>
          <dl className="mt-4 space-y-2 text-sm">
            <Row label="Получатель" value={order.shippingAddress.fullName} />
            <Row label="Телефон" value={order.shippingAddress.phone} />
            <Row
              label="Адрес"
              value={[
                order.shippingAddress.cityName,
                order.shippingAddress.street,
                order.shippingAddress.house,
                order.shippingAddress.apartment &&
                  `кв. ${order.shippingAddress.apartment}`,
              ]
                .filter(Boolean)
                .join(", ")}
            />
            <Row
              label="Способ доставки"
              value={DELIVERY_METHOD_LABEL[order.deliveryMethod]}
            />
            <Row
              label="Оплата"
              value={`${PAYMENT_METHOD_LABEL[order.paymentMethod]} · ${paymentStatusLabel(order.paymentStatus)}`}
            />
            {order.trackingNumber && (
              <div className="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-1">
                <dt className="text-muted-foreground">Трек-номер</dt>
                <dd className="text-right">
                  <a
                    href={`https://www.cdek.ru/ru/tracking?order_id=${order.trackingNumber}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-mono font-semibold text-brand hover:underline"
                  >
                    {order.trackingNumber}
                  </a>
                </dd>
              </div>
            )}
          </dl>
        </div>
      )}

      {order.status === "DELIVERED" && (
        <div className="rounded-3xl border border-success/30 bg-success/5 p-6 md:p-8">
          <h3 className="font-heading text-lg font-semibold">
            Заказ доставлен — оставьте отзыв
          </h3>
          <p className="mt-2 text-sm text-muted-foreground">
            Расскажите о товарах — это поможет другим покупателям выбрать.
          </p>
          <ul className="mt-4 space-y-2">
            {order.items.map((it) => (
              <li
                key={it.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4 text-sm"
              >
                <span className="font-medium">{it.productName}</span>
                <Link
                  href={
                    it.product?.slug
                      ? `/p/${it.product.slug}#reviews`
                      : `/search?q=${encodeURIComponent(it.productName)}`
                  }
                  className="inline-flex h-9 items-center rounded-full bg-foreground px-4 text-xs font-semibold text-background transition-colors hover:bg-foreground/85"
                >
                  Написать отзыв
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      {order.history.length > 0 && (
        <div className="rounded-3xl border border-border bg-card p-6 md:p-8">
          <h3 className="font-heading text-lg font-semibold">История статусов</h3>
          <ol className="mt-4 space-y-4">
            {order.history.map((h) => (
              <li key={h.id} className="flex gap-4">
                <div className="mt-1.5 size-2 shrink-0 rounded-full bg-brand" />
                <div>
                  <p className="font-medium">{ORDER_STATUS_LABEL[h.status]}</p>
                  <p className="text-xs text-muted-foreground">
                    {formatDateTime(h.createdAt)}
                  </p>
                  {h.comment && (
                    <p className="mt-1 text-sm text-muted-foreground">
                      {h.comment}
                    </p>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </div>
      )}

      <Link
        href="/account/orders"
        className="text-sm text-muted-foreground hover:underline"
      >
        ← К списку заказов
      </Link>
    </div>
  );
}

function Row({
  label,
  value,
  big,
}: {
  label: string;
  value: string;
  big?: boolean;
}) {
  // Mobile: stacked (label on top, value below) so long values like full
  // addresses don't collide with the label. sm+: inline with a healthy gap
  // and right-aligned value, like a classic invoice line.
  return (
    <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6">
      <dt className="shrink-0 text-xs uppercase tracking-wider text-muted-foreground sm:text-sm sm:normal-case sm:tracking-normal">
        {label}
      </dt>
      <dd
        className={`min-w-0 break-words sm:text-right ${
          big ? "font-heading text-xl font-bold" : "font-medium"
        }`}
      >
        {value}
      </dd>
    </div>
  );
}
