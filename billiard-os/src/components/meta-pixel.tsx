"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { META_PIXEL_ID, loadMetaPixel, pixelConsent, rememberAdSource, setPixelConsent, trackPixel, type PixelConsent } from "@/lib/meta-pixel";
import { CookieBanner } from "@/components/cookie-banner";

// Kin pages pe pixel chale — register + plan kharidna (website restro-os pe hai). Dashboard / customer QR pages pe kabhi nahi
const PAGES = ["/register", "/dashboard/subscribe"];

export function MetaPixel() {
  const pathname = usePathname();
  const on = PAGES.includes(pathname);
  // DPDP — visitor ki pasand (pehle render pe "?" — localStorage sirf browser mein padhte hain)
  const [consent, setConsent] = useState<PixelConsent | null | "?">("?");
  useEffect(() => setConsent(pixelConsent()), []);

  useEffect(() => {
    if (!on) return;
    rememberAdSource();
    if (consent !== "yes") return;
    loadMetaPixel();
    trackPixel("PageView");
  }, [on, pathname, consent]);

  if (!on || consent !== null || !META_PIXEL_ID) return null;
  return (
    <CookieBanner
      onChoose={(v) => {
        setPixelConsent(v);
        setConsent(v);
      }}
    />
  );
}
