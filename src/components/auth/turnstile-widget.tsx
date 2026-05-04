"use client";

import Script from "next/script";
import { useEffect, useRef, useState } from "react";

declare global {
  interface Window {
    turnstile?: {
      render: (
        container: HTMLElement,
        options: {
          sitekey: string;
          theme?: "light" | "dark" | "auto";
          appearance?: "always" | "execute" | "interaction-only";
          size?: "normal" | "flexible" | "compact";
          language?: string;
          callback?: (token: string) => void;
          "expired-callback"?: () => void;
          "error-callback"?: () => void;
        }
      ) => string;
      reset: (widgetId: string) => void;
      remove: (widgetId: string) => void;
    };
  }
}

const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "";

// Window event the form dispatches after the server rejects a submit so the
// widget mints a fresh token. Cloudflare tokens are single-use — reusing
// one yields "invalid-input-response" which the user sees as the misleading
// "Капча не пройдена" even though the visual checkmark is still ticked.
export const TURNSTILE_RESET_EVENT = "turnstile:reset";
export function resetTurnstile() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(TURNSTILE_RESET_EVENT));
  }
}

type Props = {
  fieldName?: string;
  enabled?: boolean;
};

export function TurnstileWidget({
  fieldName = "cf-turnstile-response",
  enabled = true,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<string | null>(null);
  const [token, setToken] = useState("");
  const [scriptReady, setScriptReady] = useState(false);

  useEffect(() => {
    if (!enabled || !scriptReady || !containerRef.current || !SITE_KEY) return;
    const tw = window.turnstile;
    if (!tw) return;
    if (widgetIdRef.current) return;

    widgetIdRef.current = tw.render(containerRef.current, {
      sitekey: SITE_KEY,
      theme: "auto",
      language: "ru",
      size: "flexible",
      callback: (t) => setToken(t),
      "expired-callback": () => setToken(""),
      "error-callback": () => setToken(""),
    });

    return () => {
      const id = widgetIdRef.current;
      if (id && window.turnstile) {
        window.turnstile.remove(id);
        widgetIdRef.current = null;
      }
    };
  }, [enabled, scriptReady]);

  // Listen for explicit reset requests from the form (after a failed submit).
  useEffect(() => {
    function onReset() {
      const id = widgetIdRef.current;
      if (id && window.turnstile) {
        window.turnstile.reset(id);
        setToken("");
      }
    }
    window.addEventListener(TURNSTILE_RESET_EVENT, onReset);
    return () => window.removeEventListener(TURNSTILE_RESET_EVENT, onReset);
  }, []);

  if (!SITE_KEY || !enabled) return null;

  return (
    <>
      <Script
        src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
        strategy="lazyOnload"
        onReady={() => setScriptReady(true)}
      />
      <div className="-mx-1">
        <div ref={containerRef} className="w-full overflow-hidden" />
      </div>
      <input type="hidden" name={fieldName} value={token} />
    </>
  );
}
