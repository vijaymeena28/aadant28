"use client";

// SHARED (chaaron app) — admin: kisne plan liya aur kab khatam hoga, ek hi list mein
import { useEffect, useMemo, useState } from "react";
import { MessageCircle } from "lucide-react";
import { intlDigits } from "@/lib/phone-countries";
import { daysLeft, fmt } from "../plan-tools";

type Product = "RESTAURANT" | "HOTEL" | "BILLIARD" | "GYM";
type State = "RUNNING" | "SOON" | "ENDED";

interface Row {
  key: string;
  product: Product;
  business: string | null;
  branch: string | null;
  city: string | null;
  owner: { name: string; email: string; phone: string | null } | null;
  plan: string;
  source: string;
  paid: boolean;
  payments: number;
  lastAmount: number;
  totalAmount: number;
  takenOn: string;
  validTill: string;
  extendedFree: boolean;
  endedByAdmin: boolean;
}

const APP: Record<Product, { label: string; color: string }> = {
  RESTAURANT: { label: "Restaurant", color: "bg-orange-100 text-orange-800" },
  HOTEL: { label: "Hotel", color: "bg-blue-100 text-blue-800" },
  BILLIARD: { label: "Snooker", color: "bg-emerald-100 text-emerald-800" },
  GYM: { label: "Gym", color: "bg-purple-100 text-purple-800" },
};
const STATE_LABEL: Record<State, string> = { RUNNING: "Running", SOON: "Ending in 7 days", ENDED: "Ended" };
const FREE_SOURCE: Record<string, string> = { FREE_TRIAL: "Free trial", TRIAL_CODE: "Trial code", ADMIN_GRANT: "Free by admin" };
const PAGE = 100;

const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;
const stateOf = (r: Row): State => (new Date(r.validTill).getTime() < Date.now() ? "ENDED" : daysLeft(r.validTill) <= 7 ? "SOON" : "RUNNING");

function leftText(r: Row) {
  const left = daysLeft(r.validTill);
  if (stateOf(r) === "ENDED") {
    const ago = Math.floor((Date.now() - new Date(r.validTill).getTime()) / 86400000);
    return ago < 1 ? "Ended today" : `Ended ${ago} day${ago === 1 ? "" : "s"} ago`;
  }
  return left <= 1 ? "Less than 1 day left" : `${left} days left`;
}

export default function AdminSubscriptions() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState(false);
  const [paid, setPaid] = useState(true);
  const [app, setApp] = useState<"ALL" | Product>("ALL");
  const [state, setState] = useState<"ALL" | State>("ALL");
  const [search, setSearch] = useState("");
  const [limit, setLimit] = useState(PAGE);

  useEffect(() => {
    fetch("/api/admin/subscriptions")
      .then((r) => r.json())
      .then((j) => (j.success ? setRows(j.data) : setError(true)))
      .catch(() => setError(true));
  }, []);

  // Tab + app ke hisaab se — upar ke box isi se
  const base = useMemo(() => (rows ?? []).filter((r) => r.paid === paid && (app === "ALL" || r.product === app)), [rows, paid, app]);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    const digits = q.replace(/\D/g, "");
    const end = (r: Row) => new Date(r.validTill).getTime();
    return base
      .filter((r) => {
        const s = stateOf(r);
        if (state !== "ALL" && s !== state && !(state === "RUNNING" && s === "SOON")) return false;
        if (!q) return true;
        const text = [r.business, r.branch, r.city, r.owner?.name, r.owner?.email].filter(Boolean).join(" ").toLowerCase();
        return text.includes(q) || (digits.length >= 3 && (r.owner?.phone ?? "").replace(/\D/g, "").includes(digits));
      })
      // Jo pehle khatam hoga woh upar; khatam ho chuke neeche (haal wale pehle)
      .sort((a, b) => {
        const ea = stateOf(a) === "ENDED", eb = stateOf(b) === "ENDED";
        return ea !== eb ? (ea ? 1 : -1) : ea ? end(b) - end(a) : end(a) - end(b);
      });
  }, [base, state, search]);

  if (error) return <p className="text-red-600 py-20 text-center">Could not load subscriptions. Please refresh the page.</p>;
  if (!rows) return <p className="text-gray-500 py-20 text-center">Loading subscriptions...</p>;

  const soon = base.filter((r) => stateOf(r) === "SOON").length;
  const ended = base.filter((r) => stateOf(r) === "ENDED").length;
  const running = base.length - ended;
  const count: Record<"ALL" | State, number> = { ALL: base.length, RUNNING: running, SOON: soon, ENDED: ended };
  const boxes: { label: string; value: string | number; color: string }[] = [
    { label: "Running plans", value: running, color: "text-emerald-700" },
    { label: "Ending in 7 days", value: soon, color: soon ? "text-amber-600" : "text-gray-900" },
    { label: "Ended", value: ended, color: ended ? "text-red-600" : "text-gray-900" },
    ...(paid ? [{ label: "Total received", value: inr(base.reduce((t, r) => t + r.totalAmount, 0)), color: "text-gray-900" }] : []),
  ];
  const chip = (on: boolean) => `px-3 py-1.5 rounded-lg text-sm font-medium ${on ? "bg-[#1E6FD9] text-white" : "bg-white border text-gray-600"}`;

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Subscriptions</h1>
          <p className="text-sm text-gray-500">Who has a plan in all 4 apps, and when it ends</p>
        </div>
        <input
          value={search}
          onChange={(e) => { setSearch(e.target.value); setLimit(PAGE); }}
          placeholder="Search business, owner, phone or email"
          aria-label="Search subscriptions"
          className="w-full sm:w-80 px-3 py-2 border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#1E6FD9]"
        />
      </div>

      <div className="inline-flex rounded-lg border bg-white p-1 mb-4">
        {[true, false].map((p) => (
          <button
            key={String(p)}
            onClick={() => { setPaid(p); setState("ALL"); setLimit(PAGE); }}
            aria-pressed={paid === p}
            className={`px-4 py-1.5 rounded-md text-sm font-semibold ${paid === p ? "bg-[#0B2545] text-white" : "text-gray-600"}`}
          >
            {p ? "Paid" : "Free"} ({rows.filter((r) => r.paid === p).length})
          </button>
        ))}
      </div>

      <div className={`grid grid-cols-2 gap-3 mb-4 ${paid ? "lg:grid-cols-4" : "lg:grid-cols-3"}`}>
        {boxes.map((b) => (
          <div key={b.label} className="bg-white rounded-xl border p-4">
            <p className="text-sm text-gray-500">{b.label}</p>
            <p className={`text-2xl font-bold mt-1 ${b.color}`}>{b.value}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-2 mb-2">
        {(["ALL", "RESTAURANT", "HOTEL", "BILLIARD", "GYM"] as const).map((a) => (
          <button key={a} onClick={() => { setApp(a); setLimit(PAGE); }} aria-pressed={app === a} className={chip(app === a)}>
            {a === "ALL" ? "All apps" : APP[a].label}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2 mb-4">
        {(["ALL", "RUNNING", "SOON", "ENDED"] as const).map((s) => (
          <button key={s} onClick={() => { setState(s); setLimit(PAGE); }} aria-pressed={state === s} className={chip(state === s)}>
            {s === "ALL" ? "All" : STATE_LABEL[s]} ({count[s]})
          </button>
        ))}
      </div>

      <div className="bg-white rounded-xl border overflow-x-auto">
        <table className="w-full min-w-[980px]">
          <thead className="bg-gray-50 border-b">
            <tr>
              {["App", "Business", "Owner", "Plan", paid ? "Paid" : "Type", "Taken on", "Ends on", ""].map((h, i) => (
                <th key={i} className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {shown.slice(0, limit).map((r) => {
              const s = stateOf(r);
              return (
                <tr key={r.key} className="align-top">
                  <td className="px-4 py-3"><span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${APP[r.product].color}`}>{APP[r.product].label}</span></td>
                  <td className="px-4 py-3">
                    {r.business ? <p className="font-semibold text-gray-900">{r.business}</p> : <p className="text-sm text-amber-700">Not set up yet</p>}
                    <p className="text-xs text-gray-500">{[r.branch && `Branch: ${r.branch}`, r.city].filter(Boolean).join(" · ")}</p>
                  </td>
                  <td className="px-4 py-3 text-sm">
                    <p className="text-gray-900">{r.owner?.name ?? "—"}</p>
                    <p className="text-xs text-gray-500">{r.owner?.phone ?? "No phone"}</p>
                    <p className="text-xs text-gray-500">{r.owner?.email}</p>
                  </td>
                  <td className="px-4 py-3 text-sm text-gray-900">{r.plan}</td>
                  <td className="px-4 py-3 text-sm">
                    {r.paid ? (
                      <>
                        <p className="font-semibold text-gray-900">{inr(r.lastAmount)}</p>
                        {r.payments > 1 && <p className="text-xs text-gray-500">{r.payments} payments, {inr(r.totalAmount)} total</p>}
                      </>
                    ) : (
                      <span className="text-gray-600">{FREE_SOURCE[r.source] ?? "Free"}</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-sm text-gray-600 whitespace-nowrap">{fmt(r.takenOn)}</td>
                  <td className="px-4 py-3 text-sm whitespace-nowrap">
                    <p className="font-semibold text-gray-900">{fmt(r.validTill)}</p>
                    <p className={`text-xs font-medium ${s === "ENDED" ? "text-red-600" : s === "SOON" ? "text-amber-600" : "text-emerald-700"}`}>{leftText(r)}</p>
                    {r.extendedFree && <p className="text-xs text-gray-500">Includes free days</p>}
                    {r.endedByAdmin && <p className="text-xs text-gray-500">Ended by admin</p>}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {r.owner?.phone && (
                      <a
                        href={`https://wa.me/${intlDigits(r.owner.phone)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`WhatsApp ${r.owner.name}`}
                        className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-700"
                      >
                        <MessageCircle className="w-4 h-4" aria-hidden="true" /> WhatsApp
                      </a>
                    )}
                  </td>
                </tr>
              );
            })}
            {shown.length === 0 && (
              <tr><td colSpan={8} className="px-4 py-10 text-center text-gray-500">{base.length ? "No subscriptions match." : paid ? "No paid plans yet." : "No free plans yet."}</td></tr>
            )}
          </tbody>
        </table>
      </div>
      {shown.length > limit && (
        <button onClick={() => setLimit((l) => l + PAGE)} className="mt-4 w-full py-2.5 rounded-lg border bg-white text-sm font-medium text-[#1E6FD9]">
          Show more ({shown.length - limit} left)
        </button>
      )}
    </div>
  );
}
