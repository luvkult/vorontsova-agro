"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ShoppingBag, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import {
  selectDiscount,
  selectSubtotal,
  selectTotalQuantity,
  useCart,
} from "@/lib/cart-store";
import { CartLineControl } from "@/components/cart/cart-line-control";
import { PromoInput } from "./promo-input";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { formatPrice } from "@/lib/money";
import { pluralize } from "@/lib/format";
import { SITE } from "@/lib/site";

export function CartView() {
  const items = useCart((s) => s.items);
  const subtotal = useCart(selectSubtotal);
  const discount = useCart(selectDiscount);
  const remove = useCart((s) => s.remove);
  const clear = useCart((s) => s.clear);

  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  if (!mounted) {
    return (
      <div className="mt-8 h-32 animate-pulse rounded-2xl bg-secondary/40" />
    );
  }

  if (items.length === 0) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="mt-10 rounded-3xl border border-dashed border-border bg-card/40 p-12 text-center"
      >
        <ShoppingBag className="mx-auto size-12 text-muted-foreground" />
        <p className="mt-4 font-heading text-lg font-semibold">
          Корзина пуста
        </p>
        <p className="mt-2 text-sm text-muted-foreground">
          Загляните в каталог — собрали 67 товаров для дачи и стройки.
        </p>
        <Button
          asChild
          className="mt-6 h-11 rounded-full bg-foreground px-6 text-background hover:bg-foreground/90"
        >
          <Link href="/catalog">Открыть каталог</Link>
        </Button>
      </motion.div>
    );
  }

  const delivery = subtotal >= SITE.freeDeliveryFrom ? 0 : 39000;
  const total = Math.max(subtotal - discount + delivery, 0);
  const positionsCount = items.length;
  const totalUnits = selectTotalQuantity({ items } as never);

  return (
    <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_360px]">
      <motion.div layout className="space-y-3">
        <AnimatePresence initial={false} mode="popLayout">
          {items.map((item) => {
            const lineTotal = item.unitPrice * item.quantity;
            return (
              <motion.article
                key={`${item.productId}-${item.variantId ?? "default"}`}
                layout
                initial={{ opacity: 0, y: 12, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, x: -16, scale: 0.96 }}
                transition={{
                  duration: 0.3,
                  ease: [0.22, 1, 0.36, 1],
                  layout: { duration: 0.3, ease: [0.22, 1, 0.36, 1] },
                }}
                className="relative grid grid-cols-[80px_1fr] gap-3 rounded-2xl border border-border bg-card p-3 card-hover-static sm:grid-cols-[112px_1fr_auto] sm:gap-4 sm:p-4"
              >
                <ConfirmDialog
                  title="Удалить товар?"
                  description={`«${item.name}» будет убран из корзины.`}
                  confirmLabel="Удалить"
                  destructive
                  onConfirm={() => remove(item.productId, item.variantId)}
                  trigger={
                    <button
                      type="button"
                      className="absolute right-2 top-2 z-10 grid size-9 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive sm:right-3 sm:top-3 sm:size-8"
                      aria-label="Удалить"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  }
                />

                <Link
                  href={`/p/${item.slug}`}
                  className="relative size-20 shrink-0 self-start overflow-hidden rounded-xl bg-secondary/40 sm:size-28"
                >
                  {item.imageUrl && (
                    <Image
                      src={item.imageUrl}
                      alt={item.name}
                      fill
                      sizes="(min-width: 640px) 120px, 80px"
                      className="object-cover"
                    />
                  )}
                </Link>

                <div className="flex min-w-0 flex-col gap-1.5 pr-10 sm:gap-2 sm:pr-8">
                  {item.brand && (
                    <span className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground sm:text-[11px]">
                      {item.brand}
                    </span>
                  )}
                  <Link
                    href={`/p/${item.slug}`}
                    className="line-clamp-2 text-sm font-medium leading-snug transition-colors hover:text-brand md:text-base after:absolute after:inset-0 after:content-['']"
                  >
                    {item.name}
                  </Link>

                  {/* Mobile only: price line under name. On sm+ price moves to its own column on the right. */}
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 sm:hidden">
                    <span className="font-heading text-base font-bold leading-tight tabular-nums">
                      <AnimatePresence mode="popLayout" initial={false}>
                        <motion.span
                          key={`line-m-${lineTotal}`}
                          initial={{ opacity: 0, y: -6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: 6 }}
                          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                          className="inline-block whitespace-nowrap"
                        >
                          {formatPrice(lineTotal)}
                        </motion.span>
                      </AnimatePresence>
                    </span>
                    {item.quantity > 1 && (
                      <span className="whitespace-nowrap text-xs text-muted-foreground tabular-nums">
                        {formatPrice(item.unitPrice)} × {item.quantity}
                      </span>
                    )}
                  </div>

                  <div className="relative z-10 mt-1 flex items-center gap-3 sm:mt-auto">
                    <CartLineControl
                      productId={item.productId}
                      variantId={item.variantId}
                      slug={item.slug}
                      name={item.name}
                      brand={item.brand}
                      imageUrl={item.imageUrl}
                      unitPrice={item.unitPrice}
                      maxStock={item.maxStock}
                      size="sm"
                      minusBehaviorAtOne="disable"
                    />
                  </div>
                </div>

                {/* Right price column — sm+ only. Mobile shows price inline above counter. */}
                <div className="hidden min-w-[100px] flex-col items-end justify-end text-right sm:flex">
                  <span className="relative inline-block font-heading text-base font-bold leading-none tabular-nums md:text-lg">
                    <AnimatePresence mode="popLayout" initial={false}>
                      <motion.span
                        key={`line-${lineTotal}`}
                        initial={{ opacity: 0, y: -8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: 8 }}
                        transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                        className="inline-block whitespace-nowrap"
                      >
                        {formatPrice(lineTotal)}
                      </motion.span>
                    </AnimatePresence>
                  </span>
                  <AnimatePresence initial={false}>
                    {item.quantity > 1 && (
                      <motion.div
                        initial={{ opacity: 0, height: 0, marginTop: 0 }}
                        animate={{
                          opacity: 1,
                          height: "auto",
                          marginTop: 4,
                        }}
                        exit={{ opacity: 0, height: 0, marginTop: 0 }}
                        transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                        className="overflow-hidden whitespace-nowrap text-xs text-muted-foreground tabular-nums"
                      >
                        {formatPrice(item.unitPrice)} × {item.quantity}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </motion.article>
            );
          })}
        </AnimatePresence>

        <ConfirmDialog
          title="Очистить корзину?"
          description="Все позиции будут удалены. Это действие нельзя отменить."
          confirmLabel="Очистить"
          destructive
          onConfirm={clear}
          trigger={
            <button
              type="button"
              className="self-start text-xs text-muted-foreground underline-offset-4 hover:underline"
            >
              Очистить корзину
            </button>
          }
        />
      </motion.div>

      <motion.aside
        layout
        className="self-start rounded-2xl border border-border bg-card p-5 lg:sticky lg:top-[var(--sticky-top)] lg:p-6"
      >
        <h2 className="font-heading text-lg font-semibold">Итог</h2>
        <motion.p
          key={`${positionsCount}-${totalUnits}`}
          initial={{ opacity: 0, y: -2 }}
          animate={{ opacity: 1, y: 0 }}
          className="mt-1 text-xs text-muted-foreground tabular-nums"
        >
          {positionsCount}{" "}
          {pluralize(positionsCount, ["позиция", "позиции", "позиций"])} ·{" "}
          {totalUnits} {pluralize(totalUnits, ["шт.", "шт.", "шт."])}
        </motion.p>

        <Separator className="my-5" />
        <dl className="space-y-3 text-sm">
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Товары</dt>
            <motion.dd
              key={`sub-${subtotal}`}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              className="font-medium tabular-nums"
            >
              {formatPrice(subtotal)}
            </motion.dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Доставка</dt>
            <motion.dd
              key={`del-${delivery}`}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              className="font-medium tabular-nums"
            >
              {delivery === 0 ? (
                <span className="text-success">Бесплатно</span>
              ) : (
                formatPrice(delivery)
              )}
            </motion.dd>
          </div>
          <AnimatePresence initial={false}>
            {discount > 0 && (
              <motion.div
                key="discount-row"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                className="flex justify-between overflow-hidden"
              >
                <dt className="text-success">Промокод</dt>
                <dd className="font-medium tabular-nums text-success">
                  −{formatPrice(discount)}
                </dd>
              </motion.div>
            )}
            {subtotal < SITE.freeDeliveryFrom && (
              <motion.p
                key="free-shipping-hint"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.3 }}
                className="overflow-hidden rounded-md bg-secondary/60 px-3 py-2 text-xs text-muted-foreground"
              >
                До бесплатной доставки осталось{" "}
                <span className="font-semibold text-foreground tabular-nums">
                  {formatPrice(SITE.freeDeliveryFrom - subtotal)}
                </span>
              </motion.p>
            )}
          </AnimatePresence>
        </dl>
        <div className="mt-4">
          <PromoInput />
        </div>
        <Separator className="my-5" />
        <div className="flex items-end justify-between">
          <span className="text-sm text-muted-foreground">К оплате</span>
          <motion.span
            key={total}
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            className="font-heading text-2xl font-bold tabular-nums"
          >
            {formatPrice(total)}
          </motion.span>
        </div>
        <Button
          asChild
          className="mt-5 h-12 w-full rounded-full bg-foreground text-background hover:bg-foreground/90"
        >
          <Link href="/checkout">Оформить заказ</Link>
        </Button>
        <p className="mt-3 text-center text-xs text-muted-foreground">
          Принимаем ЮKassa, СБП, наличные при получении
        </p>
      </motion.aside>
    </div>
  );
}
