import type { Metadata } from "next";

// Google ke liye is page ka apna title + ek hi pakka pata (canonical) — ?b=... wale link alag page na gine jaayein
export const metadata: Metadata = {
  title: { absolute: "Register your restaurant — Free Trial | AADANT28" },
  description: "Create your AADANT28 account and start a free trial: QR menu ordering, KOT, GST billing and daily reports for your restaurant. No card needed.",
  alternates: { canonical: "https://www.aadant28.in/register" },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
