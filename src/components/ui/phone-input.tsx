"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { Input } from "@/components/ui/input";

// Russian phone live-mask with proper caret handling. Always renders as
// `+7 (XXX) XXX-XX-XX` while typing, supports Backspace / Delete / mid-string
// edits and paste of `+7…`, `8…` or `7…`. The "+7 " prefix is permanent —
// Backspace at the prefix position is a no-op (matches WB / Ozon / iOS Phone
// app conventions).

const PREFIX = "+7 ";

function bodyDigits(raw: string): string {
  let d = raw.replace(/\D/g, "");
  if (d.startsWith("8") || d.startsWith("7")) d = d.slice(1);
  return d.slice(0, 10);
}

function format(body: string): string {
  if (!body) return PREFIX;
  const a = body.slice(0, 3);
  const b = body.slice(3, 6);
  const c = body.slice(6, 8);
  const d = body.slice(8, 10);
  let out = PREFIX;
  if (a) out += `(${a}`;
  if (a.length === 3) out += ")";
  if (b) out += ` ${b}`;
  if (c) out += `-${c}`;
  if (d) out += `-${d}`;
  return out;
}

// How many *body* digits appear before `pos` in `raw`. Strips the 7/8 country
// prefix from the count so it matches the formatted-output indexing.
function bodyDigitsBefore(raw: string, pos: number): number {
  const left = raw.slice(0, pos);
  const all = (left.match(/\d/g) || []).length;
  const stripped = raw.replace(/\D/g, "");
  if (stripped.startsWith("7") || stripped.startsWith("8")) {
    const prefixIdx = raw.search(/[78]/);
    if (prefixIdx >= 0 && prefixIdx < pos) return Math.max(0, all - 1);
  }
  return all;
}

// Caret position in `formatted` immediately after the Nth body digit. n=0
// places the caret right before the first digit (after the opening paren).
function caretAfter(formatted: string, n: number): number {
  if (n <= 0) {
    let i = PREFIX.length;
    while (i < formatted.length && /[(\s]/.test(formatted[i])) i++;
    return i;
  }
  let count = 0;
  for (let i = PREFIX.length; i < formatted.length; i++) {
    if (/\d/.test(formatted[i])) {
      count++;
      if (count === n) return i + 1;
    }
  }
  return formatted.length;
}

type Props = Omit<React.ComponentProps<typeof Input>, "onChange" | "value"> & {
  defaultValue?: string;
  name?: string;
};

export function PhoneInput({
  defaultValue = "",
  name,
  onFocus,
  onKeyDown,
  ...rest
}: Props) {
  const [value, setValue] = useState(() => {
    const body = bodyDigits(defaultValue);
    return body ? format(body) : "";
  });
  const inputRef = useRef<HTMLInputElement>(null);
  const caretRef = useRef<number | null>(null);

  // Restore caret synchronously after each value change so the user never
  // sees it flash to the end of the field.
  useLayoutEffect(() => {
    if (caretRef.current !== null && inputRef.current) {
      const p = caretRef.current;
      inputRef.current.setSelectionRange(p, p);
      caretRef.current = null;
    }
  });

  function applyChange(rawValue: string, rawCursor: number) {
    const targetDigits = bodyDigitsBefore(rawValue, rawCursor);
    const body = bodyDigits(rawValue);
    const formatted = format(body);
    setValue(formatted);
    caretRef.current = caretAfter(formatted, targetDigits);
  }

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const t = e.target;
    applyChange(t.value, t.selectionStart ?? t.value.length);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    onKeyDown?.(e);
    if (e.defaultPrevented) return;

    const input = e.currentTarget;
    const start = input.selectionStart ?? 0;
    const end = input.selectionEnd ?? start;

    // Backspace inside the locked "+7 " prefix is a no-op so the country
    // prefix is never accidentally erased.
    if (e.key === "Backspace" && start === end && start <= PREFIX.length) {
      e.preventDefault();
      return;
    }
    if (e.key === "Delete" && start === end && start < PREFIX.length) {
      e.preventDefault();
      input.setSelectionRange(PREFIX.length, PREFIX.length);
      return;
    }

    // Backspace on a separator — skip the separator and delete the previous
    // digit. Matches `react-imask` and iOS Phone-app behaviour: the user
    // perceives separators as part of the digit they just typed.
    if (e.key === "Backspace" && start === end && start > PREFIX.length) {
      const ch = input.value[start - 1];
      if (ch && !/\d/.test(ch)) {
        let p = start - 1;
        while (p > PREFIX.length && !/\d/.test(input.value[p - 1])) p--;
        if (p > PREFIX.length) {
          e.preventDefault();
          const merged = input.value.slice(0, p - 1) + input.value.slice(p);
          applyChange(merged, p - 1);
        }
      }
    }
  }

  return (
    <Input
      {...rest}
      ref={inputRef}
      type="tel"
      inputMode="tel"
      autoComplete="tel"
      name={name}
      value={value}
      onChange={handleChange}
      onKeyDown={handleKeyDown}
      onFocus={(e) => {
        if (!value) {
          setValue(PREFIX);
          caretRef.current = PREFIX.length;
        }
        onFocus?.(e);
      }}
      placeholder={rest.placeholder ?? "+7 (___) ___-__-__"}
    />
  );
}
