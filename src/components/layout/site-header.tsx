import Link from "next/link";
import { Mail, Menu, Phone } from "lucide-react";
import { getSession } from "@/lib/auth-cached";
import { Button } from "@/components/ui/button";
import { CartButton } from "@/components/cart/cart-button";
import { SearchSuggest } from "@/components/search/search-suggest";
import { UserMenu } from "@/components/layout/user-menu";
import { SignInTrigger } from "@/components/auth/sign-in-trigger";
import { NotificationsTrigger } from "@/components/notifications/notifications-trigger";
import { BrandLogo } from "@/components/brand/brand-logo";
import { CityPill } from "@/components/city/city-pill";
import { SupportTrigger } from "@/components/support/support-trigger";
import { NAV, SITE } from "@/lib/site";

export async function SiteHeader() {
  const session = await getSession();
  const user = session?.user;
  const isAdmin = user?.role === "ADMIN" || user?.role === "STAFF";
  return (
    <header className="sticky top-0 z-40 border-b border-border/70 bg-background/85 backdrop-blur supports-[backdrop-filter]:bg-background/60 print:hidden">
      {/* Marketing top strip — desktop only. */}
      <div className="hidden border-b border-border/60 bg-brand bg-brand-aurora text-brand-foreground md:block">
        <div className="container-page flex h-9 items-center justify-between text-xs">
          <div className="flex items-center gap-3 opacity-95">
            <CityPill className="text-white/90 hover:bg-white/15 hover:text-white" />
            <span className="opacity-60">·</span>
            <span>{SITE.workingHours}</span>
          </div>
          <div className="flex items-center gap-4">
            <Link
              href={`tel:${SITE.phone.replace(/\D/g, "")}`}
              className="flex items-center gap-1.5 font-medium opacity-95 transition hover:opacity-100"
            >
              <Phone className="size-3.5" />
              {SITE.phone}
            </Link>
            <span className="opacity-50">·</span>
            <Link
              href={`mailto:${SITE.email}`}
              className="flex items-center gap-1.5 opacity-90 transition hover:opacity-100"
            >
              <Mail className="size-3.5" />
              {SITE.email}
            </Link>
          </div>
        </div>
      </div>

      {/* Mobile-only top utility row: city pill on the left, chat trigger on
          the right. On mobile the chat icon lives here so it does not collide
          with the cookie banner / bottom-nav at the bottom of the viewport. */}
      <div className="border-b border-border/40 bg-secondary/30 md:hidden">
        <div className="container-page flex h-9 items-center justify-between">
          <CityPill />
          <SupportTrigger />
        </div>
      </div>

      {/* Main bar — Wildberries / Ozon mobile pattern: logo + always-visible
          search input. Cart, wishlist, profile, primary nav all live in the
          mobile bottom bar so we don't duplicate. Hamburger removed. */}
      <div className="container-page flex h-16 items-center gap-3 md:h-20 md:gap-6">
        <BrandLogo size={48} />

        <div className="flex flex-1 items-center gap-3">
          <Button
            asChild
            className="hidden h-11 gap-2 rounded-full bg-brand px-5 text-brand-foreground hover:bg-brand-muted md:inline-flex"
          >
            <Link href="/catalog">
              <Menu className="size-4" />
              Каталог
            </Link>
          </Button>

          {/* Search visible at every breakpoint — always one tap on mobile.
              Admins lose cart + bell, so we let search grow without the
              old max-width cap on desktop. */}
          <div className={isAdmin ? "flex-1" : "flex-1 md:max-w-2xl"}>
            <SearchSuggest />
          </div>
        </div>

        {/* Desktop-only actions. Bell stays out of the mobile header to keep
            the search bar full-width — mobile users reach notifications via
            account chip-rail (the Уведомления tab carries an unread badge).
            Admins don't see cart — they don't shop on the storefront. */}
        <div className="hidden items-center gap-2 md:flex">
          {user && !isAdmin && <NotificationsTrigger />}
          {user ? (
            <UserMenu
              name={user.name}
              email={user.email}
              isAdmin={isAdmin}
            />
          ) : (
            <SignInTrigger />
          )}
          {!isAdmin && <CartButton />}
        </div>
      </div>

      {/* Sub-nav — desktop only (mobile uses bottom tab bar). */}
      <nav className="hidden border-t border-border/70 md:block">
        <div className="container-page flex h-11 items-center gap-1 overflow-x-auto text-sm">
          {NAV.primary.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="whitespace-nowrap rounded-full px-3 py-1.5 font-medium text-muted-foreground transition hover:bg-secondary hover:text-foreground"
            >
              {item.label}
            </Link>
          ))}
        </div>
      </nav>
    </header>
  );
}
