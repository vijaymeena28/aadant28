import type { Metadata } from "next";

// Google ke liye is page ka apna title + ek hi pakka pata (canonical) — ?b=... wale link alag page na gine jaayein
export const metadata: Metadata = {
  title: { absolute: "Register your billiard club — Free Trial | AADANT28 Billiard" },
  description: "Create your AADANT28 Billiard account and start a free trial: table timers, per-player bills, QR start and pay, food orders and GST bills.",
  alternates: { canonical: "https://www.aadant28.in/billiard/register" },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
