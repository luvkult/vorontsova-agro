"use client";

import { AnimatePresence, motion } from "framer-motion";
import { toast } from "sonner";

const addCounters = new Map<string, number>();
const removeCounters = new Map<string, number>();

const ease = [0.22, 1, 0.36, 1] as const;

function CountTitle({ verb, count }: { verb: string; count: number }) {
  return (
    <span className="inline-flex items-baseline gap-1.5 whitespace-nowrap">
      <span>{verb}</span>
      <span className="relative inline-flex min-w-[1ch] justify-center tabular-nums">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span
            key={count}
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 6 }}
            transition={{ duration: 0.22, ease }}
            className="inline-block"
          >
            {count}
          </motion.span>
        </AnimatePresence>
      </span>
      <span>шт</span>
    </span>
  );
}

export function notifyAddedToCart(
  productId: string,
  itemName: string,
  goToCart: (() => void) | undefined,
  qty = 1
) {
  // Intent flip clears the opposite series so a fresh card animates in.
  toast.dismiss(`cart-remove-${productId}`);
  removeCounters.delete(productId);

  const total = (addCounters.get(productId) ?? 0) + qty;
  addCounters.set(productId, total);

  toast.success(<CountTitle verb="Добавлено" count={total} />, {
    id: `cart-add-${productId}`,
    description: itemName,
    duration: 3500,
    action: goToCart ? { label: "Открыть", onClick: goToCart } : undefined,
    onAutoClose: () => addCounters.delete(productId),
    onDismiss: () => addCounters.delete(productId),
  });
}

export function notifyRemovedFromCart(
  productId: string,
  itemName: string,
  undo: () => void,
  qty = 1
) {
  toast.dismiss(`cart-add-${productId}`);
  addCounters.delete(productId);

  const total = (removeCounters.get(productId) ?? 0) + qty;
  removeCounters.set(productId, total);

  toast(<CountTitle verb="Убрано" count={total} />, {
    id: `cart-remove-${productId}`,
    description: itemName,
    duration: 4000,
    action: { label: "Вернуть", onClick: undo },
    onAutoClose: () => removeCounters.delete(productId),
    onDismiss: () => removeCounters.delete(productId),
  });
}
