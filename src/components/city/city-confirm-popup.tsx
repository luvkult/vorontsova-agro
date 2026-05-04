"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { MapPin, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCity, type StoredCity } from "@/lib/city-store";
import { useCitySelector } from "@/components/city/city-selector-store";
import { useBottomStack } from "@/components/layout/bottom-stack-store";
import { useConsent, selectShouldShow } from "@/lib/cookie-consent-store";
import { cn } from "@/lib/utils";

type DetectedPayload = {
  detected: boolean;
  city: StoredCity | null;
  source: string;
};

export function CityConfirmPopup() {
  const storedCity = useCity((s) => s.city);
  const confirmed = useCity((s) => s.confirmed);
  const setCity = useCity((s) => s.setCity);
  const openSelector = useCitySelector((s) => s.open);

  const [hydrated, setHydrated] = useState(false);
  const [detected, setDetected] = useState<StoredCity | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => setHydrated(true), []);

  useEffect(() => {
    if (!hydrated || confirmed || storedCity) return;
    let cancelled = false;
    fetch("/api/geo")
      .then((r) => r.json())
      .then((data: DetectedPayload) => {
        if (cancelled || !data.city) return;
        setDetected(data.city);
        setCity(data.city, false);
      })
      .catch(() => {
        // ignore — popup will simply not show
      });
    return () => {
      cancelled = true;
    };
  }, [hydrated, confirmed, storedCity, setCity]);

  // Sequential UX: cookie banner first, city popup after it's dismissed.
  // Stays consistent across viewports — easier to reason about than the
  // mobile/desktop split, and avoids two interruption banners at once.
  const cookieShown = useConsent(selectShouldShow);
  const cityToShow = detected ?? storedCity;
  const visible =
    hydrated && !confirmed && !dismissed && !!cityToShow && !cookieShown;

  const setCityVisible = useBottomStack((s) => s.setCityVisible);
  useEffect(() => {
    setCityVisible(visible);
    return () => setCityVisible(false);
  }, [visible, setCityVisible]);

  // All dismissal paths persist `confirmed=true` via the city store so the
  // banner never reappears on the next visit:
  //   • "Да, верно" → confirm with the detected city
  //   • "Изменить"  → confirm with the detected city, then open the selector
  //                   (if the user picks something else, setCity overrides)
  //   • X close     → silent confirm with the detected city, leave them alone
  function accept() {
    if (cityToShow) setCity(cityToShow, true);
    setDismissed(true);
  }

  function pickAnother() {
    if (cityToShow) setCity(cityToShow, true);
    setDismissed(true);
    openSelector();
  }

  function dismissSilently() {
    if (cityToShow) setCity(cityToShow, true);
    setDismissed(true);
  }

  return (
    <AnimatePresence>
      {visible && cityToShow && (
        <motion.div
          initial={{ y: 24, opacity: 0, scale: 0.96 }}
          animate={{ y: 0, opacity: 1, scale: 1 }}
          exit={{ y: 24, opacity: 0, scale: 0.96 }}
          transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          className={cn(
            "fixed z-50 origin-bottom-right rounded-2xl border border-border bg-popover/95 p-4 shadow-2xl backdrop-blur",
            "left-3 right-3 bottom-[calc(env(safe-area-inset-bottom)+5rem)]",
            "md:left-auto md:right-5 md:max-w-sm md:bottom-5"
          )}
          role="dialog"
          aria-label="Подтверждение города"
        >
          <div className="flex items-start gap-3">
            <div className="grid size-9 shrink-0 place-items-center rounded-full bg-brand/15 text-brand">
              <MapPin className="size-4" />
            </div>
            <div className="min-w-0 flex-1 text-sm leading-snug">
              <p className="font-heading text-sm font-semibold">Ваш город — {cityToShow.name}?</p>
              <p className="mt-1 text-xs leading-relaxed text-foreground/75">
                От города зависит стоимость доставки и список пунктов выдачи.
              </p>
            </div>
            <button
              type="button"
              onClick={dismissSilently}
              aria-label="Закрыть"
              className="grid size-7 shrink-0 place-items-center rounded-full text-foreground/60 transition-colors hover:bg-secondary hover:text-foreground"
            >
              <X className="size-4" />
            </button>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2">
            <Button
              onClick={accept}
              className="h-9 rounded-full bg-foreground px-4 text-sm text-background hover:bg-foreground/90"
            >
              Да, верно
            </Button>
            <Button
              onClick={pickAnother}
              variant="outline"
              className="h-9 rounded-full border-border bg-transparent px-4 text-sm"
            >
              Изменить
            </Button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
