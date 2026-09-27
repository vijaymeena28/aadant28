import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "cafora28 — Restaurant Management Platform",
  description: "Complete restaurant management SaaS platform",
  manifest: "/manifest.json",
  appleWebApp: { capable: true, title: "cafora28", statusBarStyle: "black" },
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
      <body>{children}</body>
    </html>
  );
}