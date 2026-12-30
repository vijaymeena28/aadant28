import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

// Search engines — public pages haan; dashboard, bill, QR menu, API nahi (restaurant + /hotel + /billiard)
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/api/", "/dashboard", "/admin", "/sales", "/team", "/print/", "/bill/", "/r/", "/change-password",
        "/hotel/api/", "/hotel/dashboard", "/hotel/print/", "/hotel/bill/", "/hotel/b/", "/hotel/s/",
        "/billiard/api/", "/billiard/dashboard", "/billiard/print/", "/billiard/bill/", "/billiard/r/",
        "/gym/api/", "/gym/dashboard", "/gym/print/", "/gym/g/", "/gym/m/",
      ],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
