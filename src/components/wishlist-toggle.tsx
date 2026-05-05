"use client";

import { Heart } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";
import { toggleWishlistAction } from "@/app/wishlist/actions";
import { useAuthModal } from "@/lib/auth-modal-store";
import { useAuthStatus } from "@/lib/auth-status-store";
import { useWishlist } from "@/lib/wishlist-store";
import { cn } from "@/lib/utils";

type Props = {
  productId: string;
  // Optional product name shown in the toast so the user knows WHICH item
  // was just added or removed (Wildberries / Ozon convention). When the
  // toggle is rendered far from text context — e.g. as the floating heart
  // on a product card — passing the name keeps the feedback specific.
  productName?: string;
  className?: string;
};

export function WishlistToggle({
  productId,
  productName,
  className,
}: Props) {
  const router = useRouter();
  const authed = useAuthStatus((s) => s.authed);
  const role = useAuthStatus((s) => s.role);
  const openAuth = useAuthModal((s) => s.open);
  const isActive = useWishlist((s) => s.ids.has(productId));
  const setActive = useWishlist((s) => s.toggle);
  const [, startTransition] = useTransition();
  // Staff don't shop on their own storefront — hide the heart for them
  // alongside the cart controls so the catalog stays read-only for QA.
  if (role === "ADMIN" || role === "STAFF") return null;

  function performToggle(next: boolean) {
    setActive(productId, next);
    startTransition(() => {
      const fd = new FormData();
      fd.append("productId", productId);
      void toggleWishlistAction(fd);
    });
  }

  function handleClick(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();

    if (!authed) {
      toast.info("Нужен вход", {
        description: "Войдите, чтобы сохранять товары в избранное.",
        action: { label: "Войти", onClick: () => openAuth("sign-in") },
      });
      return;
    }

    const next = !isActive;
    performToggle(next);

    // Two distinct toasts: add → «Открыть» action navigates to the
    // wishlist page; remove → «Вернуть» undo action re-toggles. Same UX
    // pattern as cart add/remove (`notifyAddedToCart` / `notifyRemovedFromCart`).
    if (next) {
      toast.success("В избранном", {
        description: productName,
        duration: 3500,
        action: {
          label: "Открыть",
          onClick: () => router.push("/account/wishlist"),
        },
      });
    } else {
      toast("Удалено из избранного", {
        description: productName,
        duration: 4000,
        action: {
          label: "Вернуть",
          onClick: () => performToggle(true),
        },
      });
    }
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-label={isActive ? "Удалить из избранного" : "Добавить в избранное"}
      aria-pressed={isActive}
      className={cn(
        "group/heart grid size-9 place-items-center rounded-full bg-background/95 text-foreground shadow-sm",
        "transition duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]",
        "hover:scale-105 hover:bg-background hover:text-red-600 hover:shadow-md",
        "touch:active:scale-95",
        isActive && "bg-red-50 text-red-600 ring-1 ring-red-200",
        className
      )}
    >
      <Heart
        className={cn(
          "size-4 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]",
          "group-hover/heart:scale-110",
          isActive && "fill-current"
        )}
      />
    </button>
  );
}
