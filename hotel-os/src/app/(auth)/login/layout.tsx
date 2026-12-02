import type { Metadata } from "next";

// Google ke liye is page ka apna title + ek hi pakka pata (canonical) — ?b=... wale link alag page na gine jaayein
export const metadata: Metadata = {
  title: { absolute: "Hotel Software Login | AADANT28 Hotel" },
  description: "Log in to AADANT28 Hotel: room bookings, check-in and check-out, room QR service, housekeeping and GST bills.",
  alternates: { canonical: "https://www.aadant28.in/hotel/login" },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
