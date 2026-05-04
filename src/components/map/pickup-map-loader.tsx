"use client";

import dynamic from "next/dynamic";
import type { MapPoint } from "./pickup-map";

const Map = dynamic(
  () => import("./pickup-map").then((m) => m.PickupMap),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[480px] items-center justify-center rounded-3xl border border-border bg-secondary/30 text-muted-foreground">
        Загрузка карты…
      </div>
    ),
  }
);

export function PickupMapLoader({ points }: { points: MapPoint[] }) {
  return <Map points={points} />;
}
