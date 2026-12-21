"use client";

import { toast } from "sonner";
import { Copy } from "lucide-react";
import { WhatsAppIcon } from "@/components/landing/SocialButtons";
import { PARTNER_LABEL, PARTNER_TYPES, type PartnerType } from "@/lib/sales-types";

// Sales person ka form — naya banate waqt aur badalte waqt ek jaisa

export interface AgentFormValue {
  name: string;
  email: string;
  phone: string;
  type: PartnerType;
  firstPercent: string;
  renewPercent: string;
  monthlyMonths: string;
  yearlyPayments: string;
  city: string;
  address: string;
  pan: string;
  bankName: string;
  bankAccount: string;
  bankIfsc: string;
  upiId: string;
  note: string;
  // Sirf naya banate waqt — pakka trial code
  planId: string;
  days: string;
}

export const EMPTY_AGENT: AgentFormValue = {
  name: "",
  email: "",
  phone: "",
  type: "SALES_PARTNER",
  firstPercent: "",
  renewPercent: "",
  monthlyMonths: "12",
  yearlyPayments: "2",
  city: "",
  address: "",
  pan: "",
  bankName: "",
  bankAccount: "",
  bankIfsc: "",
  upiId: "",
  note: "",
  planId: "",
  days: "30",
};

// API ko bhejne layak — renewal khaali = pehli ka aadha (server banata hai)
export function agentPayload(f: AgentFormValue) {
  return {
    name: f.name,
    email: f.email,
    phone: f.phone,
    type: f.type,
    firstPercent: f.firstPercent,
    renewPercent: f.renewPercent.trim() === "" ? undefined : f.renewPercent,
    monthlyMonths: f.monthlyMonths,
    yearlyPayments: f.yearlyPayments,
    city: f.city,
    address: f.address,
    pan: f.pan,
    bankName: f.bankName,
    bankAccount: f.bankAccount,
    bankIfsc: f.bankIfsc,
    upiId: f.upiId,
    note: f.note,
  };
}

const input = "w-full h-10 px-3 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#1E6FD9]";
const label = "grid gap-1 text-sm font-medium text-gray-700";

export function AgentForm({
  value: f,
  onChange,
  plans,
  withCode = false,
}: {
  value: AgentFormValue;
  onChange: (v: AgentFormValue) => void;
  plans?: { id: string; label: string }[];
  withCode?: boolean;
}) {
  const set = (patch: Partial<AgentFormValue>) => onChange({ ...f, ...patch });
  const half = Number(f.firstPercent) > 0 ? Math.round((Number(f.firstPercent) / 2) * 100) / 100 : null;
  return (
    <div className="grid gap-5">
      <fieldset className="grid sm:grid-cols-3 gap-3">
        <legend className="text-sm font-bold text-[#0B2545] mb-2">Type</legend>
        <label className={label}>
          Sales person type *
          <select value={f.type} onChange={(e) => set({ type: e.target.value as PartnerType })} className={input}>
            {PARTNER_TYPES.map((t) => (
              <option key={t} value={t}>
                {PARTNER_LABEL[t]}
              </option>
            ))}
          </select>
        </label>
        <label className={label}>
          City {f.type === "CITY_PARTNER" ? "*" : <span className="font-normal text-xs text-gray-500">(optional)</span>}
          <input required={f.type === "CITY_PARTNER"} maxLength={80} value={f.city} onChange={(e) => set({ city: e.target.value })} className={input} />
        </label>
        <p className="sm:col-span-3 text-xs text-gray-500">Only one City Sales Partner can be active in a city. There is no such limit for Sales Partners.</p>
      </fieldset>

      <fieldset className="grid sm:grid-cols-3 gap-3">
        <legend className="text-sm font-bold text-[#0B2545] mb-2">Login</legend>
        <label className={label}>
          Name *
          <input required maxLength={80} value={f.name} onChange={(e) => set({ name: e.target.value })} className={input} />
        </label>
        <label className={label}>
          Email * <span className="font-normal text-xs text-gray-500">(login ID)</span>
          <input required type="email" autoCapitalize="none" value={f.email} onChange={(e) => set({ email: e.target.value })} className={input} />
        </label>
        <label className={label}>
          Mobile *
          <input required inputMode="numeric" placeholder="10-digit number" value={f.phone} onChange={(e) => set({ phone: e.target.value })} className={input} />
        </label>
        {withCode && (
          <p className="sm:col-span-3 text-xs text-gray-500">
            If this email already has an AADANT28 business account, the sales account is added to that login. The person keeps their own name and password, and no new password is made.
          </p>
        )}
      </fieldset>

      <fieldset className="grid sm:grid-cols-4 gap-3">
        <legend className="text-sm font-bold text-[#0B2545] mb-2">Deal (commission)</legend>
        <label className={label}>
          First payment % *
          <input required type="number" min={0} max={100} step="0.01" value={f.firstPercent} onChange={(e) => set({ firstPercent: e.target.value })} className={input} />
        </label>
        <label className={label}>
          Renewal %
          <input type="number" min={0} max={100} step="0.01" placeholder={half != null ? `${half} (half)` : "Half of first"} value={f.renewPercent} onChange={(e) => set({ renewPercent: e.target.value })} className={input} />
        </label>
        <label className={label}>
          Monthly plan: months
          <input required type="number" min={1} max={120} value={f.monthlyMonths} onChange={(e) => set({ monthlyMonths: e.target.value })} className={input} />
        </label>
        <label className={label}>
          Yearly plan: payments
          <input required type="number" min={1} max={20} value={f.yearlyPayments} onChange={(e) => set({ yearlyPayments: e.target.value })} className={input} />
        </label>
        <p className="sm:col-span-4 text-xs text-gray-500">
          Commission is on what the client pays. First payment gets the first %, later payments the renewal % (empty = half). Monthly plans: only for these many months from the
          client&apos;s first payment. Yearly plans: only on these many payments. A change here applies to new payments only.
        </p>
      </fieldset>

      {withCode && (
        <fieldset className="grid sm:grid-cols-3 gap-3">
          <legend className="text-sm font-bold text-[#0B2545] mb-2">Trial code</legend>
          <label className={`${label} sm:col-span-2`}>
            Plan given during the trial
            <select required value={f.planId} onChange={(e) => set({ planId: e.target.value })} className={input}>
              {(plans ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </label>
          <label className={label}>
            Free trial days
            <input required type="number" min={1} max={90} value={f.days} onChange={(e) => set({ days: e.target.value })} className={input} />
          </label>
          <p className="sm:col-span-3 text-xs text-gray-500">The code works for all 4 businesses, has no use limit and does not expire. You can make more codes later.</p>
        </fieldset>
      )}

      <fieldset className="grid sm:grid-cols-3 gap-3">
        <legend className="text-sm font-bold text-[#0B2545] mb-2">Details and payment</legend>
        <label className={`${label} sm:col-span-3`}>
          Address
          <input maxLength={300} value={f.address} onChange={(e) => set({ address: e.target.value })} className={input} />
        </label>
        <label className={label}>
          PAN
          <input maxLength={10} autoCapitalize="characters" value={f.pan} onChange={(e) => set({ pan: e.target.value.toUpperCase() })} className={input} />
        </label>
        <label className={label}>
          UPI ID
          <input autoCapitalize="none" placeholder="name@bank" value={f.upiId} onChange={(e) => set({ upiId: e.target.value })} className={input} />
        </label>
        <label className={label}>
          Account holder name
          <input maxLength={100} value={f.bankName} onChange={(e) => set({ bankName: e.target.value })} className={input} />
        </label>
        <label className={label}>
          Bank account number
          <input inputMode="numeric" value={f.bankAccount} onChange={(e) => set({ bankAccount: e.target.value.replace(/\s/g, "") })} className={input} />
        </label>
        <label className={label}>
          IFSC
          <input autoCapitalize="characters" value={f.bankIfsc} onChange={(e) => set({ bankIfsc: e.target.value.toUpperCase() })} className={input} />
        </label>
        <label className={`${label} sm:col-span-3`}>
          Note <span className="font-normal text-xs text-gray-500">(only admins see this)</span>
          <input maxLength={500} value={f.note} onChange={(e) => set({ note: e.target.value })} className={input} />
        </label>
      </fieldset>
    </div>
  );
}

// Naya account / naya password — ek hi baar dikhta hai; copy ya WhatsApp karke sales person ko bhejo
// password nahi = join link se aaya (password usne khud banaya); sameLogin = pehle se bane business account mein juda (wahi password)
export function LoginDetails({ title, name, email, phone, password, code, sameLogin }: { title: string; name: string; email: string; phone?: string | null; password?: string; code?: string; sameLogin?: boolean }) {
  const ownPassword = sameLogin ? "the same as your AADANT28 account" : "the one you chose in the form";
  const text = () =>
    [
      `Hello ${name}, your AADANT28 sales account is ready.`,
      `Login: ${window.location.origin}/sales/login`,
      `Email: ${email}`,
      password ? `Password: ${password}` : `Password: ${ownPassword}`,
      code ? `Your trial code: ${code}` : "",
      password ? "Please change the password after you log in." : "",
    ]
      .filter(Boolean)
      .join("\n");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text());
      toast.success("Login details copied");
    } catch {
      toast.error("Could not copy — please select and copy");
    }
  };
  return (
    <div className="rounded-xl border-2 border-emerald-300 bg-emerald-50 p-5">
      <p className="font-bold text-emerald-900">{title}</p>
      <p className="text-sm text-emerald-900/80 mb-3">
        {password
          ? "This password is shown only now. Send it to the sales person."
          : sameLogin
            ? "This email already had an AADANT28 account, so the sales account is added to it. They log in with the same email and password. Send them the code."
            : "They log in with the email and password they filled in the form. Send them the code."}
      </p>
      <dl className="grid sm:grid-cols-2 gap-2 text-sm">
        <div>
          <dt className="text-gray-500">Email (login ID)</dt>
          <dd className="font-semibold break-all">{email}</dd>
        </div>
        {password && (
          <div>
            <dt className="text-gray-500">Password</dt>
            <dd className="font-mono font-semibold text-lg">{password}</dd>
          </div>
        )}
        {code && (
          <div>
            <dt className="text-gray-500">Trial code</dt>
            <dd className="font-mono font-semibold text-lg">{code}</dd>
          </div>
        )}
        <div>
          <dt className="text-gray-500">Login page</dt>
          <dd className="font-semibold">aadant28.in/sales/login</dd>
        </div>
      </dl>
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" onClick={copy} className="inline-flex items-center gap-1.5 h-10 px-4 rounded-lg bg-white border text-sm font-semibold">
          <Copy className="w-4 h-4" aria-hidden="true" /> Copy
        </button>
        {phone && (
          <button
            type="button"
            onClick={() => window.open(`https://wa.me/91${phone}?text=${encodeURIComponent(text())}`, "_blank", "noopener")}
            className="inline-flex items-center gap-1.5 h-10 px-4 rounded-lg bg-[#25D366] text-white text-sm font-semibold"
          >
            <WhatsAppIcon className="w-4 h-4" /> Send on WhatsApp
          </button>
        )}
      </div>
    </div>
  );
}
