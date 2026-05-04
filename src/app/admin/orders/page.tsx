import Link from "next/link";
import type { OrderStatus, DeliveryMethod } from "@/generated/prisma/enums";
import { db } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { formatPrice } from "@/lib/money";
import { requireAdmin } from "@/lib/admin-guard";
import {
  ORDER_STATUS_LABEL,
  ORDER_STATUS_TONE,
  DELIVERY_METHOD_LABEL,
  paymentStatusLabel,
} from "@/lib/enum-labels";
import { OrdersFilterBar } from "./orders-filter-bar";

export const metadata = { title: "Админ · Заказы" };

const PAGE_SIZE = 50;

const QUICK_VIEWS = [
  { key: "pending_payment", label: "Ждут оплату", filter: { status: "PENDING" as OrderStatus } },
  { key: "to_pack", label: "К сборке", filter: { status: "PAID" as OrderStatus } },
  { key: "to_ship", label: "К отгрузке", filter: { status: "PROCESSING" as OrderStatus } },
  { key: "today", label: "Сегодня", filter: { today: true } },
  { key: "with_tracking", label: "С трекингом", filter: { withTracking: true } },
  { key: "cancelled", label: "Отменённые", filter: { status: "CANCELLED" as OrderStatus } },
];

type Props = {
  searchParams: Promise<{
    page?: string;
    q?: string;
    status?: OrderStatus;
    delivery?: DeliveryMethod;
    view?: string;
  }>;
};

export default async function AdminOrdersPage({ searchParams }: Props) {
  await requireAdmin();
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const q = (sp.q ?? "").trim();
  const view = QUICK_VIEWS.find((v) => v.key === sp.view);

  const where: Record<string, unknown> = {};
  if (q) {
    // Search across order number, tracking, customer name/email/phone.
    where.OR = [
      { number: { contains: q, mode: "insensitive" } },
      { trackingNumber: { contains: q, mode: "insensitive" } },
      { guestEmail: { contains: q, mode: "insensitive" } },
      { guestPhone: { contains: q, mode: "insensitive" } },
      { user: { name: { contains: q, mode: "insensitive" } } },
      { user: { email: { contains: q, mode: "insensitive" } } },
    ];
  }
  if (sp.status) where.status = sp.status;
  if (sp.delivery) where.deliveryMethod = sp.delivery;
  if (view?.filter.status) where.status = view.filter.status;
  if (view?.filter.today) {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    where.createdAt = { gte: start };
  }
  if (view?.filter.withTracking) {
    where.trackingNumber = { not: null };
  }

  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const [
    orders,
    total,
    statusCounts,
    totalAll,
    todayCount,
    withTrackingCount,
  ] = await Promise.all([
    db.order.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: {
        user: { select: { name: true, email: true } },
        city: { select: { name: true } },
        _count: { select: { items: true } },
      },
      take: PAGE_SIZE,
      skip: (page - 1) * PAGE_SIZE,
    }),
    db.order.count({ where }),
    db.order.groupBy({ by: ["status"], _count: true }),
    db.order.count(),
    db.order.count({ where: { createdAt: { gte: startOfToday } } }),
    db.order.count({ where: { trackingNumber: { not: null } } }),
  ]);
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const counts = Object.fromEntries(statusCounts.map((s) => [s.status, s._count]));

  function buildHref(extra: Record<string, string | undefined>) {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries({ q, status: sp.status, delivery: sp.delivery, view: sp.view, ...extra })) {
      if (v) params.set(k, String(v));
    }
    const s = params.toString();
    return s ? `?${s}` : "";
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-heading text-3xl font-bold tracking-tight md:text-4xl">Заказы</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Всего: {total} · страница {page} из {totalPages}
          </p>
        </div>
      </div>

      <OrdersFilterBar
        q={q}
        status={sp.status}
        delivery={sp.delivery}
        view={sp.view}
        totalAll={totalAll}
        quickViews={QUICK_VIEWS.map((v) => ({
          key: v.key,
          label: v.label,
          count: v.filter.status
            ? (counts[v.filter.status] ?? 0)
            : v.filter.today
              ? todayCount
              : v.filter.withTracking
                ? withTrackingCount
                : undefined,
        }))}
      />

      <div className="overflow-x-auto rounded-2xl border border-border bg-card">
        <table className="w-full text-sm">
          <thead className="text-xs uppercase tracking-wider text-muted-foreground">
            <tr className="border-b border-border">
              <th className="px-4 py-3 text-left">Номер</th>
              <th className="px-4 py-3 text-left">Клиент</th>
              <th className="px-4 py-3 text-left">Город</th>
              <th className="px-4 py-3 text-left">Доставка</th>
              <th className="px-4 py-3 text-left">Статус</th>
              <th className="px-4 py-3 text-left">Оплата</th>
              <th className="px-4 py-3 text-left">Трек</th>
              <th className="px-4 py-3 text-right">Сумма</th>
              <th className="px-4 py-3 text-right">Создан</th>
            </tr>
          </thead>
          <tbody>
            {orders.length === 0 ? (
              <tr>
                <td colSpan={9} className="px-5 py-8 text-center text-sm text-muted-foreground">
                  Под фильтр ничего не попало. Попробуйте сбросить параметры.
                </td>
              </tr>
            ) : (
              orders.map((o) => (
                <tr key={o.id} className="border-b border-border last:border-b-0 hover:bg-secondary/30">
                  <td className="px-4 py-3">
                    <Link href={`/admin/orders/${o.id}`} className="font-mono font-semibold hover:text-brand">
                      {o.number}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {o.user?.name ?? o.guestEmail ?? "Гость"}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {o.city?.name ?? "—"}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {DELIVERY_METHOD_LABEL[o.deliveryMethod]}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2.5 py-1 text-xs ${ORDER_STATUS_TONE[o.status]}`}>
                      {ORDER_STATUS_LABEL[o.status]}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs">
                    {o.paymentStatus === "paid" ? (
                      <span className="text-success">Оплачен</span>
                    ) : (
                      <span className="text-warning">{paymentStatusLabel(o.paymentStatus)}</span>
                    )}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                    {o.trackingNumber ?? "—"}
                  </td>
                  <td className="px-4 py-3 text-right font-medium">
                    {formatPrice(o.total)}
                  </td>
                  <td className="px-4 py-3 text-right text-xs text-muted-foreground">
                    {formatDateTime(o.createdAt)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {totalPages > 1 && (
        <nav className="flex items-center justify-end gap-1.5 text-sm">
          {page > 1 && (
            <Link
              href={buildHref({ page: String(page - 1) })}
              className="rounded-full border border-border px-3 py-1.5 hover:bg-secondary"
            >
              ← Назад
            </Link>
          )}
          <span className="text-muted-foreground">{page} / {totalPages}</span>
          {page < totalPages && (
            <Link
              href={buildHref({ page: String(page + 1) })}
              className="rounded-full border border-border px-3 py-1.5 hover:bg-secondary"
            >
              Вперёд →
            </Link>
          )}
        </nav>
      )}
    </div>
  );
}
