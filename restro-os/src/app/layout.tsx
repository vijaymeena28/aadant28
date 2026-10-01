import type { Metadata, Viewport } from "next";
import { Toaster } from "sonner";
import { DialogHost } from "@/components/dialogs";
import "./globals.css";

export const metadata: Metadata = {
  title: "AADANT28 — Restaurant Management Platform",
  description: "Complete restaurant management SaaS platform",
  manifest: "/manifest.json",
  icons: { icon: "/logo-icon.png", apple: "/logo-icon.png" },
  appleWebApp: { capable: true, title: "AADANT28", statusBarStyle: "black" },
};

export const viewport: Viewport = {
  themeColor: "#111827",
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