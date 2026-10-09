import type { Metadata, Viewport } from "next";
import { Toaster } from "sonner";
import { DialogHost } from "@/components/dialogs";
import "./globals.css";

export const metadata: Metadata = {
  title: "AADANT28 Hotel — Hotel Management",
  description: "Rooms, bookings, check-in/out, GST bills and housekeeping",
  icons: { icon: "/hotel/logo-icon.png", apple: "/hotel/apple-touch-icon.png" },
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