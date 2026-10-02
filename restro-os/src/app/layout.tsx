import type { Metadata, Viewport } from "next";
import { Toaster } from "sonner";
import { DialogHost } from "@/components/dialogs";
import "./globals.css";

export const metadata: Metadata = {
  title: "AADANT28 — Restaurant Management Platform",
  description: "Complete restaurant management SaaS platform",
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