"use client";

import dynamic from "next/dynamic";
import type { MapPoint } from "./yandex-pickup-map";

const Map = dynamic(
  () => import("./yandex-pickup-map").then((m) => m.YandexPickupMap),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[480px] items-center justify-center rounded-3xl border border-border bg-secondary/30 text-muted-foreground">
        <span className="animate-pulse">Загрузка карты Яндекс…</span>
      </div>
    ),
  }
);

export function YandexPickupMapLoader({ points }: { points: MapPoint[] }) {
  return <Map points={points} />;
}
