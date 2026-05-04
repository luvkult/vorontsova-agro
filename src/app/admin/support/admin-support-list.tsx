"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CircleDot, Inbox, MessageCircle } from "lucide-react";
import { cn } from "@/lib/utils";

type Ticket = {
  id: string;
  number: string;
  subject: string;
  status: "OPEN" | "PENDING" | "RESOLVED" | "CLOSED";
  priority: "LOW" | "NORMAL" | "HIGH" | "URGENT";
  unreadByAdmin: number;
  lastMessageAt: string;
  customer: { name: string; email: string };
  messageCount: number;
};

const STATUS_LABEL: Record<Ticket["status"], string> = {
  OPEN: "Открыт",
  PENDING: "В работе",
  RESOLVED: "Решён",
  CLOSED: "Закрыт",
};

const STATUS_COLOR: Record<Ticket["status"], string> = {
  OPEN: "bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200",
  PENDING: "bg-blue-100 text-blue-900 dark:bg-blue-900/40 dark:text-blue-200",
  RESOLVED: "bg-emerald-100 text-emerald-900 dark:bg-emerald-900/40 dark:text-emerald-200",
  CLOSED: "bg-zinc-200 text-zinc-700 dark:bg-zinc-700/40 dark:text-zinc-300",
};

const FILTERS: Array<{ key: "all" | Ticket["status"]; label: string }> = [
  { key: "all", label: "Все" },
  { key: "OPEN", label: "Открытые" },
  { key: "PENDING", label: "В работе" },
  { key: "RESOLVED", label: "Решённые" },
  { key: "CLOSED", label: "Закрытые" },
];

export function AdminSupportList({ initial }: { initial: Ticket[] }) {
  const [tickets, setTickets] = useState<Ticket[]>(initial);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["key"]>("all");

  // Subscribe to admin SSE — new tickets / messages arrive in real time.
  useEffect(() => {
    const es = new EventSource("/api/admin/support/stream");
    es.onmessage = (e) => {
      try {
        const data = JSON.parse(e.data) as
          | { type: "ticket.created"; ticket: { id: string; number: string; subject: string; status: Ticket["status"]; priority: Ticket["priority"]; lastMessageAt: string; userId: string | null; guestName: string | null; guestEmail: string | null } }
          | { type: "message"; ticketId: string; message: { createdAt: string } }
          | { type: "status"; ticket: { id: string; status: Ticket["status"] } };
        if (data.type === "ticket.created") {
          const t = data.ticket;
          setTickets((prev) => [
            {
              id: t.id,
              number: t.number,
              subject: t.subject,
              status: t.status,
              priority: t.priority,
              unreadByAdmin: 1,
              lastMessageAt: t.lastMessageAt,
              customer: {
                name: t.guestName || "Клиент",
                email: t.guestEmail || "",
              },
              messageCount: 1,
            },
            ...prev.filter((p) => p.id !== t.id),
          ]);
        }
        if (data.type === "message") {
          setTickets((prev) =>
            prev.map((p) =>
              p.id === data.ticketId
                ? {
                    ...p,
                    lastMessageAt: data.message.createdAt,
                    unreadByAdmin: p.unreadByAdmin + 1,
                    messageCount: p.messageCount + 1,
                  }
                : p
            )
          );
        }
        if (data.type === "status") {
          setTickets((prev) =>
            prev.map((p) =>
              p.id === data.ticket.id ? { ...p, status: data.ticket.status } : p
            )
          );
        }
      } catch {
        /* malformed */
      }
    };
    return () => es.close();
  }, []);

  const filtered = filter === "all" ? tickets : tickets.filter((t) => t.status === filter);

  return (
    <div className="rounded-2xl border border-border bg-card">
      <div className="flex items-center gap-2 overflow-x-auto border-b border-border p-3">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            type="button"
            onClick={() => setFilter(f.key)}
            className={cn(
              "shrink-0 rounded-full px-3 py-1.5 text-sm font-medium transition",
              filter === f.key
                ? "bg-foreground text-background"
                : "text-muted-foreground hover:bg-secondary hover:text-foreground"
            )}
          >
            {f.label}
            {f.key !== "all" && (
              <span className="ml-1.5 text-xs opacity-70">
                {tickets.filter((t) => t.status === f.key).length}
              </span>
            )}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="flex flex-col items-center gap-2 px-6 py-12 text-center text-muted-foreground">
          <Inbox className="size-10 opacity-40" />
          <p className="text-sm">Тикетов нет</p>
        </div>
      ) : (
        <ul className="divide-y divide-border">
          {filtered.map((t) => (
            <li key={t.id}>
              <Link
                href={`/admin/support/${t.id}`}
                className="flex items-start gap-3 px-4 py-3 transition hover:bg-secondary/50"
              >
                <div className="grid size-9 shrink-0 place-items-center rounded-full bg-secondary text-foreground">
                  <MessageCircle className="size-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-x-2">
                    <p className="truncate font-medium">{t.subject}</p>
                    <span className="font-mono text-[11px] text-muted-foreground">
                      {t.number}
                    </span>
                  </div>
                  <p className="truncate text-xs text-muted-foreground">
                    {t.customer.name}{" "}
                    {t.customer.email && <span className="opacity-70">· {t.customer.email}</span>}
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider",
                      STATUS_COLOR[t.status]
                    )}
                  >
                    {STATUS_LABEL[t.status]}
                  </span>
                  {t.unreadByAdmin > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-red-600 px-2 py-0.5 text-[10px] font-bold text-white">
                      <CircleDot className="size-2.5" /> {t.unreadByAdmin}
                    </span>
                  )}
                  <span className="text-[10px] text-muted-foreground">
                    {new Date(t.lastMessageAt).toLocaleString("ru-RU", {
                      day: "2-digit",
                      month: "2-digit",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
