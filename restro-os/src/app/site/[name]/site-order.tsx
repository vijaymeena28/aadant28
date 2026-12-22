"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2, Clock, Minus, Plus, ShoppingBag, X } from "lucide-react";

// Site se parcel (takeaway) order: cart, checkout aur order ka haal. Payment restaurant ke apne Razorpay se
// (POST /api/public/site/<name>/order → Razorpay → POST …/pay). Order tabhi banta hai jab paisa pakka ho.
export type SiteDish = {
  id: string;
  name: string;
  description: string | null;
  image: string | null;
  food: string;
  price: number;
  from: boolean;
  best: boolean;
  chef: boolean;
  variants: { id: string; name: string; price: number }[];
  addons: { id: string; name: string; price: number }[];
};
export type CartLine = { key: string; dishId: string; name: string; variantId: string | null; variantName: string | null; addons: { id: string; name: string; price: number }[]; unit: number; qty: number };
export type OrderSetup = { site: string; restaurant: string; payOnline: boolean; payAtPickup: boolean };

type Rzp = { keyId: string; orderId: string; amount: number; currency: string; name: string };
type RzpResp = { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string };
type RzpCtor = new (o: Record<string, unknown>) => { open: () => void; on: (e: string, cb: () => void) => void };
export type CheckoutStatus = {
  id: string;
  kind: string;
  state: "PAYMENT" | "CONFIRMING" | "DONE" | "CANCELLED";
  amount: number;
  payAtPickup: boolean;
  order: { number: number; token: string; status: string; total: number; paid: boolean; items: { name: string; qty: number }[] } | null;
  booking: { time: string; guests: number; status: string } | null;
};

export function money(n: number, currency: string) {
  const text = n.toLocaleString("en-IN", { maximumFractionDigits: 2 });
  return currency === "INR" ? `₹${text}` : `${currency} ${text}`;
}

const getRazorpay = () => (window as unknown as { Razorpay?: RzpCtor }).Razorpay;
function loadRazorpay(): Promise<boolean> {
  return new Promise((resolve) => {
    if (getRazorpay()) return resolve(true);
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => resolve(true);
    s.onerror = () => resolve(false);
    document.body.appendChild(s);
  });
}

// Razorpay ka payment box. onPaid = payment ho gaya (signature server jaanchega), onClose = bina payment band kiya.
export async function openRazorpay(rz: Rzp, o: { description: string; name: string; phone: string; onPaid: (r: RzpResp) => void; onClose: () => void }) {
  const Razorpay = (await loadRazorpay()) ? getRazorpay() : undefined;
  if (!Razorpay) return false;
  const color = getComputedStyle(document.querySelector("main") ?? document.body).getPropertyValue("--s-accent").trim() || "#C2410C";
  new Razorpay({
    key: rz.keyId,
    order_id: rz.orderId,
    amount: rz.amount,
    currency: rz.currency,
    name: rz.name,
    description: o.description,
    prefill: { name: o.name, contact: o.phone },
    theme: { color },
    handler: o.onPaid,
    modal: { ondismiss: o.onClose },
  }).open();
  return true;
}

export async function confirmPayment(site: string, checkoutId: string, r: RzpResp): Promise<CheckoutStatus | null> {
  try {
    const res = await fetch(`/api/public/site/${site}/pay`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ checkoutId, ...r }) });
    const j = await res.json().catch(() => null);
    return j?.success ? (j.data as CheckoutStatus) : null;
  } catch {
    return null;
  }
}

export async function fetchStatus(site: string, id: string): Promise<CheckoutStatus | "gone" | null> {
  try {
    const res = await fetch(`/api/public/site/${site}/pay?id=${id}`, { cache: "no-store" });
    if (res.status === 404) return "gone";
    const j = await res.json().catch(() => null);
    return j?.success ? (j.data as CheckoutStatus) : null;
  } catch {
    return null;
  }
}

// Dialog ke liye: Esc se band, peeche ka page na hile
function useDialog(onClose: () => void) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);
}

const roundBtn = "flex h-9 w-9 items-center justify-center rounded-full border border-[var(--s-line)] bg-white text-slate-800 transition hover:border-slate-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--s-accent)] disabled:opacity-40";
const solid = "inline-flex items-center justify-center gap-2 rounded-full bg-[var(--s-accent)] px-6 py-3.5 text-sm font-semibold text-white transition hover:bg-[var(--s-accent2)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--s-accent)] focus-visible:ring-offset-2 disabled:opacity-60";
const field = "mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-base text-slate-900 focus:border-transparent focus:outline-none focus:ring-2 focus:ring-[var(--s-accent)]";
const label = "block text-sm font-semibold text-slate-700";

export function Stepper({ qty, onChange, name }: { qty: number; onChange: (q: number) => void; name: string }) {
  return (
    <div className="inline-flex items-center gap-2">
      <button type="button" className={roundBtn} onClick={() => onChange(qty - 1)} aria-label={`One less ${name}`}><Minus className="h-4 w-4" aria-hidden="true" /></button>
      <span className="min-w-6 text-center text-sm font-bold tabular-nums" aria-live="polite">{qty}</span>
      <button type="button" className={roundBtn} onClick={() => onChange(qty + 1)} disabled={qty >= 20} aria-label={`One more ${name}`}><Plus className="h-4 w-4" aria-hidden="true" /></button>
    </div>
  );
}

// Size / add-on chunna (jis dish mein ho)
export function OptionsDialog({ dish, currency, onAdd, onClose }: { dish: SiteDish; currency: string; onAdd: (variantId: string | null, addonIds: string[]) => void; onClose: () => void }) {
  const [variant, setVariant] = useState<string | null>(dish.variants[0]?.id ?? null);
  const [addons, setAddons] = useState<string[]>([]);
  useDialog(onClose);
  const base = dish.variants.find((v) => v.id === variant)?.price ?? dish.price;
  const total = base + dish.addons.filter((a) => addons.includes(a.id)).reduce((n, a) => n + a.price, 0);
  return (
    <div role="dialog" aria-modal="true" aria-label={`Choose options for ${dish.name}`} className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center sm:p-4" onClick={onClose}>
      <div className="max-h-[88svh] w-full overflow-y-auto rounded-t-3xl bg-white p-6 text-slate-900 shadow-2xl sm:max-w-md sm:rounded-3xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-4">
          <h3 className="site-display text-2xl font-medium tracking-tight">{dish.name}</h3>
          <button type="button" onClick={onClose} className={roundBtn} aria-label="Close"><X className="h-4 w-4" aria-hidden="true" /></button>
        </div>
        {dish.variants.length > 0 && (
          <fieldset className="mt-5">
            <legend className={label}>Size</legend>
            <div className="mt-2 space-y-2">
              {dish.variants.map((v) => (
                <label key={v.id} className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${variant === v.id ? "border-[var(--s-accent)] bg-[var(--s-soft)] font-semibold" : "border-slate-200"}`}>
                  <span className="flex items-center gap-3"><input type="radio" name="opt-size" checked={variant === v.id} onChange={() => setVariant(v.id)} className="h-4 w-4 accent-[var(--s-accent)]" /> {v.name}</span>
                  <span>{money(v.price, currency)}</span>
                </label>
              ))}
            </div>
          </fieldset>
        )}
        {dish.addons.length > 0 && (
          <fieldset className="mt-5">
            <legend className={label}>Add-ons (optional)</legend>
            <div className="mt-2 space-y-2">
              {dish.addons.map((a) => {
                const on = addons.includes(a.id);
                return (
                  <label key={a.id} className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${on ? "border-[var(--s-accent)] bg-[var(--s-soft)] font-semibold" : "border-slate-200"}`}>
                    <span className="flex items-center gap-3"><input type="checkbox" checked={on} onChange={() => setAddons(on ? addons.filter((x) => x !== a.id) : [...addons, a.id])} className="h-4 w-4 accent-[var(--s-accent)]" /> {a.name}</span>
                    <span>+ {money(a.price, currency)}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>
        )}
        <button type="button" onClick={() => onAdd(variant, addons)} className={`${solid} mt-6 w-full`}>Add to order · {money(total, currency)}</button>
      </div>
    </div>
  );
}

const PICKUPS: [string, string][] = [["ASAP", "As soon as it is ready"], ["30", "In 30 minutes"], ["45", "In 45 minutes"], ["60", "In 1 hour"], ["90", "In 1 hour 30 minutes"]];

// Cart + naam / mobile / kab lene aayenge + payment
export function Checkout({ setup, currency, lines, setQty, onClose, onPlaced }: { setup: OrderSetup; currency: string; lines: CartLine[]; setQty: (key: string, qty: number) => void; onClose: () => void; onPlaced: (status: CheckoutStatus | { id: string }) => void }) {
  const [f, setF] = useState({ name: "", phone: "", pickup: "ASAP", note: "", pay: setup.payOnline ? "ONLINE" : "PICKUP", company: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // Payment box band kar diya — wahi payment dobara khol sakte hain
  const [unpaid, setUnpaid] = useState<{ checkoutId: string; total: number; razorpay: Rzp } | null>(null);
  const close = useCallback(() => !busy && onClose(), [busy, onClose]);
  useDialog(close);
  const subtotal = lines.reduce((n, l) => n + l.unit * l.qty, 0);
  const both = setup.payOnline && setup.payAtPickup;

  const pay = async (checkoutId: string, total: number, razorpay: Rzp) => {
    setUnpaid(null);
    const opened = await openRazorpay(razorpay, {
      description: `Parcel order · ${setup.restaurant}`,
      name: f.name,
      phone: f.phone,
      onPaid: (resp) => {
        // Paisa ja chuka — turant haal wala card dikhao; pakka karne ki request peeche chalti rahe (card khud poochta rehta hai)
        confirmPayment(setup.site, checkoutId, resp);
        setBusy(false);
        onPlaced({ id: checkoutId });
      },
      onClose: () => {
        setBusy(false);
        setUnpaid({ checkoutId, total, razorpay });
      },
    });
    if (!opened) {
      setBusy(false);
      setError("Could not open the payment screen. Please check your internet and try again.");
      setUnpaid({ checkoutId, total, razorpay });
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lines.length) return;
    setError("");
    setBusy(true);
    try {
      const res = await fetch(`/api/public/site/${setup.site}/order`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: f.name,
          phone: f.phone,
          pickup: f.pickup,
          note: f.note || undefined,
          pay: f.pay,
          company: f.company || undefined,
          items: lines.map((l) => ({ menuItemId: l.dishId, variantId: l.variantId, quantity: l.qty, addons: l.addons.map((a) => ({ addonId: a.id })) })),
        }),
      });
      const j = await res.json().catch(() => null);
      if (!j?.success || !j.data) {
        setError(j?.error || "Could not place your order. Please call the restaurant.");
        setBusy(false);
        return;
      }
      if (j.data.razorpay) await pay(j.data.checkoutId, j.data.total, j.data.razorpay);
      else {
        setBusy(false);
        onPlaced({ id: j.data.checkoutId });
      }
    } catch {
      setError("Could not connect. Please check your internet and try again.");
      setBusy(false);
    }
  };

  return (
    <div role="dialog" aria-modal="true" aria-label="Your order" className="fixed inset-0 z-50 flex justify-end bg-black/60" onClick={close}>
      <div className="flex h-full w-full max-w-md flex-col bg-white text-slate-900 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-5 py-4">
          <h3 className="site-display text-2xl font-medium tracking-tight">Your order</h3>
          <button type="button" onClick={close} className={roundBtn} aria-label="Close"><X className="h-4 w-4" aria-hidden="true" /></button>
        </div>

        {unpaid ? (
          <div className="flex flex-1 flex-col justify-center px-6 text-center">
            <h4 className="text-lg font-bold">Payment not completed</h4>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">Your order is not placed yet. Pay {money(unpaid.total, currency)} to send it to {setup.restaurant}.</p>
            {error && <p role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
            <button type="button" onClick={() => { setError(""); setBusy(true); pay(unpaid.checkoutId, unpaid.total, unpaid.razorpay); }} disabled={busy} className={`${solid} mt-6`}>Pay {money(unpaid.total, currency)} now</button>
            <button type="button" onClick={() => { setUnpaid(null); setError(""); }} className="mt-3 text-sm font-semibold text-slate-600 underline underline-offset-4">Back to my order</button>
          </div>
        ) : (
          <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
              {lines.length === 0 ? (
                <p className="py-10 text-center text-slate-600">Your order is empty. Add dishes from the menu.</p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {lines.map((l) => (
                    <li key={l.key} className="flex items-center gap-3 py-3">
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold leading-snug">{l.name}</p>
                        {(l.variantName || l.addons.length > 0) && <p className="text-xs text-slate-500">{[l.variantName, ...l.addons.map((a) => a.name)].filter(Boolean).join(", ")}</p>}
                        <p className="mt-0.5 text-sm text-slate-600">{money(l.unit * l.qty, currency)}</p>
                      </div>
                      <Stepper qty={l.qty} onChange={(q) => setQty(l.key, q)} name={l.name} />
                    </li>
                  ))}
                </ul>
              )}
              {lines.length > 0 && (
                <div className="mt-2 space-y-4 border-t border-slate-200 pt-5">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="od-name" className={label}>Your name</label>
                      <input id="od-name" className={field} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required minLength={2} maxLength={60} autoComplete="name" />
                    </div>
                    <div>
                      <label htmlFor="od-phone" className={label}>Mobile number</label>
                      <input id="od-phone" className={field} value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value.replace(/[^\d+ ]/g, "") })} required inputMode="tel" autoComplete="tel" maxLength={15} placeholder="10-digit mobile" />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="od-pickup" className={label}>When will you pick it up?</label>
                    <select id="od-pickup" className={field} value={f.pickup} onChange={(e) => setF({ ...f, pickup: e.target.value })}>
                      {PICKUPS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="od-note" className={label}>Note for the kitchen (optional)</label>
                    <input id="od-note" className={field} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} maxLength={200} placeholder="Less spicy, no onion" />
                  </div>
                  {both && (
                    <fieldset>
                      <legend className={label}>Payment</legend>
                      <div className="mt-2 grid gap-2 sm:grid-cols-2">
                        {[["ONLINE", "Pay online now"], ["PICKUP", "Pay at pickup"]].map(([v, t]) => (
                          <label key={v} className={`flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-3 text-sm ${f.pay === v ? "border-[var(--s-accent)] bg-[var(--s-soft)] font-semibold" : "border-slate-200"}`}>
                            <input type="radio" name="od-pay" checked={f.pay === v} onChange={() => setF({ ...f, pay: v })} className="h-4 w-4 accent-[var(--s-accent)]" /> {t}
                          </label>
                        ))}
                      </div>
                    </fieldset>
                  )}
                  {/* Bot ke liye jaal — insaan ko nahi dikhta */}
                  <div className="hidden" aria-hidden="true">
                    <label htmlFor="od-company">Company</label>
                    <input id="od-company" tabIndex={-1} autoComplete="off" value={f.company} onChange={(e) => setF({ ...f, company: e.target.value })} />
                  </div>
                </div>
              )}
            </div>
            {lines.length > 0 && (
              <div className="border-t border-slate-200 px-5 py-4">
                <div className="flex items-baseline justify-between text-sm">
                  <span className="text-slate-600">Subtotal</span>
                  <span className="text-lg font-bold">{money(subtotal, currency)}</span>
                </div>
                <p className="mt-1 text-xs text-slate-500">Taxes and any running offer are added in the final amount{f.pay === "ONLINE" ? ", shown on the payment screen" : ""}.</p>
                {error && <p role="alert" className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
                <button type="submit" disabled={busy} className={`${solid} mt-4 w-full`}>
                  {busy ? "Please wait…" : f.pay === "ONLINE" ? "Continue to payment" : "Place order"}
                </button>
                <p className="mt-2 text-center text-xs text-slate-500">Pickup only. {f.pay === "ONLINE" ? `Your order goes to ${setup.restaurant} as soon as the payment is done.` : "Pay when you collect your order."}</p>
              </div>
            )}
          </form>
        )}
      </div>
    </div>
  );
}

const ORDER_STEP: Record<string, string> = { AWAITING_PAYMENT: "Confirming your payment", NEW: "Order received", ACCEPTED: "Order accepted", PREPARING: "Being prepared", READY: "Ready for pickup", COMPLETED: "Picked up", CANCELLED: "Cancelled by the restaurant" };
const FINAL = ["COMPLETED", "CANCELLED"];

// Order ka haal — order dene ke baad menu ke upar. Har kuch second mein taaza (order nipatne tak).
export function OrderTracker({ site, restaurant, currency, first, onDone }: { site: string; restaurant: string; currency: string; first: CheckoutStatus | { id: string }; onDone: () => void }) {
  const [s, setS] = useState<CheckoutStatus | null>("state" in first ? first : null);
  const id = first.id;
  const done = useRef(onDone);
  done.current = onDone;
  // Payment 3 minute tak pakka na ho — intezaar wala message hamesha na dikhe
  const [tries, setTries] = useState(0);
  const unsure = (!s || s.state === "PAYMENT") && tries > 60;
  const placedYet = s?.state === "DONE";
  const finished = !!s && (s.state === "CANCELLED" || (s.order ? FINAL.includes(s.order.status) : false));

  useEffect(() => {
    if (finished) return;
    let stop = false;
    const tick = async () => {
      const next = await fetchStatus(site, id);
      if (stop) return;
      setTries((n) => n + 1);
      if (next === "gone") done.current();
      else if (next) setS(next);
    };
    tick();
    // Order banne tak jaldi-jaldi, uske baad aaraam se
    const t = window.setInterval(tick, placedYet ? 8000 : 3000);
    return () => {
      stop = true;
      window.clearInterval(t);
    };
  }, [site, id, finished, placedYet]);

  const o = s?.order;
  const ready = o?.status === "READY";
  return (
    <div role="status" className={`mb-8 rounded-3xl border-2 bg-white p-5 shadow-[0_24px_60px_-40px_rgba(15,23,42,0.5)] sm:p-6 ${ready ? "border-green-600" : "border-[var(--s-accent)]"}`}>
      <div className="flex items-start gap-4">
        <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-white ${ready ? "bg-green-600" : "bg-[var(--s-accent)]"}`}>
          {o && o.status !== "AWAITING_PAYMENT" ? <CheckCircle2 className="h-6 w-6" aria-hidden="true" /> : <Clock className="h-6 w-6" aria-hidden="true" />}
        </span>
        <div className="min-w-0 flex-1">
          {unsure ? (
            <>
              <p className="text-lg font-bold text-slate-900">We could not confirm this payment yet</p>
              <p className="mt-1 text-sm text-slate-600">If money was taken from your account, please call {restaurant}. Your order will show here once the payment is confirmed.</p>
            </>
          ) : !s || s.state === "PAYMENT" || s.state === "CONFIRMING" ? (
            <>
              <p className="text-lg font-bold text-slate-900">Confirming your order</p>
              <p className="mt-1 text-sm text-slate-600">This takes a few seconds. Please keep this page open.</p>
            </>
          ) : s.state === "CANCELLED" || !o ? (
            <>
              <p className="text-lg font-bold text-slate-900">This order was not placed</p>
              <p className="mt-1 text-sm text-slate-600">If money was taken from your account, please call {restaurant}.</p>
            </>
          ) : (
            <>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">Order #{o.number} · {o.token}</p>
              <p className="mt-1 text-xl font-bold text-slate-900">{ORDER_STEP[o.status] ?? o.status}</p>
              <p className="mt-1 text-sm text-slate-600">
                {o.items.map((i) => `${i.qty} × ${i.name}`).join(", ")}
              </p>
              <p className="mt-2 text-sm font-semibold text-slate-900">
                {money(o.total, currency)} · {o.paid ? "Paid online" : "Pay at pickup"}
              </p>
              {!FINAL.includes(o.status) && <p className="mt-1 text-xs text-slate-500">Show this order number at the counter. This page updates by itself.</p>}
            </>
          )}
        </div>
        {(finished || ready || unsure) && (
          <button type="button" onClick={onDone} className={roundBtn} aria-label="Hide this order"><X className="h-4 w-4" aria-hidden="true" /></button>
        )}
      </div>
    </div>
  );
}

// Neeche chipka "View order" button
export function CartBar({ count, total, currency, onOpen }: { count: number; total: number; currency: string; onOpen: () => void }) {
  return (
    <div className="pointer-events-none fixed inset-x-3 bottom-[5.25rem] z-40 flex justify-center md:bottom-6">
      <button type="button" onClick={onOpen} className="pointer-events-auto flex w-full max-w-md items-center justify-between gap-4 rounded-full bg-[var(--s-ink)] px-6 py-4 text-white shadow-[0_24px_50px_-18px_rgba(0,0,0,0.7)] transition hover:brightness-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--s-accent)] focus-visible:ring-offset-2">
        <span className="flex items-center gap-3 text-sm font-semibold"><ShoppingBag className="h-5 w-5 text-[var(--s-glow)]" aria-hidden="true" /> {count} {count === 1 ? "item" : "items"} · {money(total, currency)}</span>
        <span className="text-sm font-bold text-[var(--s-glow)]">View order</span>
      </button>
    </div>
  );
}
