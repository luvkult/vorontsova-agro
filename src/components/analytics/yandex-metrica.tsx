"use client";

import Script from "next/script";
import { useConsent } from "@/lib/cookie-consent-store";

const COUNTER_ID = process.env.NEXT_PUBLIC_YANDEX_METRICA_ID;

// Loaded only after the user picks "all" cookies (FZ-152 + cookie law). If the
// id env var is unset (e.g. local dev without analytics) — render nothing.
export function YandexMetrica() {
  const level = useConsent((s) => s.level);
  if (!COUNTER_ID || level !== "all") return null;

  return (
    <>
      <Script
        id="ym-counter"
        strategy="lazyOnload"
        dangerouslySetInnerHTML={{
          __html: `
            (function(m,e,t,r,i,k,a){m[i]=m[i]||function(){(m[i].a=m[i].a||[]).push(arguments)};
            m[i].l=1*new Date();
            for (var j = 0; j < document.scripts.length; j++) {if (document.scripts[j].src === r) { return; }}
            k=e.createElement(t),a=e.getElementsByTagName(t)[0],k.async=1,k.src=r,a.parentNode.insertBefore(k,a)})
            (window, document, "script", "https://mc.yandex.ru/metrika/tag.js", "ym");
            ym(${COUNTER_ID}, "init", {
              clickmap:true,
              trackLinks:true,
              accurateTrackBounce:true,
              ecommerce:"dataLayer"
            });
          `,
        }}
      />
      <noscript>
        <div>
          <img
            src={`https://mc.yandex.ru/watch/${COUNTER_ID}`}
            style={{ position: "absolute", left: "-9999px" }}
            alt=""
          />
        </div>
      </noscript>
    </>
  );
}
