import Link from "next/link";
import {
  BellRing,
  Check,
  ChefHat,
  ClipboardList,
  IndianRupee,
  Printer,
  QrCode,
  Receipt,
  ShieldCheck,
  Smartphone,
  UserRound,
  Users,
} from "lucide-react";
import { LandingHeader } from "@/components/landing/LandingHeader";
import { BusinessTabs } from "@/components/landing/BusinessTabs";
import { PlansGrid } from "@/components/landing/PlansGrid";
import { SiteFooter } from "@/components/landing/SiteFooter";
import { publicFontVars } from "@/lib/fonts";
import { getPublicPlans, type PlanCard } from "@/lib/plans";

export const dynamic = "force-dynamic";


// Palette — white + light blue, dark blue sirf header/footer mein
// navy #0F2E57 · ink #0B2545 · slate #5B6B82 · blue #1E6FD9 · blue-dark #1558B0 · sky #E8F3FE · ice #F6FAFF

const steps = [
  { icon: QrCode, title: "Guest scans the table QR", text: "Your menu opens in their phone browser. No app to download." },
  { icon: Smartphone, title: "Orders and pays", text: "By UPI, card or at the counter — whichever options you turn on." },
  { icon: ChefHat, title: "Kitchen gets the ticket", text: "The order rings at the counter and appears on the kitchen screen." },
  { icon: Receipt, title: "Settle the table", text: "One GST bill for the whole table, printed in a tap." },
];

// Ek line mein 2 features — har feature ka poora explanation
const features = [
  {
    icon: QrCode,
    title: "QR menu and ordering",
    text: "Every table gets its own QR code. Guests scan it to see your full menu with veg/non-veg marks, sizes and add-ons, then order straight from their phone.",
    points: ["Guests can order more rounds from the same table", "Mark items sold out in one tap", "Nothing to install for guests"],
  },
  {
    icon: BellRing,
    title: "Live orders you can't miss",
    text: "New orders ring loudly on every page of your dashboard until someone accepts them, so no order sits unnoticed during a rush.",
    points: ["Accept, prepare, ready and serve in clear steps", "Orders from every table on one screen", "Alerts on your phone, even when the browser is closed"],
  },
  {
    icon: ChefHat,
    title: "Kitchen tickets (KOT)",
    text: "Each order lands on the kitchen screen as a ticket with the table number, quantities, add-ons and special requests in large, easy-to-read text.",
    points: ["\"Less spicy\" and other notes stand out", "Chefs mark dishes as cooking and ready", "No handwritten slips to lose"],
  },
  {
    icon: Printer,
    title: "Billing with GST",
    text: "When the table is done, create one bill for all their orders. Discounts, service charge and GST are calculated for you, with CGST/SGST shown separately.",
    points: ["Print on an 80mm thermal printer", "Record cash, UPI or card", "See today's collection at a glance"],
  },
  {
    icon: IndianRupee,
    title: "Online payments",
    text: "Let guests pay before the order reaches the kitchen. Take UPI straight to your own account, use your Razorpay account, or accept payments through cafora28.",
    points: ["UPI to your account with 0% fees", "Cards and netbanking through Razorpay", "Money settles directly to your bank"],
  },
  {
    icon: Smartphone,
    title: "Order tracking for guests",
    text: "After ordering, guests see their order status update on their own phone — accepted, being prepared, ready — so they don't need to call a waiter to ask.",
    points: ["Updates every few seconds", "Shows every order from their table", "Fewer \"where is my food?\" questions"],
  },
  {
    icon: Users,
    title: "Staff logins and roles",
    text: "Give every team member their own login. Each role sees only what it needs: the kitchen sees tickets, cashiers see billing, managers run the floor.",
    points: ["Owner, manager, cashier, kitchen and waiter roles", "Block or remove access instantly", "Reset staff passwords yourself"],
  },
  {
    icon: ClipboardList,
    title: "Menu management",
    text: "Build your menu with categories, prices, sizes and add-ons. Change a price or hide a dish and every table's menu updates immediately.",
    points: ["Variants like half/full or small/large", "Add-ons like extra cheese", "Bestseller tags to highlight favourites"],
  },
  {
    icon: UserRound,
    title: "Customer records",
    text: "Guests leave their name and phone number when ordering, so you build a list of regulars with how often they visit and how much they spend.",
    points: ["First and last visit dates", "Total orders and total spend", "Know your best customers"],
  },
  {
    icon: ShieldCheck,
    title: "Safe and reliable",
    text: "Prices are always taken from your menu on our server, so a tampered cart can never change a bill. Payment keys are stored encrypted.",
    points: ["Order numbers never repeat", "Spam protection on ordering", "Your data stays in your account"],
  },
];

const payments = [
  { name: "UPI to your account", note: "0% fees", text: "GPay, PhonePe, Paytm — you confirm the money arrived." },
  { name: "Your Razorpay account", note: "Auto-verified", text: "UPI, cards and netbanking, confirmed automatically." },
  { name: "cafora28 Payments", note: "No gateway needed", text: "No Razorpay? Payments settle straight to your bank." },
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
          <span className="ticket-stamp inline-block rotate-[-8deg] border-2 border-[#1FA67A] text-[#1FA67A] rounded-md px-2 py-0.5 text-[11px] font-bold tracking-wider">
            PAID · UPI ✓
          </span>
        </div>
      </div>
    </div>
  );
}


function RestaurantSection({ plans }: { plans: PlanCard[] }) {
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
              Your tables take the order.
              <span className="block text-[#1E6FD9]">Your kitchen gets the ticket.</span>
            </h1>
            <p className="mt-6 text-lg text-[#5B6B82] max-w-xl leading-relaxed">
              Guests scan the QR on their table, order and pay from their phone. The order rings at the counter and
              lands on your kitchen screen — no running back and forth with a notepad.
            </p>
            <div className="mt-8 flex flex-col sm:flex-row gap-3">
              <Link href="/register" className="px-7 py-3.5 font-semibold text-white bg-[#1E6FD9] hover:bg-[#1558B0] rounded-xl shadow-[0_10px_24px_-10px_rgba(30,111,217,0.8)] transition text-center">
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

      {/* How it works — asli sequence, isliye step numbers */}
      <section id="how" className="mx-auto max-w-6xl px-4 sm:px-6 py-16 sm:py-20 scroll-mt-16">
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

      {/* Features — ek line mein 2 */}
      <section id="features" className="bg-[#E8F3FE] scroll-mt-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-16 sm:py-20">
          <h2 className="font-[family-name:var(--font-display)] font-bold text-3xl sm:text-4xl tracking-tight text-center">
            Everything your restaurant gets
          </h2>
          <p className="mt-3 text-[#5B6B82] text-center max-w-2xl mx-auto">
            One dashboard for the counter, the kitchen and the owner. Here is what each part does for you.
          </p>
          <div className="mt-10 grid md:grid-cols-2 gap-5">
            {features.map((f) => (
              <article key={f.title} className="bg-white rounded-2xl border border-[#D5E7FB] p-6 sm:p-7 flex gap-5">
                <span className="shrink-0 w-12 h-12 rounded-xl bg-[#E8F3FE] text-[#1E6FD9] flex items-center justify-center">
                  <f.icon size={24} strokeWidth={2} />
                </span>
                <div>
                  <h3 className="font-[family-name:var(--font-display)] font-bold text-xl">{f.title}</h3>
                  <p className="mt-2 text-[15px] text-[#5B6B82] leading-relaxed">{f.text}</p>
                  <ul className="mt-4 space-y-1.5">
                    {f.points.map((p) => (
                      <li key={p} className="flex items-start gap-2 text-sm text-[#0B2545]">
                        <Check size={16} className="text-[#1E6FD9] mt-0.5 shrink-0" strokeWidth={2.5} />
                        {p}
                      </li>
                    ))}
                  </ul>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Payments */}
      <section id="payments" className="mx-auto max-w-6xl px-4 sm:px-6 py-16 sm:py-20 scroll-mt-16">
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
      <section id="plans" className="bg-gradient-to-b from-[#E8F3FE] to-[#F6FAFF] scroll-mt-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-16 sm:py-20">
          <h2 className="font-[family-name:var(--font-display)] font-bold text-3xl sm:text-4xl tracking-tight text-center">
            Subscription plans
          </h2>
          <p className="mt-3 text-[#5B6B82] text-center">Simple pricing. No setup fee.</p>

          <PlansGrid plans={plans} />
        </div>
      </section>

      {/* Final CTA */}
      <section className="px-4 sm:px-6 py-16">
        <div className="mx-auto max-w-6xl rounded-3xl bg-[#1E6FD9] text-white px-6 py-12 sm:px-12 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div>
            <h2 className="font-[family-name:var(--font-display)] font-bold text-3xl tracking-tight">Put your menu on every table tonight.</h2>
            <p className="mt-2 text-white/85">Add your menu, print the QR codes, and take your first order.</p>
          </div>
          <Link href="/register" className="shrink-0 px-7 py-3.5 font-semibold text-[#1558B0] bg-white hover:bg-[#E8F3FE] rounded-xl transition text-center">
            Register your restaurant
          </Link>
        </div>
      </section>
    </>
  );
}

export default async function HomePage() {
  const plans = await getPublicPlans();

  return (
    <div className={`${publicFontVars} font-[family-name:var(--font-body)] bg-white text-[#0B2545] min-h-screen`}>
      <LandingHeader />
      <BusinessTabs restaurant={<RestaurantSection plans={plans} />} />
      <SiteFooter />
    </div>
  );
}
