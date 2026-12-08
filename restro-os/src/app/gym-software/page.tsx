import type { Metadata } from "next";
import Link from "next/link";
import { LandingHeader } from "@/components/landing/LandingHeader";
import { GymSection } from "@/components/landing/GymSection";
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
  title: { absolute: "AADANT28 Gym (Aadant 28) — Gym Management Software for India" },
  description:
    "AADANT28 gym software: members, plans, dues, renewals, WhatsApp reminders, QR attendance, counter QR with UPI renewal, workout & diet charts and Excel import from your old software.",
  alternates: { canonical: "/gym-software" },
  openGraph: {
    title: "AADANT28 Gym (Aadant 28) — Gym Management Software for India",
    description: "Members, renewals, dues, QR attendance, counter QR with UPI renewal and Excel import — for gyms and fitness centres.",
    url: "/gym-software",
  },
};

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
      </main>
      <SiteFooter />
    </div>
  );
}
