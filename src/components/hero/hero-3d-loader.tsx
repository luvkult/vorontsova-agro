"use client";

import dynamic from "next/dynamic";

// Lazy-loads three.js (~250KB) on the client. SiteSplash covers the page until ready.
const Hero3D = dynamic(
  () => import("./hero-3d").then((m) => m.Hero3D),
  {
    ssr: false,
    loading: () => null,
  }
);

export function Hero3DLoader() {
  return <Hero3D />;
}
