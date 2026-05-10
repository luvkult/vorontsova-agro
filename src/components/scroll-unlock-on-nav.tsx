"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

// Failsafe scroll-lock cleanup. Radix-Dialog / Sheet / vaul-Drawer all
// stamp body.style.overflow = "hidden" + various data-* markers when they
// open. They restore on unmount, but if the user closes a modal and
// navigates in the same tick the cleanup occasionally races and leaves
// the page locked. This effect runs on every pathname change and clears
// any leftover lock if no modal is currently open.
export function ScrollUnlockOnNav() {
  const pathname = usePathname();

  useEffect(() => {
    if (typeof document === "undefined") return;
    // If a modal is genuinely open (Radix) it will keep these attributes;
    // we only clear when nothing claims the lock.
    const lockedOpen = document.querySelector(
      "[data-state='open'][role='dialog'], [data-state='open'][role='alertdialog'], [data-vaul-drawer][data-state='open']",
    );
    if (lockedOpen) return;

    document.body.style.removeProperty("overflow");
    document.body.style.removeProperty("padding-right");
    document.body.style.removeProperty("touch-action");
    document.documentElement.style.removeProperty("overflow");
  }, [pathname]);

  return null;
}
