"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Search, TrendingUp, X, Loader2, ArrowRight } from "lucide-react";
import { formatPrice } from "@/lib/money";
import { cn } from "@/lib/utils";

type SuggestProduct = {
  id: string;
  slug: string;
  name: string;
  basePrice: number;
  comparePrice: number | null;
  brand: { name: string } | null;
  images: { url: string }[];
};

type SuggestResponse = {
  query: string;
  popular: string[];
  products: SuggestProduct[];
  categories: { name: string; slug: string }[];
  brands: { name: string; slug: string }[];
};

const RECENT_KEY = "alex:recent-searches";

function getRecent(): string[] {
  if (typeof window === "undefined") return [];
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
  } catch {
    return [];
  }
}
function pushRecent(q: string) {
  if (typeof window === "undefined" || !q) return;
  const list = [q, ...getRecent().filter((x) => x !== q)].slice(0, 6);
  localStorage.setItem(RECENT_KEY, JSON.stringify(list));
}

export function SearchSuggest() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<SuggestResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [recent, setRecent] = useState<string[]>([]);
  const containerRef = useRef<HTMLDivElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setRecent(getRecent());
  }, []);

  // Skip API calls for queries shorter than 2 chars; show recent + popular instead.
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    const term = query.trim();
    if (term.length < 2) return;
    const ctrl = new AbortController();
    debounceRef.current = setTimeout(() => {
      setLoading(true);
      fetch(`/api/search/suggest?q=${encodeURIComponent(term)}`, {
        signal: ctrl.signal,
      })
        .then((r) => r.json())
        .then((d) => setData(d))
        .catch(() => {})
        .finally(() => setLoading(false));
    }, 250);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      ctrl.abort();
    };
  }, [query]);

  // Lazy-load popular suggestions once on first open with empty query.
  const popularLoadedRef = useRef(false);
  useEffect(() => {
    if (!open || popularLoadedRef.current || query.trim().length > 0) return;
    popularLoadedRef.current = true;
    const ctrl = new AbortController();
    fetch(`/api/search/suggest?q=`, { signal: ctrl.signal })
      .then((r) => r.json())
      .then((d) => setData((prev) => prev ?? d))
      .catch(() => {});
    return () => ctrl.abort();
  }, [open, query]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  function submit(q?: string) {
    const term = (q ?? query).trim();
    if (!term) return;
    pushRecent(term);
    setOpen(false);
    router.push(`/search?q=${encodeURIComponent(term)}`);
  }

  function handleKey(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter") {
      e.preventDefault();
      submit();
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  }

  function clearRecent() {
    localStorage.removeItem(RECENT_KEY);
    setRecent([]);
  }

  const showQueryBlock = query.trim().length > 0;
  const hasResults =
    data &&
    (data.products.length > 0 ||
      data.categories.length > 0 ||
      data.brands.length > 0);

  return (
    <div ref={containerRef} className="relative w-full max-w-2xl">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        className="relative"
      >
        <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <input
          type="search"
          name="q"
          autoComplete="off"
          placeholder="Введите запрос"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={handleKey}
          className={cn(
            "h-11 w-full rounded-full border border-border bg-secondary/60 pl-10 pr-10",
            "text-sm shadow-none placeholder:text-muted-foreground",
            "focus-visible:bg-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/30"
          )}
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setOpen(true);
            }}
            className="absolute right-3 top-1/2 -translate-y-1/2 grid size-6 place-items-center rounded-full text-muted-foreground hover:bg-muted"
            aria-label="Очистить"
          >
            <X className="size-3.5" />
          </button>
        )}
      </form>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="absolute left-0 right-0 top-full z-50 mt-2 max-h-[70vh] origin-top overflow-y-auto rounded-2xl border border-border bg-popover p-2 shadow-xl"
          >
          {loading && (
            <div className="flex items-center gap-2 px-3 py-2 text-xs text-muted-foreground">
              <Loader2 className="size-3 animate-spin" />
              Ищем…
            </div>
          )}

          {!showQueryBlock && (
            <>
              {recent.length > 0 && (
                <Section
                  title="Недавние"
                  action={
                    <button
                      type="button"
                      onClick={clearRecent}
                      className="text-[11px] text-muted-foreground hover:text-foreground"
                    >
                      Очистить
                    </button>
                  }
                >
                  {recent.map((q) => (
                    <SuggestRow
                      key={q}
                      icon={<Search className="size-3.5" />}
                      label={q}
                      onClick={() => submit(q)}
                    />
                  ))}
                </Section>
              )}
              <Section title="Популярные">
                {(data?.popular ?? []).map((q) => (
                  <SuggestRow
                    key={q}
                    icon={<TrendingUp className="size-3.5" />}
                    label={q}
                    onClick={() => submit(q)}
                  />
                ))}
              </Section>
            </>
          )}

          {showQueryBlock && data && (
            <>
              {data.popular.length > 0 && (
                <Section title="Подсказки">
                  {data.popular.map((q) => (
                    <SuggestRow
                      key={q}
                      icon={<Search className="size-3.5" />}
                      label={q}
                      onClick={() => submit(q)}
                    />
                  ))}
                </Section>
              )}

              {data.categories.length > 0 && (
                <Section title="Категории">
                  {data.categories.map((c) => (
                    <SuggestRow
                      key={c.slug}
                      icon={<ArrowRight className="size-3.5" />}
                      label={c.name}
                      onClick={() => {
                        setOpen(false);
                        router.push(`/catalog/${c.slug}`);
                      }}
                    />
                  ))}
                </Section>
              )}

              {data.brands.length > 0 && (
                <Section title="Бренды">
                  {data.brands.map((b) => (
                    <SuggestRow
                      key={b.slug}
                      icon={<ArrowRight className="size-3.5" />}
                      label={b.name}
                      onClick={() => submit(b.name)}
                    />
                  ))}
                </Section>
              )}

              {data.products.length > 0 && (
                <Section title="Товары">
                  {data.products.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        pushRecent(query);
                        setOpen(false);
                        router.push(`/p/${p.slug}`);
                      }}
                      className="flex w-full items-center gap-3 rounded-lg p-2 text-left hover:bg-muted"
                    >
                      <div className="relative size-12 shrink-0 overflow-hidden rounded-md bg-secondary/40">
                        {p.images[0] && (
                          <Image
                            src={p.images[0].url}
                            alt={p.name}
                            fill
                            sizes="48px"
                            className="object-cover"
                          />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        {p.brand && (
                          <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
                            {p.brand.name}
                          </p>
                        )}
                        <p className="truncate text-sm font-medium">
                          {p.name}
                        </p>
                      </div>
                      <div className="text-right">
                        {p.comparePrice && p.comparePrice > p.basePrice && (
                          <p className="text-[11px] text-muted-foreground line-through">
                            {formatPrice(p.comparePrice)}
                          </p>
                        )}
                        <p className="font-heading text-sm font-bold">
                          {formatPrice(p.basePrice)}
                        </p>
                      </div>
                    </button>
                  ))}
                </Section>
              )}

              {!hasResults && !loading && (
                <p className="px-3 py-6 text-center text-sm text-muted-foreground">
                  Ничего не нашлось по запросу «{query}». Попробуйте иначе.
                </p>
              )}

              {hasResults && (
                <button
                  type="button"
                  onClick={() => submit()}
                  className="mt-1 flex w-full items-center justify-between rounded-lg bg-brand px-3 py-2.5 text-sm font-medium text-brand-foreground hover:bg-brand-muted"
                >
                  Показать все результаты по «{query}»
                  <ArrowRight className="size-4" />
                </button>
              )}
            </>
          )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Section({
  title,
  children,
  action,
}: {
  title: string;
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-1">
      <div className="flex items-center justify-between px-3 pb-1 pt-2">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          {title}
        </span>
        {action}
      </div>
      <div className="space-y-0.5">{children}</div>
    </div>
  );
}

function SuggestRow({
  icon,
  label,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm hover:bg-muted"
    >
      <span className="text-muted-foreground">{icon}</span>
      <span>{label}</span>
    </button>
  );
}
