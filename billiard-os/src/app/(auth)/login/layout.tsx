import type { Metadata } from "next";

// Google ke liye is page ka apna title + ek hi pakka pata (canonical) — ?b=... wale link alag page na gine jaayein
export const metadata: Metadata = {
  title: { absolute: "Billiard Club Software Login | AADANT28 Billiard" },
  description: "Log in to AADANT28 Billiard: live table timers, per-player bills, QR start and pay, food orders and GST bills.",
  alternates: { canonical: "https://www.aadant28.in/billiard/login" },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
