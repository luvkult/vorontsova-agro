"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Bell,
  Headphones,
  Heart,
  MapPin,
  Package,
  Settings,
  ShieldCheck,
  User,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { fetchNotificationsAction } from "./notifications/actions";

type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  withUnreadBadge?: boolean;
};

const NAV: NavItem[] = [
  { href: "/account", label: "Профиль", icon: User },
  { href: "/account/orders", label: "Мои заказы", icon: Package },
  { href: "/account/addresses", label: "Адреса", icon: MapPin },
  { href: "/account/wishlist", label: "Избранное", icon: Heart },
  {
    href: "/account/notifications",
    label: "Уведомления",
    icon: Bell,
    withUnreadBadge: true,
  },
  { href: "/account/support", label: "Поддержка", icon: Headphones },
  { href: "/account/security", label: "Безопасность", icon: ShieldCheck },
  { href: "/account/settings", label: "Настройки", icon: Settings },
];

const POLL_MS = 60_000;

// Reset scroll to the top whenever a section tab is tapped. Next.js App Router
// preserves scroll for navigations inside the same layout, so we do it manually.
function scrollToTop() {
  if (typeof window === "undefined") return;
  window.scrollTo({ top: 0, behavior: "auto" });
}

export function AccountNav() {
  const pathname = usePathname();
  const [unread, setUnread] = useState(0);

  // Poll the unread counter so the chip-rail badge stays fresh — same
  // visibility-gated pattern as the desktop bell trigger so a hidden tab
  // doesn't keep firing requests in the background.
  useEffect(() => {
    let alive = true;
    let id: number | null = null;
    async function load() {
      const data = await fetchNotificationsAction(1);
      if (alive) setUnread(data.unread);
    }
    const start = () => {
      if (id !== null) return;
      id = window.setInterval(() => void load(), POLL_MS);
    };
    const stop = () => {
      if (id !== null) {
        window.clearInterval(id);
        id = null;
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        void load();
        start();
      } else {
        stop();
      }
    };
    void load();
    if (typeof document !== "undefined" && document.visibilityState === "visible") {
      start();
    }
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      alive = false;
      stop();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [pathname]);

  return (
    <nav className="-mx-4 flex gap-1 overflow-x-auto px-4 text-sm [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:mx-0 lg:flex-col lg:overflow-visible lg:px-0">
      {NAV.map((item) => {
        const active =
          item.href === "/account"
            ? pathname === "/account"
            : pathname.startsWith(item.href);
        const showBadge = item.withUnreadBadge && unread > 0;
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={scrollToTop}
            className={cn(
              "relative inline-flex h-11 shrink-0 items-center gap-2.5 whitespace-nowrap rounded-full px-4 text-sm font-medium transition-colors lg:rounded-lg lg:px-3",
              active
                ? "bg-foreground text-background lg:bg-secondary lg:text-foreground"
                : "bg-secondary/60 hover:bg-secondary lg:bg-transparent"
            )}
          >
            <item.icon
              className={cn(
                "size-4",
                active ? "text-background lg:text-foreground" : "text-muted-foreground"
              )}
            />
            {item.label}
            {showBadge && (
              <span
                aria-label={`непрочитанных ${unread}`}
                className={cn(
                  "ml-auto inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-ochre px-1.5 text-[10px] font-bold text-ochre-foreground lg:ml-2"
                )}
              >
                {unread > 9 ? "9+" : unread}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
