import type { Metadata } from "next";

// Google ke liye is page ka apna title + ek hi pakka pata (canonical) — ?b=... wale link alag page na gine jaayein
export const metadata: Metadata = {
  title: { absolute: "Gym Software Login | AADANT28 Gym" },
  description: "Log in to AADANT28 Gym: members, plans, dues, renewals, WhatsApp reminders and QR attendance.",
  alternates: { canonical: "https://www.aadant28.in/gym/login" },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
