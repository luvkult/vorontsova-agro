"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Bell, Check, Inbox, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  clearAllNotificationsAction,
  fetchNotificationsAction,
  markAllReadAction,
  markReadAction,
} from "@/app/account/notifications/actions";

type Item = {
  id: string;
  type: "ORDER" | "STOCK_ALERT" | "PRICE_ALERT" | "PROMO" | "SYSTEM";
  title: string;
  body: string;
  link: string | null;
  read: boolean;
  createdAt: string | Date;
};

const POLL_MS = 60_000;

function formatRelative(date: string | Date): string {
  const d = typeof date === "string" ? new Date(date) : date;
  const diff = Date.now() - d.getTime();
  const min = Math.round(diff / 60_000);
  if (min < 1) return "только что";
  if (min < 60) return `${min} мин назад`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} ч назад`;
  const days = Math.round(h / 24);
  if (days < 7) return `${days} дн назад`;
  return d.toLocaleDateString("ru-RU");
}

export function NotificationsTrigger({ className }: { className?: string }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Item[]>([]);
  const [unread, setUnread] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [, startTransition] = useTransition();
  const containerRef = useRef<HTMLDivElement>(null);

  async function load() {
    const data = await fetchNotificationsAction(10);
    setItems(data.items as Item[]);
    setUnread(data.unread);
    setLoaded(true);
  }

  // Initial load + visibility-gated polling. We only poll while the tab is
  // visible — a hidden tab pinging the server every 60s for an idle user
  // multiplies request load N× across users with N tabs open. Refresh once
  // when visibility returns so the badge is fresh on tab switch.
  useEffect(() => {
    void load();
    let id: number | null = null;

    const start = () => {
      if (id !== null) return;
      id = window.setInterval(() => void load(), POLL_MS);
    };
    const stop = () => {
      if (id !== null) {
        window.clearInterval(id);
        id = null;
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        void load();
        start();
      } else {
        stop();
      }
    };

    if (document.visibilityState === "visible") start();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  // Click outside to close.
  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [open]);

  function handleItemClick(it: Item) {
    if (!it.read) {
      setItems((curr) =>
        curr.map((x) => (x.id === it.id ? { ...x, read: true } : x))
      );
      setUnread((u) => Math.max(0, u - 1));
      startTransition(() => void markReadAction(it.id));
    }
    setOpen(false);
  }

  function handleMarkAll() {
    setItems((curr) => curr.map((x) => ({ ...x, read: true })));
    setUnread(0);
    startTransition(() => void markAllReadAction());
  }

  function handleClearAll() {
    const previous = items;
    setItems([]);
    setUnread(0);
    startTransition(async () => {
      await clearAllNotificationsAction();
      toast("Уведомления очищены", {
        duration: 3500,
        action: {
          // Best-effort undo: server has already deleted the rows, so we
          // can only put them back to the local list — refresh restores
          // truth from the server.
          label: "Скрыть",
          onClick: () => setItems(previous),
        },
      });
    });
  }

  return (
    <div ref={containerRef} className="relative">
      <Button
        type="button"
        variant="ghost"
        aria-label={
          unread > 0 ? `Уведомления, непрочитанных ${unread}` : "Уведомления"
        }
        onClick={() => setOpen((v) => !v)}
        className={cn(
          "relative size-11 rounded-full border border-border bg-background hover:bg-muted",
          className
        )}
      >
        <Bell className="size-5" />
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-ochre px-1 text-[10px] font-bold text-ochre-foreground">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </Button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.97 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="absolute right-0 top-full z-40 mt-2 w-[min(340px,calc(100vw-1.5rem))] origin-top-right overflow-hidden rounded-xl border border-border bg-popover shadow-xl"
            role="menu"
          >
            <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
              <h3 className="font-heading text-sm font-bold">Уведомления</h3>
              <div className="flex items-center gap-3">
                {unread > 0 && (
                  <button
                    type="button"
                    onClick={handleMarkAll}
                    className="inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline"
                  >
                    <Check className="size-3.5" />
                    Прочитать все
                  </button>
                )}
                {items.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearAll}
                    className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground transition-colors hover:text-destructive"
                    aria-label="Очистить все"
                  >
                    <Trash2 className="size-3.5" />
                    Очистить
                  </button>
                )}
              </div>
            </div>

            <div className="max-h-[60vh] overflow-y-auto">
              {!loaded ? (
                <div className="px-4 py-8 text-center text-sm text-muted-foreground">
                  Загружаем…
                </div>
              ) : items.length === 0 ? (
                <div className="flex flex-col items-center px-4 py-10 text-center">
                  <Inbox className="size-8 text-muted-foreground/60" />
                  <p className="mt-2 text-sm font-medium">Тут пока пусто</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Здесь будут уведомления о заказах и снижении цен на товары
                    из избранного.
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-border">
                  {items.map((it) => {
                    const Inner = (
                      <div
                        className={cn(
                          "block w-full px-4 py-3 text-left transition-colors hover:bg-muted",
                          !it.read && "bg-secondary/40"
                        )}
                      >
                        <div className="flex items-start gap-2">
                          {!it.read && (
                            <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-brand" />
                          )}
                          <div className="min-w-0 flex-1">
                            <p
                              className={cn(
                                "text-sm leading-snug",
                                !it.read ? "font-semibold" : "font-medium"
                              )}
                            >
                              {it.title}
                            </p>
                            <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
                              {it.body}
                            </p>
                            <p className="mt-1 text-[11px] text-muted-foreground">
                              {formatRelative(it.createdAt)}
                            </p>
                          </div>
                        </div>
                      </div>
                    );
                    return (
                      <li key={it.id}>
                        {it.link ? (
                          <Link href={it.link} onClick={() => handleItemClick(it)}>
                            {Inner}
                          </Link>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleItemClick(it)}
                            className="block w-full"
                          >
                            {Inner}
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <div className="border-t border-border bg-muted/30 px-4 py-2.5 text-center">
              <Link
                href="/account/notifications"
                onClick={() => setOpen(false)}
                className="text-xs font-medium text-foreground/80 hover:text-foreground"
              >
                Все уведомления →
              </Link>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
