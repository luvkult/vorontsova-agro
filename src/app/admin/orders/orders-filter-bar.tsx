"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Search, X } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ORDER_STATUS_LABEL, DELIVERY_METHOD_LABEL } from "@/lib/enum-labels";
import type { OrderStatus, DeliveryMethod } from "@/generated/prisma/enums";
import { cn } from "@/lib/utils";

const STATUSES: OrderStatus[] = [
  "PENDING",
  "PAID",
  "PROCESSING",
  "SHIPPED",
  "DELIVERED",
  "CANCELLED",
  "REFUNDED",
];

const DELIVERIES: DeliveryMethod[] = [
  "PICKUP",
  "COURIER",
  "CDEK",
  "BOXBERRY",
  "POST",
  "TRANSPORT",
];

type Props = {
  q: string;
  status?: OrderStatus;
  delivery?: DeliveryMethod;
  view?: string;
  totalAll: number;
  quickViews: Array<{ key: string; label: string; count?: number }>;
};

export function OrdersFilterBar({
  q: initialQ,
  status,
  delivery,
  view,
  totalAll,
  quickViews,
}: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [q, setQ] = useState(initialQ);

  // Sync local query input with URL when navigation happens externally.
  useEffect(() => setQ(initialQ), [initialQ]);

  // Debounced search update.
  useEffect(() => {
    if (q === initialQ) return;
    const t = setTimeout(() => updateParam("q", q || undefined), 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  function updateParam(key: string, value?: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (value) params.set(key, value);
    else params.delete(key);
    params.delete("page");
    router.push(`${pathname}?${params.toString()}`);
  }

  const hasFilters = q || status || delivery || view;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 overflow-x-auto">
        <Link
          href={pathname}
          className={cn(
            "shrink-0 rounded-full px-3 py-1.5 text-sm font-medium transition",
            !view && !status && !q
              ? "bg-foreground text-background"
              : "text-muted-foreground hover:bg-secondary hover:text-foreground"
          )}
        >
          Все
          <span className="ml-1.5 text-xs opacity-70">{totalAll}</span>
        </Link>
        {quickViews.map((v) => (
          <button
            key={v.key}
            type="button"
            onClick={() => updateParam("view", view === v.key ? undefined : v.key)}
            className={cn(
              "shrink-0 rounded-full px-3 py-1.5 text-sm font-medium transition",
              view === v.key
                ? "bg-foreground text-background"
                : "text-muted-foreground hover:bg-secondary hover:text-foreground"
            )}
          >
            {v.label}
            <span className="ml-1.5 text-xs opacity-70">{v.count ?? 0}</span>
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[16rem] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-foreground/50" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Поиск по номеру / ФИО / телефону / email / трекингу"
            className="h-10 w-full rounded-full border border-border bg-background pl-10 pr-4 text-sm outline-none focus:ring-2 focus:ring-brand/30"
          />
        </div>

        <Select
          value={status ?? "all"}
          onValueChange={(v) => updateParam("status", v && v !== "all" ? v : undefined)}
        >
          <SelectTrigger className="h-10 w-[10rem] shrink-0 rounded-full">
            {/* Base UI's Select.Value renders the raw value by default — we
                pass a render fn so the trigger always displays the localised
                label. Without this users see "all" / "PENDING" in Russian
                contexts. */}
            <SelectValue placeholder="Статус">
              {(v) =>
                v === "all"
                  ? "Все статусы"
                  : (ORDER_STATUS_LABEL[v as OrderStatus] ?? String(v))
              }
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Все статусы</SelectItem>
            {STATUSES.map((s) => (
              <SelectItem key={s} value={s}>{ORDER_STATUS_LABEL[s]}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={delivery ?? "all"}
          onValueChange={(v) => updateParam("delivery", v && v !== "all" ? v : undefined)}
        >
          <SelectTrigger className="h-10 w-[12rem] shrink-0 rounded-full">
            <SelectValue placeholder="Доставка">
              {(v) =>
                v === "all"
                  ? "Все способы"
                  : (DELIVERY_METHOD_LABEL[v as DeliveryMethod] ?? String(v))
              }
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Все способы</SelectItem>
            {DELIVERIES.map((d) => (
              <SelectItem key={d} value={d}>{DELIVERY_METHOD_LABEL[d]}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        <AnimatePresence initial={false}>
          {hasFilters && (
            <motion.button
              key="reset"
              type="button"
              onClick={() => router.push(pathname)}
              initial={{ opacity: 0, scale: 0.92, width: 0 }}
              animate={{ opacity: 1, scale: 1, width: "auto" }}
              exit={{ opacity: 0, scale: 0.92, width: 0 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              className="inline-flex h-10 shrink-0 items-center gap-1 overflow-hidden rounded-full px-3 text-sm text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
            >
              <X className="size-3.5" /> Сбросить
            </motion.button>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
