import type { Metadata, Viewport } from "next";
import { Toaster } from "sonner";
import { DialogHost } from "@/components/dialogs";
import { MetaPixel } from "@/components/meta-pixel";
import "./globals.css";

export const metadata: Metadata = {
  title: "AADANT28 Billiard (Aadant) — Billiard & Snooker Club Software",
  description: "AADANT28 (Aadant) billiard / snooker club software — table timers per player, QR start, food orders, KOT and GST bills",
  icons: { icon: "/billiard/logo-icon.png", apple: "/billiard/apple-touch-icon.png" },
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
        <MetaPixel />
      </body>
    </html>
  );
}