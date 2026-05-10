import type { NextConfig } from "next";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = dirname(fileURLToPath(import.meta.url));

const nextConfig: NextConfig = {
  // `standalone` produces a self-contained server bundle in `.next/standalone`
  // — Docker image size drops from ~1.5GB to ~250MB because we ship only the
  // files Node actually loads, not the whole `node_modules` tree.
  output: "standalone",
  turbopack: {
    root: projectRoot,
  },
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "placehold.co" },
      { protocol: "https", hostname: "images.unsplash.com" },
      { protocol: "https", hostname: "cdn.vorontsova-agro.ru" },
      // Yandex Object Storage (review photos + product images uploaded via admin).
      { protocol: "https", hostname: "storage.yandexcloud.net" },
    ],
  },
  experimental: {
    // Tree-shake heavy icon and animation packages. Without this, importing
    // a single `motion` or icon pulls the full barrel file into client bundles.
    optimizePackageImports: [
      "lucide-react",
      "framer-motion",
      "@radix-ui/react-slot",
      "date-fns",
      "sonner",
    ],
    // Stable encryption key so Server Action IDs survive a rebuild —
    // otherwise a user with an open tab during deploy gets
    // "Failed to find Server Action" on next form submit.
    serverActions: {
      allowedOrigins: ["vorontsova.renvix.net", "localhost:3000"],
    },
  },
};

export default nextConfig;
