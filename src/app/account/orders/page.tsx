import Link from "next/link";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { Badge } from "@/components/ui/badge";
import { formatDateTime } from "@/lib/format";
import { formatPrice } from "@/lib/money";
import { ORDER_STATUS_LABEL, ORDER_STATUS_TONE } from "@/lib/enum-labels";

export const metadata = { title: "Мои заказы" };

const FILTER_GROUPS = {
  active: ["PENDING", "PAID", "PROCESSING", "SHIPPED"] as const,
  completed: ["DELIVERED"] as const,
  cancelled: ["CANCELLED", "REFUNDED"] as const,
} as const;

type FilterKey = "all" | keyof typeof FILTER_GROUPS;

const FILTER_TABS: { key: FilterKey; label: string }[] = [
  { key: "all", label: "Все" },
  { key: "active", label: "Активные" },
  { key: "completed", label: "Завершённые" },
  { key: "cancelled", label: "Отменённые" },
];

type Props = {
  searchParams: Promise<{ status?: string; page?: string }>;
};

const PAGE_SIZE = 20;

export default async function OrdersPage({ searchParams }: Props) {
  const session = await auth();
  if (!session?.user?.id) return null;

  const sp = await searchParams;
  const filter = (sp.status as FilterKey) ?? "all";
  const page = Math.max(1, Number(sp.page) || 1);

  const statusFilter =
    filter !== "all" && FILTER_GROUPS[filter as keyof typeof FILTER_GROUPS]
      ? { in: [...FILTER_GROUPS[filter as keyof typeof FILTER_GROUPS]] }
      : undefined;

  const where = {
    userId: session.user.id,
    ...(statusFilter ? { status: statusFilter } : {}),
  };

  const [orders, total] = await Promise.all([
    db.order.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: {
        items: {
          select: { id: true, productName: true, quantity: true },
          take: 3,
        },
        _count: { select: { items: true } },
      },
      take: PAGE_SIZE,
      skip: (page - 1) * PAGE_SIZE,
    }),
    db.order.count({ where }),
  ]);
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 className="font-heading text-xl font-semibold">Мои заказы</h2>
      </div>

      {/* Filter chips — horizontal scroll on tight screens. */}
      <nav
        aria-label="Фильтр заказов"
        className="-mx-4 mt-5 flex gap-1.5 overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden md:mx-0 md:flex-wrap md:px-0"
      >
        {FILTER_TABS.map((t) => {
          const isActive = filter === t.key;
          return (
            <Link
              key={t.key}
              href={t.key === "all" ? "/account/orders" : `/account/orders?status=${t.key}`}
              scroll={false}
              className={`inline-flex h-9 shrink-0 items-center rounded-full px-4 text-xs font-medium transition-colors ${
                isActive
                  ? "bg-foreground text-background"
                  : "bg-secondary/60 text-foreground hover:bg-secondary"
              }`}
            >
              {t.label}
            </Link>
          );
        })}
      </nav>

      {orders.length === 0 ? (
        <div className="mt-5 rounded-3xl border border-dashed border-border bg-card/40 p-10 text-center text-muted-foreground">
          {filter === "all"
            ? "У вас пока нет заказов."
            : "В этом фильтре заказов нет."}
        </div>
      ) : (
        <div className="mt-5 space-y-3">
          {orders.map((o) => (
            <Link
              key={o.id}
              href={`/account/orders/${o.number}`}
              className="block rounded-2xl border border-border bg-card p-5 card-hover-static"
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-base font-bold">
                      {o.number}
                    </span>
                    <Badge
                      className={`rounded-full ${ORDER_STATUS_TONE[o.status]} border-0`}
                    >
                      {ORDER_STATUS_LABEL[o.status]}
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {formatDateTime(o.createdAt)} · {o._count.items}{" "}
                    {o._count.items === 1
                      ? "товар"
                      : o._count.items < 5
                        ? "товара"
                        : "товаров"}
                  </p>
                  <p className="mt-2 line-clamp-1 text-sm text-muted-foreground">
                    {o.items.map((i) => i.productName).join(", ")}
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-heading text-xl font-bold tabular-nums">
                    {formatPrice(o.total)}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {o.paymentStatus === "paid" ? "Оплачен" : "Ожидает оплаты"}
                  </p>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}

      {totalPages > 1 && (
        <nav className="mt-5 flex items-center justify-end gap-1.5 text-sm">
          {page > 1 && (
            <Link
              href={`?${new URLSearchParams({
                ...(filter !== "all" ? { status: filter } : {}),
                page: String(page - 1),
              }).toString()}`}
              className="rounded-full border border-border px-3 py-1.5 hover:bg-secondary"
            >
              ← Назад
            </Link>
          )}
          <span className="text-muted-foreground">
            {page} / {totalPages}
          </span>
          {page < totalPages && (
            <Link
              href={`?${new URLSearchParams({
                ...(filter !== "all" ? { status: filter } : {}),
                page: String(page + 1),
              }).toString()}`}
              className="rounded-full border border-border px-3 py-1.5 hover:bg-secondary"
            >
              Вперёд →
            </Link>
          )}
        </nav>
      )}
    </section>
  );
}
