"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight, BadgePercent, BarChart3, BedDouble, Boxes, Building2, CalendarRange, Check, ClipboardList, ConciergeBell, FileSpreadsheet, Globe,
  KeyRound, Languages, LayoutGrid, Lock, MessageCircle, MoonStar, PackageSearch, QrCode, ReceiptText, Sparkle, Users,
  TrendingUp, UserRoundCheck, Wallet, Wrench, type LucideIcon,
} from "lucide-react";
import { PlanCards } from "@/components/landing/PlansGrid";
import type { PlanCard } from "@/lib/plans";
import type { TutorialVideo } from "@/lib/tutorial-videos";
import { TutorialVideos } from "@/components/landing/TutorialVideos";

// Landing ka Hotel tab — hotel-os (aadant28.in/hotel) ke features. Restaurant wale page jaisa hi design (same palette, cards).
// Sirf wahi likho jo app mein abhi chal raha hai. Links <a> se — hotel alag app hai, poora page wahan khule.
// Palette: navy #0F2E57 · ink #0B2545 · slate #5B6B82 · blue #1E6FD9 · sky #E8F3FE · ice #F6FAFF

const WHATS_NEW = [
  { id: "smart-pricing", label: "📈 Smart pricing" },
  { id: "hotel-export", label: "Download your data" },
  { id: "night-audit", label: "🌙 Night audit & owner report" },
  { id: "whatsapp", label: "WhatsApp to guests" },
  { id: "hindi", label: "हिंदी dashboard" },
  { id: "bulk-rates", label: "Change all rates at once" },
  { id: "ota", label: "Airbnb / Booking.com sync" },
  { id: "cash", label: "Cash drawer" },
];

const steps = [
  { icon: BedDouble, title: "Add your rooms", text: "Room types with their rate, then room numbers. Type 101-120 and all twenty are added." },
  { icon: CalendarRange, title: "Take a booking", text: "Walk-in or for later dates. Only free rooms show up, so a room is never booked twice." },
  { icon: UserRoundCheck, title: "Check in", text: "Guest details and ID proof saved with the stay. Take the advance by cash, UPI or card." },
  { icon: ReceiptText, title: "Check out", text: "One GST bill with room rent, food and extras. Send it to the guest on WhatsApp." },
];

const payments = [
  { name: "UPI to your account", note: "0% fees", text: "Your UPI QR on the bill and the guest's phone. Money goes straight to you." },
  { name: "Your Razorpay account", note: "Auto-verified", text: "Advance for online booking requests by UPI, card or netbanking, marked paid by itself." },
  { name: "Cash at reception", note: "Counted daily", text: "Every cash payment goes into the cash drawer, so the count at closing must match." },
];

type Audience = "desk" | "owner" | "guests" | "staff";
const LABEL: Record<Audience, string> = { desk: "For the front desk", owner: "For the owner", guests: "For guests", staff: "For the staff" };
const TABS: { key: "all" | Audience; label: string }[] = [
  { key: "all", label: "All" },
  { key: "desk", label: "Front desk" },
  { key: "owner", label: "Owner" },
  { key: "guests", label: "Guests" },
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
  isNew?: boolean;
}

// ---------- chhote previews (HTML, photo nahi) ----------

const TILE: Record<string, string> = {
  free: "bg-emerald-50 border-emerald-200 text-emerald-800",
  busy: "bg-[#E8F3FE] border-[#9CC4F0] text-[#1558B0]",
  clean: "bg-amber-50 border-amber-200 text-amber-800",
  fix: "bg-rose-50 border-rose-200 text-rose-700",
};

function RoomBoardPreview({ dark = false }: { dark?: boolean }) {
  const rooms: [string, keyof typeof TILE, string][] = [
    ["101", "busy", "Rahul"], ["102", "free", "Free"], ["103", "clean", "Cleaning"], ["104", "busy", "Meena"],
    ["201", "free", "Free"], ["202", "busy", "Group"], ["203", "fix", "Repair"], ["204", "free", "Free"],
  ];
  return (
    <div className={`rounded-2xl p-4 ${dark ? "bg-white/5 border border-white/10" : "bg-[#F6FAFF] border border-[#DCE9F7]"}`}>
      <div className="flex gap-2 mb-3 text-[11px] font-semibold">
        <span className={`rounded-full px-2.5 py-1 ${dark ? "bg-white/10 text-white" : "bg-white border border-[#DCE9F7] text-[#0B2545]"}`}>Occupancy 50%</span>
        <span className="rounded-full px-2.5 py-1 bg-indigo-100 text-indigo-800">3 arriving</span>
        <span className="rounded-full px-2.5 py-1 bg-amber-100 text-amber-800">2 leaving</span>
      </div>
      <div className="grid grid-cols-4 gap-2">
        {rooms.map(([n, s, who]) => (
          <div key={n} className={`rounded-xl border px-2 py-2 ${TILE[s]}`}>
            <p className="font-bold text-sm leading-none">{n}</p>
            <p className="text-[10px] mt-1 truncate">{who}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

function BillPreview() {
  const rows: [string, string][] = [["Room rent · 2 nights", "₹4,000"], ["Extra bed", "₹600"], ["Room service", "₹740"], ["CGST + SGST (5%)", "₹230"]];
  return (
    <div className="rounded-2xl bg-white border border-[#DCE9F7] p-4 font-[family-name:var(--font-mono)] text-[12px] text-[#0B2545]">
      <div className="flex justify-between font-semibold text-[13px]"><span>BILL #H-0182</span><span>Room 204</span></div>
      <div className="border-t border-dashed border-[#9FB3C8] my-2.5" />
      {rows.map(([a, b]) => (
        <div key={a} className="flex justify-between py-0.5"><span>{a}</span><span>{b}</span></div>
      ))}
      <div className="flex justify-between py-0.5 text-[#0F7B57]"><span>Advance paid</span><span>− ₹2,000</span></div>
      <div className="border-t border-dashed border-[#9FB3C8] my-2.5" />
      <div className="flex justify-between font-semibold text-[13px]"><span>TO PAY</span><span>₹3,570</span></div>
    </div>
  );
}

function WhatsAppPreview() {
  return (
    <div className="rounded-2xl bg-[#E5DDD5] p-4 space-y-2">
      <div className="max-w-[88%] ml-auto rounded-xl rounded-tr-sm bg-[#DCF8C6] px-3 py-2 text-[12.5px] text-[#0B2545] shadow-sm">
        Namaste Rahul, your booking at <b>Hotel Sunrise</b> is confirmed.
        <br />Room: 204 (Deluxe AC)
        <br />Check-in: Sat, 12 Oct, from 12:00
        <span className="block text-right text-[10px] text-[#5B6B82] mt-1">10:42 ✓✓</span>
      </div>
      <div className="max-w-[88%] ml-auto rounded-xl rounded-tr-sm bg-[#DCF8C6] px-3 py-2 text-[12.5px] text-[#0B2545] shadow-sm">
        Thank you for staying with us! Your bill: ₹3,570
        <span className="block text-right text-[10px] text-[#5B6B82] mt-1">11:05 ✓✓</span>
      </div>
    </div>
  );
}

function AuditPreview() {
  return (
    <div className="rounded-2xl bg-white/5 border border-white/10 p-4 text-[12.5px]">
      <p className="text-[11px] font-semibold tracking-[0.14em] text-[#9CC4F0]">TONIGHT · 11 PM</p>
      <div className="mt-2 rounded-xl bg-amber-400/15 border border-amber-300/30 px-3 py-2 text-amber-100">
        <b className="block text-amber-200">Needs attention</b>
        Not arrived: Sharma (Room 201)
        <br />Check-out overdue: Room 104
        <br />Cash drawer still open
      </div>
      <ul className="mt-3 space-y-1 text-white/85">
        <li>Rooms: 8/10 occupied (80%)</li>
        <li>Money received: ₹24,500 (cash ₹9,000, UPI ₹15,500)</li>
        <li>Discounts given: ₹500 on 1 bill</li>
      </ul>
    </div>
  );
}

function CashPreview() {
  const rows: [string, string][] = [["Opening cash", "₹2,000"], ["Cash taken", "₹8,500"], ["Refund in cash", "− ₹300"]];
  return (
    <div className="rounded-2xl bg-[#F6FAFF] border border-[#DCE9F7] p-4 text-[13px]">
      {rows.map(([a, b]) => (
        <div key={a} className="flex justify-between py-1 border-b border-[#E3EDF7]"><span>{a}</span><span>{b}</span></div>
      ))}
      <div className="flex justify-between py-1.5 font-bold"><span>Should be in drawer</span><span>₹10,200</span></div>
      <div className="flex justify-between items-center mt-1">
        <span className="text-[#5B6B82]">Counted ₹10,000</span>
        <span className="text-[11px] font-bold rounded-full px-2 py-0.5 bg-rose-100 text-rose-700">₹200 short</span>
      </div>
    </div>
  );
}

function RatesPreview() {
  const rows: [string, string, string][] = [["Standard · normal", "₹1,200", "₹1,320"], ["Deluxe AC · normal", "₹2,000", "₹2,200"], ["Deluxe AC · weekend", "₹2,500", "₹2,750"]];
  return (
    <div className="rounded-2xl bg-white border border-[#DCE9F7] p-4 text-[13px]">
      <div className="flex gap-2 mb-3">
        <span className="rounded-lg px-2.5 py-1 bg-[#1E6FD9] text-white text-xs font-semibold">Increase</span>
        <span className="rounded-lg px-2.5 py-1 border border-[#DCE9F7] text-xs font-semibold">10 %</span>
        <span className="rounded-lg px-2.5 py-1 border border-[#DCE9F7] text-xs">Round to ₹10</span>
      </div>
      {rows.map(([a, b, c]) => (
        <div key={a} className="flex justify-between py-1.5 border-b border-[#E3EDF7] last:border-0">
          <span>{a}</span>
          <span><span className="text-[#9FB3C8] line-through mr-2">{b}</span><b className="text-emerald-700">{c}</b></span>
        </div>
      ))}
    </div>
  );
}

function SmartPricingPreview() {
  const rules: [string, string, string][] = [["80% full or more", "+15%", "text-emerald-700"], ["Less than 30% full", "−10%", "text-orange-600"]];
  return (
    <div className="rounded-2xl bg-white border border-[#DCE9F7] p-4 text-[13px]">
      <div className="flex items-center justify-between mb-3">
        <span className="text-xs font-semibold text-[#5B6B82]">Tonight · 17 of 20 rooms booked</span>
        <span className="rounded-full px-2 py-0.5 bg-emerald-100 text-emerald-700 text-[11px] font-bold">85%</span>
      </div>
      {rules.map(([a, b, c]) => (
        <div key={a} className="flex justify-between py-1.5 border-b border-[#E3EDF7] last:border-0">
          <span>{a}</span>
          <b className={c}>{b}</b>
        </div>
      ))}
      <div className="mt-3 rounded-lg bg-[#F6FAFF] px-3 py-2 flex justify-between">
        <span>Deluxe AC tonight</span>
        <span><span className="text-[#9FB3C8] line-through mr-2">₹2,000</span><b className="text-emerald-700">₹2,300</b></span>
      </div>
    </div>
  );
}

function HindiPreview() {
  return (
    <div className="rounded-2xl bg-[#F6FAFF] border border-[#DCE9F7] p-4">
      <div className="inline-flex rounded-lg border border-[#DCE9F7] overflow-hidden text-xs font-semibold mb-3">
        <span className="px-2.5 py-1 bg-white text-[#5B6B82]">English</span>
        <span className="px-2.5 py-1 bg-[#0F2E57] text-white">हिंदी</span>
      </div>
      <div className="grid grid-cols-2 gap-2 text-[13px]">
        {["रूम बोर्ड", "नई बुकिंग", "आने वाले · 3", "जाने वाले · 2", "चेक-इन करें", "कैश ड्रॉअर"].map((t) => (
          <span key={t} className="rounded-lg bg-white border border-[#DCE9F7] px-2.5 py-1.5">{t}</span>
        ))}
      </div>
    </div>
  );
}

function OtaPreview() {
  return (
    <div className="rounded-2xl bg-white border border-[#DCE9F7] p-4 text-[13px] space-y-2">
      {[["Airbnb", "2 bookings · synced 10:00"], ["Booking.com", "1 booking · synced 10:00"], ["Agoda", "synced 10:00"]].map(([s, t]) => (
        <div key={s} className="flex items-center justify-between rounded-xl border border-[#E3EDF7] px-3 py-2">
          <span className="font-semibold">{s}</span>
          <span className="text-xs text-[#5B6B82]">{t}</span>
        </div>
      ))}
      <p className="text-xs text-[#5B6B82]">Room 101 · their bookings block the room here, ours block it there.</p>
    </div>
  );
}

// ---------- features ----------

const FEATURES: Feature[] = [
  {
    id: "board", audience: "desk", icon: LayoutGrid, wide: true, Preview: () => <RoomBoardPreview />,
    title: "Every room on one screen",
    text: "Free, occupied, cleaning or under repair, at a glance. Today's arrivals and departures sit on top, late ones in red.",
    points: ["Tap a room to check in, check out or mark it for cleaning", "Guests who did not come: one tap marks them no-show", "Search by room number or guest name"],
  },
  {
    id: "bookings", audience: "desk", icon: CalendarRange,
    title: "Bookings without clashes",
    text: "Walk-in or for later dates. Only rooms free for those dates can be picked, so the same room is never sold twice.",
    points: ["Weekend rates and festival rates apply by themselves", "Change dates or room, extend a stay", "Booking QR at reception for guests to request a room"],
  },
  {
    id: "checkin", audience: "desk", icon: UserRoundCheck,
    title: "Fast check-in with ID",
    text: "Guest details and ID proof are saved with every stay. Foreign guests get the Form C details.",
    points: ["Aadhaar, passport, licence or voter ID", "Guest register ready for the police", "Advance by cash, UPI or card"],
  },
  {
    id: "bill", audience: "desk", icon: ReceiptText, Preview: BillPreview,
    title: "GST bill at check-out",
    text: "Room rent, extra bed, room service and other charges in one bill. GST slab of 5% or 18% picked by the room rate.",
    points: ["Advance and part payments taken off", "Your UPI QR on the bill", "Print or send as a link"],
  },
  {
    id: "groups", audience: "desk", icon: Users,
    title: "Group & company bookings",
    text: "Weddings, tours and companies: many rooms in one booking, one GST bill in the company's name.",
    points: ["Pick all free rooms in one tap", "One payment split across rooms", "Company GSTIN on the bill"],
  },
  {
    id: "whatsapp", audience: "guests", icon: MessageCircle, Preview: WhatsAppPreview, isNew: true,
    title: "WhatsApp to guests in one tap",
    text: "Confirmation, a reminder the day before with the map, the bill link and a Google review request. The message is ready, staff just press send.",
    points: ["A daily “WhatsApp to send” list on the room board", "Nothing goes to the same guest twice", "Free: sent from your own WhatsApp"],
  },
  {
    id: "room-qr", audience: "guests", icon: QrCode,
    title: "QR in every room",
    text: "Guests scan the QR in their room to order food, ask for towels or water, call staff or see their bill.",
    points: ["Requests ring at reception and on staff phones", "Food orders go on the room bill", "Wi-Fi and hotel info on the same page"],
  },
  {
    id: "night-audit", audience: "owner", icon: MoonStar, Preview: AuditPreview, dark: true, wide: true, isNew: true,
    title: "Night audit and owner report",
    text: "Every night at the time you pick, the owner gets the day's report on the phone and by email, with the problems listed first.",
    points: ["Guests who did not arrive, check-outs overdue, money still due", "Cash, UPI and card counted separately", "Payments removed during the day are reported"],
  },
  {
    id: "cash", audience: "owner", icon: Wallet, Preview: CashPreview, isNew: true,
    title: "Cash drawer",
    text: "Each shift starts with the cash in the drawer. Every payment is added by itself, so the count at closing shows any shortage.",
    points: ["Shift-wise history with who opened and closed", "Refunds in cash taken out", "A note for cash given to the owner"],
  },
  {
    id: "day-lock", audience: "owner", icon: Lock,
    title: "Day lock and approvals",
    text: "Payments and charges of earlier days can be changed by the owner only. Discounts and lower rates asked by staff wait for your approval.",
    points: ["No changing old entries quietly", "Approve or reject from your phone", "Every removal is logged"],
  },
  {
    id: "bulk-rates", audience: "owner", icon: BadgePercent, Preview: RatesPreview, isNew: true,
    title: "Change all rates at once",
    text: "Raise or lower room rates by percent or rupees for all room types or a few. See every new rate before you apply, and undo in one tap.",
    points: ["Normal, weekend and extra-bed rates", "Round to ₹10, ₹50 or ₹100", "Rate calendar for festival and season rates"],
  },
  {
    id: "smart-pricing", audience: "owner", icon: TrendingUp, Preview: SmartPricingPreview, isNew: true,
    title: "Smart pricing",
    text: "Room rates follow demand by themselves. When the hotel fills up the rate goes up, and on quiet days it can come down to fill rooms.",
    points: ["Rules like \"80% full → +15%\" or \"under 30% → −10%\"", "For all room types or a few", "Works on normal and weekend rates"],
  },
  {
    id: "hotel-export", audience: "owner", icon: FileSpreadsheet,
    title: "Download your data",
    text: "Bookings, payments, extra charges, guests, rooms and stock in one Excel file, for the dates you choose.",
    points: ["Guest ID shows only the last 4 digits", "Ready for your accountant"],
    isNew: true,
  },
  {
    id: "reports", audience: "owner", icon: BarChart3,
    title: "Reports that matter",
    text: "Occupancy, average room rate (ADR), RevPAR, income by source and payment method, for any dates.",
    points: ["GST report in Excel for your CA", "Bookings by Walk-in, OTA, agent and QR", "All your properties on one screen"],
  },
  {
    id: "ota", audience: "owner", icon: Globe, Preview: OtaPreview, isNew: true,
    title: "Airbnb, Booking.com & Agoda sync",
    text: "Calendar links keep the same room from being booked on two sites. Their bookings block the room here and yours block it there.",
    points: ["Updates by itself, and right away with one tap", "Alert if a site's link stops working", "Works with any site that gives an iCal link"],
  },
  {
    id: "branches", audience: "owner", icon: Building2,
    title: "More than one property",
    text: "Run several hotels from one login. Staff can be kept to one property.",
    points: ["Switch property from the sidebar", "Owner sees all properties together", "Separate rooms, rates and staff"],
  },
  {
    id: "housekeeping", audience: "staff", icon: Sparkle,
    title: "Housekeeping",
    text: "Rooms move to cleaning after check-out. Staff mark them ready from their phone, and reception sees it at once.",
    points: ["Report a problem from the room", "Last guest shown for every room", "Works on any phone"],
  },
  {
    id: "maintenance", audience: "staff", icon: Wrench,
    title: "Maintenance tickets",
    text: "Repairs in rooms and around the hotel, with priority, who is on it and the cost.",
    points: ["Block a room until it is fixed", "Normal, urgent or low priority", "Repair cost tracked"],
  },
  {
    id: "stock", audience: "staff", icon: Boxes,
    title: "Stock & lost and found",
    text: "Water, soap, towels and minibar stock with low-stock alerts. Things guests leave behind are logged with the last guest of that room.",
    points: ["Free items given from the room QR reduce stock by themselves", "Call the guest about a lost item in one tap", "Mark returned or disposed"],
  },
  {
    id: "team", audience: "staff", icon: KeyRound,
    title: "Staff logins, attendance & salary",
    text: "Each person gets a login that shows only their work: front desk, housekeeping, manager or owner.",
    points: ["Attendance and shifts", "Salary with advances and deductions", "Turn off a login in one tap"],
  },
  {
    id: "hindi", audience: "staff", icon: Languages, Preview: HindiPreview, isNew: true,
    title: "हिंदी dashboard",
    text: "Every staff member can switch the screens to Hindi on their own phone. Guest names and numbers stay as they are.",
    points: ["Room board, bookings, cash drawer and housekeeping in Hindi", "One tap to switch back to English", "Each phone remembers its choice"],
  },
];

const ICON_ROW: { icon: LucideIcon; label: string }[] = [
  { icon: ConciergeBell, label: "Room service" },
  { icon: ClipboardList, label: "Guest register" },
  { icon: PackageSearch, label: "Lost & found" },
  { icon: BedDouble, label: "Rate calendar" },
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
          {f.isNew && <span className="ml-auto text-[10px] font-bold tracking-wider bg-orange-700 text-white rounded-full px-2 py-0.5">NEW</span>}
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

function HotelFeatures() {
  const [tab, setTab] = useState<"all" | Audience>("all");
  const shown = tab === "all" ? FEATURES : FEATURES.filter((f) => f.audience === tab);
  return (
    <section id="features" className="bg-[#F6FAFF] scroll-mt-24">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 py-16 sm:py-24">
        <div className="text-center">
          <span className="inline-flex items-center gap-2 text-[11px] font-semibold tracking-[0.16em] text-[#1558B0] bg-white border border-[#D5E7FB] rounded-full px-3 py-1">
            <span className="w-1.5 h-1.5 rounded-full bg-[#1E6FD9]" /> FEATURES
          </span>
          <h2 className="mt-4 font-[family-name:var(--font-display)] font-extrabold text-3xl sm:text-5xl tracking-[-0.03em]">Everything your hotel gets</h2>
          <p className="mt-4 text-[#5B6B82] max-w-2xl mx-auto text-base sm:text-lg leading-relaxed">
            One app for the front desk, the owner, your staff and your guests. Here is what each part does for you.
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
        <div className="mt-8 flex flex-wrap justify-center gap-2">
          {ICON_ROW.map(({ icon: Icon, label }) => (
            <span key={label} className="inline-flex items-center gap-2 h-9 px-3.5 rounded-full bg-white border border-[#D5E7FB] text-sm text-[#0B2545]">
              <Icon className="w-4 h-4 text-[#1E6FD9]" aria-hidden="true" /> {label}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}

export function HotelSection({ plans, videos = [] }: { plans: PlanCard[]; videos?: TutorialVideo[] }) {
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
              Every room, every guest.
              <span className="block text-[#1E6FD9]">One screen.</span>
            </h1>
            <p className="mt-6 text-lg text-[#5B6B82] max-w-xl leading-relaxed">
              Bookings, check-in with ID, GST bills, housekeeping and the cash drawer, with a report on your phone every night.
              Built for Indian hotels, lodges and guest houses.
            </p>
            <div className="mt-8 flex flex-col sm:flex-row gap-3">
              <a href="/hotel/register" className="px-7 py-3.5 font-semibold text-white bg-[#1E6FD9] hover:bg-[#1558B0] rounded-xl shadow-[0_10px_24px_-10px_rgba(30,111,217,0.8)] transition text-center">
                Register your hotel
              </a>
              <a href="/hotel/login" className="px-7 py-3.5 font-semibold text-[#0B2545] bg-white border border-[#CFE3F9] hover:border-[#1E6FD9] rounded-xl transition text-center">
                Hotel log in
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
                <span className="text-[11px] font-semibold tracking-[0.18em] text-[#9CC4F0] font-[family-name:var(--font-mono)]">ROOM BOARD</span>
                <span className="flex items-center gap-2 text-[11px] text-white/80 font-[family-name:var(--font-mono)]">
                  <span className="w-2 h-2 rounded-full bg-[#4ADE80] animate-pulse motion-reduce:animate-none" />
                  live
                </span>
              </div>
              <div className="-mt-2 bg-white rounded-b-2xl shadow-[0_24px_60px_-20px_rgba(11,37,69,0.35)] p-3 pt-5">
                <RoomBoardPreview />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* What's new */}
      <section aria-label="What's new" className="mx-auto max-w-6xl px-4 sm:px-6 pt-10">
        <div className="rounded-3xl border border-orange-200 bg-gradient-to-r from-orange-50 to-amber-50 px-5 py-5 sm:px-7">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <span className="text-[11px] font-bold tracking-[0.16em] bg-orange-700 text-white rounded-full px-3 py-1">NEW</span>
            <p className="font-semibold text-[#0B2545]">Less running around, no money slipping away</p>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {WHATS_NEW.map((n) => (
              <a key={n.id} href={`#feature-${n.id}`} className="inline-flex items-center h-9 px-3.5 rounded-full bg-white border border-orange-200 text-sm font-medium text-[#0B2545] hover:border-orange-400 hover:text-orange-700 transition">
                {n.label}
              </a>
            ))}
          </div>
        </div>
      </section>

      {/* How it works */}
      <section id="how" className="mx-auto max-w-6xl px-4 sm:px-6 py-16 sm:py-20 scroll-mt-24">
        <h2 className="font-[family-name:var(--font-display)] font-bold text-3xl sm:text-4xl tracking-tight text-center">How it works</h2>
        <p className="mt-3 text-[#5B6B82] text-center">From the first booking to the final bill</p>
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
      <TutorialVideos videos={videos} what="hotel" />

      <HotelFeatures />

      {/* Payments */}
      <section id="payments" className="mx-auto max-w-6xl px-4 sm:px-6 py-16 sm:py-20 scroll-mt-24">
        <h2 className="font-[family-name:var(--font-display)] font-bold text-3xl sm:text-4xl tracking-tight text-center">Get paid the way you want</h2>
        <p className="mt-3 text-[#5B6B82] text-center">Turn on any mix. Every payment lands on the guest&apos;s bill and in your reports.</p>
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
          <h2 className="mt-4 font-[family-name:var(--font-display)] font-extrabold text-3xl sm:text-5xl tracking-[-0.03em] text-center">One plan. Every hotel feature.</h2>
          <p className="mt-4 text-[#5B6B82] text-center max-w-2xl mx-auto sm:text-lg">
            Pay monthly, or save with a yearly plan. No setup fee. Hotel and restaurant are separate plans.
          </p>
          <div className="mt-10">
            <PlanCards
              plans={plans}
              cta={(plan) => (
                <a
                  href="/hotel/register"
                  className={`flex items-center justify-center gap-2 w-full px-6 py-3.5 font-semibold rounded-xl transition ${
                    plan.yearly ? "bg-white text-[#0F2E57] hover:bg-[#E8F3FE]" : "bg-[#1E6FD9] text-white hover:bg-[#1558B0]"
                  }`}
                >
                  Get started with {plan.displayName} <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </a>
              )}
            />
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
            <h2 className="font-[family-name:var(--font-display)] font-bold text-3xl tracking-tight">Set up your rooms tonight. Take your first booking tomorrow.</h2>
            <p className="mt-2 text-white">Add room types and numbers, invite your staff, and you are ready.</p>
          </div>
          <a href="/hotel/register" className="shrink-0 px-7 py-3.5 font-semibold text-[#1558B0] bg-white hover:bg-[#E8F3FE] rounded-xl transition text-center">
            Register your hotel
          </a>
        </div>
      </section>
    </>
  );
}
