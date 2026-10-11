import type { Metadata, Viewport } from "next";
import { Toaster } from "sonner";
import { DialogHost } from "@/components/dialogs";
import { SITE_DESCRIPTION, SITE_URL } from "@/lib/site";
import "./globals.css";

// Search (Google/Bing) aur WhatsApp preview — restaurant + hotel dono; "Aadant" naam se bhi dhoondha jaaye
export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "AADANT28 (Aadant) — Restaurant & Hotel Management Software",
  description: SITE_DESCRIPTION,
  applicationName: "AADANT28",
  keywords: ["Aadant", "AADANT28", "Aadant28", "restaurant management software", "hotel management software", "QR menu ordering", "restaurant billing", "KOT", "hotel booking software", "GST billing", "Jaipur"],
  openGraph: {
    type: "website",
    siteName: "AADANT28",
    title: "AADANT28 (Aadant) — Restaurant & Hotel Management Software",
    description: SITE_DESCRIPTION,
    url: SITE_URL,
    locale: "en_IN",
    images: [{ url: "/logo-full.png", alt: "AADANT28" }],
  },
  twitter: { card: "summary", title: "AADANT28 (Aadant) — Restaurant & Hotel Management Software", description: SITE_DESCRIPTION, images: ["/logo-full.png"] },
  // App install (manifest) sirf dashboard/login/admin pe — customer ke QR page pe "Install app" na aaye
  icons: { icon: "/logo-icon.png", apple: "/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  themeColor: "#0F2E57",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        {children}
        <Toaster position="top-center" richColors closeButton />
        <DialogHost />
      </body>
    </html>
  );
}