"use client";

import { AnimatePresence, motion } from "framer-motion";
import { usePathname, useRouter } from "next/navigation";
import { Minus, Plus, ShoppingBag } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useAuthStatus } from "@/lib/auth-status-store";
import {
  CART_LIMITS,
  selectItemQuantity,
  useCart,
  type CartItem,
} from "@/lib/cart-store";
import { notifyAddedToCart, notifyRemovedFromCart } from "@/lib/cart-toast";
import { cn } from "@/lib/utils";

type Size = "sm" | "lg";
type Layout = "inline" | "stacked";

type Props = Omit<CartItem, "quantity"> & {
  size?: Size;
  layout?: Layout;
  className?: string;
  // When user reaches qty=1 and presses minus:
  //   "remove" — removes item from cart (PDP, product cards)
  //   "disable" — disables minus button (cart page — use trash)
  minusBehaviorAtOne?: "remove" | "disable";
};

const ease = [0.22, 1, 0.36, 1] as const;

export function CartLineControl({
  size = "sm",
  layout = "inline",
  className,
  minusBehaviorAtOne = "remove",
  ...item
}: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const role = useAuthStatus((s) => s.role);
  const onCartPage = pathname === "/cart";
  const goToCart = onCartPage ? undefined : () => router.push("/cart");
  const quantity = useCart(selectItemQuantity(item.productId, item.variantId));
  const add = useCart((s) => s.add);
  const inc = useCart((s) => s.inc);
  const dec = useCart((s) => s.dec);
  const remove = useCart((s) => s.remove);
  // Staff can browse the storefront for QA but every shopping action
  // (add / inc / dec) is hidden — admin orders distort sales analytics
  // and bypass the cashier flow. CartButton in the header and the
  // /cart + /checkout pages are already guarded; this closes the last
  // remaining entry points on PDP and product cards. Placed after every
  // hook call so the React rules-of-hooks invariant holds.
  if (role === "ADMIN" || role === "STAFF") return null;

  const inCart = quantity > 0;
  const cap = Math.min(item.maxStock ?? CART_LIMITS.MAX_QUANTITY_PER_ITEM, CART_LIMITS.MAX_QUANTITY_PER_ITEM);
  const reachedCap = quantity >= cap;
  const minusDisabled = minusBehaviorAtOne === "disable" && quantity <= 1;

  const heightCls = size === "lg" ? "h-12" : "h-10";
  const sideCls = size === "lg" ? "size-12" : "size-10";
  const iconCls = size === "lg" ? "size-4" : "size-3.5";
  const valueCls =
    size === "lg" ? "min-w-12 text-base font-semibold" : "min-w-9 text-sm font-semibold";
  const fullWidth = layout === "stacked";

  function handleAdd() {
    const result = add({ ...item, quantity: 1 });
    if (result.ok) {
      notifyAddedToCart(item.productId, item.name, goToCart);
      return;
    }
    const messages: Record<string, string> = {
      max_distinct:
        "В корзине уже 50 разных товаров — это лимит. Удалите что-то перед добавлением.",
      max_quantity: "Достигнут максимум 99 единиц этого товара.",
      max_total:
        "Сумма заказа превысила бы 599 999 ₽. Оформите второй заказ или свяжитесь с менеджером.",
      out_of_stock: item.maxStock
        ? `На складе только ${item.maxStock} шт.`
        : "Этого товара нет на складе.",
    };
    toast.error("Не удалось добавить", { description: messages[result.reason] });
  }

  function handleInc() {
    // Pre-check so we can give a specific reason BEFORE the cart store rejects.
    if (item.maxStock !== undefined && quantity >= item.maxStock) {
      toast.info("Достигнут лимит на складе", {
        description: `На складе только ${item.maxStock} ${
          item.maxStock === 1 ? "штука" : item.maxStock < 5 ? "штуки" : "штук"
        }. Если нужно больше — свяжитесь с менеджером.`,
      });
      return;
    }
    if (quantity >= CART_LIMITS.MAX_QUANTITY_PER_ITEM) {
      toast.info("Максимум одного товара", {
        description: `${CART_LIMITS.MAX_QUANTITY_PER_ITEM} единиц одного товара — это лимит. Для опта свяжитесь с нами.`,
      });
      return;
    }

    const result = inc(item.productId, item.variantId);
    if (result.ok) {
      notifyAddedToCart(item.productId, item.name, goToCart);
      return;
    }
    const messages: Record<string, string> = {
      max_distinct: "В корзине уже 50 разных товаров — это лимит.",
      max_quantity: `Максимум ${CART_LIMITS.MAX_QUANTITY_PER_ITEM} единиц одного товара.`,
      max_total:
        "Сумма заказа превысила бы 599 999 ₽ (115-ФЗ). Оформите второй заказ или свяжитесь с менеджером.",
      out_of_stock: item.maxStock
        ? `На складе только ${item.maxStock} шт.`
        : "Больше нет на складе.",
    };
    toast.info("Не удалось увеличить", { description: messages[result.reason] });
  }

  function handleDec() {
    if (quantity <= 1) {
      if (minusBehaviorAtOne === "remove") {
        remove(item.productId, item.variantId);
        notifyRemovedFromCart(item.productId, item.name, () => {
          add({ ...item, quantity: 1 });
        });
      } else {
        toast.info("Минимум одна штука", {
          description: "Чтобы убрать товар из корзины — нажмите на корзину справа сверху карточки.",
        });
      }
      return;
    }
    dec(item.productId, item.variantId);
    notifyRemovedFromCart(item.productId, item.name, () => {
      inc(item.productId, item.variantId);
    });
  }

  return (
    <div className={cn("relative inline-flex", fullWidth && "w-full", className)}>
      <AnimatePresence mode="wait" initial={false}>
        {!inCart ? (
          <motion.div
            key="add"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18, ease }}
            className={cn(fullWidth && "w-full")}
          >
            <Button
              type="button"
              onClick={handleAdd}
              className={cn(
                "gap-2 rounded-full bg-foreground text-background hover:bg-foreground/85 transition-colors duration-200",
                heightCls,
                size === "lg" ? "px-7 text-base" : "px-4 text-sm",
                fullWidth && "w-full"
              )}
            >
              <ShoppingBag className={iconCls} />
              В корзину
            </Button>
          </motion.div>
        ) : (
          <motion.div
            key="counter"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18, ease }}
            className={cn(
              "flex items-center justify-between overflow-hidden rounded-full border border-border bg-card",
              heightCls,
              fullWidth ? "w-full" : "w-auto"
            )}
          >
            <button
              type="button"
              onClick={handleDec}
              aria-label="Уменьшить"
              aria-disabled={minusDisabled}
              className={cn(
                "grid place-items-center transition-colors duration-150 hover:bg-secondary",
                sideCls,
                minusDisabled && "opacity-50 hover:bg-transparent"
              )}
            >
              <Minus className={iconCls} />
            </button>
            <div className={cn("text-center tabular-nums", valueCls)}>
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span
                  key={quantity}
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 6 }}
                  transition={{ duration: 0.18, ease }}
                  className="inline-block"
                >
                  {quantity}
                </motion.span>
              </AnimatePresence>
            </div>
            <button
              type="button"
              onClick={handleInc}
              aria-label="Увеличить"
              aria-disabled={reachedCap}
              className={cn(
                "grid place-items-center transition-colors duration-150 hover:bg-secondary",
                sideCls,
                reachedCap && "opacity-50 hover:bg-transparent"
              )}
            >
              <Plus className={iconCls} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
