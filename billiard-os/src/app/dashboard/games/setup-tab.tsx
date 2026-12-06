"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Pencil, Plus, QrCode } from "lucide-react";
import { confirmDialog } from "@/components/dialogs";
import { CURRENCY_SYMBOL, GAME_KINDS, GAME_KIND_LABEL, GAME_MODES, GAME_MODE_LABEL, currencySymbol, pricingLabel, round2, setCurrency, tableRate, type GamePricing } from "@/lib/game-calc";
import { Modal, inr } from "./ui";

interface Row {
  id: string;
  label: string;
  area: string;
  kind: string | null;
  ratePerHour: number | null;
  basePlayers: number;
  extraRate: number;
  capFrom: number | null;
  capRate: number | null;
  minCharge: number;
  mode: string;
  frameRate: number | null;
}
interface SetupData {
  gameTables: Row[];
  otherTables: Row[];
  settings: { needsApproval: boolean; taxPercent: number; currency: string; staffSeeSales: boolean };
  isOwner: boolean;
}

// rate = PLAYER/TABLE mein; TABLE mein form pe "per minute" (save pe ×60 = ghanta), frame = FRAME mein
type Form = { tableId?: string; label: string; kind: string; mode: string; frame: string; rate: string; perMin: string; base: string; extra: string; capFrom: string; capRate: string; min: string };

const blankForm = (label = "", tableId?: string): Form => ({ tableId, label, kind: "SNOOKER", mode: "FRAME", frame: "", rate: "", perMin: "", base: "2", extra: "", capFrom: "", capRate: "", min: "" });
const formOf = (r: Row): Form => ({
  tableId: r.id,
  label: r.label,
  kind: r.kind!,
  mode: r.mode,
  frame: r.frameRate != null ? String(r.frameRate) : "",
  perMin: r.mode === "TABLE" && r.ratePerHour ? String(round2(r.ratePerHour / 60)) : "",
  rate: String(r.ratePerHour ?? ""),
  base: String(r.basePlayers),
  extra: r.extraRate ? String(r.extraRate) : "",
  capFrom: r.capFrom ? String(r.capFrom) : "",
  capRate: r.capRate != null ? String(r.capRate) : "",
  min: r.minCharge ? String(r.minCharge) : "",
});

// Form se rate (preview + save dono)
function formPricing(f: Form): GamePricing {
  const capFrom = parseInt(f.capFrom) || null;
  const capRate = f.capRate.trim() === "" ? null : parseFloat(f.capRate) || 0;
  return {
    ratePerHour: parseFloat(f.rate) || 0,
    basePlayers: Math.max(1, parseInt(f.base) || 1),
    extraRate: parseFloat(f.extra) || 0,
    capFrom: capFrom && capRate != null ? capFrom : null,
    capRate: capFrom && capRate != null ? capRate : null,
  };
}
const perMinute = (f: Form) => parseFloat(f.perMin) || 0;

// Preview — kitne players pe table ka kitna rate
function previewRows(p: GamePricing) {
  const counts = [...new Set([1, p.basePlayers, p.basePlayers + 1, 4, 6, p.capFrom ?? 0, 8].filter((n) => n >= 1 && n <= 12))].sort((a, b) => a - b);
  return counts.map((n) => ({ n, rate: tableRate(n, p) }));
}

async function send(method: "POST" | "PATCH", body: object) {
  try {
    const res = await fetch("/billiard/api/game-tables", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    return await res.json();
  } catch {
    return { success: false, error: "Something went wrong" };
  }
}

// Game tables ka setup — rate (per player per ghanta), minimum, QR se start pe approval, GST
export function SetupTab({ onSaved }: { onSaved: () => void }) {
  const [data, setData] = useState<SetupData | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [busy, setBusy] = useState(false);
  const [tax, setTax] = useState("");

  const load = async () => {
    try {
      const j = await (await fetch("/billiard/api/game-tables")).json();
      if (j.success) {
        setData(j.data);
        setTax(String(j.data.settings.taxPercent));
      }
    } catch {}
  };
  useEffect(() => {
    load();
  }, []);

  const saveTable = async () => {
    if (!form) return;
    const pricing = formPricing(form);
    let payload: object;
    if (form.mode === "FRAME") {
      const frame = parseFloat(form.frame) || 0;
      if (!(frame > 0)) return toast.error("Enter the rate per frame");
      payload = { kind: form.kind, mode: "FRAME", frameRate: frame, ratePerHour: 0, basePlayers: 2 };
    } else if (form.mode === "TABLE") {
      if (!(perMinute(form) > 0)) return toast.error("Enter the rate per minute");
      payload = { kind: form.kind, mode: "TABLE", ratePerHour: round2(perMinute(form) * 60), basePlayers: 2, minCharge: parseFloat(form.min) || 0 };
    } else {
      if (!(pricing.ratePerHour > 0)) return toast.error("Enter the table rate per hour");
      if ((form.capFrom.trim() === "") !== (form.capRate.trim() === "")) return toast.error("For a big group rate, fill both boxes or leave both empty");
      payload = { kind: form.kind, mode: "PLAYER", ...pricing, minCharge: parseFloat(form.min) || 0 };
    }
    setBusy(true);
    const d = form.tableId ? await send("PATCH", { tableId: form.tableId, ...payload }) : await send("POST", { label: form.label.trim(), ...payload });
    setBusy(false);
    if (!d.success) return toast.error(d.error || "Could not save");
    toast.success("Saved");
    setForm(null);
    load();
    onSaved();
  };

  const saveSettings = async (needsApproval: boolean, taxPercent: number) => {
    const d = await send("PATCH", { needsApproval, taxPercent });
    if (!d.success) return toast.error(d.error || "Could not save");
    toast.success("Saved");
    load();
    onSaved();
  };

  // Sirf owner — currency / is branch ka staff aaj ka sale dekhe
  const saveOwner = async (body: { currency?: string; staffSeeSales?: boolean }) => {
    const d = await send("PATCH", body);
    if (!d.success) return toast.error(d.error || "Could not save");
    if (body.currency) setCurrency(body.currency);
    toast.success("Saved");
    load();
    onSaved();
  };

  const removeGame = async (r: Row) => {
    if (!(await confirmDialog(`Make ${r.label} a food-only table? Its game history stays.`, { confirmLabel: "Remove game", danger: true }))) return;
    const d = await send("PATCH", { tableId: r.id, removeGame: true });
    if (!d.success) return toast.error(d.error || "Could not save");
    load();
    onSaved();
  };

  if (!data) return <p className="text-sm text-gray-500">Loading…</p>;

  return (
    <div className="space-y-6">
      <section className="bg-white border rounded-2xl p-4">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-bold text-gray-900">Game tables</h2>
          <button onClick={() => setForm(blankForm())} className="h-9 px-3 rounded-lg bg-[#1E6FD9] hover:bg-[#1558B0] text-white text-sm font-semibold flex items-center gap-1">
            <Plus className="w-4 h-4" aria-hidden="true" /> New table
          </button>
        </div>
        {data.gameTables.length === 0 ? (
          <p className="text-sm text-gray-500">No game tables yet. Add your snooker / pool tables with their rate.</p>
        ) : (
          <div className="divide-y">
            {data.gameTables.map((r) => (
              <div key={r.id} className="py-3 flex items-center gap-3">
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-gray-900">{r.label} <span className="text-xs font-normal text-gray-500">· {GAME_KIND_LABEL[r.kind!] ?? r.kind}</span></p>
                  <p className="text-xs text-gray-500">
                    {pricingLabel({ ...r, ratePerHour: r.ratePerHour ?? 0 })}
                    {r.mode !== "PLAYER" ? " · loser pays" : ""}
                    {r.minCharge > 0 ? ` · min bill ${inr(r.minCharge)}` : ""}
                  </p>
                </div>
                <button onClick={() => setForm(formOf(r))} aria-label={`Edit ${r.label}`} className="w-9 h-9 rounded-lg border flex items-center justify-center text-gray-500 hover:bg-gray-50">
                  <Pencil className="w-4 h-4" aria-hidden="true" />
                </button>
                <button onClick={() => removeGame(r)} className="text-xs text-red-600 hover:underline">Remove game</button>
              </div>
            ))}
          </div>
        )}
        {data.otherTables.length > 0 && (
          <div className="mt-4 pt-4 border-t">
            <p className="text-sm text-gray-600 mb-2">Use an existing table for games:</p>
            <div className="flex flex-wrap gap-2">
              {data.otherTables.map((r) => (
                <button key={r.id} onClick={() => setForm(blankForm(r.label, r.id))} className="h-8 px-3 rounded-full border text-sm hover:bg-gray-50">
                  + {r.label}
                </button>
              ))}
            </div>
          </div>
        )}
        <Link href="/dashboard/tables" className="mt-4 inline-flex items-center gap-1.5 text-sm text-[#1E6FD9] font-medium">
          <QrCode className="w-4 h-4" aria-hidden="true" /> Print table QR codes (Tables &amp; QR)
        </Link>
        <p className="text-xs text-gray-500 mt-1">One QR per table — customers start the game, add players, pay and order food from it.</p>
      </section>

      <section className="bg-white border rounded-2xl p-4 space-y-4">
        <h2 className="font-bold text-gray-900">Settings</h2>
        {data.isOwner && (
          <>
            <label className="flex items-start gap-3 cursor-pointer">
              <input type="checkbox" checked={data.settings.staffSeeSales} onChange={(e) => saveOwner({ staffSeeSales: e.target.checked })} className="w-4 h-4 mt-1" />
              <span>
                <span className="font-medium text-gray-900">Staff can see today&apos;s sales</span>
                <span className="block text-sm text-gray-500">
                  Off: only you see the money collected today, the day&apos;s totals and History amounts. Staff still see the bill of the game they settle. Applies to this branch.
                </span>
              </span>
            </label>
            <div>
              <span className="font-medium text-gray-900">Currency</span>
              <div className="mt-2 flex gap-2">
                {Object.entries(CURRENCY_SYMBOL).map(([code, sym]) => (
                  <button
                    key={code}
                    type="button"
                    aria-pressed={data.settings.currency === code}
                    onClick={() => data.settings.currency !== code && saveOwner({ currency: code })}
                    className={`h-9 px-4 rounded-lg border text-sm font-semibold ${data.settings.currency === code ? "bg-[#1E6FD9] text-white border-[#1E6FD9]" : "hover:bg-gray-50"}`}
                  >
                    {sym.trim()} {code === "INR" ? "India" : "Pakistan"}
                  </button>
                ))}
              </div>
              <p className="text-sm text-gray-500 mt-1">How money is shown on game tables, game bills and the table QR.</p>
            </div>
          </>
        )}
        <label className="flex items-start gap-3 cursor-pointer">
          <input type="checkbox" checked={data.settings.needsApproval} onChange={(e) => saveSettings(e.target.checked, data.settings.taxPercent)} className="w-4 h-4 mt-1" />
          <span>
            <span className="font-medium text-gray-900">Staff starts the timer</span>
            <span className="block text-sm text-gray-500">When a customer starts a game from the QR, the timer waits until staff taps “Start timer”. Stops people starting games from outside.</span>
          </span>
        </label>
        <div>
          <label htmlFor="game-gst" className="font-medium text-gray-900">GST on game charges (%)</label>
          <p className="text-sm text-gray-500 mb-2">0 if your rates already include GST or you are not registered.</p>
          <div className="flex gap-2">
            <input id="game-gst" value={tax} onChange={(e) => setTax(e.target.value)} inputMode="decimal" className="w-24 h-10 px-3 border border-gray-300 rounded-lg text-sm" />
            <button
              onClick={() => {
                const n = parseFloat(tax) || 0;
                if (n < 0 || n > 28) return toast.error("GST must be between 0 and 28");
                saveSettings(data.settings.needsApproval, n);
              }}
              className="h-10 px-4 rounded-lg border text-sm font-semibold hover:bg-gray-50"
            >
              Save
            </button>
          </div>
        </div>
      </section>

      {form && (
        <Modal title={form.tableId ? `Game on ${form.label}` : "New game table"} onClose={() => setForm(null)}>
          <div className="space-y-3">
            {!form.tableId && (
              <label className="block">
                <span className="text-sm font-medium text-gray-700">Table name</span>
                <input value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} maxLength={30} placeholder="Snooker 1" className="mt-1 w-full h-10 px-3 border border-gray-300 rounded-lg text-sm" />
              </label>
            )}
            <div>
              <span className="text-sm font-medium text-gray-700">Game</span>
              <div className="mt-1 grid grid-cols-4 gap-2">
                {GAME_KINDS.map((k) => (
                  <button key={k} type="button" aria-pressed={form.kind === k} onClick={() => setForm({ ...form, kind: k })} className={`h-9 rounded-lg border text-sm font-medium ${form.kind === k ? "bg-[#1E6FD9] text-white border-[#1E6FD9]" : "hover:bg-gray-50"}`}>
                    {GAME_KIND_LABEL[k]}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <span className="text-sm font-medium text-gray-700">How do players pay?</span>
              <div className="mt-1 grid grid-cols-1 gap-2">
                {GAME_MODES.map((m) => (
                  <button
                    key={m}
                    type="button"
                    aria-pressed={form.mode === m}
                    onClick={() => setForm({ ...form, mode: m })}
                    className={`text-left rounded-lg border px-3 py-2 text-sm ${form.mode === m ? "border-[#1E6FD9] bg-[#F6FAFF] ring-1 ring-[#1E6FD9]" : "hover:bg-gray-50"}`}
                  >
                    <span className="font-semibold text-gray-900">{GAME_MODE_LABEL[m]}</span>
                    <span className="block text-xs text-gray-500">
                      {m === "FRAME"
                        ? "Fixed price for each frame. When it ends, staff choose who lost — they pay."
                        : m === "TABLE"
                          ? "One timer for the table, price per minute (e.g. century). The loser pays."
                          : "Each player has their own timer. Players can join or leave any time."}
                    </span>
                  </button>
                ))}
              </div>
            </div>
            {form.mode === "FRAME" && (
              <label className="block">
                <span className="text-sm font-medium text-gray-700">Price per frame ({currencySymbol()})</span>
                <input value={form.frame} onChange={(e) => setForm({ ...form, frame: e.target.value })} inputMode="decimal" placeholder="200" className="mt-1 w-full h-10 px-3 border border-gray-300 rounded-lg text-sm" />
              </label>
            )}
            {form.mode === "TABLE" && (
              <label className="block">
                <span className="text-sm font-medium text-gray-700">Price per minute ({currencySymbol()})</span>
                <input value={form.perMin} onChange={(e) => setForm({ ...form, perMin: e.target.value })} inputMode="decimal" placeholder="10" className="mt-1 w-full h-10 px-3 border border-gray-300 rounded-lg text-sm" />
                {perMinute(form) > 0 && <span className="text-xs text-gray-500">1 hour = {inr(round2(perMinute(form) * 60))}, however many play.</span>}
              </label>
            )}
            {form.mode === "PLAYER" && (
            <>
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="text-sm font-medium text-gray-700">Table rate per hour </span>
                <input value={form.rate} onChange={(e) => setForm({ ...form, rate: e.target.value })} inputMode="decimal" placeholder="300" className="mt-1 w-full h-10 px-3 border border-gray-300 rounded-lg text-sm" />
              </label>
              <label className="block">
                <span className="text-sm font-medium text-gray-700">Players in this rate</span>
                <input value={form.base} onChange={(e) => setForm({ ...form, base: e.target.value })} inputMode="numeric" placeholder="2" className="mt-1 w-full h-10 px-3 border border-gray-300 rounded-lg text-sm" />
              </label>
            </div>
            <label className="block">
              <span className="text-sm font-medium text-gray-700">Each extra player adds per hour </span>
              <input value={form.extra} onChange={(e) => setForm({ ...form, extra: e.target.value })} inputMode="decimal" placeholder="20" className="mt-1 w-full h-10 px-3 border border-gray-300 rounded-lg text-sm" />
            </label>
            <div>
              <span className="text-sm font-medium text-gray-700">Big group fixed rate <span className="text-gray-400 font-normal">(optional)</span></span>
              <div className="mt-1 flex items-center gap-2 text-sm">
                <span className="text-gray-600">From</span>
                <input value={form.capFrom} onChange={(e) => setForm({ ...form, capFrom: e.target.value })} inputMode="numeric" placeholder="8" aria-label="Big group from how many players" className="w-16 h-10 px-3 border border-gray-300 rounded-lg" />
                <span className="text-gray-600">players, {currencySymbol()}</span>
                <input value={form.capRate} onChange={(e) => setForm({ ...form, capRate: e.target.value })} inputMode="decimal" placeholder="450" aria-label="Big group rate per hour" className="flex-1 min-w-0 h-10 px-3 border border-gray-300 rounded-lg" />
                <span className="text-gray-600">/hr</span>
              </div>
            </div>
            {formPricing(form).ratePerHour > 0 && (
              <div className="rounded-xl bg-[#F6FAFF] border border-[#CFE3F9] p-3">
                <p className="text-xs font-semibold text-gray-700 mb-1">Table rate per hour</p>
                <div className="grid grid-cols-3 gap-x-3 gap-y-1 text-sm">
                  {previewRows(formPricing(form)).map(({ n, rate }) => (
                    <span key={n} className="flex justify-between gap-2">
                      <span className="text-gray-500">{n} {n === 1 ? "player" : "players"}</span>
                      <span className="font-semibold">{inr(rate)}</span>
                    </span>
                  ))}
                </div>
                <p className="text-xs text-gray-500 mt-2">Shared equally by the players at that time, charged by the minute.</p>
              </div>
            )}
            </>
            )}
            {form.mode !== "FRAME" && (
            <label className="block">
              <span className="text-sm font-medium text-gray-700">Minimum bill per game <span className="text-gray-400 font-normal">(optional)</span></span>
              <input value={form.min} onChange={(e) => setForm({ ...form, min: e.target.value })} inputMode="decimal" placeholder="0" className="mt-1 w-full h-10 px-3 border border-gray-300 rounded-lg text-sm" />
              <span className="text-xs text-gray-500">If the whole game comes to less, the last payment is raised to this.</span>
            </label>
            )}
            {form.tableId && <p className="text-xs text-gray-500">A new rate applies from the next game.</p>}
          </div>
          <button onClick={saveTable} disabled={busy} className="mt-5 w-full h-12 rounded-xl bg-[#1E6FD9] hover:bg-[#1558B0] text-white font-semibold disabled:opacity-50">
            {busy ? "Saving…" : "Save"}
          </button>
        </Modal>
      )}
    </div>
  );
}
