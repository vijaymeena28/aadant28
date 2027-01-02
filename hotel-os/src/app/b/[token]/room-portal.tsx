"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { BedDouble, Check, Copy, Minus, Plus, Star, X } from "lucide-react";
import { usePolling } from "@/lib/use-polling";
import { inr, shortDate } from "@/lib/hotel/ui";
import { STAFF_TYPES, lineText, staffLabel, type ServiceLine } from "@/lib/hotel/services";
import { RoomMenu, type MenuCat } from "./room-menu";

// Room ka QR — guest ruka ho toh ye page: free items, food order, mera bill, staff bulao, WiFi, WhatsApp, reception, review, info, emergency, feedback.
// Pehli baar booking wale mobile ke aakhri 4 ank — phir ye phone yaad rehta hai.

interface RoomData {
  hotel: { name: string; logo: string | null };
  roomNumber: string;
  occupied: boolean;
  verified: boolean;
  guestName?: string;
  checkOut?: string;
  checkOutTime?: string;
  info?: {
    wifiName: string | null;
    wifiPassword: string | null;
    whatsappNumber: string | null;
    receptionPhone: string | null;
    reviewUrl: string | null;
    infoText: string | null;
    emergency: { label: string; phone: string }[];
  };
  freeItems?: { id: string; name: string; maxQty: number }[];
  menu?: MenuCat[];
  bill?: {
    nights: number;
    perNight: number;
    roomCharges: number;
    // roomCharges mein se meal plan ka hissa
    mealCharges?: number;
    discount: number;
    servicePercent?: number;
    roomService?: number;
    taxPercent: number;
    taxAmount: number;
    roomTotal: number;
    planTotal?: number;
    extras: { description: string; amount: number; date: string }[];
    extraCharges: number;
    extrasService?: number;
    extrasTaxPercent?: number;
    extrasTaxInside?: number;
    extrasTaxAdded?: number;
    extrasTotal?: number;
    total: number;
    paid: number;
    due: number;
    upi: { link: string; qr: string; upiId: string; payeeName: string } | null;
  };
  requests?: {
    id: string;
    kind: "ITEMS" | "ORDER" | "STAFF" | "FEEDBACK";
    items: ServiceLine[] | null;
    staffType: string | null;
    message: string | null;
    status: "NEW" | "ACCEPTED" | "DONE" | "CANCELLED";
    total: number;
    createdAt: string;
  }[];
}

type Panel = null | "items" | "menu" | "bill" | "staff" | "wifi" | "info" | "emergency" | "feedback";

const STATUS: Record<string, { label: string; cls: string }> = {
  NEW: { label: "Sent", cls: "bg-amber-100 text-amber-900" },
  ACCEPTED: { label: "On the way", cls: "bg-blue-100 text-blue-800" },
  DONE: { label: "Done", cls: "bg-green-100 text-green-800" },
  CANCELLED: { label: "Cancelled", cls: "bg-gray-200 text-gray-600" },
};

export function RoomPortal({ token }: { token: string }) {
  const passKey = `hotelos-room-pass:${token}`;
  const [pass, setPass] = useState<string | null>(null);
  const [data, setData] = useState<RoomData | null>(null);
  const [digits, setDigits] = useState("");
  const [busy, setBusy] = useState(false);
  const [panel, setPanel] = useState<Panel>(null);

  useEffect(() => {
    try {
      setPass(localStorage.getItem(passKey));
    } catch {}
  }, [passKey]);

  const load = async () => {
    const q = pass ? `?pass=${encodeURIComponent(pass)}` : "";
    const res = await fetch(`/hotel/api/public/room/${token}${q}`);
    const j = await res.json().catch(() => null);
    if (j?.success) setData(j.data);
  };
  usePolling(load, 15000, { key: pass ?? "" });

  const post = async (body: object) => {
    setBusy(true);
    try {
      const res = await fetch(`/hotel/api/public/room/${token}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...body, pass }),
      });
      const j = await res.json();
      if (!j.success) {
        toast.error(j.error);
        // Pass purana (naya guest / check-out) — dobara poochho
        if (res.status === 401) forget();
        return null;
      }
      return j.data ?? true;
    } catch {
      toast.error("Could not connect. Check your internet.");
      return null;
    } finally {
      setBusy(false);
    }
  };

  const forget = () => {
    try {
      localStorage.removeItem(passKey);
    } catch {}
    setPass(null);
  };

  const verify = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = await post({ action: "verify", last4: digits });
    if (!r) return;
    try {
      localStorage.setItem(passKey, r.pass);
    } catch {}
    setPass(r.pass);
  };

  if (!data) return <main className="min-h-screen bg-[#F6FAFF] flex items-center justify-center text-gray-500">Loading…</main>;

  const header = (
    <header className="bg-[#0F2E57] text-white px-4 pt-6 pb-5">
      <div className="max-w-xl mx-auto flex items-center gap-3">
        {data.hotel.logo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={data.hotel.logo} alt="" className="w-12 h-12 rounded-xl object-cover bg-white" />
        ) : (
          <span className="w-12 h-12 rounded-xl bg-white/10 flex items-center justify-center"><BedDouble className="w-6 h-6" aria-hidden="true" /></span>
        )}
        <div className="min-w-0">
          <p className="text-sm text-white/70 truncate">{data.hotel.name}</p>
          <h1 className="text-xl font-bold">May I help you?</h1>
          <p className="text-sm text-white/80">
            Room {data.roomNumber}
            {data.guestName ? ` · Hi ${data.guestName}` : ""}
          </p>
        </div>
      </div>
    </header>
  );

  // Pehchaan — booking wale mobile ke aakhri 4 ank
  if (!data.verified) {
    return (
      <main className="min-h-screen bg-[#F6FAFF]">
        {header}
        <form onSubmit={verify} className="max-w-sm mx-auto px-4 mt-8 text-center">
          <p className="text-gray-700 font-medium">Enter the last 4 digits of the mobile number used for this booking</p>
          <input
            value={digits}
            onChange={(e) => setDigits(e.target.value.replace(/\D/g, "").slice(0, 4))}
            inputMode="numeric"
            autoComplete="off"
            aria-label="Last 4 digits of mobile number"
            className="mt-4 w-40 h-14 text-center text-2xl tracking-[0.5em] font-bold border-2 border-[#CFE3F9] rounded-xl focus:outline-none focus:border-[#1E6FD9]"
            placeholder="••••"
          />
          <button disabled={busy || digits.length !== 4} className="mt-4 w-full h-12 rounded-xl bg-[#1E6FD9] disabled:bg-[#9CC4F0] text-white font-semibold">
            {busy ? "Checking…" : "Continue"}
          </button>
          <p className="text-xs text-gray-500 mt-3">This keeps your room services private to you.</p>
        </form>
      </main>
    );
  }

  const info = data.info!;
  const wa = info.whatsappNumber ? `https://wa.me/91${info.whatsappNumber}?text=${encodeURIComponent(`Hello, this is room ${data.roomNumber}.`)}` : null;

  const tiles: { key: string; emoji: string; label: string; onClick?: () => void; href?: string; show: boolean }[] = [
    { key: "items", emoji: "🧴", label: "Free items", onClick: () => setPanel("items"), show: (data.freeItems?.length ?? 0) > 0 },
    { key: "menu", emoji: "🍽️", label: "Order food", onClick: () => setPanel("menu"), show: (data.menu?.length ?? 0) > 0 },
    { key: "bill", emoji: "🧾", label: "My bill", onClick: () => setPanel("bill"), show: !!data.bill },
    { key: "staff", emoji: "🛎️", label: "Call staff", onClick: () => setPanel("staff"), show: true },
    { key: "wifi", emoji: "📶", label: "WiFi", onClick: () => setPanel("wifi"), show: !!info.wifiName },
    { key: "wa", emoji: "💬", label: "WhatsApp", href: wa ?? undefined, show: !!wa },
    { key: "call", emoji: "📞", label: "Call reception", href: info.receptionPhone ? `tel:${info.receptionPhone}` : undefined, show: !!info.receptionPhone },
    { key: "review", emoji: "⭐", label: "Review us", href: info.reviewUrl ?? undefined, show: !!info.reviewUrl },
    { key: "info", emoji: "ℹ️", label: "Hotel info", onClick: () => setPanel("info"), show: true },
    { key: "sos", emoji: "🆘", label: "Emergency", onClick: () => setPanel("emergency"), show: true },
    { key: "feedback", emoji: "📝", label: "Feedback", onClick: () => setPanel("feedback"), show: true },
  ];

  const requests = data.requests ?? [];

  return (
    <main className="min-h-screen bg-[#F6FAFF] pb-10">
      {header}
      <div className="max-w-xl mx-auto px-4 mt-4 space-y-4">
        {data.checkOut && (
          <p className="text-sm text-gray-600 text-center">Check-out: {shortDate(data.checkOut)}, {data.checkOutTime}</p>
        )}

        <div className="grid grid-cols-3 gap-3">
          {tiles.filter((t) => t.show).map((t) => {
            const inner = (
              <>
                <span className="text-3xl" aria-hidden="true">{t.emoji}</span>
                <span className="text-xs font-semibold text-gray-800 text-center leading-tight">{t.label}</span>
              </>
            );
            const cls = "bg-white rounded-2xl border border-[#D5E7FB] h-24 flex flex-col items-center justify-center gap-1.5 active:scale-95 transition";
            return t.href ? (
              <a key={t.key} href={t.href} target={t.href.startsWith("http") ? "_blank" : undefined} rel="noreferrer" className={cls}>{inner}</a>
            ) : (
              <button key={t.key} onClick={t.onClick} className={cls}>{inner}</button>
            );
          })}
        </div>

        {/* Mere requests */}
        {requests.length > 0 && (
          <section className="bg-white rounded-2xl border border-[#D5E7FB] p-4">
            <h2 className="font-semibold text-gray-900 mb-2">Your requests</h2>
            <ul className="divide-y text-sm">
              {requests.map((r) => (
                <li key={r.id} className="py-2 flex items-start gap-2">
                  <span className="flex-1 min-w-0">
                    <span className="block text-gray-900">
                      {r.kind === "STAFF"
                        ? staffLabel(r.staffType)
                        : r.kind === "FEEDBACK"
                          ? "Feedback"
                          : (r.items ?? []).map(lineText).join(", ")}
                      {r.kind === "ORDER" && r.total > 0 ? ` · ${inr(r.total)}` : ""}
                    </span>
                    <span className="text-xs text-gray-500">{new Date(r.createdAt).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}</span>
                  </span>
                  <span className={`text-[11px] font-semibold rounded-full px-2 py-0.5 ${STATUS[r.status].cls}`}>{STATUS[r.status].label}</span>
                  {r.status === "NEW" && r.kind !== "FEEDBACK" && (
                    <button
                      disabled={busy}
                      onClick={async () => (await post({ action: "cancel", requestId: r.id })) && load()}
                      className="text-xs text-red-600 underline"
                    >
                      Cancel
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}

        <button onClick={forget} className="block mx-auto text-xs text-gray-400 underline">Not your room? Sign out</button>
      </div>

      {panel && (
        <Sheet title={panelTitle(panel)} onClose={() => setPanel(null)}>
          {panel === "items" && (
            <ItemsPanel items={data.freeItems ?? []} busy={busy} onSend={async (items, message) => {
              if (await post({ action: "items", items, message })) {
                toast.success("Request sent. Staff will bring it soon.");
                setPanel(null);
                load();
              }
            }} />
          )}
          {panel === "menu" && (
            <RoomMenu menu={data.menu ?? []} busy={busy} onPlace={async (items, message) => {
              if (!(await post({ action: "order", items, message }))) return false;
              toast.success("Order placed. It will be added to your room bill.");
              setPanel(null);
              load();
              return true;
            }} />
          )}
          {panel === "bill" && data.bill && <BillPanel bill={data.bill} />}
          {panel === "staff" && (
            <StaffPanel busy={busy} onSend={async (staffType, message) => {
              if (await post({ action: "staff", staffType, message })) {
                toast.success("Sent to the staff");
                setPanel(null);
                load();
              }
            }} />
          )}
          {panel === "wifi" && <WifiPanel name={info.wifiName} password={info.wifiPassword} />}
          {panel === "info" && (
            <div className="text-sm text-gray-700 whitespace-pre-line">
              {info.infoText || "Please call the reception for any information."}
              {data.checkOut && <p className="mt-3 font-medium">Your check-out: {shortDate(data.checkOut)}, {data.checkOutTime}</p>}
            </div>
          )}
          {panel === "emergency" && (
            <div className="space-y-2">
              {info.receptionPhone && <CallRow label="Reception" phone={info.receptionPhone} />}
              {info.emergency.map((e) => <CallRow key={`${e.label}${e.phone}`} label={e.label} phone={e.phone} />)}
            </div>
          )}
          {panel === "feedback" && (
            <FeedbackPanel busy={busy} onSend={async (message, rating) => {
              if (await post({ action: "feedback", message, rating })) {
                toast.success("Thank you for your feedback!");
                setPanel(null);
                load();
              }
            }} />
          )}
        </Sheet>
      )}
    </main>
  );
}

function panelTitle(p: Exclude<Panel, null>) {
  return { items: "Free items", menu: "Order food", bill: "My bill", staff: "Call staff", wifi: "WiFi", info: "Hotel info", emergency: "Emergency", feedback: "Feedback" }[p];
}

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 bg-black/50 flex items-end sm:items-center justify-center z-50" onClick={onClose}>
      <div className="bg-white rounded-t-2xl sm:rounded-2xl w-full max-w-md max-h-[88vh] overflow-y-auto p-5" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-gray-900">{title}</h2>
          <button onClick={onClose} className="w-9 h-9 -mr-2 flex items-center justify-center text-gray-500" aria-label="Close"><X className="w-5 h-5" /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

function ItemsPanel({ items, busy, onSend }: { items: { id: string; name: string; maxQty: number }[]; busy: boolean; onSend: (items: { itemId: string; qty: number }[], message: string) => void }) {
  const [qty, setQty] = useState<Record<string, number>>({});
  const [message, setMessage] = useState("");
  const chosen = Object.entries(qty).filter(([, q]) => q > 0).map(([itemId, q]) => ({ itemId, qty: q }));
  const set = (id: string, q: number, max: number) => setQty((c) => ({ ...c, [id]: Math.max(0, Math.min(max, q)) }));
  return (
    <div>
      <ul className="divide-y">
        {items.map((i) => (
          <li key={i.id} className="flex items-center justify-between py-2.5">
            <span className="text-gray-900">{i.name}</span>
            <span className="flex items-center gap-2">
              <button onClick={() => set(i.id, (qty[i.id] ?? 0) - 1, i.maxQty)} aria-label={`Less ${i.name}`} className="w-9 h-9 rounded-full border flex items-center justify-center"><Minus className="w-4 h-4" /></button>
              <span className="w-5 text-center font-semibold">{qty[i.id] ?? 0}</span>
              <button onClick={() => set(i.id, (qty[i.id] ?? 0) + 1, i.maxQty)} aria-label={`More ${i.name}`} className="w-9 h-9 rounded-full border border-[#1E6FD9] text-[#1E6FD9] flex items-center justify-center"><Plus className="w-4 h-4" /></button>
            </span>
          </li>
        ))}
      </ul>
      <input value={message} onChange={(e) => setMessage(e.target.value)} maxLength={200} placeholder="Anything else? (optional)" className="mt-3 w-full px-3 py-2.5 border rounded-lg text-sm" />
      <button disabled={busy || chosen.length === 0} onClick={() => onSend(chosen, message)} className="mt-3 w-full h-12 rounded-xl bg-[#1E6FD9] disabled:bg-[#9CC4F0] text-white font-semibold">
        {busy ? "Sending…" : "Request"}
      </button>
      <p className="text-xs text-gray-500 text-center mt-2">These are free of charge.</p>
    </div>
  );
}

// Ab tak ka bill — room alag, room service alag, total ek
function BillPanel({ bill }: { bill: NonNullable<RoomData["bill"]> }) {
  const row = (label: string, value: number, muted = false) => (
    <div className={`flex justify-between py-1 ${muted ? "text-gray-500" : "text-gray-800"}`}>
      <span>{label}</span>
      <span>{inr(value)}</span>
    </div>
  );
  return (
    <div className="text-sm">
      <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Room</p>
      {row(`Room rent · ${bill.nights} night${bill.nights === 1 ? "" : "s"}`, bill.roomCharges - (bill.mealCharges ?? 0))}
      {(bill.mealCharges ?? 0) > 0 && row("Meal plan", bill.mealCharges ?? 0)}
      {bill.discount > 0 && row("Discount", -bill.discount)}
      {(bill.roomService ?? 0) > 0 && row(`Service charge ${bill.servicePercent}%`, bill.roomService ?? 0)}
      {bill.taxAmount > 0 && row(`GST ${bill.taxPercent}%`, bill.taxAmount, true)}
      <div className="flex justify-between py-1 font-semibold border-t mt-1"><span>Room total</span><span>{inr(bill.roomTotal)}</span></div>
      {(bill.planTotal ?? 0) > 0 && <div className="flex justify-between py-1 font-semibold"><span>Meal plan (with GST)</span><span>{inr(bill.planTotal ?? 0)}</span></div>}

      <p className="text-xs font-semibold uppercase tracking-wide text-gray-500 mt-4">Room service &amp; extras</p>
      {bill.extras.length === 0 ? (
        <p className="text-gray-500 py-1">Nothing yet</p>
      ) : (
        bill.extras.map((e, i) => <div key={i}>{row(`${e.description} (${shortDate(e.date)})`, e.amount)}</div>)
      )}
      {(bill.extrasService ?? 0) > 0 && row(`Service charge ${bill.servicePercent}%`, bill.extrasService ?? 0)}
      {(bill.extrasTaxAdded ?? 0) > 0 && row(`GST ${bill.extrasTaxPercent}%`, bill.extrasTaxAdded ?? 0, true)}
      {(bill.extrasTaxInside ?? 0) > 0 && <p className="text-xs text-gray-500 py-1">Prices include GST {bill.extrasTaxPercent}% ({inr(bill.extrasTaxInside ?? 0)})</p>}
      <div className="flex justify-between py-1 font-semibold border-t mt-1"><span>Services total</span><span>{inr(bill.extrasTotal ?? bill.extraCharges)}</span></div>

      <div className="flex justify-between py-2 mt-3 border-t-2 text-base font-bold"><span>Total</span><span>{inr(bill.total)}</span></div>
      {bill.paid !== 0 && row("Paid / advance", -bill.paid)}
      <div className={`flex justify-between py-1 font-semibold ${bill.due > 0.5 ? "text-red-600" : "text-green-700"}`}>
        <span>{bill.due > 0.5 ? "To pay" : "Paid"}</span>
        <span>{inr(Math.max(0, bill.due))}</span>
      </div>
      {bill.upi && (
        <div className="mt-4 rounded-xl border p-3 text-center">
          <p className="font-semibold text-gray-900">Pay {inr(bill.due)} by UPI</p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={bill.upi.qr} alt="UPI QR code" className="w-40 h-40 mx-auto mt-2" />
          <p className="text-xs text-gray-500">{bill.upi.payeeName} · {bill.upi.upiId}</p>
          <a href={bill.upi.link} className="mt-2 flex items-center justify-center h-11 rounded-xl bg-[#1E6FD9] text-white font-semibold">Open UPI app</a>
          <p className="text-xs text-gray-500 mt-2">Show the payment to the reception at check-out.</p>
        </div>
      )}
      <p className="text-xs text-gray-500 mt-3">Estimate for your stay. The final bill is made at check-out.</p>
    </div>
  );
}

function StaffPanel({ busy, onSend }: { busy: boolean; onSend: (type: string, message: string) => void }) {
  const [type, setType] = useState<string>(STAFF_TYPES[0].key);
  const [message, setMessage] = useState("");
  return (
    <div>
      <div className="grid gap-2">
        {STAFF_TYPES.map((t) => (
          <button key={t.key} onClick={() => setType(t.key)} aria-pressed={type === t.key}
            className={`flex items-center gap-3 rounded-xl border-2 p-3 text-left ${type === t.key ? "border-[#1E6FD9] bg-[#E8F3FE]" : "border-gray-200"}`}>
            <span className="text-2xl" aria-hidden="true">{t.emoji}</span>
            <span className="font-medium text-gray-900">{t.label}</span>
          </button>
        ))}
      </div>
      <input value={message} onChange={(e) => setMessage(e.target.value)} maxLength={200} placeholder="Add a note (optional)" className="mt-3 w-full px-3 py-2.5 border rounded-lg text-sm" />
      <button disabled={busy} onClick={() => onSend(type, message)} className="mt-3 w-full h-12 rounded-xl bg-[#1E6FD9] disabled:bg-[#9CC4F0] text-white font-semibold">
        {busy ? "Sending…" : "Send"}
      </button>
    </div>
  );
}

function WifiPanel({ name, password }: { name: string | null; password: string | null }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(password ?? "");
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Could not copy. Please type it.");
    }
  };
  return (
    <div className="space-y-3 text-sm">
      <div className="rounded-xl bg-gray-50 border p-3">
        <p className="text-xs text-gray-500">Network</p>
        <p className="text-lg font-bold text-gray-900 break-all">{name}</p>
      </div>
      {password ? (
        <div className="rounded-xl bg-gray-50 border p-3 flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-xs text-gray-500">Password</p>
            <p className="text-lg font-bold text-gray-900 break-all">{password}</p>
          </div>
          <button onClick={copy} className="h-10 px-3 rounded-lg bg-[#1E6FD9] text-white font-semibold inline-flex items-center gap-1.5">
            {copied ? <Check className="w-4 h-4" aria-hidden="true" /> : <Copy className="w-4 h-4" aria-hidden="true" />} {copied ? "Copied" : "Copy"}
          </button>
        </div>
      ) : (
        <p className="text-gray-600">No password needed.</p>
      )}
      <p className="text-xs text-gray-500">Open your phone&apos;s WiFi settings, choose this network and paste the password.</p>
    </div>
  );
}

function CallRow({ label, phone }: { label: string; phone: string }) {
  return (
    <a href={`tel:${phone}`} className="flex items-center justify-between rounded-xl border p-3">
      <span className="font-medium text-gray-900">{label}</span>
      <span className="text-[#1558B0] font-semibold">📞 {phone}</span>
    </a>
  );
}

function FeedbackPanel({ busy, onSend }: { busy: boolean; onSend: (message: string, rating?: number) => void }) {
  const [rating, setRating] = useState(0);
  const [message, setMessage] = useState("");
  return (
    <div>
      <div className="flex justify-center gap-2" role="radiogroup" aria-label="Rating">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} role="radio" aria-checked={rating === n} aria-label={`${n} star`} onClick={() => setRating(n)}>
            <Star className={`w-9 h-9 ${n <= rating ? "fill-amber-400 text-amber-400" : "text-gray-300"}`} />
          </button>
        ))}
      </div>
      <textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={4} maxLength={1000} placeholder="Tell us what you liked, or what we should fix" className="mt-3 w-full px-3 py-2.5 border rounded-lg text-sm resize-none" />
      <button disabled={busy || message.trim().length < 3} onClick={() => onSend(message, rating || undefined)} className="mt-3 w-full h-12 rounded-xl bg-[#1E6FD9] disabled:bg-[#9CC4F0] text-white font-semibold">
        {busy ? "Sending…" : "Send feedback"}
      </button>
    </div>
  );
}
