import { Bricolage_Grotesque, DM_Sans, JetBrains_Mono } from "next/font/google";

// Public pages (landing, about, policies) ke fonts
export const displayFont = Bricolage_Grotesque({ subsets: ["latin"], weight: ["600", "700", "800"], variable: "--font-display" });
export const bodyFont = DM_Sans({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-body" });
export const monoFont = JetBrains_Mono({ subsets: ["latin"], weight: ["400", "600"], variable: "--font-mono", preload: false }); // mono sirf chhoti jagah — preload nahi, pehle zaroori fonts aayein

export const publicFontVars = `${displayFont.variable} ${bodyFont.variable} ${monoFont.variable}`;
