"use client";

import { useEffect, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { confirmPayment, fetchStatus, money, openRazorpay } from "./site-order";

// Restaurant ki website ka "Book a table" form (POST /api/public/site/<name>/book).
// Booking rakam na ho: request jaati hai, pakki tab jab restaurant Confirm kare.
// Booking rakam ho (deposit > 0): Razorpay se payment hote hi table pakki — paisa restaurant ke apne Razorpay mein.
type Pay = { checkoutId: string; amount: number; razorpay: { keyId: string; orderId: string; amount: number; currency: string; name: string } };
const pad = (n: number) => String(n).padStart(2, "0");
const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

// Rang page ke theme se (--s-accent) — page.tsx ke <main> pe lage hain
const field = "mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-base text-slate-900 focus:border-transparent focus:outline-none focus:ring-2 focus:ring-[var(--s-accent)]";
const label = "block text-sm font-semibold text-slate-700";

export function BookForm({ site, restaurant, maxGuests, maxDays, noteMax, deposit, currency }: { site: string; restaurant: string; maxGuests: number; maxDays: number; noteMax: number; deposit: number; currency: string }) {
  const [f, setF] = useState({ name: "", phone: "", date: "", time: "", guests: "2", note: "", company: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  // Payment wali booking: unpaid = payment box band kar diya; waiting = paisa gaya, pakka hone ka intezaar; booked = pakki
  const [unpaid, setUnpaid] = useState<Pay | null>(null);
  const [waiting, setWaiting] = useState<string | null>(null);
  const [booked, setBooked] = useState(false);

  // Paisa ja chuka par jawab nahi aaya — har kuch second poochho (server khud Razorpay se pakka karta hai)
  useEffect(() => {
    if (!waiting) return;
    let stop = false;
    const tick = async () => {
      const st = await fetchStatus(site, waiting);
      if (stop || !st || st === "gone") return;
      if (st.state === "DONE") {
        setBooked(true);
        setWaiting(null);
      }
    };
    const t = window.setInterval(tick, 3000);
    return () => {
      stop = true;
      window.clearInterval(t);
    };
  }, [waiting, site]);

  const pay = async (p: Pay) => {
    setError("");
    setBusy(true);
    setUnpaid(null);
    const opened = await openRazorpay(p.razorpay, {
      description: `Table booking · ${restaurant}`,
      name: f.name,
      phone: f.phone,
      onPaid: (resp) => {
        // Paisa ja chuka — "Confirming" turant; pakka hote hi "Table booked"
        setBusy(false);
        setWaiting(p.checkoutId);
        confirmPayment(site, p.checkoutId, resp).then((st) => {
          if (st?.state !== "DONE") return;
          setBooked(true);
          setWaiting(null);
        });
      },
      onClose: () => {
        setBusy(false);
        setUnpaid(p);
      },
    });
    if (!opened) {
      setBusy(false);
      setUnpaid(p);
      setError("Could not open the payment screen. Please check your internet and try again.");
    }
  };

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
      else if (j.data?.razorpay) return pay({ checkoutId: j.data.checkoutId, amount: j.data.amount, razorpay: j.data.razorpay });
      else setSent(true);
    } catch {
      setError("Could not connect. Please check your internet and try again.");
    }
    setBusy(false);
  };
  // (payment wale raaste mein "return pay(...)" upar se hi nikal jaata hai — busy pay() sambhalta hai)

  const when = f.date && f.time ? `${new Date(`${f.date}T${f.time}`).toLocaleString("en-IN", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}` : "";
  const card = "rounded-3xl p-8 text-center text-slate-900 shadow-[0_40px_80px_-40px_rgba(0,0,0,0.6)]";

  if (booked) {
    return (
      <div role="status" className={`${card} border border-emerald-200 bg-emerald-50`}>
        <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" aria-hidden="true" />
        <h3 className="mt-3 text-lg font-bold text-slate-900">Table booked</h3>
        <p className="mt-1 text-sm leading-relaxed text-slate-700">
          {f.guests} {f.guests === "1" ? "guest" : "guests"} · {when}. Booking amount paid. Show this screen or tell your name and mobile number at {restaurant}.
        </p>
      </div>
    );
  }
  if (waiting) {
    return (
      <div role="status" className={`${card} bg-white`}>
        <h3 className="text-lg font-bold text-slate-900">Confirming your booking</h3>
        <p className="mt-1 text-sm leading-relaxed text-slate-700">Your payment is done. This takes a few seconds, please keep this page open.</p>
      </div>
    );
  }
  if (unpaid) {
    return (
      <div className={`${card} bg-white`}>
        <h3 className="text-lg font-bold text-slate-900">Payment not completed</h3>
        <p className="mt-1 text-sm leading-relaxed text-slate-700">Your table is not booked yet. Pay {money(unpaid.amount, currency)} to book it for {when}.</p>
        {error && <p role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <button type="button" onClick={() => pay(unpaid)} disabled={busy} className="mt-6 inline-flex w-full items-center justify-center rounded-full bg-[var(--s-accent)] px-7 py-3.5 text-sm font-semibold text-white transition hover:bg-[var(--s-accent2)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--s-accent)] focus-visible:ring-offset-2 disabled:opacity-60">
          Pay {money(unpaid.amount, currency)} now
        </button>
        <button type="button" onClick={() => { setUnpaid(null); setError(""); }} className="mt-3 text-sm font-semibold text-slate-600 underline underline-offset-4">Change my details</button>
      </div>
    );
  }
  if (sent) {
    return (
      <div role="status" className="rounded-3xl border border-emerald-200 bg-emerald-50 p-8 text-center text-slate-900 shadow-[0_40px_80px_-40px_rgba(0,0,0,0.6)]">
        <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" aria-hidden="true" />
        <h3 className="mt-3 text-lg font-bold text-slate-900">Request sent</h3>
        <p className="mt-1 text-sm leading-relaxed text-slate-700">
          {restaurant} will confirm your table by call or WhatsApp on {f.phone}. Your table is booked only after they confirm.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="rounded-3xl bg-white p-6 text-slate-900 shadow-[0_40px_80px_-40px_rgba(0,0,0,0.6)] sm:p-8">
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
      <button type="submit" disabled={busy} className="mt-6 inline-flex w-full items-center justify-center rounded-full bg-[var(--s-accent)] px-7 py-3.5 text-sm font-semibold text-white transition hover:bg-[var(--s-accent2)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--s-accent)] focus-visible:ring-offset-2 disabled:opacity-60">
        {busy ? "Please wait…" : deposit > 0 ? `Pay ${money(deposit, currency)} and book` : "Send table request"}
      </button>
      <p className="mt-3 text-xs text-slate-500">
        {deposit > 0 ? `The booking amount goes to ${restaurant}. Your table is booked as soon as the payment is done.` : "This sends a request. The restaurant confirms it by call or WhatsApp."}
      </p>
    </form>
  );
}
