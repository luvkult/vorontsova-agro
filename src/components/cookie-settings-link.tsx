"use client";

import { useConsent } from "@/lib/cookie-consent-store";

// Reopens the consent banner so users can change or withdraw consent (FZ-152 art. 9).
export function CookieSettingsLink({ className }: { className?: string }) {
  const open = useConsent((s) => s.openManually);
  return (
    <button
      type="button"
      onClick={open}
      className={className ?? "hover:text-ochre"}
    >
      Настройки cookies
    </button>
  );
}
