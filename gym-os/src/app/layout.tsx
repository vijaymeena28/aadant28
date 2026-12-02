import type { Metadata, Viewport } from "next";
import { Toaster } from "sonner";
import { DialogHost } from "@/components/dialogs";
import { MetaPixel } from "@/components/meta-pixel";
import "./globals.css";

export const metadata: Metadata = {
  title: "AADANT28 Gym (Aadant) — Gym Management Software",
  description: "AADANT28 (Aadant) gym software — members, plans, dues, renewals, WhatsApp reminders, QR attendance and UPI renewal",
  icons: { icon: "/gym/logo-icon.png", apple: "/gym/apple-touch-icon.png" },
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