import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { db } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { formatPrice } from "@/lib/money";
import { requireAdmin } from "@/lib/admin-guard";
import { ORDER_STATUS_LABEL, ORDER_STATUS_TONE } from "@/lib/enum-labels";

export const metadata = { title: "Админ · Дашборд" };

export default async function AdminDashboard() {
  await requireAdmin();
  const [
    totalOrders,
    pendingOrders,
    paidOrders,
    totalRevenue,
    totalProducts,
    totalUsers,
    recentOrders,
  ] = await Promise.all([
    db.order.count(),
    db.order.count({ where: { status: "PENDING" } }),
    db.order.count({ where: { paymentStatus: "paid" } }),
    db.order.aggregate({
      _sum: { total: true },
      where: { paymentStatus: "paid" },
    }),
    db.product.count({ where: { isActive: true, deletedAt: null } }),
    db.user.count(),
    db.order.findMany({
      take: 8,
      orderBy: { createdAt: "desc" },
      include: { user: { select: { email: true, name: true } } },
    }),
  ]);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-heading text-3xl font-bold tracking-tight md:text-4xl">
          Дашборд
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Сводка по магазину
        </p>
      </div>

      {/* 6 stats fit cleanly in a 2 / 3 / 6-column grid (mobile / tablet / wide).
          Avoids the half-empty second row that lg:grid-cols-4 produced. */}
      <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-6">
        <Stat label="Всего заказов" value={totalOrders} />
        <Stat label="Ожидают оплаты" value={pendingOrders} accent="warning" />
        <Stat label="Оплачены" value={paidOrders} accent="success" />
        <Stat label="Выручка" value={formatPrice(totalRevenue._sum.total ?? 0)} />
        <Stat label="Активных товаров" value={totalProducts} />
        <Stat label="Пользователей" value={totalUsers} />
      </div>

      <section className="rounded-3xl border border-border bg-card">
        <div className="flex items-center justify-between p-6">
          <h2 className="font-heading text-xl font-semibold">
            Последние заказы
          </h2>
          <Link
            href="/admin/orders"
            className="inline-flex items-center gap-1 text-sm text-brand hover:underline"
          >
            Все
            <ArrowUpRight className="size-3.5" />
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-xs uppercase tracking-wider text-muted-foreground">
              <tr className="border-y border-border">
                <th className="px-6 py-3 text-left">Номер</th>
                <th className="px-6 py-3 text-left">Клиент</th>
                <th className="px-6 py-3 text-left">Статус</th>
                <th className="px-6 py-3 text-right">Сумма</th>
                <th className="px-6 py-3 text-right">Дата</th>
              </tr>
            </thead>
            <tbody>
              {recentOrders.map((o) => (
                <tr
                  key={o.id}
                  className="border-b border-border last:border-b-0 hover:bg-secondary/30"
                >
                  <td className="px-6 py-3">
                    <Link
                      href={`/admin/orders/${o.id}`}
                      className="font-mono font-semibold hover:text-brand"
                    >
                      {o.number}
                    </Link>
                  </td>
                  <td className="px-6 py-3 text-muted-foreground">
                    {o.user?.name ?? o.guestEmail ?? "Гость"}
                  </td>
                  <td className="px-6 py-3">
                    <span
                      className={`rounded-full px-2.5 py-1 text-xs ${ORDER_STATUS_TONE[o.status]}`}
                    >
                      {ORDER_STATUS_LABEL[o.status]}
                    </span>
                  </td>
                  <td className="px-6 py-3 text-right font-medium">
                    {formatPrice(o.total)}
                  </td>
                  <td className="px-6 py-3 text-right text-xs text-muted-foreground">
                    {formatDateTime(o.createdAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function Stat({
  label,
  value,
  accent,
}: {
  label: string;
  value: string | number;
  accent?: "success" | "warning";
}) {
  const colors = {
    success: "text-success",
    warning: "text-warning",
  } as const;
  return (
    <div className="min-w-0 rounded-2xl border border-border bg-card p-5">
      <p className="truncate text-xs uppercase tracking-wider text-muted-foreground">
        {label}
      </p>
      {/* Big currency / count values must stay readable in full — clipping
          with ellipsis hides analytics. Card width is fixed, but the value
          row scrolls horizontally with a thin scrollbar so the user can
          drag/wheel to see every digit. `whitespace-nowrap` keeps it on a
          single line. `tabular-nums` aligns digits across cards. */}
      <div
        className={`mt-2 -mx-1 overflow-x-auto px-1 [scrollbar-width:thin]`}
      >
        <p
          className={`whitespace-nowrap font-heading text-xl font-bold tabular-nums md:text-2xl ${
            accent ? colors[accent] : ""
          }`}
          title={String(value)}
        >
          {value}
        </p>
      </div>
    </div>
  );
}
