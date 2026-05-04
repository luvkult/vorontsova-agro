"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";
import { Cookie, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { logCookieConsentAction } from "@/app/(actions)/cookie-consent-actions";
import {
  selectShouldShow,
  useConsent,
  type ConsentLevel,
} from "@/lib/cookie-consent-store";
import { useBottomStack } from "@/components/layout/bottom-stack-store";

// Cookie consent card, rendered inside <BottomDock /> so it stacks with the
// city-confirm popup and stays clear of the mobile bottom nav. FZ-152 + RF
// Govt Decree 1119/2012; users can re-open from the footer.
export function CookieConsent() {
  const level = useConsent((s) => s.level);
  const shouldShow = useConsent(selectShouldShow);
  const accept = useConsent((s) => s.accept);

  const [hydrated, setHydrated] = useState(false);
  const [delayed, setDelayed] = useState(false);
  useEffect(() => {
    setHydrated(true);
    const t = setTimeout(() => setDelayed(true), 600);
    return () => clearTimeout(t);
  }, []);

  const visible = hydrated && delayed && shouldShow;
  const setCookieVisible = useBottomStack((s) => s.setCookieVisible);
  useEffect(() => {
    setCookieVisible(visible);
    return () => setCookieVisible(false);
  }, [visible, setCookieVisible]);

  function choose(next: ConsentLevel) {
    accept(next);
    void logCookieConsentAction(next);
  }

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ y: 24, opacity: 0, scale: 0.96 }}
          animate={{ y: 0, opacity: 1, scale: 1 }}
          exit={{ y: 24, opacity: 0, scale: 0.96 }}
          transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          className="
            fixed z-50 origin-bottom-right rounded-2xl border border-border bg-popover/95 p-4 shadow-2xl backdrop-blur
            left-3 right-3 bottom-[calc(env(safe-area-inset-bottom)+5rem)]
            md:left-auto md:right-5 md:max-w-sm md:bottom-5
          "
          role="dialog"
          aria-label="Согласие на использование cookies"
        >
          <div className="flex items-start gap-3">
            <div className="grid size-9 shrink-0 place-items-center rounded-full bg-ochre/15 text-ochre">
              <Cookie className="size-4" />
            </div>
            <div className="flex-1 text-sm leading-snug">
              <p className="font-heading text-sm font-semibold">
                {level ? "Настройки cookies" : "Cookies и обработка данных"}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-foreground/75">
                {level
                  ? "Текущий уровень: " +
                    (level === "all"
                      ? "приняты все cookies."
                      : "только технически необходимые.")
                  : "Используем cookies для работы магазина и аналитики (ФЗ-152)."}{" "}
                <Link
                  href="/privacy"
                  className="font-medium text-foreground underline-offset-4 hover:underline"
                >
                  Подробнее в политике
                </Link>
              </p>
            </div>
          </div>

          <div className="mt-3 flex flex-col gap-2 sm:grid sm:grid-cols-2">
            <Button
              onClick={() => choose("all")}
              className={`h-9 rounded-full px-4 text-sm ${
                level === "all"
                  ? "bg-success text-white hover:bg-success/90"
                  : "bg-foreground text-background hover:bg-foreground/90"
              }`}
            >
              {level === "all" && <Check className="size-3.5" />}
              Принять все
            </Button>
            <Button
              onClick={() => choose("essential")}
              variant="outline"
              className={`h-9 rounded-full border-border bg-transparent px-4 text-sm ${
                level === "essential" ? "border-foreground" : ""
              }`}
            >
              {level === "essential" && <Check className="size-3.5" />}
              Только нужные
            </Button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
