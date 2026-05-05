"use client";

import Link from "next/link";
import { ShoppingBag } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { useCart, selectCount } from "@/lib/cart-store";
import { useAuthStatus } from "@/lib/auth-status-store";

export function CartButton() {
  const count = useCart(selectCount);
  const role = useAuthStatus((s) => s.role);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  // Same rationale as SupportWidget: staff orders go through the cashier
  // flow, not the public storefront. Hiding the cart icon prevents an
  // admin from accidentally adding items to their own session.
  if (role === "ADMIN" || role === "STAFF") return null;

  return (
    <Button
      asChild
      className="relative h-11 gap-2 rounded-full bg-foreground px-4 text-background hover:bg-foreground/90"
    >
      <Link href="/cart" aria-label="Корзина">
        <ShoppingBag className="size-4" />
        <span className="hidden sm:inline">Корзина</span>
        {mounted && count > 0 && (
          <span className="absolute -right-1 -top-1 grid size-5 place-items-center rounded-full bg-ochre text-[11px] font-semibold text-ochre-foreground">
            {count > 99 ? "99+" : count}
          </span>
        )}
      </Link>
    </Button>
  );
}
