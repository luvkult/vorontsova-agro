import type { Metadata } from "next";
import { Manrope, Unbounded, Geist_Mono } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import { SITE } from "@/lib/site";
import { SiteHeader } from "@/components/layout/site-header";
import { SiteFooter } from "@/components/layout/site-footer";
import { CookieConsent } from "@/components/cookie-consent";
import { CityConfirmPopup } from "@/components/city/city-confirm-popup";
import { CitySelector } from "@/components/city/city-selector";
import { MobileBottomNav } from "@/components/layout/mobile-bottom-nav";
import { SupportWidget } from "@/components/support/support-widget";
import { CustomerSupportListener } from "@/components/support/customer-support-listener";
import { db } from "@/lib/db";
import { SiteSplash } from "@/components/site-splash";
import { ScrollUnlockOnNav } from "@/components/scroll-unlock-on-nav";
import { AuthModal } from "@/components/auth/auth-modal";
import { YandexMetrica } from "@/components/analytics/yandex-metrica";
import { AuthStatusSync } from "@/components/auth/auth-status-sync";
import { WishlistHydrator } from "@/components/wishlist-hydrator";
import { getSession } from "@/lib/auth-cached";
import { getWishlistIds } from "@/lib/wishlist-cached";
import "./globals.css";

const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["latin", "cyrillic"],
  display: "swap",
});

const unbounded = Unbounded({
  variable: "--font-unbounded",
  subsets: ["latin", "cyrillic"],
  display: "swap",
});

// Mono is used only on a few internal pages — disable preload so Firefox does not
// warn "preloaded but not used" and we save bandwidth on first load of the home page.
const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  display: "swap",
  preload: false,
});

export const metadata: Metadata = {
  title: {
    default: `${SITE.name} — садовый и сельхозинструмент во Владивостоке`,
    template: `%s | ${SITE.name}`,
  },
  description: SITE.description,
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"),
  openGraph: {
    type: "website",
    locale: "ru_RU",
    url: "/",
    title: SITE.name,
    description: SITE.description,
    siteName: SITE.name,
    images: [
      {
        url: "/opengraph-image",
        width: 1200,
        height: 630,
        alt: "Воронцова Агро — садовый и сельхозинструмент с доставкой по Дальнему Востоку",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: SITE.name,
    description: SITE.description,
    images: ["/opengraph-image"],
  },
  alternates: {
    canonical: "/",
  },
  manifest: "/manifest.webmanifest",
};

// `viewport-fit: cover` lets the page render under iOS's home-indicator
// strip; we then read `env(safe-area-inset-bottom)` in the bottom nav to
// add padding so the nav still looks anchored to the screen edge.
export const viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover" as const,
};

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const [session, popularCitiesRaw] = await Promise.all([
    getSession(),
    // SSR-fetched chip cloud for the city selector — eliminates the client
    // loading state and the height jump that swapped skeletons → real chips.
    db.city.findMany({
      where: { OR: [{ isPopular: true }, { isFarEast: true }], slug: { not: null } },
      select: {
        id: true,
        slug: true,
        name: true,
        region: true,
        cdekCode: true,
        isPopular: true,
        isFarEast: true,
      },
      orderBy: [{ isFarEast: "desc" }, { isPopular: "desc" }, { population: "desc" }, { name: "asc" }],
    }),
  ]);
  const popularCities = popularCitiesRaw
    .filter((c): c is typeof c & { slug: string } => c.slug !== null);
  // Hydrate client wishlist store so heart icons across product cards can
  // render their active state immediately on first paint (no flash, no fetch).
  // Cached per-request so any page that re-reads the wishlist hits the same
  // result instead of a second DB round-trip.
  const wishlistIds = await getWishlistIds(session?.user?.id);
  return (
    <html
      lang="ru"
      className={`${manrope.variable} ${unbounded.variable} ${geistMono.variable} h-full`}
      data-scroll-behavior="smooth"
    >
      {/* `pb` reserves room for the fixed mobile UI at the viewport
          bottom — bottom-tab nav (h-16, pb-safe) on most routes, or the
          sticky add-to-cart on /p/*. The taller of the two governs the
          padding so the footer is never clipped, even on iPhones where
          the home-indicator inset adds ~34px on top of the bar height. */}
      <body className="min-h-full bg-background text-foreground flex flex-col pb-[calc(5rem+env(safe-area-inset-bottom))] md:pb-0">
        <AuthStatusSync
          authed={!!session?.user}
          role={
            (session?.user as { role?: "CUSTOMER" | "STAFF" | "ADMIN" } | undefined)
              ?.role ?? null
          }
        />
        <WishlistHydrator ids={wishlistIds} />
        <SiteSplash />
        <ScrollUnlockOnNav />
        <SiteHeader />
        {/* `overflow-x-clip` on <main> (not <body>) — body must stay clean
            so `position: fixed` elements (mobile bottom nav) anchor to the
            viewport, and so the page's natural sticky/fixed behaviour isn't
            altered. <main> takes flex-1 of the column, so clipping at this
            level still catches every page's accidental horizontal bleed. */}
        <main className="flex-1 overflow-x-clip">{children}</main>
        <AuthModal />
        <SiteFooter />
        <MobileBottomNav />
        <CookieConsent />
        <CityConfirmPopup />
        <CitySelector initialCities={popularCities} />
        <SupportWidget />
        <CustomerSupportListener />
        <Toaster />
        <YandexMetrica />
      </body>
    </html>
  );
}
