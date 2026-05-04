"use client";

import { ChevronDown, MapPin } from "lucide-react";
import { useEffect, useState, useCallback } from "react";
import { useCity } from "@/lib/city-store";
import { useCitySelector } from "@/components/city/city-selector-store";
import { cn } from "@/lib/utils";

// Compact "📍 Город ⌄" trigger for the header. The two surface contexts that
// embed the pill — the green marketing strip on desktop and the muted band
// on mobile — pass their own className with the right text/hover colors.
// We use cn() (twMerge) so callers can fully override the defaults instead
// of relying on cascade order.
export function CityPill({ className }: { className?: string }) {
  const city = useCity((s) => s.city);
  const confirm = useCity((s) => s.confirm);
  const open = useCitySelector((s) => s.open);
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);

  // Engaging with the pill is an explicit acknowledgement of the city UI,
  // so suppress the auto-confirm popup even if the user closes the selector
  // without picking anything. Covers the case where a long-living cookie
  // banner blocks the popup but the user proactively visits the picker.
  const handleClick = useCallback(() => {
    confirm();
    open();
  }, [confirm, open]);

  const base =
    "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs font-medium transition-colors";

  if (!hydrated || !city) {
    return (
      <button
        type="button"
        onClick={handleClick}
        className={cn(
          base,
          "text-foreground/65 hover:bg-secondary hover:text-foreground",
          className
        )}
      >
        <MapPin className="size-3.5" />
        <span>Выбрать город</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-label={`Город: ${city.name}. Нажмите чтобы изменить`}
      className={cn(
        base,
        "text-foreground/85 hover:bg-secondary hover:text-foreground",
        className
      )}
    >
      <MapPin className="size-3.5" />
      <span className="max-w-[140px] truncate">{city.name}</span>
      <ChevronDown className="size-3" />
    </button>
  );
}
