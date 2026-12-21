"use client";

import { useState } from "react";
import { CheckCircle2 } from "lucide-react";

// Restaurant ki website ka "Book a table" form — request jaati hai (POST /api/public/site/<name>/book), pakki tab hoti hai
// jab restaurant Confirm kare.
const pad = (n: number) => String(n).padStart(2, "0");
const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

const field = "mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#C2410C]";
const label = "block text-sm font-medium text-slate-700";

export function BookForm({ site, restaurant, maxGuests, maxDays, noteMax }: { site: string; restaurant: string; maxGuests: number; maxDays: number; noteMax: number }) {
  const [f, setF] = useState({ name: "", phone: "", date: "", time: "", guests: "2", note: "", company: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  const today = new Date();
  const last = new Date(today.getTime() + maxDays * 86_400_000);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const res = await fetch(`/api/public/site/${site}/book`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: f.name, phone: f.phone, date: f.date, time: f.time, guests: Number(f.guests), note: f.note, company: f.company }),
      });
      const j = await res.json().catch(() => null);
      if (!j?.success) setError(j?.error || "Could not send your request. Please call the restaurant.");
      else setSent(true);
    } catch {
      setError("Could not connect. Please check your internet and try again.");
    }
    setBusy(false);
  };

  if (sent) {
    return (
      <div role="status" className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-center">
        <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" aria-hidden="true" />
        <h3 className="mt-3 text-lg font-bold text-slate-900">Request sent</h3>
        <p className="mt-1 text-sm leading-relaxed text-slate-700">
          {restaurant} will confirm your table by call or WhatsApp on {f.phone}. Your table is booked only after they confirm.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="bk-name" className={label}>Your name</label>
          <input id="bk-name" className={field} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required minLength={2} maxLength={60} autoComplete="name" />
        </div>
        <div>
          <label htmlFor="bk-phone" className={label}>Mobile number</label>
          <input id="bk-phone" className={field} value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value.replace(/[^\d+ ]/g, "") })} required inputMode="tel" autoComplete="tel" maxLength={15} placeholder="10-digit mobile" />
        </div>
        <div>
          <label htmlFor="bk-date" className={label}>Date</label>
          <input id="bk-date" type="date" className={field} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} required min={dayKey(today)} max={dayKey(last)} />
        </div>
        <div>
          <label htmlFor="bk-time" className={label}>Time</label>
          <input id="bk-time" type="time" className={field} value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })} required step={900} />
        </div>
        <div>
          <label htmlFor="bk-guests" className={label}>Guests</label>
          <select id="bk-guests" className={field} value={f.guests} onChange={(e) => setF({ ...f, guests: e.target.value })}>
            {Array.from({ length: maxGuests }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="bk-note" className={label}>Note (optional)</label>
          <input id="bk-note" className={field} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} maxLength={noteMax} placeholder="Birthday, high chair, window table" />
        </div>
      </div>
      {/* Bot ke liye jaal — insaan ko nahi dikhta */}
      <div className="hidden" aria-hidden="true">
        <label htmlFor="bk-company">Company</label>
        <input id="bk-company" tabIndex={-1} autoComplete="off" value={f.company} onChange={(e) => setF({ ...f, company: e.target.value })} />
      </div>
      {error && <p role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <button type="submit" disabled={busy} className="mt-5 inline-flex w-full items-center justify-center rounded-full bg-[#C2410C] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#9A3412] disabled:opacity-60 sm:w-auto">
        {busy ? "Sending…" : "Send table request"}
      </button>
      <p className="mt-3 text-xs text-slate-500">This sends a request. The restaurant confirms it by call or WhatsApp.</p>
    </form>
  );
}
