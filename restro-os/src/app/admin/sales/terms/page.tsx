"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { ArrowLeft } from "lucide-react";
import { confirmDialog } from "@/components/dialogs";
import { TermsPlan, TermsText, card, sectionTitle } from "@/components/sales/report-view";
import { PARTNER_LABEL, PARTNER_TYPES, type PartnerTerms, type PartnerType, type SalesTerms } from "@/lib/sales-types";

const input = "w-full h-10 px-3 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#1E6FD9]";
const label = "grid gap-1 text-sm font-medium text-gray-700";

// Form mein ank bhi text hote hain (khaali chhod sakein) — bhejte waqt server ank banata hai
type Draft = Record<PartnerType, Record<keyof PartnerTerms, string>>;
const toDraft = (t: SalesTerms): Draft =>
  Object.fromEntries(PARTNER_TYPES.map((k) => [k, Object.fromEntries(Object.entries(t[k]).map(([f, v]) => [f, String(v)]))])) as Draft;
const preview = (d: Draft[PartnerType]): PartnerTerms => ({
  firstTarget: Number(d.firstTarget) || 0,
  monthlyTarget: Number(d.monthlyTarget) || 0,
  firstPercent: Number(d.firstPercent) || 0,
  belowPercent: Number(d.belowPercent) || 0,
  targetPercent: Number(d.targetPercent) || 0,
  topPercent: Number(d.topPercent) || 0,
  text: d.text,
});

const NUMBERS: [keyof PartnerTerms, string, boolean][] = [
  ["firstTarget", "First month target (sales)", false],
  ["monthlyTarget", "Monthly target after that (sales)", false],
  ["firstPercent", "First month %", true],
  ["belowPercent", "Below target %", true],
  ["targetPercent", "At target %", true],
  ["topPercent", "3 months in a row %", true],
];

// Sales team ki terms — dono type ki. Sales person ke panel ("Your terms") aur join form mein yahi dikhti hain.
export default function AdminSalesTerms() {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [defaults, setDefaults] = useState<SalesTerms | null>(null);
  const [tab, setTab] = useState<PartnerType>("CITY_PARTNER");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      try {
        const j = await (await fetch("/api/admin/sales/terms", { cache: "no-store" })).json();
        if (!j.success) return toast.error(j.error);
        setDraft(toDraft(j.data.terms));
        setDefaults(j.data.defaults);
      } catch {
        toast.error("Could not load the terms");
      }
    })();
  }, []);

  if (!draft) return <div className="h-64 rounded-xl bg-white border animate-pulse" />;
  const d = draft[tab];
  const set = (field: keyof PartnerTerms, value: string) => setDraft({ ...draft, [tab]: { ...d, [field]: value } });

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSaving(true);
    try {
      const j = await (await fetch("/api/admin/sales/terms", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(draft) })).json();
      if (!j.success) return setError(j.error || "Could not save");
      setDraft(toDraft(j.data.terms));
      toast.success("Terms saved. Sales people see them now.");
    } catch {
      setError("Network problem — please try again");
    } finally {
      setSaving(false);
    }
  };
  const reset = async () => {
    if (!defaults) return;
    if (!(await confirmDialog(`Put back the first ${PARTNER_LABEL[tab]} terms here? Nothing is saved until you press Save.`))) return;
    setDraft({ ...draft, [tab]: toDraft(defaults)[tab] });
  };

  return (
    <div className="grid gap-5">
      <div>
        <Link href="/admin/sales" className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-800 mb-2">
          <ArrowLeft className="w-4 h-4" aria-hidden="true" /> Sales Team
        </Link>
        <h1 className="text-2xl font-bold text-[#0B2545]">Sales terms</h1>
        <p className="text-gray-500 text-sm">
          Every sales person sees the terms of their type in their panel, and in the join form before they agree. These terms are only shown. Commission is counted from the % you
          set for each sales person.
        </p>
      </div>

      <div className="inline-flex rounded-lg border bg-white p-1 w-fit">
        {PARTNER_TYPES.map((t) => (
          <button key={t} type="button" onClick={() => setTab(t)} className={`h-9 px-4 rounded-md text-sm font-semibold ${tab === t ? "bg-[#1E6FD9] text-white" : "text-gray-600"}`}>
            {PARTNER_LABEL[t]}
          </button>
        ))}
      </div>

      <div className="grid lg:grid-cols-2 gap-5 items-start">
        <form onSubmit={save} className={`${card} grid gap-4`}>
          <h2 className={sectionTitle}>{PARTNER_LABEL[tab]}</h2>
          <div className="grid grid-cols-2 gap-3">
            {NUMBERS.map(([field, text, isPercent]) => (
              <label key={field} className={label}>
                {text}
                <input required type="number" min={0} max={isPercent ? 100 : 1000} step={isPercent ? "0.01" : "1"} value={d[field]} onChange={(e) => set(field, e.target.value)} className={input} />
              </label>
            ))}
          </div>
          <label className={label}>
            Other terms
            <textarea rows={18} maxLength={8000} value={d.text} onChange={(e) => set("text", e.target.value)} className="w-full p-3 border border-gray-300 rounded-lg text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#1E6FD9]" />
            <span className="font-normal text-xs text-gray-500">A line that starts with &quot;- &quot; is a point. Any other line is a heading.</span>
          </label>
          {error && (
            <p className="text-sm text-red-600" role="alert">
              {error}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={saving} className="h-11 px-6 rounded-lg bg-[#1E6FD9] hover:bg-[#1558B0] disabled:opacity-60 text-white font-semibold">
              {saving ? "Saving…" : "Save both types"}
            </button>
            <button type="button" onClick={reset} className="h-11 px-4 rounded-lg border bg-white text-sm font-medium">
              Put back the first terms
            </button>
          </div>
        </form>

        <div className={`${card} grid gap-4`}>
          <h2 className={sectionTitle}>How the sales person sees it</h2>
          <div>
            <p className="font-semibold text-gray-900 mb-1">Commission plan</p>
            <TermsPlan t={preview(d)} />
          </div>
          <TermsText text={d.text} />
        </div>
      </div>
    </div>
  );
}
