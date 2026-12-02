import type { Metadata } from "next";

// Google ke liye is page ka apna title + ek hi pakka pata (canonical) — ?b=... wale link alag page na gine jaayein
export const metadata: Metadata = {
  title: { absolute: "Register your hotel — Free Trial | AADANT28 Hotel" },
  description: "Create your AADANT28 Hotel account and start a free trial: room booking calendar, check-in with ID, room QR service, housekeeping and GST bills.",
  alternates: { canonical: "https://www.aadant28.in/hotel/register" },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
