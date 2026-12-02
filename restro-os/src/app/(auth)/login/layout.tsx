import type { Metadata } from "next";

// Google ke liye is page ka apna title + ek hi pakka pata (canonical) — ?b=... wale link alag page na gine jaayein
export const metadata: Metadata = {
  title: { absolute: "Log in — Restaurant, Hotel, Billiard & Gym Software | AADANT28" },
  description: "Log in to your AADANT28 account: restaurant, hotel, billiard club or gym software. Choose your business and continue to your dashboard.",
  alternates: { canonical: "https://www.aadant28.in/login" },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
