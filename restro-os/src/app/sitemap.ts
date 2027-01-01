import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

// Google/Bing ko public pages ki list — Search Console / Bing Webmaster mein yahi submit karo
export default function sitemap(): MetadataRoute.Sitemap {
  // Aakhri column = page ka text aakhri baar kab badla. Page badlo toh tareekh bhi badlo (jhoothi tareekh pe Google bharosa nahi karta)
  const pages: [string, number, MetadataRoute.Sitemap[number]["changeFrequency"], string][] = [
    ["/", 1, "weekly", "2026-12-24"],
    ["/hotel-software", 0.9, "weekly", "2027-01-02"],
    ["/billiard-software", 0.9, "weekly", "2027-01-02"],
    ["/gym-software", 0.9, "weekly", "2027-01-02"],
    ["/restaurant-billing-software", 0.9, "monthly", "2027-01-02"],
    ["/qr-menu-ordering", 0.9, "monthly", "2027-01-02"],
    ["/restaurant-pos-software", 0.9, "monthly", "2027-01-02"],
    ["/restaurant-billing-app", 0.9, "monthly", "2027-01-02"],
    ["/cafe-billing-software", 0.8, "monthly", "2027-01-02"],
    ["/kot-software", 0.8, "monthly", "2027-01-02"],
    ["/snooker-table-timer-software", 0.8, "monthly", "2027-01-02"],
    ["/snooker-club-billing-software", 0.8, "monthly", "2027-01-02"],
    ["/hotel-software-for-small-hotels", 0.8, "monthly", "2027-01-02"],
    ["/hotel-gst-billing-software", 0.8, "monthly", "2027-01-02"],
    ["/guest-house-software", 0.8, "monthly", "2027-01-02"],
    ["/gym-membership-software", 0.8, "monthly", "2027-01-02"],
    ["/features", 0.8, "monthly", "2027-01-02"],
    ["/pricing", 0.8, "monthly", "2027-01-02"],
    ["/about", 0.5, "yearly", "2027-01-02"],
    ["/contact", 0.5, "yearly", "2027-01-02"],
    ["/careers", 0.5, "weekly", "2026-12-31"],
    ["/register", 0.6, "yearly", "2026-12-11"],
    ["/login", 0.4, "yearly", "2027-01-02"],
    ["/hotel/register", 0.5, "yearly", "2026-12-11"],
    ["/hotel/login", 0.4, "yearly", "2026-12-03"],
    ["/billiard/register", 0.5, "yearly", "2026-12-11"],
    ["/billiard/login", 0.4, "yearly", "2026-12-03"],
    ["/gym/register", 0.5, "yearly", "2026-12-11"],
    ["/gym/login", 0.4, "yearly", "2026-12-03"],
    ["/terms", 0.2, "yearly", "2026-12-21"],
    ["/privacy", 0.2, "yearly", "2026-12-11"],
    ["/refund-policy", 0.2, "yearly", "2026-12-21"],
  ];
  return pages.map(([path, priority, changeFrequency, changed]) => ({ url: `${SITE_URL}${path === "/" ? "" : path}`, lastModified: changed, changeFrequency, priority }));
}
