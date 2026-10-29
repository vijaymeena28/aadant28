"use client";

import { useState } from "react";
import { Facebook, Instagram, MapPin, MessageCircle, Phone, Star, Users, Youtube } from "lucide-react";

// Member / public pages ke saajhe tukde — gym header, social buttons, review stars

export interface PublicGym {
  name: string;
  slug: string;
  logo: string | null;
  address: string | null;
  phone: string | null;
  googleReviewUrl: string | null;
  instagramUrl: string | null;
  facebookUrl: string | null;
  youtubeUrl: string | null;
  whatsappGroupUrl: string | null;
  whatsappNumber: string | null;
  timings: string | null;
  referralReward: string | null;
  renewalOffer: string | null;
  qrCheckIn: boolean;
  upi: { id: string; name: string } | null;
}

export async function papi<T = unknown>(path: string, json?: unknown): Promise<T> {
  const res = await fetch(`/gym/api/public/gym/${path}`, json === undefined ? undefined : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(json) });
  const j = await res.json().catch(() => ({}));
  if (!res.ok || j.success === false) throw new Error(j.error || "Something went wrong");
  return j.data as T;
}

export function GymHeader({ gym }: { gym: PublicGym }) {
  return (
    <div className="bg-[#0F2E57] text-white px-5 pt-6 pb-8 text-center">
      {gym.logo && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={gym.logo} alt="" className="w-16 h-16 rounded-2xl object-cover mx-auto mb-2 bg-white" />
      )}
      <h1 className="text-2xl font-extrabold">{gym.name}</h1>
      {gym.timings && <p className="text-sm text-blue-100 mt-1">🕐 {gym.timings}</p>}
    </div>
  );
}

export function Social({ gym }: { gym: PublicGym }) {
  const links = [
    gym.instagramUrl && { href: gym.instagramUrl, label: "Instagram", icon: Instagram, tone: "bg-gradient-to-br from-pink-500 to-orange-400 text-white" },
    gym.facebookUrl && { href: gym.facebookUrl, label: "Facebook", icon: Facebook, tone: "bg-[#1877F2] text-white" },
    gym.youtubeUrl && { href: gym.youtubeUrl, label: "YouTube", icon: Youtube, tone: "bg-[#FF0000] text-white" },
    gym.whatsappGroupUrl && { href: gym.whatsappGroupUrl, label: "WhatsApp group", icon: Users, tone: "bg-[#25D366] text-white" },
    gym.whatsappNumber && { href: `https://wa.me/91${gym.whatsappNumber}`, label: "Chat", icon: MessageCircle, tone: "bg-emerald-50 text-emerald-700" },
    gym.phone && { href: `tel:${gym.phone}`, label: "Call", icon: Phone, tone: "bg-gray-100 text-gray-700" },
  ].filter(Boolean) as { href: string; label: string; icon: typeof Phone; tone: string }[];
  if (!links.length && !gym.address) return null;
  return (
    <div className="bg-white rounded-2xl border p-4">
      <p className="font-bold text-gray-900 mb-3">Follow us</p>
      <div className="grid grid-cols-3 gap-2">
        {links.map((l) => (
          <a key={l.label} href={l.href} target="_blank" rel="noopener noreferrer" className={`rounded-xl p-3 flex flex-col items-center gap-1 text-xs font-semibold ${l.tone}`}>
            <l.icon className="w-5 h-5" />
            {l.label}
          </a>
        ))}
      </div>
      {gym.address && <p className="text-xs text-gray-500 mt-3 flex items-start gap-1"><MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5" />{gym.address}</p>}
    </div>
  );
}

// Stars — 4-5 pe Google review khulta hai, 1-3 sirf gym ko
export function ReviewBox({ send }: { send: (rating: number, comment: string) => Promise<{ googleReviewUrl: string | null } | void> }) {
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "done">("idle");
  const [google, setGoogle] = useState<string | null>(null);
  if (state === "done") {
    return (
      <div className="bg-white rounded-2xl border p-4 text-center">
        <p className="text-2xl">🙏</p>
        <p className="font-bold">Thank you for your feedback!</p>
        {google ? (
          <a href={google} target="_blank" rel="noopener noreferrer" className="inline-block mt-3 px-4 py-2.5 rounded-xl bg-[#1E6FD9] text-white font-semibold">
            ⭐ Please post it on Google too
          </a>
        ) : (
          <p className="text-sm text-gray-500 mt-1">The gym owner will read it and work on it.</p>
        )}
      </div>
    );
  }
  return (
    <div className="bg-white rounded-2xl border p-4">
      <p className="font-bold text-gray-900">How is our gym?</p>
      <div className="flex justify-center gap-2 my-3">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} onClick={() => setRating(n)} aria-label={`${n} star`}>
            <Star className={`w-9 h-9 ${n <= rating ? "fill-yellow-400 text-yellow-400" : "text-gray-300"}`} />
          </button>
        ))}
      </div>
      {rating > 0 && (
        <>
          <textarea rows={2} className="w-full border rounded-xl px-3 py-2 text-sm" placeholder={rating <= 3 ? "What should we improve?" : "What do you like? (optional)"} value={comment} onChange={(e) => setComment(e.target.value)} />
          <button
            disabled={state === "sending"}
            className="w-full mt-2 py-2.5 rounded-xl bg-[#0F2E57] text-white font-semibold disabled:opacity-50"
            onClick={async () => {
              setState("sending");
              try {
                const r = await send(rating, comment);
                setGoogle((r && r.googleReviewUrl) || null);
                setState("done");
              } catch (e) {
                alert((e as Error).message);
                setState("idle");
              }
            }}
          >
            Send
          </button>
        </>
      )}
    </div>
  );
}

export function upiLink(upi: { id: string; name: string }, amount: number, note: string) {
  const p = new URLSearchParams({ pa: upi.id, pn: upi.name, am: amount.toFixed(2), cu: "INR", tn: note.slice(0, 50) });
  return `upi://pay?${p.toString()}`;
}

export const pageCls = "min-h-screen bg-[#F3F6FB] pb-10";
export const boxCls = "bg-white rounded-2xl border p-4";
export const inputCls = "w-full border border-gray-300 rounded-xl px-3 py-2.5 text-base focus:outline-none focus:ring-2 focus:ring-[#1E6FD9]/30";
export const btnCls = "w-full py-3 rounded-xl bg-[#1E6FD9] text-white font-bold disabled:opacity-50";

export function JoinForm({ send, interestOptions }: { send: (b: { name: string; phone: string; interest?: string; trialDate?: string }) => Promise<unknown>; interestOptions?: string[] }) {
  const [f, setF] = useState({ name: "", phone: "", interest: "", trialDate: "" });
  const [state, setState] = useState<"idle" | "sending" | "done">("idle");
  const [msg, setMsg] = useState("");
  const today = new Date(Date.now() + 5.5 * 3600000).toISOString().slice(0, 10);
  if (state === "done") return <p className="text-center font-semibold text-emerald-700 py-3">✅ Thank you! The gym will call you soon.</p>;
  const options = interestOptions?.length ? interestOptions : ["Weight loss", "Muscle gain", "General fitness", "Personal training", "Zumba / Yoga"];
  return (
    <div className="space-y-2">
      <p className="font-bold text-gray-900">Join / free trial</p>
      <input className={inputCls} placeholder="Your name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
      <input className={inputCls} inputMode="tel" placeholder="Mobile number" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
      <select className={inputCls} value={f.interest} onChange={(e) => setF({ ...f, interest: e.target.value })}>
        <option value="">What is your goal?</option>
        {options.map((o) => <option key={o}>{o}</option>)}
      </select>
      <label className="block text-sm text-gray-600">Free trial day (optional)
        <input type="date" min={today} className={inputCls} value={f.trialDate} onChange={(e) => setF({ ...f, trialDate: e.target.value })} />
      </label>
      {msg && <p className="text-sm text-red-600">{msg}</p>}
      <button
        disabled={state === "sending"}
        className={btnCls}
        onClick={async () => {
          if (!f.name.trim() || f.phone.replace(/\D/g, "").length < 10) return setMsg("Please enter your name and 10 digit mobile");
          setState("sending");
          try {
            await send({ name: f.name, phone: f.phone, interest: f.interest || undefined, trialDate: f.trialDate || undefined });
            setState("done");
          } catch (e) {
            setMsg((e as Error).message);
            setState("idle");
          }
        }}
      >
        Send
      </button>
    </div>
  );
}

