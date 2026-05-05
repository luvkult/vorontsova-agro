"use client";

import { ArrowLeft } from "lucide-react";
import { useRouter } from "next/navigation";

// Mobile-only back button for the PDP. The bottom tab bar is hidden
// on /p/* (the sticky add-to-cart needs the full bottom strip), so
// without this the user's only way back is the browser-chrome arrow,
// which is hidden in standalone PWA mode and easy to miss on iOS.
//
// Falls back to /catalog when the history stack is empty (deep link
// from search / push notification / direct URL).
export function ProductBackLink({ fallbackHref }: { fallbackHref: string }) {
  const router = useRouter();
  return (
    <button
      type="button"
      onClick={() => {
        if (window.history.length > 1) router.back();
        else router.push(fallbackHref);
      }}
      className="-ml-2 inline-flex h-9 items-center gap-1.5 rounded-full px-2 text-sm font-medium text-muted-foreground transition hover:text-foreground md:hidden"
      aria-label="Назад"
    >
      <ArrowLeft className="size-4" />
      Назад
    </button>
  );
}
