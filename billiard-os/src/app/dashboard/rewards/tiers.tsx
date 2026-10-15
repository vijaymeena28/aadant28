"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Crown, Plus, Trash2 } from "lucide-react";

interface Row {
  name: string;
  minVisits: string;
  discountPercent: string;
  maxDiscount: string;
  members?: number;
}

const SUGGESTED: Row[] = [
  { name: "Silver", minVisits: "5", discountPercent: "5", maxDiscount: "" },
  { name: "Gold", minVisits: "15", discountPercent: "10", maxDiscount: "" },
  { name: "Platinum", minVisits: "30", discountPercent: "15", maxDiscount: "" },
];
const input = "w-full h-10 px-2 border border-gray-300 rounded-lg text-sm text-gray-900";

// Membership levels — itni visits ke baad har order pe apne aap % chhoot (offer se zyada ho tab)
export function TierEditor() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const load = () =>
    fetch("/billiard/api/loyalty/tiers")
      .then((r) => r.json())
      .then((j) =>
        setRows(
          j.success
            ? j.data.map((t: { name: string; minVisits: number; discountPercent: number; maxDiscount: number | null; members: number }) => ({
                name: t.name,
                minVisits: String(t.minVisits),
                discountPercent: String(t.discountPercent),
                maxDiscount: t.maxDiscount ? String(t.maxDiscount) : "",
                members: t.members,
              }))
            : []
        )
      )
      .catch(() => setRows([]));

  useEffect(() => {
    load();
  }, []);

  const set = (i: number, k: keyof Row, v: string) => setRows((r) => r && r.map((x, j) => (j === i ? { ...x, [k]: v } : x)));

  const save = async (list: Row[]) => {
    setError("");
    setSaving(true);
    try {
      const j = await (
        await fetch("/billiard/api/loyalty/tiers", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            tiers: list.map((r) => ({ name: r.name, minVisits: r.minVisits, discountPercent: r.discountPercent, maxDiscount: r.maxDiscount || null })),
          }),
        })
      ).json();
      if (!j.success) setError(j.error || "Could not save");
      else {
        toast.success(list.length ? "Levels saved — discounts apply automatically" : "Levels turned off");
        load();
      }
    } catch {
      setError("Network problem — please try again");
    } finally {
      setSaving(false);
    }
  };

  if (rows === null) return null;

  return (
    <section className="bg-white rounded-xl border p-5 sm:p-6 mb-6">
      <h2 className="font-semibold text-gray-900 flex items-center gap-2">
        <Crown className="w-5 h-5 text-amber-500" aria-hidden="true" /> Membership levels
      </h2>
      <p className="text-xs text-gray-500 mt-1 mb-4">
        After this many visits (settled table bills), the guest&apos;s level discount applies automatically to every order placed with their phone number. If an offer is bigger, the offer is used instead.
      </p>

      {rows.length === 0 ? (
        <div className="rounded-lg bg-amber-50 border border-amber-200 p-4 text-sm text-amber-900">
          Levels are off.
          <button onClick={() => setRows(SUGGESTED)} className="ml-2 font-semibold text-[#1E6FD9]">Use Silver / Gold / Platinum →</button>
        </div>
      ) : (
        <>
          <div className="hidden sm:grid grid-cols-[1.4fr_1fr_1fr_1fr_auto] gap-2 text-xs font-semibold text-gray-500 mb-1 px-1">
            <span>Level</span><span>After visits</span><span>Discount %</span><span>Max ₹ (opt.)</span><span />
          </div>
          <div className="grid gap-3 sm:gap-2">
            {rows.map((r, i) => (
              <div key={i} className="grid grid-cols-2 sm:grid-cols-[1.4fr_1fr_1fr_1fr_auto] gap-2 items-center rounded-lg sm:rounded-none border sm:border-0 p-2 sm:p-0">
                <label className="col-span-2 sm:col-span-1 grid gap-0.5 text-xs text-gray-500">
                  <span className="sm:hidden">Level name</span>
                  <input aria-label="Level name" value={r.name} onChange={(e) => set(i, "name", e.target.value)} maxLength={30} className={input} />
                </label>
                <label className="grid gap-0.5 text-xs text-gray-500">
                  <span className="sm:hidden">After visits</span>
                  <input aria-label="After visits" type="number" min={1} value={r.minVisits} onChange={(e) => set(i, "minVisits", e.target.value)} className={input} />
                </label>
                <label className="grid gap-0.5 text-xs text-gray-500">
                  <span className="sm:hidden">Discount %</span>
                  <input aria-label="Discount percent" type="number" min={1} max={50} value={r.discountPercent} onChange={(e) => set(i, "discountPercent", e.target.value)} className={input} />
                </label>
                <label className="grid gap-0.5 text-xs text-gray-500">
                  <span className="sm:hidden">Max ₹ (optional)</span>
                  <input aria-label="Max discount" type="number" min={1} value={r.maxDiscount} onChange={(e) => set(i, "maxDiscount", e.target.value)} placeholder="No limit" className={input} />
                </label>
                <div className="flex items-center gap-2 justify-end">
                  {r.members !== undefined && <span className="text-xs text-gray-500 whitespace-nowrap">{r.members} guests</span>}
                  <button onClick={() => setRows(rows.filter((_, j) => j !== i))} aria-label={`Remove ${r.name}`} className="w-10 h-10 rounded-lg border text-red-600 flex items-center justify-center hover:bg-red-50">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
          {rows.length < 5 && (
            <button onClick={() => setRows([...rows, { name: "", minVisits: "", discountPercent: "", maxDiscount: "" }])} className="mt-3 text-sm font-semibold text-[#1E6FD9] flex items-center gap-1">
              <Plus className="w-4 h-4" aria-hidden="true" /> Add level
            </button>
          )}
        </>
      )}

      {error && <p className="text-sm text-red-600 mt-3" role="alert">{error}</p>}
      <div className="flex gap-2 mt-4">
        <button onClick={() => save(rows)} disabled={saving} className="h-10 px-5 rounded-lg bg-[#1E6FD9] hover:bg-[#1558B0] disabled:opacity-60 text-white text-sm font-semibold">
          {saving ? "Saving…" : "Save levels"}
        </button>
      </div>
    </section>
  );
}
