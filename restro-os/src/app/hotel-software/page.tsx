import type { Metadata } from "next";
import Link from "next/link";
import { LandingHeader } from "@/components/landing/LandingHeader";
import { HotelSection } from "@/components/landing/HotelSection";
import { SiteFooter } from "@/components/landing/SiteFooter";
import { publicFontVars } from "@/lib/fonts";
import { getPublicPlans, getWebsiteOffer } from "@/lib/plans";
import { getTutorials } from "@/lib/tutorials";
import { OfferBanner } from "@/components/landing/OfferBanner";
import { softwareJsonLd } from "@/lib/site";

// 5 min cache — admin plan / coupon badle toh revalidatePublicPages() turant naya banata hai
export const revalidate = 300;

// Hotel ka alag public page — search mein "hotel software" ke liye (home page pe hotel tab sirf click pe khulta hai)
export const metadata: Metadata = {
  title: { absolute: "AADANT28 Hotel (Aadant 28) — Hotel Management Software for India" },
  description:
    "AADANT28 hotel software: room booking calendar, check-in with ID, room QR service, housekeeping, smart pricing and GST bills for Indian hotels.",
  alternates: { canonical: "/hotel-software" },
  openGraph: {
    title: "AADANT28 Hotel (Aadant 28) — Hotel Management Software for India",
    description: "Room booking, check-in/out, room QR service, housekeeping and GST bills — for hotels and guest houses.",
    url: "/hotel-software",
  },
};

export default async function HotelSoftwarePage() {
  const [plans, offer, videos] = await Promise.all([getPublicPlans("HOTEL"), getWebsiteOffer("HOTEL"), getTutorials()]);
  return (
    <div className={`${publicFontVars} font-[family-name:var(--font-body)] bg-white text-[#0B2545] min-h-screen`}>
      {/* Google — software + plans ke daam */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(softwareJsonLd({ name: "AADANT28 Hotel Software", description: metadata.description as string, path: "/hotel-software", prices: plans.map((p) => p.price) })) }} />
      <LandingHeader initialBusiness="hotel" />
      {offer && <OfferBanner offer={offer} />}
      <div className="bg-[#E8F3FE] border-b border-[#D5E7FB] text-center text-sm py-2.5 px-4">
        Running a restaurant or café? <Link href="/" className="font-semibold text-[#1558B0] underline">See restaurant software</Link>
      </div>
      <main>
        <HotelSection plans={plans} videos={videos.hotel} />
      </main>
      <SiteFooter />
    </div>
  );
}
