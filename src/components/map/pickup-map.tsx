"use client";

import { MapContainer, TileLayer, Marker, Popup } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

const brandIcon = L.divIcon({
  className: "",
  html: `
    <div style="
      width: 36px;
      height: 36px;
      border-radius: 50% 50% 50% 0;
      background: #1F3D2B;
      transform: rotate(-45deg);
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 4px 10px rgba(0,0,0,0.25);
      border: 2px solid #FAF8F4;
    ">
      <div style="
        width: 12px;
        height: 12px;
        border-radius: 50%;
        background: #C8902C;
        transform: rotate(45deg);
      "></div>
    </div>
  `,
  iconSize: [36, 36],
  iconAnchor: [18, 32],
  popupAnchor: [0, -32],
});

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

export function PickupMap({ points }: { points: MapPoint[] }) {
  if (points.length === 0) return null;

  const avgLat =
    points.reduce((s, p) => s + p.latitude, 0) / points.length;
  const avgLng =
    points.reduce((s, p) => s + p.longitude, 0) / points.length;

  return (
    <div className="overflow-hidden rounded-3xl border border-border">
      <MapContainer
        center={[avgLat, avgLng]}
        zoom={5}
        scrollWheelZoom={false}
        style={{ height: "480px", width: "100%" }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {points.map((p) => (
          <Marker
            key={p.id}
            position={[p.latitude, p.longitude]}
            icon={brandIcon}
          >
            <Popup>
              <div className="space-y-1 text-sm">
                <div className="font-semibold">
                  {p.cityName}
                  {p.region && (
                    <span className="ml-1 text-xs text-muted-foreground">
                      · {p.region}
                    </span>
                  )}
                </div>
                <p className="text-xs">{p.address}</p>
                {p.schedule && (
                  <p className="text-xs text-muted-foreground">{p.schedule}</p>
                )}
                {p.phone && (
                  <a
                    href={`tel:${p.phone.replace(/\D/g, "")}`}
                    className="text-xs underline"
                  >
                    {p.phone}
                  </a>
                )}
              </div>
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  );
}
