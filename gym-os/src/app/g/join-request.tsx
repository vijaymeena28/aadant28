"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Camera } from "lucide-react";
import { inr } from "@/lib/gym-shared";
import { compressPhoto, isAnyImage } from "@/lib/image-resize";
import { btnCls, inputCls, JoinForm, papi, upiLink, type PublicGym } from "./public-ui";

// Naya banda — poori details + plan + payment (UPI abhi / desk pe) → gym ko request.
// Bhejte hi status page (/join/status/<token>) — owner Accept kare toh wahin member link aa jaata hai.

export interface JoinPlan {
  id: string;
  name: string;
  category: string;
  durationDays: number;
  price: string;
  admissionFee: string;
  ptSessions: number;
}

export const planLength = (days: number) => (days === 365 ? "1 year" : days % 30 === 0 ? `${days / 30} month${days === 30 ? "" : "s"}` : `${days} days`);

const GOALS = ["Weight loss", "Muscle gain", "General fitness", "Personal training", "Zumba / Yoga"];

// DPDP — data lete waqt jaankari: kise, kyun. Privacy Policy root domain pe (saada <a>, basePath nahi)
function DataNote({ gym, what }: { gym: PublicGym; what: string }) {
  return (
    <p className="text-xs text-gray-500 text-center">
      Your details go to {gym.name} for your {what}.{" "}
      <a href="/privacy" target="_blank" rel="noopener" className="underline">
        Privacy Policy
      </a>
    </p>
  );
}

export function JoinRequest({ gym, plans, source }: { gym: PublicGym; plans: JoinPlan[]; source: { t?: string; slug?: string; ref?: string } }) {
  const [mode, setMode] = useState<"member" | "trial">("member");
  const [f, setF] = useState({ name: "", phone: "", gender: "", dob: "", email: "", address: "", emergencyPhone: "", medicalNotes: "", interest: "" });
  const [photo, setPhoto] = useState<string | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [planId, setPlanId] = useState<string>(plans[0]?.id ?? "");
  const [pay, setPay] = useState<"UPI" | "DESK">(gym.upi ? "UPI" : "DESK");
  const [utr, setUtr] = useState("");
  const [qr, setQr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  const plan = plans.find((p) => p.id === planId) ?? null;
  const total = plan ? Number(plan.price) + Number(plan.admissionFee) : 0;
  const link = gym.upi && plan && total > 0 ? upiLink(gym.upi, total, `${gym.name} join ${plan.name}`) : null;
  useEffect(() => {
    setQr(null);
    if (link && pay === "UPI") QRCode.toDataURL(link, { width: 260, margin: 1 }).then(setQr).catch(() => {});
  }, [link, pay]);

  const set = (patch: Partial<typeof f>) => setF({ ...f, ...patch });

  const onPhoto = async (file?: File) => {
    if (!file) return;
    if (!isAnyImage(file)) return setMsg("Please choose a photo");
    setPhotoBusy(true);
    try {
      // Kitni bhi MB ki ho — phone pe hi 100 KB se kam
      setPhoto(await compressPhoto(file));
      setMsg("");
    } catch {
      setMsg("Could not read this photo — please take another one");
    } finally {
      setPhotoBusy(false);
    }
  };

  if (mode === "trial") {
    return (
      <div className="space-y-3">
        <JoinForm send={(b) => papi("counter", { action: "join", ...source, ...b })} />
        <DataNote gym={gym} what="free trial and reminders" />
        <button className="w-full text-sm text-[#1E6FD9] font-semibold" onClick={() => setMode("member")}>← Become a member instead</button>
      </div>
    );
  }

  const send = async () => {
    setMsg("");
    if (f.name.trim().length < 2) return setMsg("Please enter your name");
    if (f.phone.replace(/\D/g, "").length < 10) return setMsg("Please enter your 10 digit mobile number");
    if (plans.length && !plan) return setMsg("Please choose a plan");
    setBusy(true);
    try {
      const r = await papi<{ token: string }>("join", {
        ...source,
        ...f,
        photo,
        planId: plan?.id,
        payMethod: link ? pay : "DESK",
        utr: pay === "UPI" ? utr.trim() : "",
        // Isi phone se pehle bheji request ko badalne ke liye (server sirf isi token se badalne deta hai)
        r: (() => {
          try {
            return localStorage.getItem("gym-join-token") || undefined;
          } catch {
            return undefined;
          }
        })(),
      });
      try {
        localStorage.setItem("gym-phone", f.phone);
        localStorage.setItem("gym-join-token", r.token);
      } catch {}
      window.location.href = `/gym/join/status/${r.token}`;
    } catch (e) {
      setMsg((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      <div>
        <p className="font-bold text-gray-900 text-lg">Become a member</p>
        <p className="text-sm text-gray-500">Fill your details and choose a plan. The gym will check and add you.</p>
      </div>

      <div className="flex items-center gap-3">
        <label className="relative w-20 h-20 rounded-full bg-gray-100 border flex items-center justify-center overflow-hidden cursor-pointer shrink-0">
          {photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={photo} alt="" className="w-full h-full object-cover" />
          ) : (
            <Camera className="w-7 h-7 text-gray-400" />
          )}
          <input type="file" accept="image/*" capture="user" className="hidden" onChange={(e) => onPhoto(e.target.files?.[0])} />
        </label>
        <p className="text-sm text-gray-500">{photoBusy ? "Making photo small…" : photo ? "Photo added ✓ (tap to change)" : "Your photo (optional) — tap to take a selfie or choose one"}</p>
      </div>

      <input className={inputCls} placeholder="Full name *" value={f.name} onChange={(e) => set({ name: e.target.value })} />
      <input className={inputCls} inputMode="tel" placeholder="Mobile number *" value={f.phone} onChange={(e) => set({ phone: e.target.value })} />
      <div className="grid grid-cols-2 gap-2">
        <select className={inputCls} value={f.gender} onChange={(e) => set({ gender: e.target.value })}>
          <option value="">Gender</option>
          <option>Male</option>
          <option>Female</option>
          <option>Other</option>
        </select>
        <label className="block">
          <span className="block text-xs text-gray-500">Date of birth</span>
          <input type="date" className={`${inputCls} !py-1.5`} value={f.dob} onChange={(e) => set({ dob: e.target.value })} />
        </label>
      </div>
      <input className={inputCls} placeholder="Address / area" value={f.address} onChange={(e) => set({ address: e.target.value })} />
      <input className={inputCls} inputMode="tel" placeholder="Emergency contact number" value={f.emergencyPhone} onChange={(e) => set({ emergencyPhone: e.target.value })} />
      <input className={inputCls} type="email" placeholder="Email (optional)" value={f.email} onChange={(e) => set({ email: e.target.value })} />
      <select className={inputCls} value={f.interest} onChange={(e) => set({ interest: e.target.value })}>
        <option value="">What is your goal?</option>
        {GOALS.map((o) => <option key={o}>{o}</option>)}
      </select>
      <input className={inputCls} placeholder="Any health problem / injury? (optional)" value={f.medicalNotes} onChange={(e) => set({ medicalNotes: e.target.value })} />

      {plans.length > 0 && (
        <div>
          <p className="font-bold text-gray-900 mb-2">Choose your plan</p>
          <div className="space-y-2">
            {plans.map((p) => {
              const on = p.id === planId;
              return (
                <button key={p.id} type="button" onClick={() => setPlanId(p.id)} className={`w-full flex items-center justify-between rounded-xl border-2 px-3 py-3 text-left ${on ? "border-[#1E6FD9] bg-[#F0F6FF]" : "border-gray-200"}`}>
                  <span>
                    <span className="block font-semibold">{p.name}</span>
                    <span className="block text-xs text-gray-500">{p.category} · {planLength(p.durationDays)}{p.ptSessions ? ` · ${p.ptSessions} PT sessions` : ""}</span>
                  </span>
                  <span className="text-right">
                    <span className="block font-bold">{inr(Number(p.price))}</span>
                    {Number(p.admissionFee) > 0 && <span className="block text-[11px] text-gray-400">+ {inr(Number(p.admissionFee))} joining</span>}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {plan && total > 0 && (
        <div className="rounded-xl bg-gray-50 border p-3 space-y-2">
          <div className="flex justify-between font-bold"><span>Total to pay</span><span>{inr(total)}</span></div>
          {Number(plan.admissionFee) > 0 && <p className="text-xs text-gray-500">{inr(Number(plan.price))} plan + {inr(Number(plan.admissionFee))} joining fee</p>}
          {link ? (
            <>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={() => setPay("UPI")} className={`py-2 rounded-lg border text-sm font-semibold ${pay === "UPI" ? "bg-[#1E6FD9] text-white border-[#1E6FD9]" : "bg-white"}`}>Pay now by UPI</button>
                <button type="button" onClick={() => setPay("DESK")} className={`py-2 rounded-lg border text-sm font-semibold ${pay === "DESK" ? "bg-[#1E6FD9] text-white border-[#1E6FD9]" : "bg-white"}`}>Pay at gym desk</button>
              </div>
              {pay === "UPI" ? (
                <div className="text-center space-y-2">
                  <a href={link} className={`${btnCls} block !bg-emerald-600`}>Pay {inr(total)} with GPay / PhonePe / Paytm</a>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {qr && <img src={qr} alt="UPI QR" className="w-44 h-44 mx-auto" />}
                  <p className="text-xs text-gray-500">UPI ID: {gym.upi!.id} · On another phone? Scan this QR.</p>
                  <input className={inputCls} inputMode="numeric" maxLength={40} placeholder="UTR / reference no (12 digits, in your payment app)" value={utr} onChange={(e) => setUtr(e.target.value)} />
                  <p className="text-xs text-gray-500">After paying, type the UTR so the gym can match your payment quickly.</p>
                </div>
              ) : (
                <p className="text-sm text-gray-600">Pay {inr(total)} by cash / card / UPI at the gym desk when you come.</p>
              )}
            </>
          ) : (
            <p className="text-sm text-gray-600">Pay {inr(total)} at the gym desk when you come.</p>
          )}
        </div>
      )}

      {msg && <p className="text-sm text-red-600">{msg}</p>}
      <DataNote gym={gym} what="membership and reminders" />
      <button disabled={busy || photoBusy} className={btnCls} onClick={send}>
        {busy ? "Sending…" : pay === "UPI" && link ? "I have paid — send request" : "Send joining request"}
      </button>
      <button className="w-full text-sm text-[#1E6FD9] font-semibold" onClick={() => setMode("trial")}>Want a free trial first? Book it here →</button>
    </div>
  );
}
