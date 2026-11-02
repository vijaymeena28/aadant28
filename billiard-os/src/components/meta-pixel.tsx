"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { loadMetaPixel, rememberAdSource, trackPixel } from "@/lib/meta-pixel";

// Kin pages pe pixel chale — register + plan kharidna (website restro-os pe hai). Dashboard / customer QR pages pe kabhi nahi
const PAGES = ["/register", "/dashboard/subscribe"];

export function MetaPixel() {
  const pathname = usePathname();
  const on = PAGES.includes(pathname);

  useEffect(() => {
    if (!on) return;
    rememberAdSource();
    loadMetaPixel();
    trackPixel("PageView");
  }, [on, pathname]);

  return null;
}
