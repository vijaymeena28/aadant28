import type { Metadata } from "next";
import Link from "next/link";
import { LandingHeader } from "@/components/landing/LandingHeader";
import { GymSection } from "@/components/landing/GymSection";
import { FaqSection } from "@/components/landing/FaqSection";
import { RelatedPages } from "@/components/landing/RelatedPages";
import { SiteFooter } from "@/components/landing/SiteFooter";
import { publicFontVars } from "@/lib/fonts";
import { getPublicPlans, getWebsiteOffer } from "@/lib/plans";
import { getTutorials } from "@/lib/tutorials";
import { OfferBanner } from "@/components/landing/OfferBanner";
import { softwareJsonLd } from "@/lib/site";

// 5 min cache — admin plan / coupon badle toh revalidatePublicPages() turant naya banata hai
export const revalidate = 300;

// Gym ka alag public page — search mein "gym management software" ke liye (home page pe Gym tab sirf click pe khulta hai).
// /gym nahi — woh path gym-os app ka hai (restro-os rewrite).
export const metadata: Metadata = {
  title: { absolute: "AADANT28 Gym — Gym Management Software India" },
  description:
    "AADANT28 gym software: members, plans, dues, renewals, WhatsApp reminders, QR attendance, UPI renewal, workout and diet charts, and Excel import.",
  alternates: { canonical: "/gym-software" },
  openGraph: {
    title: "AADANT28 Gym (Aadant 28) — Gym Management Software for India",
    description: "Members, renewals, dues, QR attendance, counter QR with UPI renewal and Excel import — for gyms and fitness centres.",
    url: "/gym-software",
  },
};

// Sawaal-jawab — sirf wahi jo app mein abhi chal raha hai
const FAQS = [
  {
    q: "Can I bring my members from my old software?",
    a: "Yes. Export them to Excel or CSV and upload the file. The columns are matched and every row is checked before it is added.",
  },
  {
    q: "How are renewal reminders sent?",
    a: "The software shows whose plan is ending. Each name has a WhatsApp button with the message ready, and you send it from your own WhatsApp.",
  },
  {
    q: "Do I need a machine for attendance?",
    a: "No. Members scan the gate QR to check in, or staff enter the member number at the desk.",
  },
  {
    q: "Can trainers give diet and workout charts?",
    a: "Yes. Trainers can use ready templates, give them to many members and track weight and measurements.",
  },
  {
    q: "Can I try it before I pay?",
    a: "Yes. New accounts get a 7-day free trial, and there is no setup fee.",
  },
];

const RELATED = [
  { label: "Gym membership and billing", href: "/gym-membership-software" },
];

export default async function GymSoftwarePage() {
  const [plans, offer, videos] = await Promise.all([getPublicPlans("GYM"), getWebsiteOffer("GYM"), getTutorials()]);
  return (
    <div className={`${publicFontVars} font-[family-name:var(--font-body)] bg-white text-[#0B2545] min-h-screen`}>
      {/* Google — software + plans ke daam */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(softwareJsonLd({ name: "AADANT28 Gym Management Software", description: metadata.description as string, path: "/gym-software", prices: plans.map((p) => p.price) })) }} />
      <LandingHeader initialBusiness="gym" />
      {offer && <OfferBanner offer={offer} />}
      <div className="bg-[#E8F3FE] border-b border-[#D5E7FB] text-center text-sm py-2.5 px-4">
        Running a restaurant or café? <Link href="/" className="font-semibold text-[#1558B0] underline">See restaurant software</Link>
      </div>
      <main>
        <GymSection plans={plans} videos={videos.gym} />
        <FaqSection faqs={FAQS} />
        <RelatedPages links={RELATED} />
      </main>
      <SiteFooter />
    </div>
  );
}
