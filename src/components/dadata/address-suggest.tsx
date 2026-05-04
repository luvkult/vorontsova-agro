"use client";

import { useEffect, useRef, useState } from "react";
import { MapPin } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

const TOKEN = process.env.NEXT_PUBLIC_DADATA_TOKEN ?? "";

// Dadata's ФИАС-backed address suggestions. Free tier: 10 000 requests/day.
// Docs: https://dadata.ru/api/suggest/address/
const SUGGEST_URL =
  "https://suggestions.dadata.ru/suggestions/api/4_1/rs/suggest/address";

export type ParsedAddress = {
  full: string;
  city: string;
  region?: string;
  street?: string;
  house?: string;
  // Dadata returns the apartment number ("flat") only if the user typed
  // it in the suggestion line. Forward it so the checkout form can
  // pre-fill the visible "Квартира / офис" input — no duplicate input
  // for users who typed everything into the suggestion, but the field
  // stays editable for office buildings / отделы in БЦ.
  apartment?: string;
  postalCode?: string;
};

type DadataSuggestion = {
  value: string;
  unrestricted_value: string;
  data: {
    region_with_type?: string;
    city_with_type?: string;
    settlement_with_type?: string;
    street_with_type?: string;
    house?: string;
    block?: string;
    flat?: string;
    postal_code?: string;
  };
};

type Props = {
  label?: string;
  name: string;
  defaultValue?: string;
  required?: boolean;
  onPick?: (parsed: ParsedAddress) => void;
  placeholder?: string;
  error?: string;
  // Restrict to specific address parts. Default = full address.
  // Use "city" to autocomplete only cities.
  fromBound?: "country" | "region" | "city" | "street" | "house";
  toBound?: "region" | "city" | "settlement" | "street" | "house" | "flat";
};

export function AddressSuggest({
  label,
  name,
  defaultValue = "",
  required,
  onPick,
  placeholder,
  error,
  fromBound,
  toBound,
}: Props) {
  const [value, setValue] = useState(defaultValue);
  const [suggestions, setSuggestions] = useState<DadataSuggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const debounceRef = useRef<number | null>(null);

  useEffect(() => {
    if (!TOKEN || value.length < 2) {
      setSuggestions([]);
      return;
    }
    if (debounceRef.current) window.clearTimeout(debounceRef.current);
    debounceRef.current = window.setTimeout(async () => {
      try {
        const res = await fetch(SUGGEST_URL, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
            // Dadata public suggest endpoint is CORS-allowlisted; the token
            // is meant for client use (rate-limited per token+IP).
            Authorization: `Token ${TOKEN}`,
          },
          body: JSON.stringify({
            query: value,
            count: 7,
            ...(fromBound ? { from_bound: { value: fromBound } } : {}),
            ...(toBound ? { to_bound: { value: toBound } } : {}),
          }),
          // Don't keep failed suggestions blocking subsequent keystrokes.
          signal: AbortSignal.timeout(4000),
        });
        if (!res.ok) {
          setSuggestions([]);
          return;
        }
        const data = (await res.json()) as { suggestions: DadataSuggestion[] };
        setSuggestions(data.suggestions ?? []);
        setActiveIdx(0);
      } catch {
        setSuggestions([]);
      }
    }, 200);
    return () => {
      if (debounceRef.current) window.clearTimeout(debounceRef.current);
    };
  }, [value, fromBound, toBound]);

  // Click outside closes dropdown.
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

  function applyChoice(s: DadataSuggestion) {
    setValue(s.value);
    setOpen(false);
    if (onPick) {
      onPick({
        full: s.value,
        city:
          s.data.city_with_type ?? s.data.settlement_with_type ?? "",
        region: s.data.region_with_type ?? undefined,
        street: s.data.street_with_type ?? undefined,
        house: [s.data.house, s.data.block].filter(Boolean).join(", ") ||
          undefined,
        apartment: s.data.flat ?? undefined,
        postalCode: s.data.postal_code ?? undefined,
      });
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!open || suggestions.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIdx((i) => Math.min(i + 1, suggestions.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIdx((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter") {
      const s = suggestions[activeIdx];
      if (s) {
        e.preventDefault();
        applyChoice(s);
      }
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  }

  // Without a token the component degrades to a plain input.
  if (!TOKEN) {
    return (
      <div className="space-y-1.5">
        {label && <Label htmlFor={name}>{label}</Label>}
        <Input
          id={name}
          name={name}
          required={required}
          defaultValue={defaultValue}
          placeholder={placeholder}
        />
        {error && <p className="text-xs text-destructive">{error}</p>}
      </div>
    );
  }

  return (
    <div ref={containerRef} className="relative space-y-1.5">
      {label && <Label htmlFor={name}>{label}</Label>}
      <div className="relative">
        <MapPin className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          id={name}
          name={name}
          required={required}
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          autoComplete="off"
          className="pl-9"
        />
      </div>
      {error && <p className="text-xs text-destructive">{error}</p>}
      {open && suggestions.length > 0 && (
        <ul
          role="listbox"
          className="absolute left-0 right-0 top-full z-30 mt-1 overflow-hidden rounded-xl border border-border bg-popover shadow-lg"
        >
          {suggestions.map((s, i) => (
            <li key={`${s.value}-${i}`}>
              <button
                type="button"
                onClick={() => applyChoice(s)}
                onMouseEnter={() => setActiveIdx(i)}
                className={cn(
                  "block w-full px-4 py-2.5 text-left text-sm transition-colors",
                  i === activeIdx
                    ? "bg-secondary"
                    : "hover:bg-secondary/60"
                )}
              >
                {s.value}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
