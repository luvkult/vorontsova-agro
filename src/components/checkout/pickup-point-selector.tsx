"use client";

import { useEffect, useMemo, useState } from "react";
import { Clock, CreditCard, MapPin, Phone, Wallet } from "lucide-react";
import { YandexPickupMap, type MapPoint } from "@/components/map/yandex-pickup-map";
import { cn } from "@/lib/utils";

export type PickupPointDto = {
  id: string;
  externalCode: string | null;
  source: "OWN" | "CDEK" | "BOXBERRY";
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  schedule: string | null;
  phone: string | null;
  hasCardPayment: boolean;
  hasCashOnly: boolean;
  isPostamat: boolean;
  imageUrls: string[];
};

type Props = {
  cityId: string;
  cityName: string;
  source: "OWN" | "CDEK" | "BOXBERRY";
  selectedId: string | null;
  onSelect: (point: PickupPointDto) => void;
};

export function PickupPointSelector({
  cityId,
  cityName,
  source,
  selectedId,
  onSelect,
}: Props) {
  const [points, setPoints] = useState<PickupPointDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetch(`/api/delivery/pickup-points?cityId=${encodeURIComponent(cityId)}&source=${source}`)
      .then((r) => r.json())
      .then((data: { points: PickupPointDto[]; error?: string }) => {
        if (cancelled) return;
        setPoints(data.points || []);
        if (data.error) setError(data.error);
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof Error ? e.message : "Не удалось загрузить точки");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [cityId, source]);

  const mapPoints: MapPoint[] = useMemo(
    () =>
      points
        .filter((p) => p.latitude && p.longitude)
        .map((p) => ({
          id: p.id,
          cityName,
          region: null,
          address: p.address,
          schedule: p.schedule,
          phone: p.phone,
          latitude: p.latitude,
          longitude: p.longitude,
        })),
    [points, cityName]
  );

  if (loading) {
    return (
      <div className="space-y-4">
        <div
          aria-hidden="true"
          className="h-[280px] w-full animate-pulse rounded-2xl bg-foreground/5 md:h-[360px]"
        />
        <div
          aria-hidden="true"
          className="space-y-2 rounded-2xl border border-border p-2"
        >
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="flex items-start gap-3 rounded-xl border border-border p-3">
              <span className="mt-0.5 size-6 shrink-0 animate-pulse rounded-full bg-foreground/10" />
              <div className="flex-1 space-y-1.5">
                <span className="block h-3.5 w-2/5 animate-pulse rounded-full bg-foreground/10" />
                <span className="block h-2.5 w-3/4 animate-pulse rounded-full bg-foreground/10" />
                <span className="block h-2.5 w-1/3 animate-pulse rounded-full bg-foreground/10" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (points.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
        В городе {cityName} пока нет пунктов{" "}
        {source === "CDEK"
          ? "СДЭК"
          : source === "BOXBERRY"
            ? "Boxberry"
            : "самовывоза"}
        . Выберите другой способ доставки.
        {error && <span className="mt-2 block text-xs">({error})</span>}
      </div>
    );
  }

  return (
    <div className="space-y-4 animate-in fade-in duration-200">
      {mapPoints.length > 0 && (
        <div className="overflow-hidden rounded-2xl border border-border">
          <YandexPickupMap points={mapPoints} />
        </div>
      )}
      <div className="max-h-[28rem] space-y-2 overflow-y-auto rounded-2xl border border-border p-2">
        {points.map((p) => {
          const active = selectedId === p.id;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => onSelect(p)}
              className={cn(
                "flex w-full items-start gap-3 rounded-xl border p-3 text-left transition",
                active
                  ? "border-foreground bg-secondary/40"
                  : "border-border hover:border-foreground/40 hover:bg-secondary/30"
              )}
            >
              <div
                className={cn(
                  "mt-0.5 grid size-6 shrink-0 place-items-center rounded-full border-2",
                  active
                    ? "border-foreground bg-foreground"
                    : "border-border bg-background"
                )}
              >
                {active && <span className="size-2 rounded-full bg-background" />}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="truncate text-sm font-medium">{p.name}</p>
                  {p.isPostamat && (
                    <span className="shrink-0 rounded-full bg-secondary px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                      Постамат
                    </span>
                  )}
                </div>
                <p className="mt-0.5 flex items-start gap-1 text-xs text-muted-foreground">
                  <MapPin className="mt-0.5 size-3 shrink-0" />
                  <span className="break-words">{p.address}</span>
                </p>
                {p.schedule && (
                  <p className="mt-0.5 flex items-start gap-1 text-xs text-muted-foreground">
                    <Clock className="mt-0.5 size-3 shrink-0" />
                    <span>{p.schedule}</span>
                  </p>
                )}
                {p.phone && (
                  <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                    <Phone className="size-3 shrink-0" />
                    <span>{p.phone}</span>
                  </p>
                )}
                <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                  {p.hasCardPayment && (
                    <span className="flex items-center gap-1">
                      <CreditCard className="size-3" /> Картой
                    </span>
                  )}
                  {p.hasCashOnly && (
                    <span className="flex items-center gap-1">
                      <Wallet className="size-3" /> Только наличные
                    </span>
                  )}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
