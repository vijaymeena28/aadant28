import { DM_Sans, Fraunces } from "next/font/google";

// Business ki apni website ke fonts — sirf /site/<name> pe load hote hain (dashboard pe nahi). Class globals.css mein.
const display = Fraunces({ subsets: ["latin"], variable: "--font-site-display", display: "swap" });
const body = DM_Sans({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-site-body", display: "swap" });

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return <div className={`${display.variable} ${body.variable} site-root`}>{children}</div>;
}
