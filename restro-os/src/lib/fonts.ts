import { Bricolage_Grotesque, DM_Sans } from "next/font/google";

// Public pages (landing, about, policies) ke fonts
export const displayFont = Bricolage_Grotesque({ subsets: ["latin"], weight: ["600", "700", "800"], variable: "--font-display" });
export const bodyFont = DM_Sans({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-body" });
// Mono (KOT ticket, bills ke preview) = device ka apna mono font, --font-mono globals.css mein — koi font file download nahi

export const publicFontVars = `${displayFont.variable} ${bodyFont.variable}`;
