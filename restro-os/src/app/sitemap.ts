import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

// Google/Bing ko public pages ki list — Search Console / Bing Webmaster mein yahi submit karo
export default function sitemap(): MetadataRoute.Sitemap {
  const pages: [string, number, MetadataRoute.Sitemap[number]["changeFrequency"]][] = [
    ["/", 1, "weekly"],
    ["/hotel-software", 0.9, "weekly"],
    ["/billiard-software", 0.9, "weekly"],
    ["/gym-software", 0.9, "weekly"],
    ["/restaurant-billing-software", 0.9, "monthly"],
    ["/qr-menu-ordering", 0.9, "monthly"],
    ["/restaurant-pos-software", 0.9, "monthly"],
    ["/restaurant-billing-app", 0.9, "monthly"],
    ["/cafe-billing-software", 0.8, "monthly"],
    ["/kot-software", 0.8, "monthly"],
    ["/features", 0.8, "monthly"],
    ["/pricing", 0.8, "monthly"],
    ["/about", 0.5, "yearly"],
    ["/contact", 0.5, "yearly"],
    ["/careers", 0.5, "weekly"],
    ["/register", 0.6, "yearly"],
    ["/login", 0.4, "yearly"],
    ["/hotel/register", 0.5, "yearly"],
    ["/hotel/login", 0.4, "yearly"],
    ["/billiard/register", 0.5, "yearly"],
    ["/billiard/login", 0.4, "yearly"],
    ["/gym/register", 0.5, "yearly"],
    ["/gym/login", 0.4, "yearly"],
    ["/terms", 0.2, "yearly"],
    ["/privacy", 0.2, "yearly"],
    ["/refund-policy", 0.2, "yearly"],
  ];
  return pages.map(([path, priority, changeFrequency]) => ({ url: `${SITE_URL}${path === "/" ? "" : path}`, lastModified: new Date(), changeFrequency, priority }));
}
