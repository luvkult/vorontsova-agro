import { ImageResponse } from "next/og";

export const runtime = "nodejs";
export const alt = "Воронцова Агро — садовый и сельхозинструмент с доставкой по Дальнему Востоку";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: "80px",
          background:
            "linear-gradient(135deg, #1F3D2B 0%, #2C5239 55%, #C8902C 160%)",
          color: "#FAF8F4",
          fontFamily: "system-ui, sans-serif",
        }}
      >
        <div style={{ fontSize: 34, opacity: 0.85, letterSpacing: 2 }}>
          ИП Воронцова М. С. · Дальний Восток
        </div>
        <div
          style={{
            fontSize: 80,
            fontWeight: 800,
            lineHeight: 1.05,
            marginTop: 24,
            maxWidth: 960,
          }}
        >
          Воронцова Агро
        </div>
        <div
          style={{
            fontSize: 38,
            opacity: 0.9,
            marginTop: 28,
            maxWidth: 960,
            lineHeight: 1.3,
          }}
        >
          Садовый и сельхозинструмент, мотоблоки, теплицы. Доставка от
          Владивостока до Хабаровска.
        </div>
        <div
          style={{
            fontSize: 30,
            opacity: 0.7,
            marginTop: 40,
          }}
        >
          vorontsova.renvix.net
        </div>
      </div>
    ),
    { ...size }
  );
}
