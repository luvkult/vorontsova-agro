"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";

const FALLBACK_TIMEOUT_MS = 8000;
const READY_EVENT = "alex:hero-ready";

// Hides on `alex:hero-ready` (dispatched after first 3D frame) or after timeout.
// Lives in root layout — mounts once per full page load, persists across
// client navigations, so no sessionStorage flag is needed.
export function SiteSplash() {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    if (typeof window === "undefined") return;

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
    };
  }, []);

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
