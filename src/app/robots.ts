import type { MetadataRoute } from "next";
import { SITE } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/admin",
          "/account",
          "/checkout",
          "/api",
          "/cart",
          "/sign-in",
          "/sign-up",
        ],
      },
    ],
    sitemap: `${SITE.url}/sitemap.xml`,
  };
}
