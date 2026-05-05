"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  Bell,
  Box,
  FolderTree,
  Headphones,
  Home,
  ShoppingCart,
  Tag,
  UserCircle,
  Users,
  type LucideIcon,
} from "lucide-react";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { toast } from "sonner";
import { signOutAction } from "@/app/(auth)/actions";
import { cn } from "@/lib/utils";

type NavItem = { href: string; label: string; icon: LucideIcon };

const NAV: NavItem[] = [
  { href: "/admin", label: "Дашборд", icon: BarChart3 },
  { href: "/admin/notifications", label: "Уведомления", icon: Bell },
  { href: "/admin/orders", label: "Заказы", icon: ShoppingCart },
  { href: "/admin/products", label: "Товары", icon: Box },
  { href: "/admin/categories", label: "Категории", icon: FolderTree },
  { href: "/admin/coupons", label: "Купоны", icon: Tag },
  { href: "/admin/users", label: "Пользователи", icon: Users },
  { href: "/admin/support", label: "Поддержка", icon: Headphones },
  { href: "/admin/account", label: "Аккаунт", icon: UserCircle },
];

// Next.js App Router preserves scroll position when navigating between pages
// that share a layout. Admins switching from a deep order page to the
// dashboard would otherwise stay scrolled mid-document — reset to top so
// the page heading is always visible after a tap.
function scrollToTop() {
  if (typeof window === "undefined") return;
  window.scrollTo({ top: 0, behavior: "auto" });
}

export function AdminNav({ adminName }: { adminName: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const isActive = (href: string) =>
    href === "/admin" ? pathname === href : pathname.startsWith(href);

  function handleSignOut() {
    startTransition(async () => {
      await signOutAction();
      toast.success("Вы вышли из админки");
      router.push("/");
      router.refresh();
    });
  }

  return (
    <aside className="min-w-0 overflow-x-clip print:hidden">
      <nav className="-mx-4 flex items-center gap-1 overflow-x-auto px-4 text-sm [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:mx-0 lg:flex-col lg:items-stretch lg:gap-0 lg:overflow-visible lg:rounded-2xl lg:border lg:border-border lg:bg-card lg:p-2 lg:px-2">
        <Link
          href="/"
          onClick={scrollToTop}
          className="inline-flex h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-full bg-secondary/60 px-4 text-xs text-muted-foreground transition-colors hover:bg-secondary lg:h-auto lg:rounded-lg lg:bg-transparent lg:px-3 lg:py-2 lg:text-xs"
        >
          <Home className="size-3.5" />
          Назад на сайт
        </Link>
        <div className="hidden h-px shrink-0 bg-border lg:my-2 lg:block lg:w-full" />
        {NAV.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            onClick={scrollToTop}
            aria-current={isActive(item.href) ? "page" : undefined}
            className={cn(
              "inline-flex h-11 shrink-0 items-center gap-2.5 whitespace-nowrap rounded-full bg-secondary/60 px-4 text-sm font-medium transition-colors hover:bg-secondary lg:rounded-lg lg:bg-transparent lg:px-3",
              isActive(item.href) && "lg:bg-secondary"
            )}
          >
            <item.icon className="size-4 text-muted-foreground" />
            {item.label}
          </Link>
        ))}
        <div className="hidden h-px shrink-0 bg-border lg:my-2 lg:block lg:w-full" />
        <button
          type="button"
          onClick={handleSignOut}
          disabled={pending}
          className="inline-flex h-11 shrink-0 items-center gap-2.5 whitespace-nowrap rounded-full bg-secondary/60 px-4 text-sm font-medium text-foreground/80 transition-colors hover:bg-secondary hover:text-destructive disabled:opacity-60 lg:rounded-lg lg:bg-transparent lg:px-3"
        >
          <LogOut className="size-4 text-muted-foreground" />
          {pending ? "Выход…" : "Выйти"}
        </button>
      </nav>
      <p className="mt-3 hidden px-3 text-xs text-muted-foreground lg:block">
        Админ: {adminName}
      </p>
    </aside>
  );
}
