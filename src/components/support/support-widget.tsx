"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { MessageCircle, X } from "lucide-react";
import { useSupport } from "@/components/support/support-store";
import { SupportThread } from "@/components/support/support-thread";
import { useBottomStack } from "@/components/layout/bottom-stack-store";
import { useAuthStatus } from "@/lib/auth-status-store";
import { cn } from "@/lib/utils";

// Floating support widget. Sits bottom-right above the mobile bottom nav and
// to the right of the BottomDock banner stack. On mobile the panel goes
// full-screen, on desktop it expands to a 380×600 card.
export function SupportWidget() {
  const isOpen = useSupport((s) => s.isOpen);
  const unread = useSupport((s) => s.unread);
  const toggle = useSupport((s) => s.toggle);
  const close = useSupport((s) => s.close);
  const cookieVisible = useBottomStack((s) => s.cookieVisible);
  const cityVisible = useBottomStack((s) => s.cityVisible);

  const role = useAuthStatus((s) => s.role);

  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return null;
  // Staff / admins use /admin/support — the customer-facing chat widget
  // would just clutter every admin page and let them open a ticket "as a
  // customer" against themselves.
  if (role === "ADMIN" || role === "STAFF") return null;

  // Desktop FAB lifts above the bottom-right corner card (cookie or, after
  // cookie is dismissed, the city popup which now lives in the same slot).
  // Sits back into the corner once both are gone. Cookie/city ≈ 9rem tall
  // at bottom-5, +1.25rem brand gap → ~11.5rem. Mobile FAB is replaced by
  // <SupportTrigger /> in the top utility row.
  const cornerBannerVisible = cookieVisible || cityVisible;
  const desktopBottomRem = cornerBannerVisible ? 11.5 : 1.25;

  return (
    <>
      {/* FAB — desktop only. Hidden while the panel is open since the panel
          carries its own X close button; an extra FAB sitting on top of the
          chat input was visually noisy. Mobile uses <SupportTrigger /> in
          the top utility row instead. */}
      {!isOpen && (
        <button
          type="button"
          onClick={toggle}
          aria-label="Открыть чат поддержки"
          style={{ bottom: `${desktopBottomRem}rem` }}
          className="fixed z-[55] hidden size-14 place-items-center rounded-full bg-foreground text-background shadow-2xl transition-all duration-300 hover:scale-105 right-5 md:grid"
        >
          <MessageCircle className="size-5" />
          {unread > 0 && (
            <>
              <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">
                {unread > 9 ? "9+" : unread}
              </span>
              <span className="absolute inset-0 -z-10 animate-ping rounded-full bg-foreground/30" />
            </>
          )}
        </button>
      )}

      {/* Mobile-only backdrop. Matches the AlertDialog blur-overlay so the
          chat panel reads as a popup (consistent with our popup conventions)
          rather than a fullscreen takeover. Tap-outside dismisses. */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={close}
            className="fixed inset-0 z-[53] bg-foreground/40 backdrop-blur-sm md:hidden"
            aria-hidden="true"
          />
        )}
      </AnimatePresence>

      {/* Panel */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.97 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            // Match the FAB's vertical anchor on desktop: pinned to the corner
            // when no cookie banner is shown, lifted above the banner with the
            // brand-standard gap otherwise. Height caps at 600px but shrinks
            // to fit when a corner banner pushes us up — prevents the panel
            // from clipping past the viewport top with the X close button
            // disappearing offscreen.
            style={{ ["--panel-bottom" as string]: `${desktopBottomRem}rem` }}
            className={cn(
              "fixed z-[54] flex flex-col overflow-hidden border border-border bg-popover shadow-2xl",
              // Mobile: vertically centred popup with a stable height. We use
              // `h-[80svh]` (not `h-fit`) so inner flex-1 children — message
              // list, growing textarea — have a bounded parent to expand
              // into. `inset-y-0 my-auto` distributes equal margins above
              // and below, achieving centring without a CSS transform that
              // would clash with framer-motion's animated transform.
              "inset-x-3 inset-y-0 my-auto h-[80svh] rounded-2xl",
              // Desktop: corner card, dynamic bottom + viewport-bounded height
              "md:inset-auto md:my-0 md:h-[600px] md:bottom-[var(--panel-bottom)] md:right-5 md:top-auto md:max-h-[calc(100svh-var(--panel-bottom)-1.5rem)] md:w-[380px] md:rounded-2xl"
            )}
            role="dialog"
            aria-label="Чат с поддержкой"
          >
            <header className="flex items-center justify-between border-b border-border bg-card px-3 py-2.5 md:px-4 md:py-3">
              <div className="min-w-0">
                <p className="font-heading text-[13px] font-semibold leading-tight md:text-sm">Поддержка</p>
                <p className="text-[10px] leading-snug text-muted-foreground md:text-xs">
                  Ответим в течение нескольких минут
                </p>
              </div>
              <button
                type="button"
                onClick={close}
                aria-label="Закрыть"
                className="grid size-8 place-items-center rounded-full text-foreground/60 transition-colors hover:bg-secondary hover:text-foreground"
              >
                <X className="size-4" />
              </button>
            </header>
            <SupportThread />
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
