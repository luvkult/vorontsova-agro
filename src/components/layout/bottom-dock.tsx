"use client";

import type { ReactNode } from "react";

// Single fixed-position container shared by promo banners (cookie consent,
// city-confirm popup, future ones). All cards stack with column-reverse so
// the most recent appears on top. On mobile it sits above the bottom nav
// with safe-area inset; on >=md it floats in the bottom-right corner with
// a sane max width. Children must render their own `pointer-events: auto`
// (re-enabled on direct children of this dock) so clicks reach them.
export function BottomDock({ children }: { children: ReactNode }) {
  return (
    <div
      aria-hidden={false}
      className="
        pointer-events-none fixed left-3 right-3 z-50 flex flex-col-reverse gap-2.5
        bottom-[calc(env(safe-area-inset-bottom)+4.75rem)]
        md:bottom-5 md:left-auto md:right-5 md:max-w-sm
        [&>*]:pointer-events-auto
      "
    >
      {children}
    </div>
  );
}
