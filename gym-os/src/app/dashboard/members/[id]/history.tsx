"use client";

import { CalendarCheck, CalendarX, Pause, Snowflake, UserPlus, UserX } from "lucide-react";
import { fmtDate, fmtTime, inr } from "@/lib/gym-shared";
import { Card } from "../../gym-ui";

// Member ki poori kahani — kab join kiya, kab renew, kitna gap (chhod ke gaya), kab wapas aaya, har payment (UTR ke saath).
// Gap plan ki tareekhon se nikalta hai — alag se "left/rejoin" record nahi chahiye.

export interface HistoryPlan {
  id: string;
  planName: string;
  startDate: string;
  endDate: string;
  total: string;
  paid: string;
  freezeDaysUsed: number;
  frozenFrom: string | null;
  ptSessions: number;
  ptUsed: number;
  status: string;
}

export interface HistoryPayment {
  id: string;
  amount: string;
  method: string;
  kind: string;
  status: string;
  utr: string | null;
  receiptNo: number | null;
  note: string | null;
  createdAt: string;
  membershipId: string | null;
}

// Itne din se zyada gap = "nahi aaya" (renew mein 2-4 din der normal hai)
const BREAK_DAYS = 7;
const DAY = 86400000;
const key = (d: string) => d.slice(0, 10);
const ms = (k: string) => new Date(`${k}T00:00:00Z`).getTime();
const istKey = (iso: string) => new Date(new Date(iso).getTime() + 5.5 * 3600000).toISOString().slice(0, 10);
const todayKey = () => new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10);

export function spanText(days: number) {
  if (days < 45) return `${days} day${days === 1 ? "" : "s"}`;
  const months = Math.round(days / 30.44);
  const y = Math.floor(months / 12);
  const m = months % 12;
  return [y && `${y} year${y > 1 ? "s" : ""}`, m && `${m} month${m > 1 ? "s" : ""}`].filter(Boolean).join(" ");
}

type Item =
  | { type: "plan"; at: string; plan: HistoryPlan; label: "Joined" | "Renewed" | "Came back"; payments: HistoryPayment[] }
  | { type: "break"; at: string; from: string; to: string | null; days: number }
  | { type: "left"; at: string }
  | { type: "payment"; at: string; p: HistoryPayment };

export function buildHistory(plans: HistoryPlan[], payments: HistoryPayment[], leftAt: string | null) {
  const today = todayKey();
  const live = [...plans].filter((p) => p.status !== "CANCELLED").sort((a, b) => key(a.startDate).localeCompare(key(b.startDate)));
  const cancelled = plans.filter((p) => p.status === "CANCELLED");
  const byPlan = new Map<string, HistoryPayment[]>();
  const loose: HistoryPayment[] = [];
  for (const p of payments) {
    if (p.status === "REJECTED") continue;
    const list = p.membershipId ? byPlan.get(p.membershipId) : undefined;
    if (p.membershipId && plans.some((x) => x.id === p.membershipId)) {
      if (list) list.push(p);
      else byPlan.set(p.membershipId, [p]);
    } else loose.push(p);
  }

  const items: Item[] = [];
  let lastEnd: string | null = null;
  let breakDays = 0;
  let stints = 0;
  for (const plan of live) {
    const start = key(plan.startDate);
    let label: "Joined" | "Renewed" | "Came back" = "Renewed";
    if (!lastEnd) {
      label = "Joined";
      stints = 1;
    } else {
      const gap = Math.round((ms(start) - ms(lastEnd)) / DAY) - 1;
      if (gap > BREAK_DAYS) {
        label = "Came back";
        stints++;
        breakDays += gap;
        items.push({ type: "break", at: lastEnd, from: lastEnd, to: start, days: gap });
      }
    }
    items.push({ type: "plan", at: start, plan, label, payments: (byPlan.get(plan.id) ?? []).sort((a, b) => b.createdAt.localeCompare(a.createdAt)) });
    const end = key(plan.endDate);
    if (!lastEnd || end > lastEnd) lastEnd = end;
  }
  // Abhi koi plan nahi chal raha — aakhri plan ke baad se nahi aaya
  if (lastEnd && lastEnd < today) {
    const days = Math.round((ms(today) - ms(lastEnd)) / DAY);
    if (days > BREAK_DAYS) items.push({ type: "break", at: lastEnd, from: lastEnd, to: null, days });
  }
  for (const plan of cancelled) {
    items.push({ type: "plan", at: key(plan.startDate), plan, label: "Renewed", payments: byPlan.get(plan.id) ?? [] });
  }
  for (const p of loose) items.push({ type: "payment", at: istKey(p.createdAt), p });
  if (leftAt) items.push({ type: "left", at: istKey(leftAt) });

  // Naya sabse upar; same din pe break plan ke baad (neeche) aaye
  const order = { left: 0, payment: 1, plan: 2, break: 3 };
  items.sort((a, b) => b.at.localeCompare(a.at) || order[a.type] - order[b.type]);
  const paidTotal = payments.filter((p) => p.status === "PAID").reduce((s, p) => s + Number(p.amount), 0);
  return { items, breakDays, stints, plans: live.length, paidTotal };
}

const METHOD_STYLE: Record<string, string> = {
  UPI: "bg-violet-50 text-violet-700",
  CASH: "bg-emerald-50 text-emerald-700",
  CARD: "bg-sky-50 text-sky-700",
  BANK: "bg-amber-50 text-amber-700",
};

function PaymentLine({ p, showMoney }: { p: HistoryPayment; showMoney: boolean }) {
  if (!showMoney) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm py-1">
      <span className="font-semibold">{inr(Number(p.amount))}</span>
      <span className={`text-[11px] font-bold rounded-full px-2 py-0.5 ${METHOD_STYLE[p.method] ?? "bg-gray-100 text-gray-600"}`}>{p.method}</span>
      {p.utr && <span className="text-xs text-gray-700">UTR <b className="font-mono">{p.utr}</b></span>}
      <span className="text-xs text-gray-500">
        {fmtDate(istKey(p.createdAt))}
        {!p.note?.startsWith("Imported") && ` ${fmtTime(p.createdAt)}`}
        {p.receiptNo ? ` · #${p.receiptNo}` : ""}
        {p.note && !p.note.startsWith("RENEW:") ? ` · ${p.note}` : ""}
      </span>
      {p.status !== "PAID" && <span className="text-[11px] font-bold rounded-full px-2 py-0.5 bg-amber-50 text-amber-700">{p.status}</span>}
    </div>
  );
}

export function HistoryTab({
  plans, payments, leftAt, showMoney, visits,
}: {
  plans: HistoryPlan[];
  payments: HistoryPayment[];
  leftAt: string | null;
  showMoney: boolean;
  visits: { count: number; first: string | null };
}) {
  const h = buildHistory(plans, payments, leftAt);
  const today = todayKey();
  if (h.items.length === 0) return <Card><p className="text-sm text-gray-500 py-4">No history yet.</p></Card>;

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <Stat label="Times joined" value={String(h.stints)} hint={`${h.plans} plan${h.plans === 1 ? "" : "s"}`} />
        {showMoney && <Stat label="Total paid" value={inr(h.paidTotal)} hint={`${payments.filter((p) => p.status === "PAID").length} payments`} />}
        <Stat label="Gym visits" value={String(visits.count)} hint={visits.first ? `since ${fmtDate(visits.first)}` : "no visits yet"} />
        <Stat label="Time away" value={h.breakDays ? spanText(h.breakDays) : "—"} hint="gaps between plans" />
      </div>

      <div className="bg-white rounded-xl border border-gray-200 p-4">
        <ol className="relative border-l-2 border-gray-100 ml-3">
          {h.items.map((it, i) => {
            if (it.type === "break") {
              return (
                <li key={`b${i}`} className="ml-5 mb-4">
                  <Dot className="bg-gray-100 text-gray-500"><Pause className="w-3.5 h-3.5" /></Dot>
                  <div className="rounded-lg border border-dashed border-gray-300 bg-gray-50 px-3 py-2">
                    <p className="text-sm font-semibold text-gray-700">
                      {it.to ? `Break — did not come for ${spanText(it.days)}` : `Not coming for ${spanText(it.days)}`}
                    </p>
                    <p className="text-xs text-gray-500">
                      {fmtDate(new Date(ms(it.from) + DAY).toISOString().slice(0, 10))} → {it.to ? fmtDate(new Date(ms(it.to) - DAY).toISOString().slice(0, 10)) : "today"}
                    </p>
                  </div>
                </li>
              );
            }
            if (it.type === "left") {
              return (
                <li key={`l${i}`} className="ml-5 mb-4">
                  <Dot className="bg-red-50 text-red-600"><UserX className="w-3.5 h-3.5" /></Dot>
                  <p className="text-sm font-semibold text-red-600">Marked as left the gym</p>
                  <p className="text-xs text-gray-500">{fmtDate(it.at)}</p>
                </li>
              );
            }
            if (it.type === "payment") {
              if (!showMoney) return null;
              return (
                <li key={`p${i}`} className="ml-5 mb-4">
                  <Dot className="bg-emerald-50 text-emerald-700">₹</Dot>
                  <p className="text-sm font-semibold text-gray-700">{it.p.kind === "PRODUCT" ? "Shop purchase" : "Other payment"}</p>
                  <PaymentLine p={it.p} showMoney={showMoney} />
                </li>
              );
            }
            const p = it.plan;
            const cancelled = p.status === "CANCELLED";
            const end = key(p.endDate);
            const running = !cancelled && key(p.startDate) <= today && end >= today;
            const due = Number(p.total) - Number(p.paid);
            const label = cancelled ? "Plan cancelled" : it.label;
            const tone = cancelled ? "bg-gray-100 text-gray-500" : it.label === "Renewed" ? "bg-blue-50 text-blue-700" : "bg-emerald-50 text-emerald-700";
            return (
              <li key={p.id} className={`ml-5 mb-4 ${cancelled ? "opacity-60" : ""}`}>
                <Dot className={tone}>{it.label === "Renewed" ? <CalendarCheck className="w-3.5 h-3.5" /> : cancelled ? <CalendarX className="w-3.5 h-3.5" /> : <UserPlus className="w-3.5 h-3.5" />}</Dot>
                <div className="rounded-lg border border-gray-200 px-3 py-2">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-sm">
                        <span className={`text-[11px] font-bold rounded-full px-2 py-0.5 mr-1.5 ${tone}`}>{label}</span>
                        <b>{p.planName}</b>
                        {running && <span className="ml-1.5 text-[11px] font-bold text-emerald-700">● running</span>}
                      </p>
                      <p className="text-xs text-gray-500 mt-0.5">
                        {fmtDate(p.startDate)} → {fmtDate(p.endDate)} · {spanText(Math.round((ms(end) - ms(key(p.startDate))) / DAY) + 1)}
                        {p.ptSessions > 0 && ` · PT ${p.ptUsed}/${p.ptSessions}`}
                      </p>
                      {(p.freezeDaysUsed > 0 || p.frozenFrom) && (
                        <p className="text-xs text-sky-700 mt-0.5"><Snowflake className="w-3 h-3 inline mr-0.5" />{p.frozenFrom ? `Frozen since ${fmtDate(p.frozenFrom)}` : `Frozen ${p.freezeDaysUsed} days`}</p>
                      )}
                    </div>
                    {showMoney && (
                      <div className="text-right text-xs">
                        <p>Total <b>{inr(Number(p.total))}</b></p>
                        <p className={due > 0 && !cancelled ? "text-red-600 font-bold" : "text-emerald-600"}>{due > 0 && !cancelled ? `Due ${inr(due)}` : "Fully paid"}</p>
                      </div>
                    )}
                  </div>
                  {showMoney && it.payments.length > 0 && (
                    <div className="mt-1.5 pt-1.5 border-t border-gray-100">
                      {it.payments.map((x) => <PaymentLine key={x.id} p={x} showMoney={showMoney} />)}
                    </div>
                  )}
                  {showMoney && it.payments.length === 0 && Number(p.paid) === 0 && Number(p.total) > 0 && (
                    <p className="text-xs text-red-600 mt-1">No payment yet</p>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}

function Dot({ className, children }: { className: string; children: React.ReactNode }) {
  return (
    <span className={`absolute -left-[13px] w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ring-4 ring-white ${className}`}>{children}</span>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="bg-white rounded-xl border border-gray-200 p-3">
      <p className="text-xs text-gray-500">{label}</p>
      <p className="text-lg font-bold text-gray-900">{value}</p>
      <p className="text-[11px] text-gray-400">{hint}</p>
    </div>
  );
}
