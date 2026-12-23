import type { Metadata } from "next";
import { LandingHeader } from "@/components/landing/LandingHeader";
import { HomeLanding } from "@/components/landing/home/HomeLanding";
import { SiteFooter } from "@/components/landing/SiteFooter";
import { FaqSection } from "@/components/landing/FaqSection";
import { OfferBanner } from "@/components/landing/OfferBanner";
import { SeasonOffer } from "@/components/landing/season/SeasonOffer";
import { publicFontVars } from "@/lib/fonts";
import { organizationJsonLd, softwareJsonLd, SITE_DESCRIPTION } from "@/lib/site";
import { getSocialLinks } from "@/lib/site-settings";
import { getTutorials } from "@/lib/tutorials";
import { getPublicPlans, getWebsiteOffer } from "@/lib/plans";
import { getSeasonOffer } from "@/lib/plan-pricing";

// 5 min cache — admin plan / coupon badle toh revalidatePublicPages() turant naya banata hai
export const revalidate = 300;

export const metadata: Metadata = { alternates: { canonical: "/" } };

// Home ke sawaal — brand naam ("Aadant 28") aur search wale shabd yahin visible text mein
const HOME_FAQS = [
  {
    q: "What is AADANT28 (Aadant 28)?",
    a: "AADANT28, also written Aadant 28 or Aadant, is restaurant, hotel and billiard club management software made in Jaipur for Indian businesses. Restaurants get QR menu ordering, kitchen KOT, GST billing, offers, loyalty and reports. Hotels get room booking, check-in/out, room QR service, housekeeping and GST bills. Billiard clubs get a timer for every table and player, QR start and pay, and fair bills when players join or leave.",
  },
  {
    q: "Is AADANT28 a restaurant POS and billing software?",
    a: "Yes. You can take orders at the counter or let guests order from the table QR, send KOT to the kitchen screen or printer, and print or WhatsApp a GST bill with CGST and SGST shown separately. Split payment, parcel and delivery orders are supported too.",
  },
  {
    q: "Do my guests need to download an app?",
    a: "No. Guests scan the QR code on the table and the menu opens in their phone browser. They can order, call a waiter and pay by UPI or card without installing anything.",
  },
  {
    q: "Does it work for hotels and guest houses?",
    a: "Yes. AADANT28 Hotel is a separate plan for hotels and guest houses, with a room booking calendar, check-in/out with guest ID, room QR service, housekeeping, stock and GST bills. You use the same login for both.",
  },
  {
    q: "Does it work for snooker and pool clubs?",
    a: "Yes. AADANT28 Billiard is a separate plan for snooker, pool and carom clubs. Every table has a live timer, each player pays only for the time they played, players can start and pay from the table QR, and the same QR takes food orders. You use the same login as restaurant and hotel.",
  },
  {
    q: "Which devices does it run on?",
    a: "Any phone, tablet or computer with a browser — Android, iPhone, Windows or Mac. You can also install it like an app and connect a Bluetooth thermal printer for KOT and bills.",
  },
  {
    q: "How much does AADANT28 cost?",
    a: "Every feature is included in every plan. You can pay monthly or save with a yearly plan, and there is no setup fee. See the pricing page for the current plans.",
  },
];

// Home — header aur "Choose your business" pehle jaise; neeche 3D stage + chune hue business ke saare features (HomeLanding)
export default async function HomePage() {
  const [plans, hotelPlans, billiardPlans, social, offer, videos] = await Promise.all([
    getPublicPlans("RESTAURANT"),
    getPublicPlans("HOTEL"),
    getPublicPlans("BILLIARD"),
    getSocialLinks(),
    getWebsiteOffer(),
    getTutorials(),
  ]);

  // Christmas + New Year offer — sirf offer ke dino mein, aur jab Yearly plan pe sach mein wahi price lag raha ho
  const season = getSeasonOffer();
  const seasonOn = season && plans.some((p) => p.duration >= 360 && p.price === season.price);

  return (
    <div className={`${publicFontVars} font-[family-name:var(--font-body)] bg-white text-[#0B2545] min-h-screen`}>
      {/* Google/Bing — business ki pehchaan ("Aadant" naam bhi) */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationJsonLd([social.instagramHref].filter((x): x is string => !!x))) }} />
      {/* Google — software + plans ke daam */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify([
        softwareJsonLd({ name: "AADANT28 Restaurant Software", description: SITE_DESCRIPTION, path: "/", prices: plans.map((p) => p.price) }),
        softwareJsonLd({ name: "AADANT28 Hotel Software", description: SITE_DESCRIPTION, path: "/hotel-software", prices: hotelPlans.map((p) => p.price) }),
        softwareJsonLd({ name: "AADANT28 Billiard Club Software", description: SITE_DESCRIPTION, path: "/billiard-software", prices: billiardPlans.map((p) => p.price) }),
      ]) }} />
      <LandingHeader />
      {offer && <OfferBanner offer={offer} />}
      {seasonOn && <SeasonOffer offer={season} />}
      <main>
        <HomeLanding videos={videos} />
        <FaqSection faqs={HOME_FAQS} />
      </main>
      <SiteFooter />
    </div>
  );
}
