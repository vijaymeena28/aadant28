import type { Metadata } from "next";

// Google ke liye is page ka apna title + ek hi pakka pata (canonical) — ?b=... wale link alag page na gine jaayein
export const metadata: Metadata = {
  title: { absolute: "Register your gym — Free Trial | AADANT28 Gym" },
  description: "Create your AADANT28 Gym account and start a free trial: members, plans, dues, renewals, WhatsApp reminders and QR attendance.",
  alternates: { canonical: "https://www.aadant28.in/gym/register" },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
