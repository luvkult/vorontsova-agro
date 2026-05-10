"use client";

import { AnimatePresence, motion } from "framer-motion";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

const FALLBACK_TIMEOUT_MS = 3500;
const READY_EVENT = "alex:hero-ready";

// Splash for the homepage 3D hero only. Other routes (PDP, catalog,
// /cart, …) don't have a hero and were waiting on an event that never
// fires — the splash hung around for the 8-second fallback on every
// fresh load of those pages, which on mobile reads as "the site is
// broken / the modal won't go away".
//
// Mounted once in root layout; persists across client navigations
// (root layout doesn't re-render), so a homepage → PDP transition
// doesn't re-show the splash.
export function SiteSplash() {
  const pathname = usePathname();
  const isHome = pathname === "/";
  const [visible, setVisible] = useState(isHome);

  useEffect(() => {
    if (!isHome || typeof window === "undefined") return;

    // Lock body scroll while the splash is up so a swipe through the loader
    // doesn't drag the underlying page.
    const prevOverflow = document.body.style.overflow;
    const prevTouch = document.body.style.touchAction;
    document.body.style.overflow = "hidden";
    document.body.style.touchAction = "none";

    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      setTimeout(() => setVisible(false), 250);
    };

    window.addEventListener(READY_EVENT, finish, { once: true });
    const fallback = window.setTimeout(finish, FALLBACK_TIMEOUT_MS);

    return () => {
      window.removeEventListener(READY_EVENT, finish);
      window.clearTimeout(fallback);
      document.body.style.overflow = prevOverflow;
      document.body.style.touchAction = prevTouch;
    };
  }, [isHome]);

  // Restore scroll once the splash itself unmounts (after AnimatePresence exit).
  useEffect(() => {
    if (visible) return;
    document.body.style.overflow = "";
    document.body.style.touchAction = "";
  }, [visible]);

  if (!isHome) return null;

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          className="fixed inset-0 z-[100] grid place-items-center bg-background/40 backdrop-blur-2xl"
          aria-label="Загрузка сайта"
          role="status"
        >
          <div className="flex flex-col items-center gap-6">
            <div className="size-14 animate-spin rounded-full border-[3px] border-foreground/15 border-t-brand border-r-ochre" />
            <p className="font-heading text-2xl font-extrabold tracking-tight text-foreground md:text-3xl">
              Загрузка…
            </p>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
