"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight, BarChart3, Boxes, Building2, Check, CircleDot, Clock, Gift, KeyRound, Languages, QrCode, ReceiptText,
  ShieldCheck, Timer, UserPlus, Users, UtensilsCrossed, Wallet, type LucideIcon,
} from "lucide-react";
import { PlanCards } from "@/components/landing/PlansGrid";
import type { PlanCard } from "@/lib/plans";
import type { TutorialVideo } from "@/lib/tutorial-videos";
import { TutorialVideos } from "@/components/landing/TutorialVideos";

// Landing ka Billiard tab — billiard-os (aadant28.in/billiard) ke features. Hotel/restaurant wale page jaisa hi design.
// Sirf wahi likho jo app mein abhi chal raha hai. Links <a> se — billiard alag app hai, poora page wahan khule.
// Palette: navy #0F2E57 · ink #0B2545 · slate #5B6B82 · blue #1E6FD9 · sky #E8F3FE · ice #F6FAFF

const steps = [
  { icon: CircleDot, title: "Add your tables", text: "Snooker, pool or carom. Set the rate per hour, extra player rate and a minimum bill per game." },
  { icon: QrCode, title: "Players scan the QR", text: "They start the game from the table QR, or your staff starts it. Every player gets a timer." },
  { icon: UserPlus, title: "Join or leave any time", text: "A friend joins mid-game, another leaves early. Each pays only for the time they played." },
  { icon: Wallet, title: "Pay and go", text: "Cash or UPI from the table QR. The table is free for the next group at once, you confirm the money." },
];

const payments = [
  { name: "UPI to your account", note: "0% fees", text: "Your UPI QR on the player's phone with the amount filled in. Money goes straight to you." },
  { name: "Cash at the counter", note: "Owner confirms", text: "Players say they paid from the QR. Only the owner marks it received, so nothing slips away." },
  { name: "Card at the counter", note: "Any machine", text: "Staff take card or cash at the counter and settle the table in one tap." },
];

type Audience = "counter" | "owner" | "players" | "staff";
const LABEL: Record<Audience, string> = { counter: "For the counter", owner: "For the owner", players: "For players", staff: "For the staff" };
const TABS: { key: "all" | Audience; label: string }[] = [
  { key: "all", label: "All" },
  { key: "counter", label: "Counter" },
  { key: "owner", label: "Owner" },
  { key: "players", label: "Players" },
  { key: "staff", label: "Staff" },
];

interface Feature {
  id: string;
  audience: Audience;
  icon: LucideIcon;
  title: string;
  text: string;
  points: string[];
  Preview?: () => React.ReactElement;
  wide?: boolean;
  dark?: boolean;
}

// ---------- chhote previews (HTML, photo nahi) ----------

function TableBoardPreview({ dark = false }: { dark?: boolean }) {
  const tables: [string, string, string, string, boolean][] = [
    ["Snooker 1", "01:12:40", "3 players", "₹362", true],
    ["Snooker 2", "00:24:05", "2 players", "₹120", true],
    ["Pool 1", "—", "Free", "", false],
    ["Pool 2", "00:47:51", "4 players", "₹279", true],
  ];
  return (
    <div className={`rounded-2xl p-4 ${dark ? "bg-white/5 border border-white/10" : "bg-[#F6FAFF] border border-[#DCE9F7]"}`}>
      <div className="flex gap-2 mb-3 text-[11px] font-semibold">
        <span className={`rounded-full px-2.5 py-1 ${dark ? "bg-white/10 text-white" : "bg-white border border-[#DCE9F7] text-[#0B2545]"}`}>3 playing · 1 free</span>
        <span className="rounded-full px-2.5 py-1 bg-emerald-100 text-emerald-800">Today ₹6,840</span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {tables.map(([name, clock, who, amt, busy]) => (
          <div key={name} className={`rounded-xl border px-2.5 py-2 ${busy ? "bg-emerald-50 border-emerald-200 text-emerald-900" : "bg-white border-[#DCE9F7] text-[#5B6B82]"}`}>
            <p className="font-bold text-[13px] leading-none">{name}</p>
            <p className="font-[family-name:var(--font-mono)] text-[15px] font-semibold mt-1.5 tabular-nums">{clock}</p>
            <p className="text-[10px] mt-0.5 flex justify-between"><span>{who}</span><span className="font-semibold">{amt}</span></p>
          </div>
        ))}
      </div>
    </div>
  );
}

function SplitPreview() {
  const rows: [string, string, string, string][] = [
    ["Rahul", "1h 30m", "₹208", "paid"],
    ["Aman", "1h 30m", "₹208", "playing"],
    ["Vikas", "0h 30m", "₹58", "playing"],
  ];
  return (
    <div className="rounded-2xl bg-white border border-[#DCE9F7] p-4 text-[13px] text-[#0B2545]">
      <div className="flex justify-between font-semibold mb-2"><span>Snooker 1 · Game #14</span><span className="text-emerald-700">₹350/hr now</span></div>
      {rows.map(([n, t, a, s]) => (
        <div key={n} className="flex items-center justify-between py-1.5 border-b border-[#E3EDF7] last:border-0">
          <span className="flex items-center gap-2">
            <span className={`w-2 h-2 rounded-full ${s === "playing" ? "bg-emerald-500" : "bg-gray-300"}`} />
            {n} <span className="text-[#5B6B82] text-xs">· {t}</span>
          </span>
          <span>{a}{s === "paid" && <span className="ml-1.5 text-[10px] font-semibold text-emerald-700">PAID</span>}</span>
        </div>
      ))}
      <p className="mt-2 text-xs text-[#5B6B82]">Vikas joined late, so he pays only his 30 minutes.</p>
    </div>
  );
}

function ConfirmPreview() {
  return (
    <div className="rounded-2xl bg-white/5 border border-white/10 p-4 text-[12.5px]">
      <p className="text-[11px] font-semibold tracking-[0.14em] text-[#9CC4F0]">PAYMENTS TO CONFIRM</p>
      {[["₹300 · UPI", "Snooker 2 · #9 · 2 players"], ["₹180 · Cash", "Pool 1 · #11 · Raj"]].map(([a, b]) => (
        <div key={a} className="mt-2 rounded-xl bg-amber-400/15 border border-amber-300/30 px-3 py-2 flex items-center justify-between gap-2">
          <span><b className="block text-amber-100">{a}</b><span className="text-white/70">{b}</span></span>
          <span className="rounded-lg bg-emerald-700 text-white text-[11px] font-semibold px-2 py-1">Received</span>
        </div>
      ))}
      <p className="mt-3 text-white/70">The table is already free for the next group.</p>
    </div>
  );
}

function BillPreview() {
  const rows: [string, string][] = [["Rahul · 1h 30m", "₹208"], ["Aman · 1h 30m", "₹209"], ["Vikas · 0h 30m", "₹58"], ["GST 18%", "₹85.50"]];
  return (
    <div className="rounded-2xl bg-white border border-[#DCE9F7] p-4 font-[family-name:var(--font-mono)] text-[12px] text-[#0B2545]">
      <div className="flex justify-between font-semibold text-[13px]"><span>GAME #14</span><span>Snooker 1</span></div>
      <div className="border-t border-dashed border-[#9FB3C8] my-2.5" />
      {rows.map(([a, b]) => (
        <div key={a} className="flex justify-between gap-3 py-0.5"><span>{a}</span><span>{b}</span></div>
      ))}
      <div className="border-t border-dashed border-[#9FB3C8] my-2.5" />
      <div className="flex justify-between font-semibold text-[13px]"><span>TOTAL</span><span>₹560.50</span></div>
    </div>
  );
}

// ---------- features ----------

const FEATURES: Feature[] = [
  {
    id: "board", audience: "counter", icon: Timer, wide: true, Preview: () => <TableBoardPreview />,
    title: "Every table live on one screen",
    text: "Which table is playing, for how long, with how many players and how much is due. The timer runs from the server, so it is right on every phone.",
    points: ["Start a game in two taps", "Add or stop a player any time", "Today's collection by cash, UPI and card on top"],
  },
  {
    id: "split", audience: "counter", icon: Users, Preview: SplitPreview,
    title: "Fair bill for every player",
    text: "The table rate is shared by the players on the table at that minute. Someone who joins late or leaves early pays only for their own time.",
    points: ["Rate up to 2 players, plus a rate for each extra player", "Fixed rate for big groups", "Minimum bill per game if you want one"],
  },
  {
    id: "qr", audience: "players", icon: QrCode,
    title: "Players start and pay from the table QR",
    text: "Scan the QR on the table to start a game, add a friend, see the running bill and pay by UPI or cash.",
    points: ["Only the players who pay are stopped; the rest play on", "Optional: staff press Start before the timer runs", "No app to download"],
  },
  {
    id: "confirm", audience: "owner", icon: ShieldCheck, Preview: ConfirmPreview, dark: true, wide: true,
    title: "You confirm every QR payment",
    text: "When players pay from the QR, their timer stops and the table is free for the next group at once. The money waits for the owner's OK, so your staff never have to.",
    points: ["Received, Not received, or collect it later", "Unpaid amounts kept in a list until you collect or write them off", "Removing a player after 5 minutes needs the owner"],
  },
  {
    id: "food", audience: "players", icon: UtensilsCrossed,
    title: "Food and drinks from the same QR",
    text: "The same table QR opens your menu. Orders go to the kitchen as a KOT, and the table card shows the food total next to the game.",
    points: ["Your menu with photos and prices", "Kitchen screen and KOT printing", "GST bill for food at the counter"],
  },
  {
    id: "bill", audience: "counter", icon: ReceiptText, Preview: BillPreview,
    title: "GST bill and print",
    text: "Print the game bill with every player's time and amount. Set GST on games once in settings.",
    points: ["Discounts by owner or manager only", "Bluetooth or normal printer", "Every discount is logged"],
  },
  {
    id: "reports", audience: "owner", icon: BarChart3,
    title: "Reports and history",
    text: "Every game of any day with players, time and payments. Money by cash, UPI and card, discounts and GST.",
    points: ["GST report in Excel for your CA", "Tally export", "Daily report on your phone"],
  },
  {
    id: "rates", audience: "owner", icon: Clock,
    title: "Change rates any time",
    text: "New rates apply from the next game. A game already running keeps the rate it started with.",
    points: ["Different rate for each table", "Snooker, pool, carom or any other game", "Turn a table into a food-only table"],
  },
  {
    id: "loyalty", audience: "players", icon: Gift,
    title: "Offers and rewards",
    text: "Bring players back with offers and a loyalty card. Send offers to your regulars in one tap.",
    points: ["Stamps and rewards", "Customer list with visits", "Win-back offers for players who stopped coming"],
  },
  {
    id: "branches", audience: "owner", icon: Building2,
    title: "More than one club",
    text: "Run several clubs from one login. Staff can be kept to one club.",
    points: ["Switch club from the sidebar", "Separate tables, rates and staff", "Owner sees everything"],
  },
  {
    id: "team", audience: "staff", icon: KeyRound,
    title: "Staff logins, attendance & salary",
    text: "Each person gets a login with only their work: counter, kitchen, manager or owner.",
    points: ["Attendance and shifts", "Salary with advances", "Turn off a login in one tap"],
  },
  {
    id: "stock", audience: "staff", icon: Boxes,
    title: "Stock for the kitchen",
    text: "Drinks and snacks stock goes down with every order, with low-stock alerts and suppliers.",
    points: ["Recipes reduce stock by themselves", "Stock report", "Supplier list"],
  },
  {
    id: "hindi", audience: "staff", icon: Languages,
    title: "हिंदी dashboard",
    text: "Every staff member can switch the screens to Hindi on their own phone.",
    points: ["One tap to switch back to English", "Each phone remembers its choice", "Works on any phone"],
  },
];

function FeatureCard({ f }: { f: Feature }) {
  const side = !!f.wide && !!f.Preview;
  return (
    <article
      id={`feature-${f.id}`}
      className={`scroll-mt-28 rounded-3xl border p-5 sm:p-6 flex flex-col gap-5 ${f.wide ? "md:col-span-2" : ""} ${
        f.dark ? "bg-[#0F2E57] border-[#0F2E57] text-white" : "bg-white border-[#DCE9F7]"
      } ${side ? "lg:flex-row lg:items-stretch" : ""}`}
    >
      <div className={`flex flex-col ${side ? "lg:w-[46%]" : "order-2"}`}>
        <div className="flex items-center gap-3">
          <span className={`w-10 h-10 rounded-xl flex items-center justify-center ${f.dark ? "bg-white/10 text-white" : "bg-[#E8F3FE] text-[#1E6FD9]"}`}>
            <f.icon className="w-5 h-5" strokeWidth={2} />
          </span>
          <span className={`text-[11px] font-semibold tracking-[0.14em] uppercase ${f.dark ? "text-[#9CC4F0]" : "text-[#5B6B82]"}`}>{LABEL[f.audience]}</span>
        </div>
        <h3 className="mt-4 font-[family-name:var(--font-display)] font-bold text-xl sm:text-[22px] tracking-tight">{f.title}</h3>
        <p className={`mt-2 text-[15px] leading-relaxed ${f.dark ? "text-white/75" : "text-[#5B6B82]"}`}>{f.text}</p>
        <ul className="mt-4 space-y-2">
          {f.points.map((p) => (
            <li key={p} className={`flex items-start gap-2 text-sm ${f.dark ? "text-white/90" : "text-[#0B2545]"}`}>
              <span className={`mt-0.5 w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${f.dark ? "bg-white/15" : "bg-[#E8F3FE]"}`}>
                <Check className={`w-2.5 h-2.5 ${f.dark ? "text-white" : "text-[#1E6FD9]"}`} strokeWidth={3.5} />
              </span>
              {p}
            </li>
          ))}
        </ul>
      </div>
      {f.Preview && (
        <div className={side ? "lg:flex-1" : "order-1"}>
          <f.Preview />
        </div>
      )}
    </article>
  );
}

function BilliardFeatures() {
  const [tab, setTab] = useState<"all" | Audience>("all");
  const shown = tab === "all" ? FEATURES : FEATURES.filter((f) => f.audience === tab);
  return (
    <section id="features" className="bg-[#F6FAFF] scroll-mt-24">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 py-16 sm:py-24">
        <div className="text-center">
          <span className="inline-flex items-center gap-2 text-[11px] font-semibold tracking-[0.16em] text-[#1558B0] bg-white border border-[#D5E7FB] rounded-full px-3 py-1">
            <span className="w-1.5 h-1.5 rounded-full bg-[#1E6FD9]" /> FEATURES
          </span>
          <h2 className="mt-4 font-[family-name:var(--font-display)] font-extrabold text-3xl sm:text-5xl tracking-[-0.03em]">Everything your club gets</h2>
          <p className="mt-4 text-[#5B6B82] max-w-2xl mx-auto text-base sm:text-lg leading-relaxed">
            One app for the counter, the owner, your staff and your players. Here is what each part does for you.
          </p>
          <div role="tablist" aria-label="Show features for" className="mt-7 inline-flex flex-wrap justify-center gap-2">
            {TABS.map((t) => (
              <button
                key={t.key}
                role="tab"
                aria-selected={tab === t.key}
                onClick={() => setTab(t.key)}
                className={`px-4 py-2 rounded-full text-sm font-semibold transition ${
                  tab === t.key ? "bg-[#0F2E57] text-white shadow-sm" : "bg-white text-[#0B2545] border border-[#D5E7FB] hover:border-[#1E6FD9]"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
        <div className="mt-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5 grid-flow-row-dense">
          {shown.map((f) => (
            <FeatureCard key={f.id} f={f} />
          ))}
        </div>
      </div>
    </section>
  );
}

export function BilliardSection({ plans, videos = [] }: { plans: PlanCard[]; videos?: TutorialVideo[] }) {
  return (
    <>
      {/* Hero */}
      <section className="relative overflow-hidden bg-gradient-to-b from-[#F6FAFF] to-white">
        <div
          aria-hidden
          className="absolute inset-0 opacity-30"
          style={{ backgroundImage: "radial-gradient(#9CC4F0 1px, transparent 1px)", backgroundSize: "22px 22px", maskImage: "linear-gradient(to bottom, black, transparent 85%)" }}
        />
        <div className="relative mx-auto max-w-6xl px-4 sm:px-6 py-14 sm:py-20 grid lg:grid-cols-[1.15fr_1fr] gap-12 items-center">
          <div>
            <h1 className="font-[family-name:var(--font-display)] font-extrabold tracking-[-0.03em] leading-[1.03] text-[2.5rem] sm:text-6xl">
              Every table, every minute.
              <span className="block text-[#1E6FD9]">Billed right.</span>
            </h1>
            <p className="mt-6 text-lg text-[#5B6B82] max-w-xl leading-relaxed">
              A timer for every player, a fair split when someone joins or leaves, payment from the table QR, and food orders from the same QR.
              Built for snooker, pool and carom clubs in India.
            </p>
            <div className="mt-8 flex flex-col sm:flex-row gap-3">
              <a href="/billiard/register" className="px-7 py-3.5 font-semibold text-white bg-[#1E6FD9] hover:bg-[#1558B0] rounded-xl shadow-[0_10px_24px_-10px_rgba(30,111,217,0.8)] transition text-center">
                Register your club
              </a>
              <a href="/billiard/login" className="px-7 py-3.5 font-semibold text-[#0B2545] bg-white border border-[#CFE3F9] hover:border-[#1E6FD9] rounded-xl transition text-center">
                Billiard log in
              </a>
              <a href="#plans" className="px-7 py-3.5 font-semibold text-[#1558B0] hover:underline text-center">
                View plans
              </a>
            </div>
            <p className="mt-5 text-sm text-[#5B6B82]">Phone, tablet or computer · English & हिंदी · No setup fee</p>
          </div>
          <div className="flex justify-center lg:justify-end">
            <div className="w-full max-w-[380px]">
              <div className="relative z-10 h-14 rounded-2xl bg-[#0F2E57] shadow-xl flex items-center justify-between px-5">
                <span className="text-[11px] font-semibold tracking-[0.18em] text-[#9CC4F0] font-[family-name:var(--font-mono)]">GAME TABLES</span>
                <span className="flex items-center gap-2 text-[11px] text-white/80 font-[family-name:var(--font-mono)]">
                  <span className="w-2 h-2 rounded-full bg-[#4ADE80] animate-pulse motion-reduce:animate-none" />
                  live
                </span>
              </div>
              <div className="-mt-2 bg-white rounded-b-2xl shadow-[0_24px_60px_-20px_rgba(11,37,69,0.35)] p-3 pt-5">
                <TableBoardPreview />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section id="how" className="mx-auto max-w-6xl px-4 sm:px-6 py-16 sm:py-20 scroll-mt-24">
        <h2 className="font-[family-name:var(--font-display)] font-bold text-3xl sm:text-4xl tracking-tight text-center">How it works</h2>
        <p className="mt-3 text-[#5B6B82] text-center">From the first break to the final bill</p>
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
      <TutorialVideos videos={videos} what="billiard / snooker club" />

      <BilliardFeatures />

      {/* Payments */}
      <section id="payments" className="mx-auto max-w-6xl px-4 sm:px-6 py-16 sm:py-20 scroll-mt-24">
        <h2 className="font-[family-name:var(--font-display)] font-bold text-3xl sm:text-4xl tracking-tight text-center">Get paid the way you want</h2>
        <p className="mt-3 text-[#5B6B82] text-center">Every payment lands on the game&apos;s bill and in your reports.</p>
        <div className="mt-10 grid sm:grid-cols-3 gap-4">
          {payments.map((p) => (
            <div key={p.name} className="rounded-2xl border border-[#E3EDF7] p-5 flex flex-col gap-2">
              <span className="self-start text-xs font-semibold text-[#1558B0] bg-[#E8F3FE] rounded-full px-2.5 py-1">{p.note}</span>
              <p className="font-semibold">{p.name}</p>
              <p className="text-sm text-[#5B6B82]">{p.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Plans */}
      <section id="plans" className="bg-gradient-to-b from-[#E8F3FE] to-[#F6FAFF] scroll-mt-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-16 sm:py-20">
          <div className="text-center">
            <span className="inline-flex text-[11px] font-semibold tracking-[0.16em] text-[#1558B0] bg-white border border-[#D5E7FB] rounded-full px-3 py-1">PRICING</span>
          </div>
          <h2 className="mt-4 font-[family-name:var(--font-display)] font-extrabold text-3xl sm:text-5xl tracking-[-0.03em] text-center">One plan. Every club feature.</h2>
          <p className="mt-4 text-[#5B6B82] text-center max-w-2xl mx-auto sm:text-lg">
            Pay monthly, or save with a yearly plan. No setup fee. Billiard, restaurant and hotel are separate plans on the same login.
          </p>
          <div className="mt-10">
            {plans.length > 0 ? (
              <PlanCards
                plans={plans}
                cta={(plan) => (
                  <a
                    href="/billiard/register"
                    className={`flex items-center justify-center gap-2 w-full px-6 py-3.5 font-semibold rounded-xl transition ${
                      plan.yearly ? "bg-white text-[#0F2E57] hover:bg-[#E8F3FE]" : "bg-[#1E6FD9] text-white hover:bg-[#1558B0]"
                    }`}
                  >
                    Get started with {plan.displayName} <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </a>
                )}
              />
            ) : (
              <p className="text-center text-[#5B6B82]">Plans coming soon. <Link href="/contact" className="text-[#1E6FD9] font-medium underline">Talk to us</Link> for early access.</p>
            )}
          </div>
          <p className="mt-8 text-center text-sm text-[#5B6B82]">
            Questions about the plans?{" "}
            <Link href="/contact" className="text-[#1E6FD9] font-medium underline">Talk to us</Link>
          </p>
        </div>
      </section>

      {/* Final CTA */}
      <section className="px-4 sm:px-6 py-16">
        <div className="mx-auto max-w-6xl rounded-3xl bg-[#1E6FD9] text-white px-6 py-12 sm:px-12 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div>
            <h2 className="font-[family-name:var(--font-display)] font-bold text-3xl tracking-tight">Add your tables tonight. Run tomorrow&apos;s games on the app.</h2>
            <p className="mt-2 text-white">Set your rates, print the table QRs, invite your staff, and you are ready.</p>
          </div>
          <a href="/billiard/register" className="shrink-0 px-7 py-3.5 font-semibold text-[#1558B0] bg-white hover:bg-[#E8F3FE] rounded-xl transition text-center">
            Register your club
          </a>
        </div>
      </section>
    </>
  );
}
