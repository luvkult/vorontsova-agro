"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Heart, Home, Layers, ShoppingBag, User2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useCart, selectCount } from "@/lib/cart-store";
import { useAuthStatus } from "@/lib/auth-status-store";
import { useAuthModal } from "@/lib/auth-modal-store";
import { cn } from "@/lib/utils";

type Tab = {
  href: string;
  label: string;
  icon: typeof Home;
  badge?: boolean;
  // If true, requires auth — unauthed users get the auth modal instead of page navigation.
  authRequired?: boolean;
};

// 5-tab bottom nav (Wildberries / Ozon / Я.Маркет convention). Search lives
// in the top header as an always-visible input — no need to duplicate.
const TABS: readonly Tab[] = [
  { href: "/", label: "Главная", icon: Home },
  { href: "/catalog", label: "Каталог", icon: Layers },
  { href: "/cart", label: "Корзина", icon: ShoppingBag, badge: true },
  { href: "/account/wishlist", label: "Избранное", icon: Heart, authRequired: true },
  { href: "/account", label: "Профиль", icon: User2, authRequired: true },
];

export function MobileBottomNav() {
  const pathname = usePathname();
  const cartCount = useCart(selectCount);
  const authed = useAuthStatus((s) => s.authed);
  const openAuth = useAuthModal((s) => s.open);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  return (
    <nav
      // `pb-[env(safe-area-inset-bottom)]` extends the nav onto iOS's
      // home-indicator strip so the bar visually touches the screen edge
      // on iPhone instead of floating above the indicator. No-op on other
      // platforms.
      className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-background/90 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden print:hidden"
      aria-label="Основная навигация"
    >
      <ul className="container-page flex h-16 items-center justify-between px-2">
        {TABS.map((tab) => {
          const active =
            pathname === tab.href ||
            (tab.href !== "/" && pathname.startsWith(tab.href));
          const Icon = tab.icon;
          const cellClass = cn(
            "flex flex-col items-center justify-center gap-1 rounded-lg px-2 py-2 text-[10px] font-medium transition",
            active ? "text-brand" : "text-muted-foreground hover:text-foreground"
          );
          const inner = (
            <>
              <span className="relative">
                <Icon className="size-5" />
                {tab.badge && mounted && cartCount > 0 && (
                  <span className="absolute -right-2 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-ochre px-1 text-[9px] font-bold text-ochre-foreground">
                    {cartCount > 9 ? "9+" : cartCount}
                  </span>
                )}
              </span>
              {tab.label}
            </>
          );

          // For auth-gated tabs: show modal if unauthed instead of routing to a
          // page that just redirects to /sign-in (mirrors desktop SignInTrigger
          // / WishlistTrigger / Heart-on-card flows — same auth modal everywhere).
          if (tab.authRequired && mounted && !authed) {
            return (
              <li key={tab.href} className="flex-1">
                <button
                  type="button"
                  onClick={() => openAuth("sign-in")}
                  className={cn("w-full", cellClass)}
                >
                  {inner}
                </button>
              </li>
            );
          }

          return (
            <li key={tab.href} className="flex-1">
              <Link href={tab.href} className={cellClass}>
                {inner}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
