"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Tag, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { selectSubtotal, useCart } from "@/lib/cart-store";
import { applyCouponAction } from "./actions";

export function PromoInput() {
  const coupon = useCart((s) => s.coupon);
  const subtotal = useCart(selectSubtotal);
  const apply = useCart((s) => s.applyCoupon);
  const remove = useCart((s) => s.removeCoupon);
  const [code, setCode] = useState("");
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const containerRef = useRef<HTMLDivElement>(null);

  // Click outside collapses the input back to its trigger pill — only when
  // the field is empty, otherwise typing-then-clicking-elsewhere would lose
  // the user's draft. Same pattern as the notifications dropdown / search
  // suggest popover elsewhere on the site.
  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node) &&
        code.trim() === ""
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [open, code]);

  function submit() {
    if (!code.trim()) return;
    startTransition(async () => {
      const r = await applyCouponAction(code.trim(), subtotal);
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      apply(r.coupon);
      setCode("");
      toast.success(`Промокод ${r.coupon.code} применён`);
    });
  }

  return (
    <div
      ref={containerRef}
      className="rounded-2xl border border-dashed border-border bg-card/40 p-4"
    >
      <AnimatePresence mode="wait" initial={false}>
        {coupon ? (
          <motion.div
            key="applied"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2 text-sm">
              <Tag className="size-4 text-success" />
              <span className="font-mono font-semibold">{coupon.code}</span>
              <span className="text-muted-foreground">
                {coupon.type === "PERCENT"
                  ? `−${coupon.value}%`
                  : `−${(coupon.value / 100).toLocaleString("ru-RU")} ₽`}
              </span>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                remove();
                toast.success("Промокод удалён");
              }}
              className="rounded-full"
              aria-label="Убрать промокод"
            >
              <X className="size-3.5" />
              Убрать
            </Button>
          </motion.div>
        ) : open ? (
          <motion.div
            key="form"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="flex items-center gap-2"
          >
            <Input
              autoFocus
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  submit();
                }
                if (e.key === "Escape") setOpen(false);
              }}
              placeholder="Введите код"
              className="h-10 flex-1 rounded-full font-mono uppercase"
            />
            <Button
              type="button"
              onClick={submit}
              disabled={pending || !code.trim()}
              className="h-10 rounded-full bg-foreground text-background hover:bg-foreground/85"
            >
              {pending ? "…" : "Применить"}
            </Button>
          </motion.div>
        ) : (
          <motion.button
            key="trigger"
            type="button"
            onClick={() => setOpen(true)}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="flex w-full items-center gap-2 text-left text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <Tag className="size-4" />
            Есть промокод?
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  );
}
