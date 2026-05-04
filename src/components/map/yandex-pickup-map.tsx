"use client";

import { YMaps, Map, Placemark } from "@pbe/react-yandex-maps";

export type MapPoint = {
  id: string;
  cityName: string;
  region: string | null;
  address: string;
  schedule: string | null;
  phone: string | null;
  latitude: number;
  longitude: number;
};

// Without NEXT_PUBLIC_YANDEX_MAPS_KEY the JS API logs "Invalid API key" in dev
// but still renders the map (with a Yandex watermark).
export function YandexPickupMap({ points }: { points: MapPoint[] }) {
  if (points.length === 0) return null;

  const avgLat = points.reduce((s, p) => s + p.latitude, 0) / points.length;
  const avgLng = points.reduce((s, p) => s + p.longitude, 0) / points.length;

  const apikey = process.env.NEXT_PUBLIC_YANDEX_MAPS_KEY;

  return (
    <div className="overflow-hidden rounded-3xl border border-border">
      <YMaps
        query={{
          lang: "ru_RU",
          ...(apikey ? { apikey } : {}),
        }}
      >
        <Map
          defaultState={{
            center: [avgLat, avgLng],
            zoom: 5,
            controls: ["zoomControl", "fullscreenControl"],
          }}
          width="100%"
          height="480px"
          modules={["control.ZoomControl", "control.FullscreenControl"]}
        >
          {points.map((p) => {
            const header = p.region
              ? `${escapeHtml(p.cityName)}<span style="color:#777;font-weight:400;font-size:12px;"> · ${escapeHtml(p.region)}</span>`
              : escapeHtml(p.cityName);

            const body = `
              <div style="font-family: system-ui, sans-serif; min-width: 220px;">
                <div style="font-size: 13px; line-height: 1.4; margin-bottom: 6px;">${escapeHtml(p.address)}</div>
                ${p.schedule ? `<div style="font-size:12px;color:#555;margin-bottom:4px;">🕒 ${escapeHtml(p.schedule)}</div>` : ""}
                ${p.phone ? `<a href="tel:${p.phone.replace(/\D/g, "")}" style="font-size:13px;color:#1F3D2B;text-decoration:none;font-weight:500;">📞 ${escapeHtml(p.phone)}</a>` : ""}
              </div>
            `;
            const hint = `${p.cityName} — ${p.address}`;

            return (
              <Placemark
                key={p.id}
                geometry={[p.latitude, p.longitude]}
                properties={{
                  balloonContentHeader: header,
                  balloonContentBody: body,
                  hintContent: hint,
                  iconCaption: p.cityName,
                }}
                options={{
                  preset: "islands#greenDotIconWithCaption",
                  openEmptyBalloon: true,
                  hideIconOnBalloonOpen: false,
                  balloonOffset: [3, -25],
                }}
                modules={[
                  "geoObject.addon.balloon",
                  "geoObject.addon.hint",
                ]}
              />
            );
          })}
        </Map>
      </YMaps>
    </div>
  );
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
