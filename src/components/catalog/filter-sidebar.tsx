"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { PriceFilter } from "@/components/catalog/price-filter";

type Brand = { id: string; slug: string; name: string };
type Category = {
  id: string;
  slug: string;
  name: string;
  _count?: { products: number };
};

type Props = {
  brands: Brand[];
  selectedBrands: string[];
  childCategories?: Category[];
  parentSlug?: string;
  priceBounds: { min: number; max: number };
  selectedPrice?: { min?: number; max?: number };
  searchParams: Record<string, string | string[] | undefined>;
  // Mobile sheet uses this to close itself on Apply.
  onApplied?: () => void;
};

const KOP = 100;

export function FilterSidebar({
  brands,
  selectedBrands,
  childCategories,
  parentSlug,
  priceBounds,
  selectedPrice,
  searchParams,
  onApplied,
}: Props) {
  const router = useRouter();
  const urlParams = useSearchParams();

  const minR = Math.floor(priceBounds.min / KOP);
  const maxR = Math.ceil(priceBounds.max / KOP);

  const initialPrice = useMemo<[number, number]>(() => {
    const lo = selectedPrice?.min !== undefined ? Math.floor(selectedPrice.min / KOP) : minR;
    const hi = selectedPrice?.max !== undefined ? Math.ceil(selectedPrice.max / KOP) : maxR;
    return [
      Math.min(Math.max(lo, minR), maxR),
      Math.max(Math.min(hi, maxR), minR),
    ];
  }, [selectedPrice?.min, selectedPrice?.max, minR, maxR]);

  // Staged (uncommitted) state — flushed to URL only on Apply.
  const [stagedBrands, setStagedBrands] = useState<string[]>(selectedBrands);
  const [stagedInStock, setStagedInStock] = useState<boolean>(
    searchParams.inStock === "1"
  );
  const [stagedPrice, setStagedPrice] = useState<[number, number]>(initialPrice);

  // Sync local state when URL/bounds change from outside (e.g. category nav).
  useEffect(() => setStagedBrands(selectedBrands), [selectedBrands.join(",")]);
  useEffect(
    () => setStagedInStock(searchParams.inStock === "1"),
    [searchParams.inStock]
  );
  useEffect(() => setStagedPrice(initialPrice), [initialPrice]);

  function toggleBrand(slug: string) {
    setStagedBrands((curr) =>
      curr.includes(slug) ? curr.filter((s) => s !== slug) : [...curr, slug]
    );
  }

  function buildAppliedUrl(): string {
    const sp = new URLSearchParams();
    // Preserve sort + any non-filter params we don't manage here.
    for (const [k, v] of Object.entries(searchParams)) {
      if (k === "brand" || k === "inStock" || k === "priceMin" || k === "priceMax" || k === "page") {
        continue;
      }
      if (Array.isArray(v)) v.forEach((vv) => sp.append(k, vv));
      else if (v !== undefined) sp.set(k, v);
    }
    stagedBrands.forEach((b) => sp.append("brand", b));
    if (stagedInStock) sp.set("inStock", "1");
    if (stagedPrice[0] > minR) sp.set("priceMin", String(stagedPrice[0] * KOP));
    if (stagedPrice[1] < maxR) sp.set("priceMax", String(stagedPrice[1] * KOP));
    return sp.toString() ? `?${sp.toString()}` : "?";
  }

  function apply() {
    router.push(buildAppliedUrl(), { scroll: false });
    onApplied?.();
  }

  function reset() {
    setStagedBrands([]);
    setStagedInStock(false);
    setStagedPrice([minR, maxR]);
  }

  // Detect any pending changes vs current applied URL so we can highlight Apply.
  const hasPending =
    stagedBrands.slice().sort().join(",") !==
      selectedBrands.slice().sort().join(",") ||
    stagedInStock !== (searchParams.inStock === "1") ||
    stagedPrice[0] !== initialPrice[0] ||
    stagedPrice[1] !== initialPrice[1];

  // Detect any non-default applied state for the Reset button.
  const hasActive =
    stagedBrands.length > 0 ||
    stagedInStock ||
    stagedPrice[0] > minR ||
    stagedPrice[1] < maxR;

  return (
    <aside className="space-y-6">
      {childCategories && childCategories.length > 0 && (
        <div>
          <h3 className="mb-3 font-heading text-sm font-semibold">
            Подкатегории
          </h3>
          <ul className="space-y-0.5 text-sm">
            {childCategories.map((c) => (
              <li key={c.id}>
                <Link
                  href={`/catalog/${c.slug}`}
                  className="flex items-center justify-between rounded-md px-2 py-1.5 text-foreground transition hover:bg-secondary touch:active:scale-[0.98]"
                >
                  <span>{c.name}</span>
                  {c._count && (
                    <span className="text-xs text-muted-foreground">
                      {c._count.products}
                    </span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
          <Separator className="mt-6" />
        </div>
      )}

      <PriceFilter
        bounds={priceBounds}
        value={stagedPrice}
        onChange={setStagedPrice}
      />

      <Separator />

      {brands.length > 0 && (
        <div>
          <h3 className="mb-3 font-heading text-sm font-semibold">Бренд</h3>
          <ul className="space-y-1 text-sm">
            {brands.map((b) => {
              const isChecked = stagedBrands.includes(b.slug);
              return (
                <li key={b.id}>
                  <button
                    type="button"
                    onClick={() => toggleBrand(b.slug)}
                    className={`flex w-full items-center gap-2.5 rounded-md px-2 py-2 text-left transition-colors hover:bg-secondary ${
                      isChecked ? "bg-secondary/60 font-medium" : "text-muted-foreground"
                    }`}
                  >
                    <Checkbox checked={isChecked} className="pointer-events-none" />
                    <Label className="cursor-pointer">{b.name}</Label>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <Separator />

      <div>
        <h3 className="mb-3 font-heading text-sm font-semibold">Наличие</h3>
        <button
          type="button"
          onClick={() => setStagedInStock((v) => !v)}
          className={`flex w-full items-center gap-2.5 rounded-md px-2 py-2 text-left text-sm transition-colors hover:bg-secondary ${
            stagedInStock ? "bg-secondary/60 font-medium" : "text-muted-foreground"
          }`}
        >
          <Checkbox checked={stagedInStock} className="pointer-events-none" />
          <Label className="cursor-pointer">Только в наличии</Label>
        </button>
      </div>

      <Separator />

      {/* Sticky apply bar — staged changes flushed to URL only on click.
          The Apply button always reads "Применить фильтры" (just disabled when
          there are no pending changes); previous wording lied on first visit
          when nothing was applied yet. */}
      <div className="sticky bottom-0 -mx-1 flex flex-col gap-2 bg-background/90 py-2 backdrop-blur supports-[backdrop-filter]:bg-background/70">
        <Button
          type="button"
          onClick={apply}
          disabled={!hasPending}
          className="h-11 w-full rounded-full bg-foreground text-background hover:bg-foreground/85 disabled:bg-muted disabled:text-muted-foreground"
        >
          Применить фильтры
        </Button>
        {hasActive && (
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              reset();
              router.push("?", { scroll: false });
              onApplied?.();
            }}
            className="h-9 w-full rounded-full text-xs"
          >
            <RotateCcw className="size-3.5" />
            Сбросить все фильтры
          </Button>
        )}
      </div>

      {parentSlug && (
        <Link
          href="/catalog"
          className="text-xs text-muted-foreground underline-offset-4 hover:underline"
        >
          ← Все категории
        </Link>
      )}

      {/* Suppress unused-warning while we keep urlParams reactive for sub-filters. */}
      {urlParams ? null : null}
    </aside>
  );
}
