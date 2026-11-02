"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { loadMetaPixel, rememberAdSource, trackPixel } from "@/lib/meta-pixel";

// Kin pages pe pixel chale — public website + register + plan kharidna. Dashboard / customer QR menu (/r) pe kabhi nahi
const PAGES = [
  "/",
  "/about",
  "/contact",
  "/features",
  "/pricing",
  "/restaurant-billing-software",
  "/qr-menu-ordering",
  "/hotel-software",
  "/billiard-software",
  "/gym-software",
  "/register",
  "/dashboard/subscribe",
];

// Software / pricing page dekha — Meta ko pata chale kis product mein interest hai (ads isi pe optimize)
const CONTENT: Record<string, string> = {
  "/restaurant-billing-software": "Restaurant",
  "/qr-menu-ordering": "Restaurant",
  "/hotel-software": "Hotel",
  "/billiard-software": "Billiard",
  "/gym-software": "Gym",
  "/pricing": "Pricing",
};

// WhatsApp / Call / Email link pe click = "Contact"
const CONTACT_LINK = 'a[href*="wa.me"], a[href*="api.whatsapp.com"], a[href^="tel:"], a[href^="mailto:"]';

export function MetaPixel() {
  const pathname = usePathname();
  const on = PAGES.includes(pathname);

  useEffect(() => {
    if (!on) return;
    rememberAdSource();
    loadMetaPixel();
    trackPixel("PageView");
    if (CONTENT[pathname]) trackPixel("ViewContent", { content_name: CONTENT[pathname] });
  }, [on, pathname]);

  useEffect(() => {
    if (!on) return;
    const onClick = (e: MouseEvent) => {
      if ((e.target as Element | null)?.closest?.(CONTACT_LINK)) trackPixel("Contact");
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, [on]);

  return null;
}
