import type { Metadata } from "next";
import Link from "next/link";
import { LandingHeader } from "@/components/landing/LandingHeader";
import { HotelSection } from "@/components/landing/HotelSection";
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

// Hotel ka alag public page — search mein "hotel software" ke liye (home page pe hotel tab sirf click pe khulta hai)
export const metadata: Metadata = {
  title: { absolute: "AADANT28 Hotel — Hotel Management Software India" },
  description:
    "AADANT28 hotel software: room booking calendar, check-in with ID, room QR service, housekeeping, smart pricing and GST bills for Indian hotels.",
  alternates: { canonical: "/hotel-software" },
  openGraph: {
    title: "AADANT28 Hotel (Aadant 28) — Hotel Management Software for India",
    description: "Room booking, check-in/out, room QR service, housekeeping and GST bills — for hotels and guest houses.",
    url: "/hotel-software",
  },
};

// Sawaal-jawab — sirf wahi jo app mein abhi chal raha hai
const FAQS = [
  {
    q: "Is this hotel software good for a small hotel or guest house?",
    a: "Yes. There is no minimum number of rooms. Small hotels, lodges and guest houses can start with rooms, bookings and bills, and use the other parts when they need them.",
  },
  {
    q: "Does it stop double bookings?",
    a: "Yes. Only rooms that are free for the chosen dates can be booked. Calendar links with Airbnb, Booking.com and Agoda block the room on both sides.",
  },
  {
    q: "Does it make GST bills?",
    a: "Yes. Room rent, food and extras come on one bill with CGST and SGST. The 5% or 18% rate for the room can be picked by the room rate.",
  },
  {
    q: "Can guests order food from the room?",
    a: "Yes. Each room has a QR. Guests scan it to order food, ask for towels or water, call staff or see their bill. Food orders go on the room bill.",
  },
  {
    q: "Can I try it before I pay?",
    a: "Yes. New accounts get a 7-day free trial, and there is no setup fee.",
  },
];

const RELATED = [
  { label: "Software for small hotels", href: "/hotel-software-for-small-hotels" },
  { label: "Hotel GST billing", href: "/hotel-gst-billing-software" },
  { label: "Guest house software", href: "/guest-house-software" },
];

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
        <FaqSection faqs={FAQS} />
        <RelatedPages links={RELATED} />
      </main>
      <SiteFooter />
    </div>
  );
}
