"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Heart,
  LayoutDashboard,
  MapPin,
  Package,
  Settings,
  ShieldCheck,
  User as UserIcon,
  User2,
} from "lucide-react";
import { SignOutButton } from "@/components/auth/sign-out-button";

type Props = {
  name: string | null | undefined;
  email: string | null | undefined;
  isAdmin: boolean;
};

export function UserMenu({ name, email, isAdmin }: Props) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onEsc);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onEsc);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative hidden md:block">
      <button
        type="button"
        aria-label="Личный кабинет"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="grid size-11 place-items-center rounded-full border border-border bg-background text-foreground transition hover:bg-muted"
      >
        <User2 className="size-5" />
      </button>

      <AnimatePresence>
        {open ? (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.97 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="absolute right-0 top-full z-50 mt-2 w-60 origin-top-right overflow-hidden rounded-xl border border-border bg-popover py-2 shadow-xl"
          >
            <div className="flex flex-col gap-0.5 px-3 py-2.5 text-sm">
              <span className="font-medium">{name ?? "Без имени"}</span>
              <span className="truncate text-xs text-muted-foreground">
                {email}
              </span>
            </div>
            <div className="my-1 h-px bg-border" />
            {(isAdmin
              ? [
                  { href: "/admin", label: "Админка", icon: LayoutDashboard },
                  { href: "/admin/account", label: "Профиль", icon: UserIcon },
                  { href: "/account/security", label: "Безопасность", icon: ShieldCheck },
                ]
              : [
                  { href: "/account", label: "Профиль", icon: UserIcon },
                  { href: "/account/orders", label: "Мои заказы", icon: Package },
                  { href: "/account/addresses", label: "Адреса", icon: MapPin },
                  { href: "/account/wishlist", label: "Избранное", icon: Heart },
                  { href: "/account/security", label: "Безопасность", icon: ShieldCheck },
                  { href: "/account/settings", label: "Настройки", icon: Settings },
                ]).map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                className="flex items-center gap-2.5 px-3 py-2 text-sm transition-colors hover:bg-muted"
              >
                <item.icon className="size-4 text-muted-foreground" />
                {item.label}
              </Link>
            ))}
            <div className="my-1 h-px bg-border" />
            <SignOutButton onAfterSignOut={() => setOpen(false)} />
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
