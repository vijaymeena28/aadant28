import type { Metadata } from "next";

// AADANT28 sales team ka hissa — search engine mein nahi
export const metadata: Metadata = {
  title: "AADANT28 Sales",
  robots: { index: false, follow: false },
};

export default function SalesRootLayout({ children }: { children: React.ReactNode }) {
  return children;
}
