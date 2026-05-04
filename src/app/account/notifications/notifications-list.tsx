"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { cn } from "@/lib/utils";
import { deleteNotificationAction, markReadAction } from "./actions";

type Item = {
  id: string;
  type: "ORDER" | "STOCK_ALERT" | "PRICE_ALERT" | "PROMO" | "SYSTEM";
  title: string;
  body: string;
  link: string | null;
  read: boolean;
  createdAt: Date;
};

const TYPE_ACCENT: Record<Item["type"], string> = {
  ORDER: "border-l-brand",
  STOCK_ALERT: "border-l-success",
  PRICE_ALERT: "border-l-ochre",
  PROMO: "border-l-ochre",
  SYSTEM: "border-l-foreground/40",
};

function formatRelative(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  const diff = Date.now() - d.getTime();
  const min = Math.round(diff / 60_000);
  if (min < 1) return "только что";
  if (min < 60) return `${min} мин назад`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} ч назад`;
  const days = Math.round(h / 24);
  if (days < 7) return `${days} дн назад`;
  return d.toLocaleDateString("ru-RU", { day: "numeric", month: "long" });
}

export function NotificationsList({ items }: { items: Item[] }) {
  const [list, setList] = useState(items);
  const [, startTransition] = useTransition();

  function onOpen(it: Item) {
    if (!it.read) {
      setList((curr) =>
        curr.map((x) => (x.id === it.id ? { ...x, read: true } : x))
      );
      startTransition(() => void markReadAction(it.id));
    }
  }

  function onDelete(id: string) {
    setList((curr) => curr.filter((x) => x.id !== id));
    startTransition(async () => {
      await deleteNotificationAction(id);
      toast.success("Уведомление удалено");
    });
  }

  return (
    <ul className="space-y-2">
      <AnimatePresence initial={false}>
        {list.map((it) => {
          const Inner = (
            <article
              className={cn(
                "relative flex items-start gap-3 rounded-2xl border border-l-4 border-border bg-card p-4 transition-colors hover:border-foreground/15",
                TYPE_ACCENT[it.type],
                !it.read && "bg-secondary/40"
              )}
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-x-2">
                  <h3
                    className={cn(
                      "text-sm leading-snug",
                      !it.read ? "font-semibold" : "font-medium"
                    )}
                  >
                    {it.title}
                  </h3>
                  {!it.read && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-brand">
                      <span className="size-1.5 rounded-full bg-brand" />
                      новое
                    </span>
                  )}
                </div>
                <p className="mt-1 text-sm text-muted-foreground">{it.body}</p>
                <p className="mt-2 text-xs text-muted-foreground">
                  {formatRelative(it.createdAt)}
                </p>
              </div>

              <ConfirmDialog
                title="Удалить уведомление?"
                description="Это действие нельзя отменить."
                confirmLabel="Удалить"
                destructive
                onConfirm={() => onDelete(it.id)}
                trigger={
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    aria-label="Удалить"
                    className="shrink-0 rounded-full text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                }
              />
            </article>
          );

          return (
            <motion.li
              key={it.id}
              layout
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, x: -16 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            >
              {it.link ? (
                <Link
                  href={it.link}
                  onClick={() => onOpen(it)}
                  className="block"
                >
                  {Inner}
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => onOpen(it)}
                  className="block w-full text-left"
                >
                  {Inner}
                </button>
              )}
            </motion.li>
          );
        })}
      </AnimatePresence>
    </ul>
  );
}
