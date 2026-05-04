"use client";

import dynamic from "next/dynamic";

// Lazy-load the WebGL sparkles. three.js + drei are ~250KB; we don't want
// them in the homepage SSR bundle. `ssr: false` defers until client mount.
const HeroSparklesCanvas = dynamic(
  () => import("./hero-sparkles-canvas").then((m) => m.HeroSparklesCanvas),
  { ssr: false, loading: () => null }
);

export function HeroSparklesLoader() {
  return <HeroSparklesCanvas />;
}
