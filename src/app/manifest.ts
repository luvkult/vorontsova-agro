import type { MetadataRoute } from "next";

// Web App Manifest — enables "Add to Home Screen" on mobile (Wildberries / Ozon
// pattern). Standalone display + brand colours for splash / address bar.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Воронцова Агро — садовый и сельхозинструмент",
    short_name: "Воронцова Агро",
    description:
      "Интернет-магазин садового и сельхозинструмента ИП Воронцова М.С. Доставка по Дальнему Востоку.",
    start_url: "/",
    display: "standalone",
    background_color: "#faf8f4",
    theme_color: "#1f3d2b",
    lang: "ru",
    orientation: "portrait",
    icons: [
      {
        src: "/brand/logo.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/brand/logo.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    categories: ["shopping", "lifestyle"],
  };
}
