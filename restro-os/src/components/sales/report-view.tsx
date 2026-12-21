"use client";

import { Phone, Trash2 } from "lucide-react";
import { partnerLabel, type PartnerTerms } from "@/lib/sales-types";

// Sales person ki report — Sales page (sales person) aur Admin → Sales Team (admin) dono pe ek jaisi

export interface SalesReport {
  agent: {
    id: string;
    name: string;
    email: string;
    phone: string | null;
    type: string;
    termsAgreedAt: string | null;
    firstPercent: number;
    renewPercent: number;
    monthlyMonths: number;
    yearlyPayments: number;
    city: string | null;
    address: string | null;
    pan: string | null;
    bankName: string | null;
    bankAccount: string | null;
    bankIfsc: string | null;
    upiId: string | null;
    note?: string | null;
    mustChangePassword: boolean;
    // Yahi login kisi business ka bhi hai
    sharedLogin: boolean;
    isActive: boolean;
    createdAt: string;
  };
  totals: { clients: number; clientsThisMonth: number; paidClients: number; earned: number; earnedThisMonth: number; paidOut: number; balance: number };
  // Admin ki likhi terms (is type ki) + appointment se gina chalu mahina: kitni sale, kitna target
  terms: PartnerTerms;
  period: { number: number; start: string; end: string; sales: number; target: number };
  codes: { id: string; code: string; days: number; maxUses: number | null; usedCount: number; expiresAt: string | null; isActive: boolean; enabled: boolean; plan: string; note: string | null; createdAt: string }[];
  clients: {
    userId: string;
    product: string;
    productLabel: string;
    ownerName: string;
    phone: string | null;
    email: string | null;
    businessName: string | null;
    city: string | null;
    code: string;
    registeredAt: string;
    status: "PAID" | "TRIAL" | "FREE" | "EXPIRED" | "NO_PLAN";
    until: string | null;
    payments: number;
    paidTotal: number;
    commission: number;
  }[];
  commissions: { id: string; kind: string; client: string | null; product: string | null; baseAmount: number; percent: number; amount: number; note: string | null; paidAt: string; manual: boolean }[];
  payouts: { id: string; amount: number; paidOn: string; method: string; reference: string | null; note: string | null }[];
}

export const inr = (n: number) => `${n < 0 ? "−" : ""}₹${Math.abs(n).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
export const fmtDate = (d: string) => new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
const pct = (n: number) => `${Number.isInteger(n) ? n : n.toFixed(2)}%`;

export const card = "bg-white rounded-xl border p-4 sm:p-5";
export const sectionTitle = "text-lg font-bold text-[#0B2545]";

export function TotalsCards({ r }: { r: SalesReport }) {
  const t = r.totals;
  const items = [
    { label: "Commission rate", value: pct(r.agent.firstPercent), sub: `Renewal ${pct(r.agent.renewPercent)}`, tone: "text-[#1558B0]" },
    { label: "Businesses registered", value: String(t.clients), sub: `${t.clientsThisMonth} this month`, tone: "text-[#0B2545]" },
    { label: "Paid clients", value: String(t.paidClients), sub: `of ${t.clients}`, tone: "text-emerald-700" },
    { label: "Commission earned", value: inr(t.earned), sub: `${inr(t.earnedThisMonth)} this month`, tone: "text-[#0B2545]" },
    { label: "Received", value: inr(t.paidOut), sub: "Paid to you", tone: "text-gray-700" },
    { label: "Balance", value: inr(t.balance), sub: "Still to be paid", tone: t.balance > 0 ? "text-amber-700" : "text-gray-700" },
  ];
  return (
    <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
      {items.map((i) => (
        <div key={i.label} className="bg-white rounded-xl border p-4">
          <p className="text-xs font-medium text-gray-500">{i.label}</p>
          <p className={`mt-1 text-2xl font-bold ${i.tone}`}>{i.value}</p>
          <p className="text-xs text-gray-500 mt-0.5">{i.sub}</p>
        </div>
      ))}
    </div>
  );
}

// Deal ka seedha matlab
// Likhi hui terms — "- " se shuru line = point, baaki line = heading
export function TermsText({ text }: { text: string }) {
  const blocks: { heading: string | null; points: string[] }[] = [];
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    if (/^[-•*]\s+/.test(line)) {
      if (!blocks.length) blocks.push({ heading: null, points: [] });
      blocks[blocks.length - 1].points.push(line.replace(/^[-•*]\s+/, ""));
    } else blocks.push({ heading: line, points: [] });
  }
  if (!blocks.length) return null;
  return (
    <div className="grid gap-3 text-sm text-gray-600">
      {blocks.map((b, i) => (
        <div key={i}>
          {b.heading && <p className="font-semibold text-gray-900">{b.heading}</p>}
          {b.points.length > 0 && (
            <ul className="mt-1 space-y-1 list-disc pl-5">
              {b.points.map((p, j) => (
                <li key={j}>{p}</li>
              ))}
            </ul>
          )}
        </div>
      ))}
    </div>
  );
}

// Commission plan — terms ke ank se bani table (PDF jaisi)
export function TermsPlan({ t }: { t: PartnerTerms }) {
  const rows: [string, string, number][] = [
    ["First month", `Complete ${t.firstTarget} sale${t.firstTarget === 1 ? "" : "s"}`, t.firstPercent],
    ["Every month after that", `${t.monthlyTarget} or more sales in the month`, t.targetPercent],
    ["", `Fewer than ${t.monthlyTarget} sales in the month`, t.belowPercent],
    ["Consistent partner", `${t.monthlyTarget} or more sales for 3 months in a row`, t.topPercent],
  ];
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-xs text-gray-500 border-b">
            <th className="py-2 pr-3 font-medium">Stage</th>
            <th className="py-2 pr-3 font-medium">Target</th>
            <th className="py-2 pl-2 font-medium text-right whitespace-nowrap">Rate</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([stage, target, p], i) => (
            <tr key={i} className="border-b last:border-0">
              <td className="py-2 pr-3 font-medium text-gray-900">{stage}</td>
              <td className="py-2 pr-3 text-gray-600">{target}</td>
              <td className="py-2 pl-2 text-right font-bold text-[#1558B0] whitespace-nowrap">{pct(p)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// Sales person ki terms — type, city, abhi ka %, is mahine ka target, commission plan aur baaki terms
export function TermsCard({ r }: { r: SalesReport }) {
  const a = r.agent;
  const p = r.period;
  const facts: [string, string][] = [
    ["You are a", partnerLabel(a.type)],
    ["City", a.city || "—"],
    ["Your rate now", `${pct(a.firstPercent)} first payment · ${pct(a.renewPercent)} renewal`],
    [`Month ${p.number} (${fmtDate(p.start)} to ${fmtDate(p.end)})`, `${p.sales} of ${p.target} sales`],
  ];
  return (
    <div className="grid gap-4">
      <dl className="grid sm:grid-cols-2 gap-x-6 gap-y-2 text-sm">
        {facts.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-3 border-b border-dashed py-1.5">
            <dt className="text-gray-500">{k}</dt>
            <dd className="font-semibold text-gray-900 text-right">{v}</dd>
          </div>
        ))}
      </dl>
      <div>
        <p className="font-semibold text-gray-900 mb-1">Commission plan</p>
        <TermsPlan t={r.terms} />
        <p className="text-xs text-gray-500 mt-2">Your rate for a month is set by the AADANT28 team from your sales. A sale is a client&apos;s first payment.</p>
      </div>
      <TermsText text={r.terms.text} />
      {a.termsAgreedAt && <p className="text-xs text-gray-500">You agreed to the terms on {fmtDate(a.termsAgreedAt)}. The AADANT28 team may update them.</p>}
    </div>
  );
}

export function RulesText({ a }: { a: SalesReport["agent"] }) {
  return (
    <ul className="text-sm text-gray-600 space-y-1 list-disc pl-5">
      <li>
        First payment of a client: <b className="text-gray-900">{pct(a.firstPercent)}</b>. Renewals: <b className="text-gray-900">{pct(a.renewPercent)}</b>.
      </li>
      <li>
        Monthly plans: commission for <b className="text-gray-900">{a.monthlyMonths} months</b> from the client&apos;s first payment.
      </li>
      <li>
        Yearly plans: commission on <b className="text-gray-900">{a.yearlyPayments} payment{a.yearlyPayments === 1 ? "" : "s"}</b>.
      </li>
      <li>Commission is on the amount the client actually paid.</li>
    </ul>
  );
}

function statusBadge(c: SalesReport["clients"][number]) {
  const till = c.until ? fmtDate(c.until) : "";
  switch (c.status) {
    case "PAID":
      return { text: `Paid till ${till}`, cls: "bg-emerald-100 text-emerald-800" };
    case "TRIAL":
      return { text: `Trial till ${till}`, cls: "bg-amber-100 text-amber-800" };
    case "FREE":
      return { text: `Free plan till ${till}`, cls: "bg-sky-100 text-sky-800" };
    case "EXPIRED":
      return { text: till ? `Expired ${till}` : "Expired", cls: "bg-red-100 text-red-700" };
    default:
      return { text: "No plan yet", cls: "bg-gray-100 text-gray-600" };
  }
}

export function ClientsList({ clients }: { clients: SalesReport["clients"] }) {
  if (!clients.length) return <p className="text-sm text-gray-500">No business has registered with this code yet.</p>;
  return (
    <div className="grid md:grid-cols-2 gap-3">
      {clients.map((c) => {
        const s = statusBadge(c);
        return (
          <div key={`${c.userId}-${c.product}`} className="rounded-xl border p-3 sm:p-4 bg-white">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-semibold text-gray-900 truncate">{c.businessName || <span className="text-gray-500">Business not set up yet</span>}</p>
                <p className="text-sm text-gray-600">
                  {c.ownerName}
                  {c.city ? ` · ${c.city}` : ""}
                </p>
              </div>
              <span className="shrink-0 text-xs font-semibold rounded-full px-2 py-0.5 bg-[#E8F3FE] text-[#1558B0]">{c.productLabel}</span>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span className={`text-xs font-semibold rounded-full px-2 py-0.5 ${s.cls}`}>{s.text}</span>
              {c.phone && (
                <a href={`tel:${c.phone}`} className="inline-flex items-center gap-1 text-sm text-[#1558B0]">
                  <Phone className="w-3.5 h-3.5" aria-hidden="true" /> {c.phone}
                </a>
              )}
            </div>
            <div className="mt-2 grid grid-cols-3 gap-2 text-xs">
              <div>
                <p className="text-gray-500">Registered</p>
                <p className="font-medium text-gray-900">{fmtDate(c.registeredAt)}</p>
              </div>
              <div>
                <p className="text-gray-500">Client paid</p>
                <p className="font-medium text-gray-900">{inr(c.paidTotal)}</p>
              </div>
              <div>
                <p className="text-gray-500">Commission</p>
                <p className="font-semibold text-emerald-700">{inr(c.commission)}</p>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

const KIND: Record<string, string> = { FIRST: "First payment", RENEWAL: "Renewal", ADJUSTMENT: "Bonus / deduction" };

export function CommissionList({ rows, onDelete }: { rows: SalesReport["commissions"]; onDelete?: (id: string) => void }) {
  if (!rows.length) return <p className="text-sm text-gray-500">No commission yet — it appears here when a client pays.</p>;
  return (
    <div className="divide-y rounded-xl border bg-white">
      {rows.map((c) => (
        <div key={c.id} className="p-3 flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="font-medium text-gray-900">
              {c.manual ? KIND.ADJUSTMENT : `${c.client || "Client"}${c.product ? ` · ${c.product}` : ""}`}
            </p>
            <p className="text-xs text-gray-500">
              {fmtDate(c.paidAt)}
              {!c.manual && ` · ${KIND[c.kind] ?? c.kind} · paid ${inr(c.baseAmount)} × ${pct(c.percent)}`}
              {c.note ? ` · ${c.note}` : ""}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className={`font-semibold ${c.amount < 0 ? "text-red-600" : c.amount > 0 ? "text-emerald-700" : "text-gray-400"}`}>{inr(c.amount)}</span>
            {onDelete && c.manual && (
              <button type="button" onClick={() => onDelete(c.id)} aria-label="Remove entry" className="w-8 h-8 rounded-lg border flex items-center justify-center text-gray-500 hover:text-red-600">
                <Trash2 className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

const METHOD: Record<string, string> = { UPI: "UPI", BANK: "Bank transfer", CASH: "Cash" };

export function PayoutList({ rows, onDelete }: { rows: SalesReport["payouts"]; onDelete?: (id: string) => void }) {
  if (!rows.length) return <p className="text-sm text-gray-500">No payment yet.</p>;
  return (
    <div className="divide-y rounded-xl border bg-white">
      {rows.map((p) => (
        <div key={p.id} className="p-3 flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="font-medium text-gray-900">
              {fmtDate(p.paidOn)} · {METHOD[p.method] ?? p.method}
            </p>
            <p className="text-xs text-gray-500">
              {p.reference ? `Ref ${p.reference}` : "No reference"}
              {p.note ? ` · ${p.note}` : ""}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="font-semibold text-gray-900">{inr(p.amount)}</span>
            {onDelete && (
              <button type="button" onClick={() => onDelete(p.id)} aria-label="Remove payment" className="w-8 h-8 rounded-lg border flex items-center justify-center text-gray-500 hover:text-red-600">
                <Trash2 className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

// Sales person ki details (bank / UPI waghera) — sirf dekhne ke liye
export function DetailsList({ a }: { a: SalesReport["agent"] }) {
  const rows: [string, string | null][] = [
    ["Name", a.name],
    ["Email", a.email],
    ["Mobile", a.phone],
    ["Type", partnerLabel(a.type)],
    ["City / area", a.city],
    ["Address", a.address],
    ["PAN", a.pan],
    ["Account holder", a.bankName],
    ["Bank account", a.bankAccount],
    ["IFSC", a.bankIfsc],
    ["UPI ID", a.upiId],
    ["Joined", fmtDate(a.createdAt)],
  ];
  return (
    <dl className="grid sm:grid-cols-2 gap-x-6 gap-y-2 text-sm">
      {rows.map(([k, v]) => (
        <div key={k} className="flex justify-between gap-3 border-b border-dashed py-1.5">
          <dt className="text-gray-500">{k}</dt>
          <dd className="font-medium text-gray-900 text-right break-all">{v || "—"}</dd>
        </div>
      ))}
    </dl>
  );
}
