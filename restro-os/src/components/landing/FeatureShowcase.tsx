"use client";

import { useState } from "react";
import {
  Armchair, BadgePercent, BarChart3, BellRing, BookOpen, CalendarCheck, CalendarClock, Check, ChefHat, CirclePlus, Crown, Gift, Hand,
  FileSpreadsheet, IndianRupee, Languages, Layers, LayoutDashboard, MessageCircle, Package, Printer, QrCode, ReceiptText, Smartphone, Star,
  Store, Timer, UserCog, UserRoundCheck, Users, WifiOff, type LucideIcon,
} from "lucide-react";

// Landing ka Features section — bento grid, har card mein us feature ka chhota "live" preview (HTML, photo nahi)
// Palette: navy #0F2E57 · ink #0B2545 · slate #5B6B82 · blue #1E6FD9 · sky #E8F3FE · ice #F6FAFF

type Audience = "counter" | "kitchen" | "owner" | "guests";
type Size = "wide" | "half" | "third";

interface Feature {
  id: string;
  audience: Audience;
  size: Size;
  dark?: boolean;
  icon: LucideIcon;
  title: string;
  text: string;
  points: string[];
  Preview: () => React.ReactElement;
  // Naya feature — card pe "NEW" badge, hero ki "What's new" patti se link
  isNew?: boolean;
}

const LABEL: Record<Audience, string> = {
  counter: "For the counter",
  kitchen: "For the kitchen",
  owner: "For the owner",
  guests: "For guests",
};

const TABS: { key: "all" | Audience; label: string }[] = [
  { key: "all", label: "All" },
  { key: "counter", label: "Counter" },
  { key: "kitchen", label: "Kitchen" },
  { key: "owner", label: "Owner" },
  { key: "guests", label: "Guests" },
];

const SPAN: Record<Size, string> = {
  wide: "md:col-span-2 lg:col-span-4",
  half: "md:col-span-1 lg:col-span-3",
  third: "md:col-span-1 lg:col-span-2",
};

// ---------- chhote building blocks ----------

// India ka veg / non-veg nishan
function FoodMark({ veg = true }: { veg?: boolean }) {
  return (
    <span className={`inline-flex w-3.5 h-3.5 shrink-0 items-center justify-center border-[1.5px] rounded-[3px] ${veg ? "border-green-600" : "border-red-600"}`}>
      {veg ? (
        <span className="w-1.5 h-1.5 rounded-full bg-green-600" />
      ) : (
        <span className="w-0 h-0 border-l-[3.5px] border-r-[3.5px] border-b-[6px] border-l-transparent border-r-transparent border-b-red-600" />
      )}
    </span>
  );
}

function Pill({ children, tone }: { children: React.ReactNode; tone: "amber" | "green" | "blue" | "red" | "gray" }) {
  const t = {
    amber: "bg-amber-100 text-amber-800",
    green: "bg-emerald-100 text-emerald-700",
    blue: "bg-[#E8F3FE] text-[#1558B0]",
    red: "bg-red-100 text-red-700",
    gray: "bg-gray-100 text-gray-600",
  }[tone];
  return <span className={`text-[10px] font-semibold rounded-full px-2 py-0.5 ${t}`}>{children}</span>;
}

// Preview ka halka neela frame
function Stage({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div aria-hidden className={`rounded-2xl bg-[#EEF5FE] p-4 sm:p-5 flex items-center justify-center select-none ${className}`}>
      {children}
    </div>
  );
}

function PhoneFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="w-[220px] rounded-[26px] bg-[#0B2545] p-[6px] shadow-[0_20px_40px_-18px_rgba(11,37,69,0.55)]">
      <div className="rounded-[21px] bg-white overflow-hidden">{children}</div>
    </div>
  );
}

// ---------- previews ----------

function MenuPhone() {
  return (
    <Stage className="h-full min-h-[280px]">
      <PhoneFrame>
        <div className="bg-[#0F2E57] text-white px-3.5 pt-3 pb-2.5">
          <p className="text-[9px] tracking-wider text-white/60">TABLE 7</p>
          <p className="text-[13px] font-bold">Today&apos;s menu</p>
        </div>
        <div className="flex gap-1.5 px-3 pt-2.5">
          <span className="text-[9px] font-semibold bg-[#1E6FD9] text-white rounded-full px-2 py-0.5">Starters</span>
          <span className="text-[9px] bg-gray-100 rounded-full px-2 py-0.5">Mains</span>
          <span className="text-[9px] bg-gray-100 rounded-full px-2 py-0.5">Drinks</span>
        </div>
        <div className="px-3 py-2 space-y-2">
          {[
            { n: "Paneer Tikka", s: "Half · Full", veg: true, c: "from-orange-300 to-red-400", add: "ADD" },
            { n: "Chicken 65", s: "+ Extra dip", veg: false, c: "from-red-300 to-amber-500", add: "− 2 +" },
          ].map((d) => (
            <div key={d.n} className="flex items-center gap-2">
              <span className={`w-9 h-9 rounded-lg bg-gradient-to-br ${d.c} shrink-0`} />
              <div className="flex-1 min-w-0">
                <p className="text-[10.5px] font-semibold flex items-center gap-1"><FoodMark veg={d.veg} /> {d.n}</p>
                <p className="text-[9px] text-gray-500">{d.s}</p>
              </div>
              <span className={`text-[9px] font-bold rounded-md px-2 py-1 ${d.add === "ADD" ? "border border-[#1E6FD9] text-[#1E6FD9]" : "bg-[#1E6FD9] text-white"}`}>{d.add}</span>
            </div>
          ))}
          <div className="flex items-center gap-2">
            <span className="w-9 h-9 rounded-lg bg-gray-200 shrink-0" />
            <div className="flex-1">
              <p className="text-[10.5px] font-semibold text-gray-600 flex items-center gap-1"><span className="opacity-50 flex"><FoodMark /></span> Hara Bhara Kebab</p>
              <p className="text-[9px] text-gray-600">Sold out</p>
            </div>
          </div>
        </div>
        <div className="mx-3 mb-3 rounded-lg bg-[#1E6FD9] text-white text-[10px] font-semibold flex justify-between px-3 py-2">
          <span>3 items</span><span>Place order →</span>
        </div>
      </PhoneFrame>
    </Stage>
  );
}

function LiveOrders() {
  const rows = [
    { t: "T4", title: "New order · 3 items", sub: "Just now", tag: <span className="text-[10px] font-semibold bg-[#1E6FD9] text-white rounded-md px-2.5 py-1">Accept</span>, hot: true },
    { t: "T9", title: "Preparing · 5 items", sub: "4 min ago", tag: <Pill tone="amber">Cooking</Pill> },
    { t: "T2", title: "Ready to serve · 2 items", sub: "9 min ago", tag: <Pill tone="green">Ready</Pill> },
  ];
  return (
    <div aria-hidden className="space-y-2 select-none">
      {rows.map((r) => (
        <div key={r.t} className={`flex items-center gap-3 rounded-xl px-3 py-2.5 ${r.hot ? "bg-white text-[#0B2545] ring-2 ring-orange-300" : "bg-white/10 text-white"}`}>
          <span className={`w-8 h-8 rounded-lg text-[11px] font-bold flex items-center justify-center ${r.hot ? "bg-orange-100 text-orange-700" : "bg-white/15"}`}>{r.t}</span>
          <div className="flex-1 min-w-0">
            <p className="text-[12px] font-semibold truncate">{r.title}</p>
            <p className={`text-[10px] ${r.hot ? "text-gray-500" : "text-white/60"}`}>{r.sub}</p>
          </div>
          {r.tag}
        </div>
      ))}
    </div>
  );
}

function WelcomeSocial() {
  const icons = [
    { c: "bg-gradient-to-tr from-[#F58529] via-[#DD2A7B] to-[#8134AF]", l: "Instagram" },
    { c: "bg-[#1877F2]", l: "Facebook" },
    { c: "bg-[#25D366]", l: "WhatsApp" },
    { c: "bg-white border border-gray-200", l: "Review" },
  ];
  return (
    <Stage>
      <div className="w-full max-w-[230px] rounded-2xl bg-white shadow-sm p-4 text-center">
        <span className="mx-auto w-11 h-11 rounded-full bg-[#1E6FD9] text-white font-bold flex items-center justify-center">S</span>
        <p className="mt-1.5 text-[12px] font-bold">Spice Garden</p>
        <p className="text-[9px] text-gray-500">Table T4</p>
        <div className="mt-2.5 rounded-xl bg-[#1E6FD9] text-white text-[11px] font-bold py-2.5">View Menu &amp; Order</div>
        <div className="mt-3 flex justify-center gap-2.5">
          {icons.map((i) => (
            <div key={i.l} className="flex flex-col items-center gap-0.5">
              <span className={`w-8 h-8 rounded-full flex items-center justify-center ${i.c}`}>
                {i.l === "Review" ? <Star className="w-4 h-4 text-amber-500 fill-amber-400" /> : <span className="w-3 h-3 rounded-[4px] border-2 border-white" />}
              </span>
              <span className="text-[8px] text-gray-600">{i.l}</span>
            </div>
          ))}
        </div>
      </div>
    </Stage>
  );
}

function StampCardPreview() {
  return (
    <Stage>
      <div className="w-full max-w-[240px] rounded-2xl bg-gradient-to-br from-[#1E6FD9] to-[#1558B0] text-white p-4 shadow-md">
        <div className="flex justify-between text-[12px] font-bold"><span>☕ Coffee Card</span><span className="text-white/80 font-medium">3/5</span></div>
        <div className="mt-2.5 flex gap-1.5">
          {[1, 2, 3, 4, 5].map((i) => (
            <span key={i} className={`w-8 h-8 rounded-full flex items-center justify-center text-sm ${i <= 3 ? "bg-white" : "border border-dashed border-white/50 bg-white/10"}`}>{i <= 3 ? "☕" : ""}</span>
          ))}
        </div>
        <p className="mt-2.5 text-[11px]">2 more stamps for <b>Free Coffee</b></p>
        <p className="mt-1.5 text-[9.5px] bg-white/15 rounded-md px-2 py-1">12 days left — visit before 14 Oct</p>
      </div>
    </Stage>
  );
}

function TrackingPreview() {
  const steps = ["Accepted", "Preparing", "Ready", "Served"];
  return (
    <Stage>
      <div className="w-full max-w-[260px] rounded-2xl bg-white shadow-sm p-4">
        <div className="flex justify-between text-[11px] font-semibold"><span>Your order · Table 7</span><span className="text-[#1E6FD9]">Live</span></div>
        <div className="mt-3.5 flex items-center">
          {steps.map((s, i) => (
            <div key={s} className="flex items-center flex-1 last:flex-none">
              <span className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${i < 2 ? "bg-[#1E6FD9] text-white" : i === 2 ? "border-2 border-orange-400 bg-white" : "border-2 border-gray-200 bg-white"}`}>
                {i < 2 && <Check className="w-3 h-3" strokeWidth={3} />}
              </span>
              {i < steps.length - 1 && <span className={`h-[2px] flex-1 ${i < 1 ? "bg-[#1E6FD9]" : "bg-gray-200"}`} />}
            </div>
          ))}
        </div>
        <div className="mt-1.5 flex justify-between text-[8.5px] text-gray-500">
          {steps.map((s, i) => <span key={s} className={i === 2 ? "text-orange-600 font-semibold" : ""}>{s}</span>)}
        </div>
      </div>
    </Stage>
  );
}

function NewOrderPreview() {
  const items = [
    { n: "Masala Dosa", p: 120, q: 2 },
    { n: "Veg Biryani", p: 220, q: 0 },
    { n: "Cold Coffee", p: 90, q: 1 },
    { n: "Butter Naan", p: 40, q: 4 },
  ];
  return (
    <Stage>
      <div className="w-full max-w-[340px] rounded-2xl bg-white shadow-sm p-3.5">
        <div className="flex justify-between items-center mb-2.5">
          <p className="text-[12px] font-bold">New Order · Table T3</p>
          <Pill tone="blue">Walk-in</Pill>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {items.map((i) => (
            <div key={i.n} className={`relative rounded-lg border-2 p-2 ${i.q ? "border-[#1E6FD9]" : "border-gray-100"}`}>
              <p className="text-[10.5px] font-semibold flex items-center gap-1"><FoodMark /> {i.n}</p>
              <p className="text-[9.5px] text-gray-500 mt-0.5">₹{i.p}</p>
              {i.q > 0 && <span className="absolute top-1.5 right-1.5 bg-[#1E6FD9] text-white text-[9px] font-bold rounded-full w-4 h-4 flex items-center justify-center">{i.q}</span>}
            </div>
          ))}
        </div>
        <div className="mt-2.5 rounded-lg bg-[#1E6FD9] text-white text-[10.5px] font-semibold flex justify-between px-3 py-2">
          <span>7 items</span><span>Send to kitchen →</span>
        </div>
      </div>
    </Stage>
  );
}

function FloorPreview() {
  const tables = [
    { t: "T1", busy: true, m: "32m", r: "₹840" },
    { t: "T2" },
    { t: "T3", busy: true, m: "8m", r: "₹260" },
    { t: "T4" },
    { t: "T5", busy: true, m: "54m", r: "₹1,920" },
    { t: "T6" },
  ];
  return (
    <Stage>
      <div className="w-full max-w-[320px]">
        <div className="flex gap-2 mb-2.5">
          <Pill tone="amber">3 busy</Pill>
          <Pill tone="green">3 free</Pill>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {tables.map((x) => (
            <div key={x.t} className={`rounded-xl border-2 p-2 text-center ${x.busy ? "bg-amber-50 border-amber-300" : "bg-white border-emerald-200"}`}>
              <p className="text-[12px] font-bold">{x.t}</p>
              {x.busy ? (
                <p className="text-[9px] text-amber-900 leading-tight">Busy · {x.m}<br /><b>{x.r}</b></p>
              ) : (
                <p className="text-[9px] text-emerald-700 font-medium">Free</p>
              )}
            </div>
          ))}
        </div>
      </div>
    </Stage>
  );
}

function KotPreview() {
  return (
    <Stage>
      <div className="w-full max-w-[250px] bg-white rounded-md shadow-sm p-3.5 -rotate-1 font-[family-name:var(--font-mono)]">
        <div className="flex justify-between text-[12px] font-bold"><span>Table 7</span><span className="text-[9.5px] font-normal text-gray-500">KOT · 8:42 PM</span></div>
        <div className="border-t border-dashed border-gray-300 my-2" />
        <div className="space-y-1.5 text-[11px]">
          <div className="flex justify-between items-center"><span>2 × Paneer Tikka</span><Pill tone="amber">Cooking</Pill></div>
          <div className="flex justify-between items-center"><span>1 × Dal Makhani</span><Pill tone="green">Ready</Pill></div>
          <p className="text-[9.5px] text-gray-500">+ Butter naan × 3</p>
        </div>
        <p className="mt-2 text-[10px] font-semibold text-orange-800 bg-orange-50 border border-orange-200 rounded px-2 py-1">Note: Less spicy</p>
      </div>
    </Stage>
  );
}

function BillPreview() {
  const rows: [string, string, string?][] = [
    ["Subtotal", "₹1,240.00"],
    ["Discount 10%", "− ₹124.00", "text-emerald-700"],
    ["CGST 2.5%", "₹27.90"],
    ["SGST 2.5%", "₹27.90"],
  ];
  return (
    <Stage>
      <div className="w-full max-w-[250px] bg-white rounded-md shadow-sm p-3.5 font-[family-name:var(--font-mono)]">
        <p className="text-center text-[11px] font-bold">Tax invoice · Table 7</p>
        <div className="border-t border-dashed border-gray-300 my-2" />
        <div className="space-y-1 text-[10px]">
          {rows.map(([a, b, c]) => <div key={a} className={`flex justify-between ${c || ""}`}><span>{a}</span><span>{b}</span></div>)}
        </div>
        <div className="border-t border-dashed border-gray-300 my-2" />
        <div className="flex justify-between items-end">
          <div className="text-[12px] font-bold">Total<br /><span className="text-[14px]">₹1,171.80</span></div>
          <div className="text-center">
            <div className="w-12 h-12 grid grid-cols-5 gap-[2px] p-1 border border-gray-300 rounded">
              {Array.from({ length: 25 }, (_, i) => <span key={i} className={[0, 1, 3, 5, 7, 8, 11, 12, 13, 16, 18, 19, 21, 23, 24].includes(i) ? "bg-[#0B2545]" : "bg-transparent"} />)}
            </div>
            <p className="text-[7.5px] text-gray-500 mt-0.5">Scan to pay</p>
          </div>
        </div>
      </div>
    </Stage>
  );
}

function PaymentPreview() {
  return (
    <Stage>
      <div className="w-full max-w-[250px]">
        <div className="rounded-2xl bg-white shadow-sm p-3.5">
          <div className="flex justify-between items-baseline"><span className="text-[10px] text-gray-500">Amount due</span><span className="text-[17px] font-bold">₹1,230</span></div>
          <div className="mt-2 grid grid-cols-3 gap-1.5 text-[10px] text-center">
            <span className="rounded-lg border-2 border-[#1E6FD9] text-[#1E6FD9] font-semibold py-1.5">UPI</span>
            <span className="rounded-lg border py-1.5">Card</span>
            <span className="rounded-lg border py-1.5">Cash</span>
          </div>
          <div className="mt-2 rounded-lg bg-[#1E6FD9] text-white text-[10.5px] font-semibold text-center py-2">Pay ₹1,230</div>
        </div>
        <p className="mt-2 mx-auto w-fit text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-full px-2.5 py-1 flex items-center gap-1">
          <Check className="w-3 h-3" strokeWidth={3} /> Payment received · Table 7
        </p>
      </div>
    </Stage>
  );
}

function InventoryPreview() {
  const items = [
    { n: "Paneer", q: "2 kg", pct: 15, low: true },
    { n: "Milk", q: "18 L", pct: 70 },
    { n: "Basmati rice", q: "24 kg", pct: 55 },
  ];
  return (
    <Stage>
      <div className="w-full max-w-[320px] rounded-2xl bg-white shadow-sm p-3.5">
        <p className="text-[10.5px] font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg px-2.5 py-1.5 mb-2.5">⚠ Paneer is low — 2 kg left</p>
        <div className="space-y-2">
          {items.map((i) => (
            <div key={i.n}>
              <div className="flex justify-between text-[10.5px]"><span className="font-medium">{i.n}</span><span className={i.low ? "text-red-600 font-semibold" : "text-gray-500"}>{i.q}</span></div>
              <div className="mt-1 h-1.5 rounded-full bg-gray-100"><div className={`h-full rounded-full ${i.low ? "bg-red-500" : "bg-[#1E6FD9]"}`} style={{ width: `${i.pct}%` }} /></div>
            </div>
          ))}
        </div>
      </div>
    </Stage>
  );
}

function AttendancePreview() {
  const days = ["P", "P", "½", "P", "A", "P", "Off", "P", "P", "L", "P", "P", "P", "Off"];
  const tone: Record<string, string> = { P: "bg-emerald-700 text-white", A: "bg-red-600 text-white", "½": "bg-amber-700 text-white", L: "bg-sky-700 text-white", Off: "bg-gray-200 text-gray-600" };
  return (
    <Stage>
      <div className="w-full max-w-[320px] rounded-2xl bg-white shadow-sm p-3.5">
        <div className="flex justify-between text-[11px] font-semibold"><span>Ravi · Cook</span><span className="text-gray-500 font-normal">October</span></div>
        <div className="mt-2 grid grid-cols-7 gap-1">
          {days.map((d, i) => <span key={i} className={`h-6 rounded-md text-[9px] font-bold flex items-center justify-center ${tone[d]}`}>{d}</span>)}
        </div>
        <div className="mt-2.5 flex justify-between items-center text-[10.5px] border-t pt-2">
          <span className="text-gray-500">Salary this month</span><span className="font-bold">₹14,200</span>
        </div>
      </div>
    </Stage>
  );
}

function RolesPreview() {
  const roles = [
    { r: "Owner", d: "Everything", c: "bg-[#0F2E57] text-white" },
    { r: "Manager", d: "Menu, staff, reports", c: "bg-[#E8F3FE] text-[#1558B0]" },
    { r: "Cashier", d: "Billing, orders", c: "bg-emerald-50 text-emerald-700" },
    { r: "Kitchen", d: "KOT screen", c: "bg-amber-50 text-amber-800" },
    { r: "Waiter", d: "Take orders", c: "bg-violet-50 text-violet-700" },
  ];
  return (
    <Stage>
      <div className="w-full max-w-[250px] space-y-1.5">
        {roles.map((x) => (
          <div key={x.r} className="flex items-center justify-between rounded-lg bg-white px-2.5 py-1.5 shadow-sm">
            <span className={`text-[10px] font-semibold rounded-full px-2 py-0.5 ${x.c}`}>{x.r}</span>
            <span className="text-[9.5px] text-gray-500">{x.d}</span>
          </div>
        ))}
      </div>
    </Stage>
  );
}

function MenuManagePreview() {
  const rows = [
    { n: "Paneer Butter Masala", p: "₹260", on: true, c: "from-orange-300 to-red-400" },
    { n: "Veg Manchurian", p: "₹180", on: false, c: "from-amber-200 to-orange-400" },
  ];
  return (
    <Stage>
      <div className="w-full max-w-[260px] space-y-2">
        {rows.map((r) => (
          <div key={r.n} className="rounded-xl bg-white shadow-sm p-2.5 flex items-center gap-2">
            <span className={`w-10 h-10 rounded-lg bg-gradient-to-br ${r.c} shrink-0`} />
            <div className="flex-1 min-w-0">
              <p className="text-[10.5px] font-semibold flex items-center gap-1 truncate"><FoodMark /> {r.n}</p>
              <p className="text-[10px] text-gray-500">{r.p} · Half / Full</p>
            </div>
            <span className={`text-[9px] font-semibold rounded-md px-1.5 py-1 ${r.on ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-700"}`}>{r.on ? "Available" : "Sold out"}</span>
          </div>
        ))}
      </div>
    </Stage>
  );
}

function CustomersPreview() {
  const rows = [
    { n: "Priya S.", v: 14, s: "₹9,860" },
    { n: "Rahul M.", v: 9, s: "₹6,120" },
    { n: "Anjali K.", v: 6, s: "₹3,480" },
  ];
  return (
    <Stage>
      <div className="w-full max-w-[250px] rounded-2xl bg-white shadow-sm divide-y">
        {rows.map((r, i) => (
          <div key={r.n} className="flex items-center gap-2 px-3 py-2">
            <span className="w-6 h-6 rounded-full bg-[#E8F3FE] text-[#1558B0] text-[9px] font-bold flex items-center justify-center">{i + 1}</span>
            <span className="flex-1 text-[10.5px] font-medium">{r.n}</span>
            <span className="text-[9.5px] text-gray-500">{r.v} visits</span>
            <span className="text-[10.5px] font-semibold">{r.s}</span>
          </div>
        ))}
      </div>
    </Stage>
  );
}

function DashboardPreview() {
  const stats = [
    { l: "Today's orders", v: "48", c: "bg-[#E8F3FE] text-[#1558B0]" },
    { l: "Collected", v: "₹18,420", c: "bg-emerald-50 text-emerald-700" },
    { l: "In kitchen", v: "5", c: "bg-amber-50 text-amber-700" },
    { l: "Open tables", v: "7", c: "bg-violet-50 text-violet-700" },
  ];
  const bars = [30, 45, 38, 60, 52, 80, 70];
  return (
    <Stage className="h-full">
      <div className="w-full max-w-[360px]">
        <div className="grid grid-cols-2 gap-2">
          {stats.map((s) => (
            <div key={s.l} className="rounded-xl bg-white shadow-sm p-2.5">
              <span className={`text-[9px] font-semibold rounded-full px-1.5 py-0.5 ${s.c}`}>{s.l}</span>
              <p className="mt-1.5 text-[15px] font-bold">{s.v}</p>
            </div>
          ))}
        </div>
        <div className="mt-2 rounded-xl bg-white shadow-sm p-2.5">
          <p className="text-[9.5px] text-gray-500 mb-1.5">Sales this week</p>
          <div className="flex items-end gap-1.5 h-12">
            {bars.map((h, i) => <span key={i} className={`flex-1 rounded-t ${i === 5 ? "bg-[#1E6FD9]" : "bg-[#BFD9F7]"}`} style={{ height: `${h}%` }} />)}
          </div>
        </div>
      </div>
    </Stage>
  );
}

function QrCardPreview() {
  return (
    <Stage>
      <div className="w-[150px] rounded-2xl bg-white shadow-md p-3 text-center border border-[#D5E7FB]">
        <p className="text-[10px] font-bold text-[#1558B0]">SCAN TO ORDER</p>
        <div className="mx-auto my-2 w-20 h-20 grid grid-cols-7 gap-[2px] p-1.5 border-2 border-[#0B2545] rounded-lg">
          {Array.from({ length: 49 }, (_, i) => (
            <span key={i} className={(i * 7 + (i % 5) * 3) % 3 === 0 || [0, 1, 7, 8, 5, 6, 12, 13, 35, 36, 42, 43].includes(i) ? "bg-[#0B2545]" : ""} />
          ))}
        </div>
        <p className="text-[12px] font-bold">Table 4</p>
        <p className="text-[8.5px] text-gray-500">Order &amp; pay from your phone</p>
      </div>
    </Stage>
  );
}

// ---------- naye features ke previews ----------

function OffersPreview() {
  return (
    <Stage className="h-full min-h-[260px]">
      <div className="w-full max-w-[300px] space-y-2">
        <div className="rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 text-white px-3 py-2.5 shadow-sm">
          <p className="text-[12px] font-bold">Happy Hour · 10% off</p>
          <p className="text-[9.5px] text-white/90">Mon–Fri · 3 PM – 5 PM · applied automatically</p>
        </div>
        <div className="rounded-xl bg-white shadow-sm p-3 text-[10.5px] space-y-1">
          <div className="flex justify-between"><span className="text-gray-500">Subtotal</span><span>₹840.00</span></div>
          <div className="flex justify-between text-emerald-700 font-semibold"><span>Happy Hour offer</span><span>− ₹84.00</span></div>
          <div className="flex justify-between font-bold border-t pt-1"><span>Total</span><span>₹756.00</span></div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Pill tone="green">● Live now</Pill>
          <Pill tone="blue">Weekend 15%</Pill>
          <Pill tone="gray">₹50 off on ₹500+</Pill>
        </div>
      </div>
    </Stage>
  );
}

function CombosPreview() {
  return (
    <Stage>
      <div className="w-full max-w-[250px] space-y-2">
        <div className="rounded-xl bg-white shadow-sm p-3 border border-orange-200">
          <p className="text-[10px] text-gray-500">29% of tables order these together</p>
          <p className="text-[11.5px] font-bold mt-0.5">Paneer Tikka + Lassi + 2 Roti</p>
          <p className="text-[11px] mt-1"><span className="text-gray-600 line-through mr-1">₹329</span><b>₹299</b> <Pill tone="blue">Combo</Pill></p>
        </div>
        <div className="rounded-xl bg-white shadow-sm px-3 py-2 flex items-center gap-2 border border-amber-200">
          <span className="w-7 h-7 rounded-lg bg-gradient-to-br from-amber-700 to-amber-900 shrink-0" />
          <div className="flex-1 min-w-0">
            <p className="text-[8.5px] font-semibold text-amber-700 tracking-wide">GOES WELL WITH</p>
            <p className="text-[10.5px] font-semibold truncate">Brownie · ₹79</p>
          </div>
          <span className="text-[9.5px] font-bold bg-amber-700 text-white rounded-md px-2 py-1">+ Add</span>
        </div>
      </div>
    </Stage>
  );
}

function MemberPreview() {
  return (
    <Stage>
      <div className="w-full max-w-[240px] space-y-2">
        <div className="rounded-xl bg-white shadow-sm p-3">
          <p className="text-[11.5px] font-bold">👋 Welcome back, Rahul!</p>
          <p className="text-[10px] text-gray-600 mt-0.5">Your usual: <b>Cold Coffee + Sandwich</b></p>
          <div className="mt-2 rounded-lg bg-amber-700 text-white text-[10px] font-semibold text-center py-1.5">Order again</div>
        </div>
        <div className="rounded-xl bg-gradient-to-r from-amber-100 to-yellow-50 border border-amber-200 px-3 py-2">
          <p className="text-[11px] font-bold text-amber-900">⭐ Gold member · 10% off</p>
          <p className="text-[9px] text-amber-800">13 more visits to Platinum</p>
        </div>
      </div>
    </Stage>
  );
}

function CallStaffPreview() {
  const buttons: [string, string][] = [["✋", "Call waiter"], ["💧", "Water"], ["🧾", "Bring bill"]];
  return (
    <Stage>
      <div className="w-full max-w-[250px] space-y-2.5">
        <div className="grid grid-cols-3 gap-1.5">
          {buttons.map(([i, l], k) => (
            <div key={l} className={`rounded-xl border text-center py-2 ${k === 2 ? "bg-amber-50 border-amber-300" : "bg-white border-gray-200"}`}>
              <p className="text-[13px] leading-none">{i}</p>
              <p className="text-[9px] font-semibold mt-1">{l}</p>
            </div>
          ))}
        </div>
        <div className="rounded-xl bg-amber-50 border-2 border-amber-300 px-2.5 py-2 flex items-center gap-2 shadow-sm">
          <span className="w-7 h-7 rounded-lg bg-amber-400 text-white text-[12px] flex items-center justify-center">🧾</span>
          <p className="flex-1 text-[10.5px] font-bold">Table 4 — Bill requested</p>
          <span className="text-[9px] font-bold bg-emerald-700 text-white rounded-md px-2 py-1">Done</span>
        </div>
      </div>
    </Stage>
  );
}

function KitchenVoicePreview() {
  return (
    <div aria-hidden className="space-y-2 select-none">
      <div className="rounded-xl bg-white text-[#0B2545] p-3 ring-2 ring-red-400">
        <div className="flex justify-between items-center">
          <span className="text-[12px] font-bold">KOT #21 · T2</span>
          <span className="text-[9px] font-bold bg-red-600 text-white rounded-full px-2 py-0.5">Late · 17 min</span>
        </div>
        <p className="text-[9px] font-bold text-orange-700 mt-1.5">EXTRA ORDER · ROUND 2</p>
        <p className="text-[11px] font-semibold">3 × Roti</p>
        <p className="text-[9px] text-gray-500">Already at this table: Paneer Sabzi, 2 Roti</p>
      </div>
      <div className="rounded-xl bg-white/10 text-white px-3 py-2 text-[10.5px] flex items-center gap-2">
        <span className="text-[14px]">🔊</span> &ldquo;नया ऑर्डर, टेबल चार…&rdquo;
      </div>
    </div>
  );
}

function HindiPreview() {
  return (
    <Stage>
      <PhoneFrame>
        <div className="px-3 pt-3 flex justify-end">
          <span className="flex rounded-full border text-[8.5px] font-semibold overflow-hidden">
            <span className="px-2 py-0.5">English</span>
            <span className="px-2 py-0.5 bg-[#1E6FD9] text-white">हिंदी</span>
          </span>
        </div>
        <div className="px-3 py-2 space-y-2">
          <div>
            <p className="text-[11px] font-semibold flex items-center gap-1"><FoodMark /> पनीर टिक्का <span className="text-[9px]">🌶️🌶️</span></p>
            <p className="text-[8.5px] text-gray-500">तंदूर में सिका, मसालेदार</p>
          </div>
          <div className="flex flex-wrap gap-1">
            {["Less spicy", "No onion", "Jain"].map((n, i) => (
              <span key={n} className={`text-[8.5px] rounded-full px-2 py-0.5 border ${i === 1 ? "bg-[#1E6FD9] border-[#1E6FD9] text-white" : "border-gray-300"}`}>{n}</span>
            ))}
          </div>
          <span className="inline-block text-[8.5px] font-bold uppercase bg-purple-100 text-purple-700 rounded px-1.5 py-0.5">Chef&apos;s special</span>
        </div>
        <div className="mx-3 mb-3 rounded-lg bg-[#1E6FD9] text-white text-[10px] font-semibold text-center py-1.5">Add to cart</div>
      </PhoneFrame>
    </Stage>
  );
}

function WhatsAppBillPreview() {
  return (
    <Stage>
      <div className="w-full max-w-[250px] rounded-2xl bg-[#E5DDD5] p-2.5">
        <div className="ml-auto max-w-[210px] rounded-lg rounded-tr-none bg-[#DCF8C6] px-2.5 py-2 shadow-sm">
          <p className="text-[10px]">Hi Rahul! Thank you for dining at Spice Garden. Your bill INV-0123 (₹1,172):</p>
          <p className="text-[10px] text-[#1558B0] underline mt-0.5">aadant28.in/bill/…</p>
          <p className="text-right text-[8px] text-gray-500 mt-0.5">9:41 PM ✓✓</p>
        </div>
        <div className="mt-2 rounded-lg bg-white px-2.5 py-2 text-[9.5px] font-[family-name:var(--font-mono)]">
          <div className="flex justify-between"><span>Subtotal</span><span>₹1,240</span></div>
          <div className="flex justify-between text-emerald-700"><span>Offer</span><span>− ₹124</span></div>
          <div className="flex justify-between font-bold border-t border-dashed mt-1 pt-1"><span>Total</span><span>₹1,171.80</span></div>
        </div>
      </div>
    </Stage>
  );
}

function InsightsPreview() {
  const bars = [22, 30, 26, 34, 40, 92, 60];
  const days = ["S", "M", "T", "W", "T", "F", "S"];
  return (
    <Stage className="h-full">
      <div className="w-full max-w-[360px] grid grid-cols-2 gap-2">
        <div className="col-span-2 rounded-xl bg-white shadow-sm p-2.5">
          <p className="text-[10px] font-semibold text-emerald-700">↑ Cold Coffee sells 34% more on Fridays</p>
          <div className="mt-2 flex items-end gap-1.5 h-12">
            {bars.map((h, i) => <span key={i} className={`flex-1 rounded-t ${i === 5 ? "bg-[#1E6FD9]" : "bg-[#BFD9F7]"}`} style={{ height: `${h}%` }} />)}
          </div>
          <div className="flex justify-between text-[8px] text-gray-600 mt-0.5">{days.map((d, i) => <span key={i}>{d}</span>)}</div>
        </div>
        <div className="rounded-xl bg-white shadow-sm p-2.5">
          <p className="text-[9px] text-gray-500">Today&apos;s sales</p>
          <p className="text-[14px] font-bold">₹18,450</p>
          <p className="text-[8.5px] text-emerald-700 font-semibold">+12% vs last Monday</p>
        </div>
        <div className="rounded-xl bg-teal-50 p-2.5">
          <p className="text-[9px] text-teal-800">Prep for tomorrow</p>
          <p className="text-[14px] font-bold">~52 orders</p>
          <p className="text-[8.5px] text-teal-800">Paneer ~14 · Roti ~60</p>
        </div>
      </div>
    </Stage>
  );
}

function WinBackPreview() {
  const rows: [string, string, boolean][] = [["Rahul S.", "41 days ago", false], ["Priya K.", "55 days ago", true]];
  return (
    <Stage>
      <div className="w-full max-w-[250px] rounded-2xl bg-white shadow-sm divide-y">
        {rows.map(([n, d, sent]) => (
          <div key={n} className="flex items-center gap-2 px-3 py-2">
            <div className="flex-1 min-w-0">
              <p className="text-[10.5px] font-semibold">{n}</p>
              <p className="text-[9px] text-gray-500">Last visit {d}</p>
            </div>
            {sent ? (
              <span className="text-[9px] font-semibold text-emerald-700">✓ Sent</span>
            ) : (
              <span className="text-[9px] font-bold bg-[#075E54] text-white rounded-md px-2 py-1">Send</span>
            )}
          </div>
        ))}
        <p className="px-3 py-2 text-[9px] text-gray-600">&ldquo;Hi Rahul! We miss you — 10% off this week.&rdquo;</p>
      </div>
    </Stage>
  );
}

function ReservationsPreview() {
  const rows = [
    { t: "7:30 PM", n: "Sharma · 4 guests", note: "Birthday · T6", tag: <Pill tone="blue">Booked</Pill> },
    { t: "8:00 PM", n: "Neha · 2 guests", note: "Window seat", tag: <Pill tone="green">Seated</Pill> },
  ];
  return (
    <Stage className="h-full min-h-[260px]">
      <div className="w-full max-w-[340px] grid grid-cols-2 gap-2">
        <div className="rounded-xl bg-white shadow-sm p-3 space-y-2">
          <p className="text-[9px] font-semibold tracking-wider text-gray-500">TONIGHT</p>
          {rows.map((r) => (
            <div key={r.t} className="space-y-0.5">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[10.5px] font-bold">{r.t}</span>
                {r.tag}
              </div>
              <p className="text-[10px] font-medium">{r.n}</p>
              <p className="text-[9px] text-gray-500">{r.note}</p>
            </div>
          ))}
        </div>
        <div className="rounded-xl bg-white shadow-sm p-3 space-y-2">
          <p className="text-[9px] font-semibold tracking-wider text-gray-500">WAITLIST</p>
          {[
            { n: "Rahul · 3", w: "12 min" },
            { n: "Priya · 5", w: "4 min" },
          ].map((w, i) => (
            <div key={w.n} className="space-y-1">
              <p className="text-[10px] font-medium">{i + 1}. {w.n}</p>
              <p className="text-[9px] text-gray-500">Waiting {w.w}</p>
              {i === 0 && <span className="inline-block text-[9px] font-bold bg-[#075E54] text-white rounded-md px-1.5 py-0.5">Table ready →</span>}
            </div>
          ))}
        </div>
      </div>
    </Stage>
  );
}

function OfflinePreview() {
  return (
    <Stage className="bg-white/5">
      <div className="w-full max-w-[240px] space-y-2">
        <div className="rounded-xl bg-amber-400 text-[#0B2545] px-3 py-2 flex items-center gap-2">
          <WifiOff className="w-3.5 h-3.5" aria-hidden="true" />
          <span className="text-[10.5px] font-bold">No internet · 3 orders saved</span>
        </div>
        <div className="rounded-xl bg-white text-[#0B2545] shadow-sm p-3 text-[10px] space-y-1 font-[family-name:var(--font-mono)]">
          <div className="flex justify-between font-bold"><span>OFF-3 · Table 5</span><span>₹540</span></div>
          <p className="text-gray-500">KOT printed · Bill printed</p>
        </div>
        <div className="rounded-xl bg-emerald-700 text-white px-3 py-2 text-[10.5px] font-semibold">Back online · all synced ✓</div>
      </div>
    </Stage>
  );
}

function MenuSyncPreview() {
  return (
    <Stage>
      <div className="w-full max-w-[280px] space-y-2">
        <div className="rounded-xl bg-[#0F2E57] text-white px-3 py-2">
          <p className="text-[9px] text-white/60">FROM</p>
          <p className="text-[11px] font-bold">Main branch · 84 dishes</p>
        </div>
        {[
          { b: "Mall branch", c: "+6 new dishes · 3 price changes" },
          { b: "Station branch", c: "+6 new dishes" },
        ].map((x) => (
          <div key={x.b} className="rounded-xl bg-white shadow-sm px-3 py-2 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[10.5px] font-semibold">{x.b}</p>
              <p className="text-[9px] text-gray-500 truncate">{x.c}</p>
            </div>
            <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" strokeWidth={3} aria-hidden="true" />
          </div>
        ))}
      </div>
    </Stage>
  );
}

function ExportPreview() {
  const sheets = ["Bills", "Items", "Customers", "Menu", "Staff", "Stock"];
  return (
    <Stage>
      <div className="w-full max-w-[280px] rounded-xl bg-white shadow-sm overflow-hidden">
        <div className="bg-emerald-700 text-white px-3 py-2 flex items-center gap-2">
          <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
          <span className="text-[10.5px] font-bold">aadant28-data.xlsx</span>
        </div>
        <div className="p-2.5 text-[9.5px] font-[family-name:var(--font-mono)] space-y-1">
          <div className="grid grid-cols-3 gap-1 font-bold text-gray-600"><span>Bill</span><span>Date</span><span className="text-right">Total</span></div>
          <div className="grid grid-cols-3 gap-1"><span>#1042</span><span>24 Oct</span><span className="text-right">₹1,050</span></div>
          <div className="grid grid-cols-3 gap-1"><span>#1043</span><span>24 Oct</span><span className="text-right">₹640</span></div>
        </div>
        <div className="flex flex-wrap gap-1 px-2.5 pb-2.5">
          {sheets.map((x, i) => (
            <span key={x} className={`text-[9px] rounded px-1.5 py-0.5 ${i === 0 ? "bg-emerald-100 text-emerald-800 font-semibold" : "bg-gray-100 text-gray-600"}`}>{x}</span>
          ))}
        </div>
      </div>
    </Stage>
  );
}

// ---------- features ----------

const FEATURES: Feature[] = [
  {
    id: "qr-menu", audience: "guests", size: "wide", icon: QrCode, Preview: MenuPhone,
    title: "QR menu and ordering",
    text: "Every table gets its own QR code. Guests scan it to see your full menu with dish photos, veg/non-veg marks, sizes and add-ons, then order straight from their phone.",
    points: ["Guests can order more rounds from the same table", "Mark items sold out in one tap", "Nothing to install for guests"],
  },
  {
    id: "live-orders", audience: "counter", size: "third", dark: true, icon: BellRing, Preview: LiveOrders,
    title: "Live orders you can't miss",
    text: "New orders ring loudly on every page of your dashboard until someone accepts them — no order sits unnoticed during a rush.",
    points: ["Accept, prepare, ready and serve in clear steps", "Alerts on your phone, even when the browser is closed"],
  },
  {
    id: "offers", audience: "owner", size: "wide", icon: BadgePercent, Preview: OffersPreview, isNew: true,
    title: "Offers and Happy Hours",
    text: "Create offers like \"10% off, 3–5 PM on weekdays\" or \"₹50 off on ₹500+\". They switch on and off by themselves and are applied to the bill automatically.",
    points: ["By day, time, date range, category or dish", "Guests see a banner and % OFF tags on the menu", "See how many orders each offer brought"],
  },
  {
    id: "combos", audience: "owner", size: "third", icon: Layers, Preview: CombosPreview, isNew: true,
    title: "Smart combos and upsells",
    text: "AADANT28 spots dishes your tables order together and suggests a combo price. Guests also see \"Goes well with\" as they add dishes.",
    points: ["Create a combo in one tap", "Raises your average bill"],
  },
  {
    id: "reservations", audience: "counter", size: "wide", icon: CalendarClock, Preview: ReservationsPreview, isNew: true,
    title: "Table reservations and waitlist",
    text: "Take table bookings for later (\"tonight 8 PM, 4 guests\") and keep a waitlist when you are full. When a table is free, tell the guest on WhatsApp or SMS in one tap.",
    points: ["Bookings by date, branch and table", "Waitlist shows how long each guest has waited", "Notes like birthday or window seat"],
  },
  {
    id: "offline", audience: "counter", size: "third", dark: true, icon: WifiOff, Preview: OfflinePreview, isNew: true,
    title: "Works without internet",
    text: "Internet gone? Keep taking orders and printing KOTs and bills. Everything is saved on the device and sent to the server as soon as the net is back.",
    points: ["No order is lost or added twice", "Prints on your Bluetooth printer"],
  },
  {
    id: "menu-sync", audience: "owner", size: "half", icon: Store, Preview: MenuSyncPreview, isNew: true,
    title: "One menu for all branches",
    text: "Update the menu in one branch and send it to your other branches in one click. New dishes are added; you choose whether prices change too.",
    points: ["See what will change before you send", "Each branch keeps its own sold-out list", "Price changes can be undone"],
  },
  {
    id: "export", audience: "owner", size: "half", icon: FileSpreadsheet, Preview: ExportPreview, isNew: true,
    title: "Download your data",
    text: "Get your bills, items sold, customers, menu, staff and stock in one Excel file, for the dates you choose. Your data is always yours.",
    points: ["Per branch or the whole restaurant", "Ready for your accountant"],
  },
  {
    id: "members", audience: "guests", size: "third", icon: Crown, Preview: MemberPreview, isNew: true,
    title: "Regulars feel remembered",
    text: "Returning guests are greeted by name with their usual order, and Silver / Gold / Platinum levels give them an automatic discount.",
    points: ["\"Order again\" in one tap", "Levels and discounts set by you"],
  },
  {
    id: "call-staff", audience: "guests", size: "third", icon: Hand, Preview: CallStaffPreview, isNew: true,
    title: "Call staff from the table",
    text: "Guests tap Call waiter, Water or Bring bill. Your staff get an alert on every screen and phone — no more waving across the room.",
    points: ["Guest sees \"Staff is coming ✓\"", "Rings with your order alerts"],
  },
  {
    id: "kitchen-timer", audience: "kitchen", size: "third", dark: true, icon: Timer, Preview: KitchenVoicePreview, isNew: true,
    title: "Kitchen timer and voice alerts",
    text: "Every ticket shows how long it has waited and turns red when it is late. New orders can be read out aloud in Hindi or English.",
    points: ["Extra orders marked \"Round 2\" with what the table already has", "Owner gets one alert for late orders"],
  },
  {
    id: "hindi", audience: "guests", size: "half", icon: Languages, Preview: HindiPreview, isNew: true,
    title: "Hindi menu, spice marks and quick notes",
    text: "Guests switch the menu to हिंदी, see 🌶️ spice levels and Chef's specials, and add notes like \"No onion\" or \"Jain\" with one tap.",
    points: ["You add Hindi names once", "Notes print clearly on the KOT"],
  },
  {
    id: "whatsapp-bill", audience: "counter", size: "half", icon: MessageCircle, Preview: WhatsAppBillPreview, isNew: true,
    title: "Bill on WhatsApp",
    text: "After settling, send the guest a link to their bill on WhatsApp. They can open it, save it as a PDF or print it — less paper at the counter.",
    points: ["CGST / SGST shown separately", "Every bill link is private"],
  },
  {
    id: "insights", audience: "owner", size: "wide", icon: BarChart3, Preview: InsightsPreview, isNew: true,
    title: "Sales insights, daily report and prep for tomorrow",
    text: "See your busiest hours and best sellers in plain words, get tonight's sales on your phone, and a forecast of tomorrow's orders so you prepare the right amount.",
    points: ["\"Cold Coffee sells 34% more on Fridays\" style tips", "Cash / UPI / card split and top dishes every night", "Know which stock may run short tomorrow"],
  },
  {
    id: "win-back", audience: "owner", size: "third", icon: UserRoundCheck, Preview: WinBackPreview, isNew: true,
    title: "Win back customers on WhatsApp",
    text: "See regulars who haven't visited in 30, 60 or 90 days and send each a friendly message with an offer from your own WhatsApp.",
    points: ["Send any offer to your customers", "No extra messaging cost"],
  },
  {
    id: "welcome", audience: "guests", size: "third", icon: Star, Preview: WelcomeSocial,
    title: "Reviews and followers on every scan",
    text: "Before the menu, guests see your logo and one-tap buttons for Google review, Instagram, Facebook and WhatsApp.",
    points: ["More Google reviews, more Instagram followers", "Guests can WhatsApp you from the table"],
  },
  {
    id: "stamps", audience: "guests", size: "third", icon: Gift, Preview: StampCardPreview,
    title: "Digital stamp card",
    text: "Every settled bill adds a stamp. Guests see how many they have and how many days are left — and come back for the reward.",
    points: ["Your own rewards: free item, flat or % off", "Applied at billing in one tap"],
  },
  {
    id: "tracking", audience: "guests", size: "third", icon: Smartphone, Preview: TrackingPreview,
    title: "Order tracking for guests",
    text: "After ordering, guests watch each step on their own phone, so fewer people wave down staff to ask about their food.",
    points: ["Updates on its own every few seconds", "Shows every round from their table"],
  },
  {
    id: "new-order", audience: "counter", size: "half", icon: CirclePlus, Preview: NewOrderPreview,
    title: "Take orders at the counter",
    text: "Walk-in, phone order or a guest without a smartphone? Pick the table, tap the dishes and send the order to the kitchen in seconds.",
    points: ["Search, categories and big touch buttons", "Variants, add-ons and kitchen notes", "Adds to the table's running bill"],
  },
  {
    id: "floor", audience: "counter", size: "half", icon: Armchair, Preview: FloorPreview,
    title: "See every table at a glance",
    text: "A live floor view shows which tables are free, which are busy, for how long, and how much each table's bill has reached.",
    points: ["Start an order from any table", "Jump straight to the table's bill"],
  },
  {
    id: "kot", audience: "kitchen", size: "third", icon: ChefHat, Preview: KotPreview,
    title: "Kitchen tickets (KOT)",
    text: "Each order lands on the kitchen screen as a large, easy-to-read ticket — and prints on a thermal printer if you prefer paper.",
    points: ["\"Less spicy\" and other notes stand out", "Chefs mark dishes as cooking and ready", "80mm and 58mm printers"],
  },
  {
    id: "billing", audience: "counter", size: "third", icon: Printer, Preview: BillPreview,
    title: "Billing with GST",
    text: "One bill for all the table's orders. Discounts, service charge and GST are calculated for you, with CGST/SGST shown separately.",
    points: ["Bill with a UPI QR, before payment", "Record cash, UPI or card", "Shows change to return for cash"],
  },
  {
    id: "payments", audience: "owner", size: "third", icon: IndianRupee, Preview: PaymentPreview,
    title: "Online payments",
    text: "Let guests pay from their phone. Take UPI straight to your own account, or let payments settle to your bank automatically.",
    points: ["UPI to your account with 0% fees", "Cards and netbanking through Razorpay", "Prepaid orders reach the kitchen only after payment"],
  },
  {
    id: "inventory", audience: "owner", size: "half", icon: Package, Preview: InventoryPreview,
    title: "Inventory and low-stock alerts",
    text: "Add your raw materials and recipes. Stock goes down on its own as dishes are sold, and you get a warning before something runs out.",
    points: ["Purchases, wastage and stock counts", "Suppliers and purchase history", "Know the value of stock in hand"],
  },
  {
    id: "hr", audience: "owner", size: "half", icon: CalendarCheck, Preview: AttendancePreview,
    title: "Attendance and salary",
    text: "Mark attendance in a tap, plan weekly shifts and let the app work out each person's salary from the days they worked.",
    points: ["Present, half day, leave and week off", "Advances and deductions", "Print salary slips"],
  },
  {
    id: "menu", audience: "owner", size: "third", icon: BookOpen, Preview: MenuManagePreview,
    title: "Menu with photos",
    text: "Add dishes with photos, sizes and add-ons. Change a price or mark a dish sold out and every table's menu updates at once.",
    points: ["Half/full, small/large and add-ons", "Bestseller tags"],
  },
  {
    id: "roles", audience: "owner", size: "third", icon: UserCog, Preview: RolesPreview,
    title: "Staff logins and roles",
    text: "Every team member gets their own login and sees only what their job needs.",
    points: ["Block or remove access instantly", "Reset staff passwords yourself"],
  },
  {
    id: "customers", audience: "owner", size: "third", icon: Users, Preview: CustomersPreview,
    title: "Know your regulars",
    text: "Guests leave their name and number when ordering, so you build a list of regulars with their visits and total spend.",
    points: ["First and last visit dates", "Find your best customers"],
  },
  {
    id: "dashboard", audience: "owner", size: "wide", icon: LayoutDashboard, Preview: DashboardPreview,
    title: "Your day at a glance",
    text: "Today's orders, money collected, dishes in the kitchen and open tables — on one screen, on your phone or laptop, from anywhere.",
    points: ["Works on phone, tablet and computer", "Cash / UPI / card split for the day", "Low-stock warnings on the home screen"],
  },
  {
    id: "qr-cards", audience: "owner", size: "third", icon: ReceiptText, Preview: QrCardPreview,
    title: "Printed table QR cards",
    text: "Download your table QR codes, or order ready-made printed cards and stands delivered to your restaurant.",
    points: ["One QR per table", "Turn a QR off any time"],
  },
];

function FeatureCard({ f }: { f: Feature }) {
  const sideBySide = f.size === "wide";
  return (
    <article
      id={`feature-${f.id}`}
      className={`${SPAN[f.size]} scroll-mt-28 rounded-3xl border p-5 sm:p-6 flex flex-col gap-5 ${
        f.dark ? "bg-[#0F2E57] border-[#0F2E57] text-white" : "bg-white border-[#DCE9F7]"
      } ${sideBySide ? "lg:flex-row lg:items-stretch" : ""}`}
    >
      <div className={`flex flex-col ${sideBySide ? "lg:w-[46%] lg:order-1" : "order-2"}`}>
        <div className="flex items-center gap-3">
          <span className={`w-10 h-10 rounded-xl flex items-center justify-center ${f.dark ? "bg-white/10 text-white" : "bg-[#E8F3FE] text-[#1E6FD9]"}`}>
            <f.icon className="w-5 h-5" strokeWidth={2} />
          </span>
          <span className={`text-[11px] font-semibold tracking-[0.14em] uppercase ${f.dark ? "text-[#9CC4F0]" : "text-[#5B6B82]"}`}>
            {LABEL[f.audience]}
          </span>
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
      <div className={`${sideBySide ? "lg:flex-1 lg:order-2" : "order-1"}`}>
        <f.Preview />
      </div>
    </article>
  );
}

export function FeatureShowcase() {
  const [tab, setTab] = useState<"all" | Audience>("all");
  const shown = tab === "all" ? FEATURES : FEATURES.filter((f) => f.audience === tab);

  return (
    <section id="features" className="bg-[#F6FAFF] scroll-mt-24">
      <div className="mx-auto max-w-6xl px-4 sm:px-6 py-16 sm:py-24">
        <div className="text-center">
          <span className="inline-flex items-center gap-2 text-[11px] font-semibold tracking-[0.16em] text-[#1558B0] bg-white border border-[#D5E7FB] rounded-full px-3 py-1">
            <span className="w-1.5 h-1.5 rounded-full bg-[#1E6FD9]" /> FEATURES
          </span>
          <h2 className="mt-4 font-[family-name:var(--font-display)] font-extrabold text-3xl sm:text-5xl tracking-[-0.03em]">
            Everything your restaurant gets
          </h2>
          <p className="mt-4 text-[#5B6B82] max-w-2xl mx-auto text-base sm:text-lg leading-relaxed">
            One app for the counter, the kitchen, the owner and your guests. Here is what each part does for you.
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

        <div className="mt-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-4 sm:gap-5 grid-flow-row-dense">
          {shown.map((f) => (
            <FeatureCard key={f.id} f={f} />
          ))}
        </div>
      </div>
    </section>
  );
}
