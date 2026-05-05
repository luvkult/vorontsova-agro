"use client";

import { useEffect, useMemo, useState } from "react";
import { Drawer } from "vaul";
import { Search, MapPin, X, Check } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useCity, type StoredCity } from "@/lib/city-store";
import { useCitySelector } from "@/components/city/city-selector-store";
import { cn } from "@/lib/utils";

type ApiCity = StoredCity & {
  isPopular: boolean;
  isFarEast: boolean;
};

export function CitySelector({ initialCities }: { initialCities: ApiCity[] }) {
  const isOpen = useCitySelector((s) => s.isOpen);
  const close = useCitySelector((s) => s.close);

  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mql = window.matchMedia("(max-width: 767px)");
    const update = () => setIsMobile(mql.matches);
    update();
    mql.addEventListener("change", update);
    return () => mql.removeEventListener("change", update);
  }, []);

  // Always-mounted root so vaul/Radix can play exit animations on close.
  // Returning null when `!isOpen` strips the unmount transition and made
  // dismissals look snappy/abrupt.
  if (isMobile) {
    return (
      <Drawer.Root open={isOpen} onOpenChange={(v) => !v && close()}>
        <Drawer.Portal>
          <Drawer.Overlay className="fixed inset-0 z-[60] bg-black/40" />
          <Drawer.Content
            className="fixed inset-x-0 bottom-0 z-[60] flex h-[82svh] flex-col rounded-t-2xl border-t border-border bg-popover outline-none pb-[env(safe-area-inset-bottom)]"
            aria-describedby={undefined}
          >
            <Drawer.Title className="sr-only">Выберите ваш город</Drawer.Title>
            <div className="mx-auto mt-3 mb-1 h-1.5 w-10 shrink-0 rounded-full bg-foreground/15" />
            <Body onClose={close} initialCities={initialCities} />
          </Drawer.Content>
        </Drawer.Portal>
      </Drawer.Root>
    );
  }

  return (
    <Dialog open={isOpen} onOpenChange={(v) => !v && close()}>
      {/* Hard-bound desktop popup height so opening "show all" never grows
          the dialog past viewport. Inner scroll handles the long city list. */}
      <DialogContent className="flex h-[min(80vh,640px)] max-w-md flex-col gap-0 overflow-hidden p-0 sm:rounded-2xl">
        <Body onClose={close} initialCities={initialCities} />
      </DialogContent>
    </Dialog>
  );
}

function Body({
  onClose,
  initialCities,
}: {
  onClose: () => void;
  initialCities: ApiCity[];
}) {
  const setCity = useCity((s) => s.setCity);
  const currentCity = useCity((s) => s.city);

  const [query, setQuery] = useState("");
  // Initial chip cloud arrives via SSR props — no client-side fetch needed
  // for the default view, no skeleton, no height jump.
  const allCities = initialCities;
  const [searchResults, setSearchResults] = useState<ApiCity[]>([]);
  const [loading, setLoading] = useState(false);
  // Two-step picker: tapping a city only marks it pending. Confirmation
  // happens via the sticky footer button — guards against accidental taps
  // when scrolling through the list.
  const [pending, setPending] = useState<ApiCity | null>(null);

  // Search
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setSearchResults([]);
      return;
    }
    setLoading(true);
    const t = setTimeout(() => {
      fetch(`/api/cities?q=${encodeURIComponent(q)}`)
        .then((r) => r.json())
        .then((data: { cities: ApiCity[] }) => setSearchResults(data.cities))
        .finally(() => setLoading(false));
    }, 200);
    return () => clearTimeout(t);
  }, [query]);

  const farEast = useMemo(() => allCities.filter((c) => c.isFarEast), [allCities]);
  // Popular FE cities (regional capitals + the few biggest cities) drive the
  // chip cloud — the rest hide behind "Показать все" so 50+ entries never
  // explode the popup height. Mirrors WB / Ozon / Yandex Market UX where
  // primary delivery zones get one-tap chips and long tail is collapsed.
  const popularCities = useMemo(
    () => farEast.filter((c) => c.isPopular),
    [farEast]
  );
  const restCities = useMemo(
    () => farEast.filter((c) => !c.isPopular),
    [farEast]
  );
  const [showAll, setShowAll] = useState(false);

  function confirm() {
    if (!pending) return;
    const previous = currentCity;
    const next: StoredCity = {
      id: pending.id,
      slug: pending.slug,
      name: pending.name,
      region: pending.region,
      cdekCode: pending.cdekCode,
      isFarEast: pending.isFarEast,
    };
    setCity(next);
    onClose();

    // Confirmation toast with WB-style undo. Stable id collapses rapid city
    // changes into a single toast so they don't stack.
    toast("Город изменён", {
      id: "city-change",
      description: next.name,
      duration: 4500,
      action: previous
        ? {
            label: "Вернуть",
            onClick: () => setCity(previous),
          }
        : undefined,
    });
  }

  const showSearch = query.trim().length >= 2;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="sticky top-0 z-10 border-b border-border bg-popover/95 px-4 pb-3 pt-2 backdrop-blur md:px-5 md:pt-4">
        <div className="flex items-center justify-between gap-2 pb-2 md:pb-3">
          <h2 className="font-heading text-lg font-semibold">Выберите город</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть"
            className="grid size-8 shrink-0 place-items-center rounded-full text-foreground/60 transition-colors hover:bg-secondary hover:text-foreground"
          >
            <X className="size-4" />
          </button>
        </div>
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-foreground/50" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Поиск города"
            // No autoFocus on mobile: iOS Safari pops the keyboard
            // immediately and zooms the viewport when font-size < 16px,
            // breaking the modal layout. WB / Ozon city pickers also
            // show the chip cloud first and let the user opt into search
            // by tapping the field. `inputMode="search"` swaps the on-
            // screen keyboard's "return" key for the search variant.
            inputMode="search"
            // 16px (text-base) — at smaller sizes iOS Safari triggers a
            // zoom-on-focus that the user has to manually undo.
            className="h-11 w-full rounded-full border border-border bg-background pl-10 pr-4 text-base outline-none placeholder:text-foreground/50 focus:ring-2 focus:ring-brand/30 sm:text-sm"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-4 md:px-5">
        {showSearch ? (
          <div className="space-y-1">
            {loading ? (
              <CityRowSkeleton count={6} />
            ) : searchResults.length === 0 ? (
              <p className="px-2 py-3 text-sm text-foreground/60">
                Ничего не нашлось. Попробуйте другое название.
              </p>
            ) : (
              <div className="animate-in fade-in duration-200">
                {searchResults.map((c) => (
                  <CityRow
                    key={c.id}
                    city={c}
                    onClick={() => setPending(c)}
                    active={pending ? pending.id === c.id : currentCity?.id === c.id}
                  />
                ))}
              </div>
            )}
          </div>
        ) : (
          <>
            <p className="mb-2 text-xs font-medium uppercase tracking-wider text-foreground/55">
              Популярные города ДВ
            </p>
            <div className="flex flex-wrap gap-1.5">
              {popularCities.map((c) => (
                <Chip
                  key={c.id}
                  active={pending ? pending.id === c.id : currentCity?.id === c.id}
                  onClick={() => setPending(c)}
                >
                  {c.name}
                </Chip>
              ))}
            </div>

            {restCities.length > 0 && (
              <div className="mt-4">
                {!showAll ? (
                  <button
                    type="button"
                    onClick={() => setShowAll(true)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-brand hover:underline"
                  >
                    Показать все города ({restCities.length})
                  </button>
                ) : (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-medium uppercase tracking-wider text-foreground/55">
                        Все города
                      </p>
                      <button
                        type="button"
                        onClick={() => setShowAll(false)}
                        className="text-[11px] text-foreground/60 hover:text-foreground"
                      >
                        Свернуть
                      </button>
                    </div>
                    {/* No inner overflow-y here — the parent `flex-1
                        overflow-y-auto` already scrolls the list within the
                        fixed-height popup. Nested scrolls confused users
                        (two scrollbars, "untrusted" feeling). */}
                    <div>
                      {restCities.map((c) => (
                        <CityRow
                          key={c.id}
                          city={c}
                          onClick={() => setPending(c)}
                          active={
                            pending
                              ? pending.id === c.id
                              : currentCity?.id === c.id
                          }
                        />
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            <p className="mt-5 text-xs leading-relaxed text-foreground/55">
              Доставляем только по Дальнему Востоку. Не нашли свой населённый пункт — введите название в поиск выше.
            </p>
          </>
        )}
      </div>

      <div className="sticky bottom-0 z-10 flex items-center gap-3 border-t border-border bg-popover/95 px-4 py-3 backdrop-blur md:px-5">
        {/* Fixed-height summary block — without it the footer height changes
            with city name length and the Confirm button visibly jumps. */}
        <div className="flex h-9 min-w-0 flex-1 flex-col justify-center">
          <p className="text-[10px] font-medium uppercase tracking-wider leading-tight text-foreground/55">
            {pending ? "Выбран" : currentCity ? "Текущий" : "Выбор города"}
          </p>
          <p className="truncate text-sm leading-tight">
            {pending?.name ?? currentCity?.name ?? "—"}
          </p>
        </div>
        <Button
          onClick={confirm}
          disabled={!pending || pending.id === currentCity?.id}
          className="h-10 shrink-0 rounded-full px-5"
        >
          <Check className="mr-1.5 size-3.5" />
          Подтвердить
        </Button>
      </div>
    </div>
  );
}

function Chip({
  children,
  onClick,
  active,
}: {
  children: React.ReactNode;
  onClick: () => void;
  active?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "rounded-full border px-3 py-1.5 text-sm transition-colors",
        active
          ? "border-foreground bg-foreground text-background"
          : "border-border bg-transparent hover:border-foreground/40 hover:bg-secondary"
      )}
    >
      {children}
    </button>
  );
}

function CityRowSkeleton({ count }: { count: number }) {
  return (
    <div className="space-y-1">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          aria-hidden="true"
          className="flex items-center gap-3 rounded-lg px-2 py-2.5"
        >
          <span className="size-7 shrink-0 animate-pulse rounded-full bg-foreground/10" />
          <div className="flex-1 space-y-1.5">
            <span className="block h-3 w-2/5 animate-pulse rounded-full bg-foreground/10" />
            <span className="block h-2.5 w-3/5 animate-pulse rounded-full bg-foreground/10" />
          </div>
        </div>
      ))}
    </div>
  );
}

function CityRow({
  city,
  onClick,
  active,
}: {
  city: ApiCity;
  onClick: () => void;
  active?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex w-full items-center gap-3 rounded-lg px-2 py-2.5 text-left transition-colors hover:bg-secondary",
        active && "bg-secondary"
      )}
    >
      <div
        className={cn(
          "grid size-7 shrink-0 place-items-center rounded-full",
          active ? "bg-foreground text-background" : "bg-secondary text-foreground/60"
        )}
      >
        <MapPin className="size-3.5" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{city.name}</p>
        {city.region && (
          <p className="truncate text-xs text-foreground/55">{city.region}</p>
        )}
      </div>
    </button>
  );
}
