import Link from "next/link";
import {
  Bell,
  ShoppingCart,
  Headphones,
  AlertTriangle,
  UserPlus,
  CreditCard,
} from "lucide-react";
import { db } from "@/lib/db";
import { formatPrice } from "@/lib/money";
import { ORDER_STATUS_LABEL, PAYMENT_STATUS_LABEL } from "@/lib/enum-labels";

export const metadata = { title: "Уведомления — Админ" };

// Aggregated activity feed for staff. We don't write per-admin
// Notification rows on every business event (fan-out cost vs. volume
// not worth it for a single-tenant shop) — instead this page reads
// the source tables directly and builds a unified, time-ordered list.
//
// Real-time toasts via AdminNotificationListener cover "right now";
// this page covers "what happened while I was away".

type Item = {
  id: string;
  ts: Date;
  icon: typeof Bell;
  label: string;
  detail: string;
  href: string;
  tone: "default" | "warn" | "success";
};

const RECENT_WINDOW_DAYS = 7;

export default async function AdminNotificationsPage() {
  const since = new Date(Date.now() - RECENT_WINDOW_DAYS * 24 * 60 * 60 * 1000);

  const [orders, tickets, lowStock, signups] = await Promise.all([
    db.order.findMany({
      where: { createdAt: { gte: since } },
      orderBy: { createdAt: "desc" },
      take: 30,
      select: {
        id: true,
        number: true,
        total: true,
        status: true,
        paymentStatus: true,
        createdAt: true,
        user: { select: { name: true, email: true } },
      },
    }),
    db.supportTicket.findMany({
      where: {
        createdAt: { gte: since },
        status: { in: ["OPEN", "PENDING"] },
      },
      orderBy: { createdAt: "desc" },
      take: 20,
      select: {
        id: true,
        number: true,
        subject: true,
        priority: true,
        createdAt: true,
        guestName: true,
        guestEmail: true,
        user: { select: { name: true, email: true } },
        unreadByAdmin: true,
      },
    }),
    db.product.findMany({
      where: {
        deletedAt: null,
        isActive: true,
        variants: { some: { stock: { lte: 3 } } },
      },
      orderBy: { updatedAt: "desc" },
      take: 20,
      select: {
        id: true,
        name: true,
        sku: true,
        updatedAt: true,
        variants: { select: { stock: true } },
      },
    }),
    db.user.findMany({
      where: { createdAt: { gte: since }, role: "CUSTOMER" },
      orderBy: { createdAt: "desc" },
      take: 20,
      select: { id: true, name: true, email: true, createdAt: true },
    }),
  ]);

  const items: Item[] = [];

  for (const o of orders) {
    items.push({
      id: `order-${o.id}`,
      ts: o.createdAt,
      icon: o.paymentStatus === "paid" ? CreditCard : ShoppingCart,
      label:
        o.paymentStatus === "paid"
          ? `Оплачен заказ ${o.number}`
          : `Новый заказ ${o.number}`,
      detail: `${formatPrice(o.total)} · ${o.user?.name ?? o.user?.email ?? "гость"} · ${ORDER_STATUS_LABEL[o.status]} / ${PAYMENT_STATUS_LABEL[o.paymentStatus]}`,
      href: `/admin/orders/${o.id}`,
      tone: o.paymentStatus === "paid" ? "success" : "default",
    });
  }

  for (const t of tickets) {
    items.push({
      id: `ticket-${t.id}`,
      ts: t.createdAt,
      icon: Headphones,
      label: `Тикет ${t.number}: ${t.subject}`,
      detail: `${t.user?.name ?? t.user?.email ?? t.guestName ?? t.guestEmail ?? "гость"} · приоритет ${t.priority.toLowerCase()}${t.unreadByAdmin > 0 ? ` · ${t.unreadByAdmin} непрочитанных` : ""}`,
      href: `/admin/support/${t.id}`,
      tone: t.unreadByAdmin > 0 ? "warn" : "default",
    });
  }

  for (const p of lowStock) {
    const total = p.variants.reduce((s, v) => s + v.stock, 0);
    items.push({
      id: `stock-${p.id}`,
      ts: p.updatedAt,
      icon: AlertTriangle,
      label: `Заканчивается: ${p.name}`,
      detail: `Артикул ${p.sku} · остаток ${total} шт.`,
      href: `/admin/products/${p.id}`,
      tone: "warn",
    });
  }

  for (const u of signups) {
    items.push({
      id: `signup-${u.id}`,
      ts: u.createdAt,
      icon: UserPlus,
      label: `Новый клиент: ${u.name ?? u.email}`,
      detail: u.email,
      href: `/admin/users`,
      tone: "default",
    });
  }

  items.sort((a, b) => b.ts.getTime() - a.ts.getTime());

  return (
    <div className="space-y-6">
      <header className="flex items-end justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-bold tracking-tight md:text-3xl">
            Уведомления
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Активность за последние {RECENT_WINDOW_DAYS} дней. В реальном
            времени уведомления приходят всплывающим тостом — здесь полная
            история для тех, что вы не успели увидеть.
          </p>
        </div>
      </header>

      {items.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-border bg-card/40 p-10 text-center">
          <Bell className="mx-auto size-10 text-muted-foreground" />
          <h2 className="mt-4 font-heading text-xl font-bold">Тихо</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            За последнюю неделю никаких новых заказов, тикетов или
            регистраций.
          </p>
        </div>
      ) : (
        <ul className="space-y-2">
          {items.map((item) => (
            <li key={item.id}>
              <Link
                href={item.href}
                className="flex items-start gap-3 rounded-2xl border border-border bg-card p-4 transition-colors hover:bg-secondary/40"
              >
                <span
                  className={
                    item.tone === "warn"
                      ? "grid size-9 shrink-0 place-items-center rounded-full bg-ochre/15 text-ochre"
                      : item.tone === "success"
                        ? "grid size-9 shrink-0 place-items-center rounded-full bg-brand/15 text-brand"
                        : "grid size-9 shrink-0 place-items-center rounded-full bg-secondary text-foreground/70"
                  }
                >
                  <item.icon className="size-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{item.label}</p>
                  <p className="mt-0.5 truncate text-xs text-muted-foreground">
                    {item.detail}
                  </p>
                </div>
                <time className="shrink-0 text-xs text-muted-foreground">
                  {item.ts.toLocaleString("ru-RU", {
                    day: "2-digit",
                    month: "short",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </time>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
