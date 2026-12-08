import type { Metadata } from "next";
import Link from "next/link";
import { LandingHeader } from "@/components/landing/LandingHeader";
import { BilliardSection } from "@/components/landing/BilliardSection";
import { SiteFooter } from "@/components/landing/SiteFooter";
import { publicFontVars } from "@/lib/fonts";
import { getPublicPlans, getWebsiteOffer } from "@/lib/plans";
import { getTutorials } from "@/lib/tutorials";
import { OfferBanner } from "@/components/landing/OfferBanner";
import { softwareJsonLd } from "@/lib/site";

// 5 min cache — admin plan / coupon badle toh revalidatePublicPages() turant naya banata hai
export const revalidate = 300;

// Billiard ka alag public page — search mein "snooker club software" ke liye (home page pe Billiard tab sirf click pe khulta hai).
// /billiard nahi — woh path billiard-os app ka hai (restro-os rewrite).
export const metadata: Metadata = {
  title: { absolute: "AADANT28 Billiard (Aadant 28) — Snooker & Pool Club Software for India" },
  description:
    "AADANT28 billiard club software: live table timers, per-player bills, QR start and pay, food orders and GST bills for snooker and pool clubs.",
  alternates: { canonical: "/billiard-software" },
  openGraph: {
    title: "AADANT28 Billiard (Aadant 28) — Snooker & Pool Club Software for India",
    description: "Table timers, per-player bills, QR start and pay, food orders and GST bills — for snooker, pool and carom clubs.",
    url: "/billiard-software",
  },
};

export default async function BilliardSoftwarePage() {
  const [plans, offer, videos] = await Promise.all([getPublicPlans("BILLIARD"), getWebsiteOffer("BILLIARD"), getTutorials()]);
  return (
    <div className={`${publicFontVars} font-[family-name:var(--font-body)] bg-white text-[#0B2545] min-h-screen`}>
      {/* Google — software + plans ke daam */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(softwareJsonLd({ name: "AADANT28 Billiard Club Software", description: metadata.description as string, path: "/billiard-software", prices: plans.map((p) => p.price) })) }} />
      <LandingHeader initialBusiness="billiard" />
      {offer && <OfferBanner offer={offer} />}
      <div className="bg-[#E8F3FE] border-b border-[#D5E7FB] text-center text-sm py-2.5 px-4">
        Running a restaurant or café? <Link href="/" className="font-semibold text-[#1558B0] underline">See restaurant software</Link>
      </div>
      <main>
        <BilliardSection plans={plans} videos={videos.billiard} />
      </main>
      <SiteFooter />
    </div>
  );
}
