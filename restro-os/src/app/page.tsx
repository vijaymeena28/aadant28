import type { Metadata } from "next";
import Link from "next/link";
import { ChefHat, QrCode, Receipt, Smartphone } from "lucide-react";
import { LandingHeader } from "@/components/landing/LandingHeader";
import { BusinessTabs } from "@/components/landing/BusinessTabs";
import { PlansGrid } from "@/components/landing/PlansGrid";
import { FeatureShowcase } from "@/components/landing/FeatureShowcase";
import { HotelSection } from "@/components/landing/HotelSection";
import { BilliardSection } from "@/components/landing/BilliardSection";
import { GymSection } from "@/components/landing/GymSection";
import { SiteFooter } from "@/components/landing/SiteFooter";
import { FaqSection } from "@/components/landing/FaqSection";
import { publicFontVars } from "@/lib/fonts";
import { organizationJsonLd, softwareJsonLd, SITE_DESCRIPTION } from "@/lib/site";
import { getSocialLinks } from "@/lib/site-settings";
import { getTutorials } from "@/lib/tutorials";
import type { TutorialVideo } from "@/lib/tutorial-videos";
import { TutorialVideos } from "@/components/landing/TutorialVideos";

// Hero ke neeche "What's new" — id = FeatureShowcase card ka id
const WHATS_NEW = [
  { id: "reservations", label: "📅 Table reservations & waitlist" },
  { id: "offline", label: "Works without internet" },
  { id: "menu-sync", label: "One menu for all branches" },
  { id: "export", label: "Download your data" },
  { id: "offers", label: "🔥 Offers & Happy Hours" },
  { id: "combos", label: "Smart combos" },
  { id: "members", label: "Gold & Platinum members" },
  { id: "call-staff", label: "Call waiter from table" },
  { id: "kitchen-timer", label: "Kitchen timer & voice" },
  { id: "hindi", label: "हिंदी menu" },
  { id: "whatsapp-bill", label: "Bill on WhatsApp" },
  { id: "insights", label: "Daily report & insights" },
  { id: "win-back", label: "Win back customers" },
];
import { getPublicPlans, getWebsiteOffer, type PlanCard } from "@/lib/plans";
import { OfferBanner } from "@/components/landing/OfferBanner";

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


// Palette — white + light blue, dark blue sirf header/footer mein
// navy #0F2E57 · ink #0B2545 · slate #5B6B82 · blue #1E6FD9 · blue-dark #1558B0 · sky #E8F3FE · ice #F6FAFF

const steps = [
  { icon: QrCode, title: "Guest scans the table QR", text: "Your menu opens in their phone browser. No app to download." },
  { icon: Smartphone, title: "Orders and pays", text: "By UPI, card or at the counter — whichever options you turn on." },
  { icon: ChefHat, title: "Kitchen gets the ticket", text: "The order rings at the counter and appears on the kitchen screen." },
  { icon: Receipt, title: "Settle the table", text: "One GST bill for the whole table, printed in a tap." },
];

const payments = [
  { name: "UPI to your account", note: "0% fees", text: "GPay, PhonePe, Paytm — you confirm the money arrived." },
  { name: "Your Razorpay account", note: "Auto-verified", text: "UPI, cards and netbanking, confirmed automatically." },
  { name: "AADANT28 Payments", note: "No gateway needed", text: "No Razorpay? Payments settle straight to your bank." },
  { name: "Pay at the counter", note: "Cash or card", text: "Order now, pay when leaving — the classic way." },
];

// Hero ka thermal KOT ticket — restaurant ki pehchaan
function KitchenTicket() {
  return (
    <div className="ticket-print relative w-[270px] sm:w-[300px] bg-white text-[#0B2545] shadow-[0_24px_60px_-20px_rgba(11,37,69,0.35)] rounded-b-md">
      <div className="px-5 pt-5 pb-4 font-[family-name:var(--font-mono)] text-[12.5px] leading-relaxed">
        <div className="flex justify-between font-semibold text-[13px]">
          <span>KOT #047</span>
          <span>TABLE T4</span>
        </div>
        <div className="text-[#5B6B82] text-[11px]">Garden · 8:42 PM · Round 2</div>
        <div className="border-t border-dashed border-[#9FB3C8] my-3" />
        <div className="space-y-1.5">
          <div className="flex justify-between"><span>2 × Paneer Tikka</span><span>₹560</span></div>
          <div className="pl-4 text-[11px] text-[#5B6B82]">+ Extra mint chutney</div>
          <div className="flex justify-between"><span>1 × Dal Makhani</span><span>₹290</span></div>
          <div className="flex justify-between"><span>3 × Butter Naan</span><span>₹150</span></div>
          <div className="pl-4 text-[11px] text-[#C2410C]">! Less spicy please</div>
        </div>
        <div className="border-t border-dashed border-[#9FB3C8] my-3" />
        <div className="flex justify-between font-semibold text-[13px]">
          <span>TOTAL (incl. GST)</span>
          <span>₹1,050</span>
        </div>
        <div className="flex justify-end mt-3">
          <span className="ticket-stamp inline-block rotate-[-8deg] border-2 border-[#0F7B57] text-[#0F7B57] rounded-md px-2 py-0.5 text-[11px] font-bold tracking-wider">
            PAID · UPI ✓
          </span>
        </div>
      </div>
    </div>
  );
}


function RestaurantSection({ plans, videos }: { plans: PlanCard[]; videos: TutorialVideo[] }) {
  return (
    <>
      {/* Hero */}
      <section className="relative overflow-hidden bg-gradient-to-b from-[#F6FAFF] to-white">
        <div
          aria-hidden
          className="absolute inset-0 opacity-30"
          style={{
            backgroundImage: "radial-gradient(#9CC4F0 1px, transparent 1px)",
            backgroundSize: "22px 22px",
            maskImage: "linear-gradient(to bottom, black, transparent 85%)",
          }}
        />
        <div className="relative mx-auto max-w-6xl px-4 sm:px-6 py-14 sm:py-20 grid lg:grid-cols-[1.15fr_1fr] gap-12 items-center">
          <div>
            <h1 className="font-[family-name:var(--font-display)] font-extrabold tracking-[-0.03em] leading-[1.03] text-[2.5rem] sm:text-6xl">
              <span className="block mb-4 font-[family-name:var(--font-body)] text-sm sm:text-base font-semibold tracking-normal leading-snug text-[#1558B0]">
                AADANT28 · Restaurant Management Software
              </span>
              Your tables take the order.
              <span className="block text-[#1E6FD9]">Your kitchen gets the ticket.</span>
            </h1>
            <p className="mt-6 text-lg text-[#5B6B82] max-w-xl leading-relaxed">
              Guests scan the QR on their table, order and pay from their phone. The order rings at the counter and
              lands on your kitchen screen — no running back and forth with a notepad.
            </p>
            <div className="mt-8 flex flex-col sm:flex-row gap-3">
              <Link href="/register?b=restaurant"className="px-7 py-3.5 font-semibold text-white bg-[#1E6FD9] hover:bg-[#1558B0] rounded-xl shadow-[0_10px_24px_-10px_rgba(30,111,217,0.8)] transition text-center">
                Register your restaurant
              </Link>
              <a href="#plans" className="px-7 py-3.5 font-semibold text-[#0B2545] bg-white border border-[#CFE3F9] hover:border-[#1E6FD9] rounded-xl transition text-center">
                View plans
              </a>
            </div>
            <p className="mt-5 text-sm text-[#5B6B82]">No app for guests · Works on any phone · Made for Indian restaurants</p>
          </div>

          <div className="flex justify-center lg:justify-end">
            <div>
              <div className="relative z-10 w-[310px] sm:w-[340px] h-16 rounded-2xl bg-[#0F2E57] shadow-xl flex items-center justify-between px-5">
                <span className="text-[11px] font-semibold tracking-[0.18em] text-[#9CC4F0] font-[family-name:var(--font-mono)]">KITCHEN</span>
                <span className="flex items-center gap-2 text-[11px] text-white/80 font-[family-name:var(--font-mono)]">
                  <span className="w-2 h-2 rounded-full bg-[#4ADE80] animate-pulse motion-reduce:animate-none" />
                  printing
                </span>
              </div>
              <div className="-mt-2 flex justify-center">
                <KitchenTicket />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* What's new — naye features ki patti, har chip apne card pe le jaati hai */}
      <section aria-label="What's new" className="mx-auto max-w-6xl px-4 sm:px-6 pt-10">
        <div className="rounded-3xl border border-orange-200 bg-gradient-to-r from-orange-50 to-amber-50 px-5 py-5 sm:px-7">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <span className="text-[11px] font-bold tracking-[0.16em] bg-orange-700 text-white rounded-full px-3 py-1">NEW</span>
            <p className="font-semibold text-[#0B2545]">Tools that bring guests back and raise every bill</p>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {WHATS_NEW.map((n) => (
              <a
                key={n.id}
                href={`#feature-${n.id}`}
                className="inline-flex items-center h-9 px-3.5 rounded-full bg-white border border-orange-200 text-sm font-medium text-[#0B2545] hover:border-orange-400 hover:text-orange-700 transition"
              >
                {n.label}
              </a>
            ))}
          </div>
        </div>
      </section>

      {/* How it works — asli sequence, isliye step numbers */}
      <section id="how" className="mx-auto max-w-6xl px-4 sm:px-6 py-16 sm:py-20 scroll-mt-24">
        <h2 className="font-[family-name:var(--font-display)] font-bold text-3xl sm:text-4xl tracking-tight text-center">
          How it works
        </h2>
        <p className="mt-3 text-[#5B6B82] text-center">From the table to the kitchen in one scan</p>
        <ol className="mt-10 grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {steps.map((step, i) => (
            <li key={step.title} className="rounded-2xl border border-[#E3EDF7] bg-white p-5">
              <div className="flex items-center gap-3 mb-3">
                <span className="w-9 h-9 rounded-full bg-[#1E6FD9] text-white font-bold flex items-center justify-center text-sm">{i + 1}</span>
                <step.icon size={20} className="text-[#1E6FD9]" />
              </div>
              <h3 className="font-semibold">{step.title}</h3>
              <p className="text-sm text-[#5B6B82] mt-1 leading-relaxed">{step.text}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Training videos — admin panel se */}
      <TutorialVideos videos={videos} what="restaurant" />

      {/* Features — bento grid, har feature ka chhota preview */}
      <FeatureShowcase />

      {/* Payments */}
      <section id="payments" className="mx-auto max-w-6xl px-4 sm:px-6 py-16 sm:py-20 scroll-mt-24">
        <h2 className="font-[family-name:var(--font-display)] font-bold text-3xl sm:text-4xl tracking-tight text-center">
          Get paid the way you want
        </h2>
        <p className="mt-3 text-[#5B6B82] text-center">Turn on any mix. Prepaid orders reach the kitchen only after the money does.</p>
        <div className="mt-10 grid sm:grid-cols-2 gap-4">
          {payments.map((p) => (
            <div key={p.name} className="rounded-2xl border border-[#E3EDF7] p-5 flex items-start justify-between gap-4">
              <div>
                <p className="font-semibold">{p.name}</p>
                <p className="text-sm text-[#5B6B82] mt-1">{p.text}</p>
              </div>
              <span className="shrink-0 text-xs font-semibold text-[#1558B0] bg-[#E8F3FE] rounded-full px-2.5 py-1">{p.note}</span>
            </div>
          ))}
        </div>
      </section>

      {/* Plans */}
      <section id="plans" className="bg-gradient-to-b from-[#E8F3FE] to-[#F6FAFF] scroll-mt-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-16 sm:py-20">
          <div className="text-center">
            <span className="inline-flex text-[11px] font-semibold tracking-[0.16em] text-[#1558B0] bg-white border border-[#D5E7FB] rounded-full px-3 py-1">
              PRICING
            </span>
          </div>
          <h2 className="mt-4 font-[family-name:var(--font-display)] font-extrabold text-3xl sm:text-5xl tracking-[-0.03em] text-center">
            Simple pricing. Everything included.
          </h2>
          <p className="mt-4 text-[#5B6B82] text-center max-w-2xl mx-auto sm:text-lg">
            Every feature in every plan. Pay monthly, or save with a yearly plan. No setup fee.
          </p>

          <PlansGrid plans={plans} />
        </div>
      </section>

      {/* Final CTA */}
      <section className="px-4 sm:px-6 py-16">
        <div className="mx-auto max-w-6xl rounded-3xl bg-[#1E6FD9] text-white px-6 py-12 sm:px-12 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div>
            <h2 className="font-[family-name:var(--font-display)] font-bold text-3xl tracking-tight">Put your menu on every table tonight.</h2>
            <p className="mt-2 text-white">Add your menu, print the QR codes, and take your first order.</p>
          </div>
          <Link href="/register?b=restaurant"className="shrink-0 px-7 py-3.5 font-semibold text-[#1558B0] bg-white hover:bg-[#E8F3FE] rounded-xl transition text-center">
            Register your restaurant
          </Link>
        </div>
      </section>
    </>
  );
}

export default async function HomePage() {
  const [plans, hotelPlans, billiardPlans, gymPlans, social, offer, videos] = await Promise.all([
    getPublicPlans("RESTAURANT"),
    getPublicPlans("HOTEL"),
    getPublicPlans("BILLIARD"),
    getPublicPlans("GYM"),
    getSocialLinks(),
    getWebsiteOffer(),
    getTutorials(),
  ]);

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
      <main>
        <BusinessTabs
          restaurant={<RestaurantSection plans={plans} videos={videos.restaurant} />}
          hotel={<HotelSection plans={hotelPlans} videos={videos.hotel} />}
          billiard={<BilliardSection plans={billiardPlans} videos={videos.billiard} />}
          gym={<GymSection plans={gymPlans} videos={videos.gym} />}
        />
        <FaqSection faqs={HOME_FAQS} />
      </main>
      <SiteFooter />
    </div>
  );
}
