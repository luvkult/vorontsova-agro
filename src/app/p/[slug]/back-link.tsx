"use client";

import { ArrowLeft } from "lucide-react";
import { useRouter } from "next/navigation";

// Floating circular back-button overlaid on the gallery (Wildberries /
// Avito pattern). The bottom tab bar is hidden on /p/* to leave room
// for the sticky add-to-cart, so without this the only way back on
// iOS standalone PWAs is the browser-chrome arrow — easy to miss.
//
// Falls back to /catalog/{category} when the history stack is empty
// (deep links from search / push / direct URL).
export function ProductBackLink({ fallbackHref }: { fallbackHref: string }) {
  const router = useRouter();
  return (
    <button
      type="button"
      onClick={() => {
        if (window.history.length > 1) router.back();
        else router.push(fallbackHref);
      }}
      // Position inside the gallery wrapper (which is `relative`).
      // top-3/left-3 with safe-area inset keeps it off the iOS notch.
      className="absolute z-20 grid size-10 place-items-center rounded-full bg-background/85 text-foreground shadow-lg ring-1 ring-border backdrop-blur transition-colors hover:bg-background md:hidden"
      style={{
        top: "max(env(safe-area-inset-top), 0.75rem)",
        left: "0.75rem",
      }}
      aria-label="Назад"
    >
      <ArrowLeft className="size-5" />
    </button>
  );
}
