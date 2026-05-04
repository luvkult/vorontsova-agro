"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { playNotificationSound } from "@/lib/notification-sound";

// Cross-page admin notification stream. Subscribes to the same
// ADMIN_CHANNEL the /admin/support page already uses, but mounts in
// admin/layout so admins on /admin/orders, /admin/products, etc. also
// get pinged when a new support ticket / customer reply arrives.
//
// Telegram bot covers offline/away push. This listener handles in-page
// real-time so admins don't have to keep /admin/support open or refresh.

type StreamEvent =
  | { type: "ticket.created"; ticket: { id: string; number: string; subject: string } }
  | {
      type: "message";
      ticketId: string;
      message: { role: "CUSTOMER" | "ADMIN" | "SYSTEM"; body: string };
    }
  | {
      type: "order.created";
      order: {
        id: string;
        number: string;
        total: number;
        customerName: string;
        city: string;
      };
    }
  | {
      type: "order.low-stock";
      product: { id: string; name: string; stock: number };
    }
  | {
      type: "user.signup";
      user: { id: string; email: string; name: string | null };
    }
  | {
      type: "order.paid";
      order: { id: string; number: string; total: number };
    };

export function AdminNotificationListener() {
  const router = useRouter();
  // EventSource auto-reconnects; we still keep a ref to dispose on unmount.
  const esRef = useRef<EventSource | null>(null);
  // Suppress sound + toast on the very first replay (browsers may
  // re-deliver the last event when SSE reconnects after navigation).
  const seen = useRef(new Set<string>());

  useEffect(() => {
    const es = new EventSource("/api/admin/support/stream");
    esRef.current = es;

    es.onmessage = (e) => {
      let data: StreamEvent;
      try {
        data = JSON.parse(e.data) as StreamEvent;
      } catch {
        return;
      }

      // De-dupe by event id (stable per event using JSON hash). Cheap and
      // covers the SSE reconnect-replay window (last event id resend).
      const key = JSON.stringify(data).slice(0, 200);
      if (seen.current.has(key)) return;
      seen.current.add(key);
      // Bound the cache so it doesn't grow unbounded over a long admin session.
      if (seen.current.size > 200) {
        const first = seen.current.values().next().value;
        if (first !== undefined) seen.current.delete(first);
      }

      if (data.type === "ticket.created") {
        playNotificationSound();
        toast("Новый тикет в поддержку", {
          description: `${data.ticket.number} · ${data.ticket.subject}`,
          duration: 6000,
          action: {
            label: "Открыть",
            onClick: () => router.push(`/admin/support/${data.ticket.id}`),
          },
        });
      } else if (data.type === "message" && data.message.role === "CUSTOMER") {
        playNotificationSound();
        toast("Клиент ответил", {
          description:
            data.message.body.length > 120
              ? data.message.body.slice(0, 120) + "…"
              : data.message.body,
          duration: 5000,
          action: {
            label: "Открыть",
            onClick: () => router.push(`/admin/support/${data.ticketId}`),
          },
        });
      } else if (data.type === "order.created") {
        playNotificationSound();
        const rub = Math.round(data.order.total / 100).toLocaleString("ru-RU");
        toast("Новый заказ", {
          description: `${data.order.number} · ${rub} ₽ · ${data.order.customerName}, ${data.order.city}`,
          duration: 7000,
          action: {
            label: "Открыть",
            onClick: () => router.push(`/admin/orders/${data.order.id}`),
          },
        });
      } else if (data.type === "order.low-stock") {
        playNotificationSound();
        toast("Низкий остаток на складе", {
          description: `«${data.product.name}» — ${data.product.stock} шт`,
          duration: 7000,
          action: {
            label: "Открыть",
            onClick: () =>
              router.push(`/admin/products/${data.product.id}`),
          },
        });
      } else if (data.type === "user.signup") {
        playNotificationSound();
        toast("Новый клиент", {
          description: `${data.user.name ?? "Без имени"} · ${data.user.email}`,
          duration: 6000,
          action: {
            label: "Открыть",
            onClick: () => router.push(`/admin/users`),
          },
        });
      } else if (data.type === "order.paid") {
        playNotificationSound();
        const rub = Math.round(data.order.total / 100).toLocaleString("ru-RU");
        toast("Оплата получена", {
          description: `${data.order.number} · ${rub} ₽`,
          duration: 6000,
          action: {
            label: "Открыть",
            onClick: () => router.push(`/admin/orders/${data.order.id}`),
          },
        });
      }
    };

    return () => {
      es.close();
      esRef.current = null;
    };
  }, [router]);

  return null;
}
