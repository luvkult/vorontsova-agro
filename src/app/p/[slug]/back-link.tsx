"use client";

import { ArrowLeft } from "lucide-react";
import { useRouter } from "next/navigation";

// Floating circular back-button anchored to the viewport — sits in the
// bottom-left corner just above the sticky add-to-cart bar. Lives at
// the same vertical zone as the user's thumb and the cart CTA, so the
// "back" and "buy" choices are presented together (the WB / Avito
// pattern). Hidden on md+ where the page already shows breadcrumbs.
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
      // bottom = sticky CTA height (~4.5rem incl. its safe-area pb) +
      // safe-area inset + a small gap so the button doesn't touch the
      // CTA bar.
      className="fixed left-3 z-50 grid size-11 place-items-center rounded-full bg-background/95 text-foreground shadow-xl ring-1 ring-border backdrop-blur transition-transform active:scale-95 md:hidden"
      style={{
        bottom: "calc(env(safe-area-inset-bottom) + 4.75rem)",
      }}
      aria-label="Назад"
    >
      <ArrowLeft className="size-5" />
    </button>
  );
}
