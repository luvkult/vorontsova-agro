"use client";

import { useEffect, useState } from "react";
import { Slider } from "@/components/ui/slider";

type Props = {
  // In kopecks. The slider works in rubles internally for friendlier numbers.
  bounds: { min: number; max: number };
  // Controlled current range, in rubles.
  value: [number, number];
  onChange: (next: [number, number]) => void;
};

const KOP = 100;
const STEP = 100;

const ruFormat = new Intl.NumberFormat("ru-RU");

function formatRub(n: number) {
  return `${ruFormat.format(Math.round(n))} ₽`;
}

export function PriceFilter({ bounds, value, onChange }: Props) {
  const minR = Math.floor(bounds.min / KOP);
  const maxR = Math.ceil(bounds.max / KOP);

  const [minInput, setMinInput] = useState(String(value[0]));
  const [maxInput, setMaxInput] = useState(String(value[1]));

  // Sync local input strings whenever parent value changes.
  useEffect(() => {
    setMinInput(String(value[0]));
    setMaxInput(String(value[1]));
  }, [value[0], value[1]]);

  function handleSlider(v: number | readonly number[]) {
    const arr = Array.isArray(v) ? v : [v as number];
    if (arr.length < 2) return;
    onChange([arr[0], arr[1]]);
  }

  function commitInputs() {
    let lo = Number.parseInt(minInput, 10);
    let hi = Number.parseInt(maxInput, 10);
    if (Number.isNaN(lo)) lo = minR;
    if (Number.isNaN(hi)) hi = maxR;
    lo = Math.max(minR, Math.min(lo, maxR));
    hi = Math.max(minR, Math.min(hi, maxR));
    if (lo > hi) [lo, hi] = [hi, lo];
    onChange([lo, hi]);
  }

  if (maxR <= minR) return null;

  return (
    <div>
      <h3 className="mb-3 font-heading text-sm font-semibold">Цена</h3>

      <div className="grid grid-cols-2 gap-2">
        <label className="block">
          <span className="sr-only">От</span>
          <div className="relative">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[11px] text-muted-foreground">
              от
            </span>
            <input
              type="number"
              inputMode="numeric"
              min={minR}
              max={maxR}
              value={minInput}
              onChange={(e) => setMinInput(e.target.value)}
              onBlur={commitInputs}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  commitInputs();
                }
              }}
              className="h-9 w-full rounded-lg border border-border bg-background pl-9 pr-2 text-sm tabular-nums focus:border-foreground focus:outline-none"
            />
          </div>
        </label>
        <label className="block">
          <span className="sr-only">До</span>
          <div className="relative">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[11px] text-muted-foreground">
              до
            </span>
            <input
              type="number"
              inputMode="numeric"
              min={minR}
              max={maxR}
              value={maxInput}
              onChange={(e) => setMaxInput(e.target.value)}
              onBlur={commitInputs}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  commitInputs();
                }
              }}
              className="h-9 w-full rounded-lg border border-border bg-background pl-9 pr-2 text-sm tabular-nums focus:border-foreground focus:outline-none"
            />
          </div>
        </label>
      </div>

      <div className="px-1 pt-4">
        <Slider
          value={value}
          min={minR}
          max={maxR}
          step={STEP}
          onValueChange={handleSlider}
        />
      </div>

      <div className="mt-2 flex justify-between text-[11px] tabular-nums text-muted-foreground">
        <span>{formatRub(minR)}</span>
        <span>{formatRub(maxR)}</span>
      </div>
    </div>
  );
}
