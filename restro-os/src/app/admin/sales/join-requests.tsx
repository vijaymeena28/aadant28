"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Copy, X } from "lucide-react";
import { confirmDialog } from "@/components/dialogs";
import { WhatsAppIcon } from "@/components/landing/SocialButtons";
import { fmtDate } from "@/components/sales/report-view";
import { PARTNER_LABEL, PARTNER_TYPES, isPartnerType, partnerLabel, type PartnerType } from "@/lib/sales-types";

// Join link (bhejo → woh form bhare → Requests mein Accept / Reject) — Admin → Sales Team ka hissa

export interface JoinRequest {
  id: string;
  type: string;
  name: string;
  phone: string;
  email: string | null;
  city: string | null;
  address: string | null;
  pan: string | null;
  bankName: string | null;
  bankAccount: string | null;
  bankIfsc: string | null;
  upiId: string | null;
  submittedAt: string | null;
  termsAgreedAt: string | null;
  // Is email ka AADANT28 account (business) pehle se hai — usi login mein judega
  sameLogin: boolean;
}
export interface JoinLink {
  id: string;
  type: string;
  name: string;
  phone: string;
  expiresAt: string;
  createdAt: string;
}
export interface Accepted {
  name: string;
  email: string;
  phone: string;
  code: string;
  sameLogin?: boolean;
}

const input = "w-full h-10 px-3 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#1E6FD9]";
const label = "grid gap-1 text-sm font-medium text-gray-700";
const fmtTime = (d: string) => new Date(d).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
export const typeBadge = (type: string) => (type === "CITY_PARTNER" ? "bg-violet-100 text-violet-800" : "bg-sky-100 text-sky-800");

const post = async (url: string, method: string, body: unknown) => (await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })).json();

// ---------------------------------------------------------------------------
// Naya join link — naam + mobile + type. Link sirf abhi dikhta hai: Copy ya WhatsApp se bhejo.

export function JoinLinkForm({ onClose, onMade }: { onClose: () => void; onMade: () => void }) {
  const [f, setF] = useState<{ type: PartnerType; name: string; phone: string }>({ type: "CITY_PARTNER", name: "", phone: "" });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [made, setMade] = useState<{ token: string; name: string; phone: string; type: string; expiresAt: string } | null>(null);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSaving(true);
    try {
      const j = await post("/api/admin/sales/invites", "POST", f);
      if (!j.success) return setError(j.error || "Could not make the link");
      setMade(j.data);
      onMade();
    } catch {
      setError("Network problem — please try again");
    } finally {
      setSaving(false);
    }
  };

  if (made) {
    const link = `${window.location.origin}/sales/join/${made.token}`;
    const text = [
      `Hello ${made.name}, this is your link to join AADANT28 as a ${partnerLabel(made.type)}.`,
      link,
      "Please fill the form within 24 hours. The link works only once and only for you.",
    ].join("\n");
    const copy = async (what: string, message: string) => {
      try {
        await navigator.clipboard.writeText(what);
        toast.success(message);
      } catch {
        toast.error("Could not copy — please select and copy");
      }
    };
    return (
      <div className="relative rounded-xl border-2 border-emerald-300 bg-emerald-50 p-5">
        <button type="button" onClick={onClose} aria-label="Close" className="absolute top-3 right-3 w-8 h-8 flex items-center justify-center text-gray-500">
          <X className="w-5 h-5" />
        </button>
        <p className="font-bold text-emerald-900">Join link for {made.name} is ready</p>
        <p className="text-sm text-emerald-900/80 mb-3">
          This link is shown only now. It works once, until {fmtTime(made.expiresAt)}. When {made.name} fills the form, it comes to Requests below.
        </p>
        <p className="font-mono text-sm bg-white border rounded-lg p-3 break-all select-all">{link}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" onClick={() => copy(link, "Link copied")} className="inline-flex items-center gap-1.5 h-10 px-4 rounded-lg bg-white border text-sm font-semibold">
            <Copy className="w-4 h-4" aria-hidden="true" /> Copy link
          </button>
          <button
            type="button"
            onClick={() => window.open(`https://wa.me/91${made.phone}?text=${encodeURIComponent(text)}`, "_blank", "noopener")}
            className="inline-flex items-center gap-1.5 h-10 px-4 rounded-lg bg-[#25D366] text-white text-sm font-semibold"
          >
            <WhatsAppIcon className="w-4 h-4" /> Send on WhatsApp
          </button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={create} className="bg-white rounded-xl border p-5 sm:p-6 grid gap-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold text-[#0B2545]">New join link</h2>
        <button type="button" onClick={onClose} aria-label="Close" className="w-8 h-8 flex items-center justify-center text-gray-500">
          <X className="w-5 h-5" />
        </button>
      </div>
      <p className="text-sm text-gray-500 -mt-2">
        The person fills the rest (email, password, city, bank details) and agrees to the terms. Name and mobile cannot be changed in the form. Nothing is added to the team until
        you accept the request.
      </p>
      <div className="grid sm:grid-cols-3 gap-3">
        <label className={label}>
          Type *
          <select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value as PartnerType })} className={input}>
            {PARTNER_TYPES.map((t) => (
              <option key={t} value={t}>
                {PARTNER_LABEL[t]}
              </option>
            ))}
          </select>
        </label>
        <label className={label}>
          Name *
          <input required maxLength={80} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} className={input} />
        </label>
        <label className={label}>
          Mobile *
          <input required inputMode="numeric" placeholder="10-digit number" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} className={input} />
        </label>
      </div>
      {error && (
        <p className="text-sm text-red-600" role="alert">
          {error}
        </p>
      )}
      <button type="submit" disabled={saving} className="h-11 rounded-lg bg-[#1E6FD9] hover:bg-[#1558B0] disabled:opacity-60 text-white font-semibold">
        {saving ? "Making…" : "Make link (works once, 24 hours)"}
      </button>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Bhare hue form — Accept (deal + trial code ka plan) ya Reject

export function JoinRequests({
  requests,
  plans,
  defaultPercent,
  onChange,
  onAccepted,
}: {
  requests: JoinRequest[];
  plans: { id: string; label: string }[];
  defaultPercent: Record<string, number>;
  onChange: () => void;
  onAccepted: (a: Accepted) => void;
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [deal, setDeal] = useState({ firstPercent: "", renewPercent: "", monthlyMonths: "2", yearlyPayments: "2", planId: "", days: "7" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (!requests.length) return null;

  const open = (r: JoinRequest) => {
    setError("");
    setOpenId(r.id);
    setDeal({ firstPercent: String(defaultPercent[r.type] ?? 20), renewPercent: "", monthlyMonths: "2", yearlyPayments: "2", planId: plans[0]?.id ?? "", days: "7" });
  };
  const accept = async (e: React.FormEvent, r: JoinRequest) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const j = await post(`/api/admin/sales/invites/${r.id}`, "PATCH", { action: "accept", ...deal, renewPercent: deal.renewPercent.trim() === "" ? undefined : deal.renewPercent });
      if (!j.success) return setError(j.error || "Could not accept");
      toast.success(j.data.message);
      setOpenId(null);
      onAccepted(j.data);
      onChange();
    } catch {
      setError("Network problem — please try again");
    } finally {
      setBusy(false);
    }
  };
  const reject = async (r: JoinRequest) => {
    if (!(await confirmDialog(`Reject the request of ${r.name}? They are not added to the sales team and cannot log in. Their password and bank details are removed.`))) return;
    setBusy(true);
    try {
      const j = await post(`/api/admin/sales/invites/${r.id}`, "PATCH", { action: "reject" });
      if (!j.success) return toast.error(j.error || "Could not reject");
      toast.success(j.data.message);
      onChange();
    } catch {
      toast.error("Network problem — please try again");
    } finally {
      setBusy(false);
    }
  };
  const half = Number(deal.firstPercent) > 0 ? Math.round((Number(deal.firstPercent) / 2) * 100) / 100 : null;

  return (
    <section className="rounded-xl border-2 border-amber-300 bg-amber-50 p-4 sm:p-5">
      <h2 className="text-lg font-bold text-[#0B2545]">Requests ({requests.length})</h2>
      <p className="text-sm text-gray-600 mb-3">These people filled the join form. They are added to the sales team only when you accept.</p>
      <div className="grid gap-3">
        {requests.map((r) => {
          const details: [string, string | null][] = [
            ["Email", r.email],
            ["City", r.city],
            ["UPI ID", r.upiId],
            ["PAN", r.pan],
            ["Account holder", r.bankName],
            ["Bank account", r.bankAccount],
            ["IFSC", r.bankIfsc],
            ["Address", r.address],
          ];
          return (
            <div key={r.id} className="bg-white rounded-xl border p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-semibold text-gray-900 flex flex-wrap items-center gap-2">
                    {r.name}
                    <span className={`text-xs font-semibold rounded-full px-2 py-0.5 ${typeBadge(r.type)}`}>{partnerLabel(r.type)}</span>
                    {r.sameLogin && <span className="text-xs font-semibold rounded-full px-2 py-0.5 bg-emerald-100 text-emerald-800">Has an AADANT28 business account</span>}
                  </p>
                  <p className="text-sm text-gray-500">
                    {r.phone}
                    {r.submittedAt ? ` · sent ${fmtTime(r.submittedAt)}` : ""}
                    {r.termsAgreedAt ? ` · agreed to the terms on ${fmtDate(r.termsAgreedAt)}` : ""}
                  </p>
                </div>
                {openId !== r.id && (
                  <div className="flex gap-2">
                    <button type="button" disabled={busy} onClick={() => open(r)} className="h-10 px-5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold">
                      Accept
                    </button>
                    <button type="button" disabled={busy} onClick={() => reject(r)} className="h-10 px-4 rounded-lg border border-red-200 bg-white text-red-600 text-sm font-medium">
                      Reject
                    </button>
                  </div>
                )}
              </div>
              <dl className="mt-3 grid sm:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-1.5 text-sm">
                {details.map(([k, v]) => (
                  <div key={k}>
                    <dt className="text-xs text-gray-500">{k}</dt>
                    <dd className="font-medium text-gray-900 break-all">{v || "—"}</dd>
                  </div>
                ))}
              </dl>

              {openId === r.id && (
                <form onSubmit={(e) => accept(e, r)} className="mt-4 border-t pt-4 grid gap-3">
                  <p className="text-sm font-bold text-[#0B2545]">Deal and trial code for {r.name}</p>
                  <div className="grid sm:grid-cols-3 lg:grid-cols-6 gap-3">
                    <label className={label}>
                      First payment % *
                      <input required type="number" min={0} max={100} step="0.01" value={deal.firstPercent} onChange={(e) => setDeal({ ...deal, firstPercent: e.target.value })} className={input} />
                    </label>
                    <label className={label}>
                      Renewal %
                      <input type="number" min={0} max={100} step="0.01" placeholder={half != null ? `${half} (half)` : "Half of first"} value={deal.renewPercent} onChange={(e) => setDeal({ ...deal, renewPercent: e.target.value })} className={input} />
                    </label>
                    <label className={label}>
                      Monthly plan: months
                      <input required type="number" min={1} max={120} value={deal.monthlyMonths} onChange={(e) => setDeal({ ...deal, monthlyMonths: e.target.value })} className={input} />
                    </label>
                    <label className={label}>
                      Yearly plan: payments
                      <input required type="number" min={1} max={20} value={deal.yearlyPayments} onChange={(e) => setDeal({ ...deal, yearlyPayments: e.target.value })} className={input} />
                    </label>
                    <label className={label}>
                      Trial plan
                      <select required value={deal.planId} onChange={(e) => setDeal({ ...deal, planId: e.target.value })} className={input}>
                        {plans.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className={label}>
                      Free trial days
                      <input required type="number" min={1} max={90} value={deal.days} onChange={(e) => setDeal({ ...deal, days: e.target.value })} className={input} />
                    </label>
                  </div>
                  <p className="text-xs text-gray-500">
                    Monthly plans get commission for these many months from the client&apos;s first payment (2 months covers the first renewal). Yearly plans get it on these many
                    payments (2 = the sale and the first renewal). You can change the deal later on the person&apos;s page.
                  </p>
                  {error && (
                    <p className="text-sm text-red-600" role="alert">
                      {error}
                    </p>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <button type="submit" disabled={busy} className="h-10 px-5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-semibold">
                      {busy ? "Adding…" : "Accept and make code"}
                    </button>
                    <button type="button" disabled={busy} onClick={() => setOpenId(null)} className="h-10 px-4 rounded-lg border bg-white text-sm font-medium">
                      Not now
                    </button>
                  </div>
                </form>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Bheje hue link jo abhi chal rahe hain (form abhi nahi bhara)

export function WaitingLinks({ links, onChange }: { links: JoinLink[]; onChange: () => void }) {
  const [busy, setBusy] = useState(false);
  if (!links.length) return null;
  const cancel = async (l: JoinLink) => {
    if (!(await confirmDialog(`Close the join link of ${l.name}? The link stops working. You can make a new one.`))) return;
    setBusy(true);
    try {
      const j = await post(`/api/admin/sales/invites/${l.id}`, "PATCH", { action: "cancel" });
      if (!j.success) toast.error(j.error || "Could not close the link");
      else toast.success(j.data.message);
      onChange();
    } catch {
      toast.error("Network problem — please try again");
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="bg-white rounded-xl border p-4 sm:p-5">
      <h2 className="text-lg font-bold text-[#0B2545]">Links sent, form not filled yet ({links.length})</h2>
      <div className="mt-2 divide-y">
        {links.map((l) => (
          <div key={l.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
            <div>
              <p className="font-medium text-gray-900 flex flex-wrap items-center gap-2">
                {l.name}
                <span className={`text-xs font-semibold rounded-full px-2 py-0.5 ${typeBadge(isPartnerType(l.type) ? l.type : "SALES_PARTNER")}`}>{partnerLabel(l.type)}</span>
              </p>
              <p className="text-sm text-gray-500">
                {l.phone} · works until {fmtTime(l.expiresAt)}
              </p>
            </div>
            <button type="button" disabled={busy} onClick={() => cancel(l)} className="h-9 px-3 rounded-lg border text-sm font-medium bg-white">
              Close link
            </button>
          </div>
        ))}
      </div>
    </section>
  );
}
