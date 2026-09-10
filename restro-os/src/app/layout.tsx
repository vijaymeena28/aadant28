import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "RestroOS — Restaurant Management Platform",
  description: "Complete restaurant management SaaS platform",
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