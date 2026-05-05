"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useAuthStatus } from "@/lib/auth-status-store";
import { useSupport } from "@/components/support/support-store";
import { playNotificationSound } from "@/lib/notification-sound";

// Mounts once globally for authenticated customers. Polls /api/support/tickets
// for the most recent open ticket on first load, then SSE-subscribes to it
// in the background — when the admin replies the customer gets a toast +
// soft chime even if the chat widget is closed.
//
// Why not always-mounted-thread: SupportWidget unmounts the thread when
// the panel closes (keeping its full state tree alive across navigations
// is wasteful). A tiny passive listener gives the same real-time push
// without rendering hidden UI.

type Ticket = {
  id: string;
  number: string;
  status: "OPEN" | "PENDING" | "RESOLVED" | "CLOSED";
  unreadByCustomer: number;
};

type StreamEvent =
  | { type: "message"; message: { id: string; role: "CUSTOMER" | "ADMIN" | "SYSTEM"; body: string } }
  | { type: "status"; ticket: { status: Ticket["status"] } };

export function CustomerSupportListener() {
  const router = useRouter();
  const authed = useAuthStatus((s) => s.authed);
  const role = useAuthStatus((s) => s.role);
  const setUnread = useSupport((s) => s.setUnread);
  const isOpen = useSupport((s) => s.isOpen);
  const isOpenRef = useRef(isOpen);
  isOpenRef.current = isOpen;

  // Skip for staff — they already have AdminNotificationListener and
  // shouldn't be subscribed as customers.
  const enabled = authed && role !== "ADMIN" && role !== "STAFF";

  useEffect(() => {
    if (!enabled) return;
    let es: EventSource | null = null;
    let cancelled = false;

    async function start() {
      try {
        const res = await fetch("/api/support/tickets", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as { tickets?: Ticket[] };
        const open = (data.tickets ?? []).find(
          (t) => t.status !== "CLOSED" && t.status !== "RESOLVED"
        );
        if (!open || cancelled) return;
        if (open.unreadByCustomer > 0) {
          setUnread(open.unreadByCustomer);
        }
        es?.close();
        es = new EventSource(`/api/support/tickets/${open.id}/stream`);
        es.onmessage = (e) => {
          let evt: StreamEvent;
          try {
            evt = JSON.parse(e.data) as StreamEvent;
          } catch {
            return;
          }
          if (evt.type !== "message" || evt.message.role !== "ADMIN") return;
          // If the chat widget is already open the thread itself plays the
          // sound and shows the message — skip the global toast/chime here
          // to avoid double-notifying.
          if (isOpenRef.current) return;
          playNotificationSound();
          setUnread(useSupport.getState().unread + 1);
          toast("Поддержка ответила", {
            id: `support-reply-${open.id}`,
            description:
              evt.message.body.length > 120
                ? evt.message.body.slice(0, 120) + "…"
                : evt.message.body,
            duration: 6000,
            action: {
              label: "Открыть",
              onClick: () => {
                useSupport.getState().open();
                router.push(`/account/support/${open.id}`);
              },
            },
          });
        };
      } catch {
        /* network — try again on next mount */
      }
    }

    // Mobile Safari evicts pages from bfcache when an EventSource is
    // open — back-navigating then re-parses + re-fetches the whole page,
    // making the back button feel slow. Closing on `pagehide` and
    // re-opening on `pageshow.persisted` keeps the page eligible for
    // bfcache without losing real-time chat updates.
    const onHide = () => {
      es?.close();
      es = null;
    };
    const onShow = (e: PageTransitionEvent) => {
      if (e.persisted) void start();
    };
    window.addEventListener("pagehide", onHide);
    window.addEventListener("pageshow", onShow);

    void start();
    return () => {
      cancelled = true;
      es?.close();
      window.removeEventListener("pagehide", onHide);
      window.removeEventListener("pageshow", onShow);
    };
  }, [enabled, router, setUnread]);

  return null;
}
