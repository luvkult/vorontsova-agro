"use client";

import { useRouter } from "next/navigation";
import { ShoppingBag } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useAuthStatus } from "@/lib/auth-status-store";
import { useCart, type CartItem } from "@/lib/cart-store";
import { notifyAddedToCart } from "@/lib/cart-toast";
import { cn } from "@/lib/utils";

type Props = Omit<CartItem, "quantity"> & {
  quantity?: number;
  size?: "sm" | "lg";
  variant?: "primary" | "outline";
  className?: string;
  label?: string;
};

export function AddToCartButton({
  quantity = 1,
  size = "sm",
  variant = "primary",
  className,
  label,
  ...item
}: Props) {
  const router = useRouter();
  const role = useAuthStatus((s) => s.role);
  const add = useCart((s) => s.add);
  if (role === "ADMIN" || role === "STAFF") return null;
  const sizes = {
    sm: "h-9 px-4 text-sm",
    lg: "h-12 px-7 text-base",
  };
  const variants = {
    primary: "bg-foreground text-background hover:bg-foreground/90",
    outline: "border border-border bg-background hover:bg-secondary",
  };
  return (
    <Button
      onClick={() => {
        const result = add({ ...item, quantity });
        if (result.ok) {
          notifyAddedToCart(item.productId, item.name, () => router.push("/cart"), quantity);
        } else {
          const messages: Record<string, string> = {
            max_distinct:
              "В корзине уже 50 разных товаров — это лимит. Удалите что-то перед добавлением нового.",
            max_quantity:
              "Достигнут максимум 99 единиц этого товара. Свяжитесь с нами для опта.",
            max_total:
              "Сумма заказа превысила бы 599 999 ₽. Оформите второй заказ или свяжитесь с менеджером.",
            out_of_stock: item.maxStock
              ? `На складе только ${item.maxStock} шт. — больше пока добавить нельзя.`
              : "Этого товара нет на складе.",
          };
          toast.error("Не удалось добавить", {
            description: messages[result.reason],
          });
        }
      }}
      className={cn(
        "gap-2 rounded-full",
        sizes[size],
        variants[variant],
        className
      )}
    >
      <ShoppingBag className="size-4" />
      {label ?? "В корзину"}
    </Button>
  );
}
