"use client";

import { Suspense, use, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CheckCircle2, ScanLine, XCircle } from "lucide-react";
import { boxCls, btnCls, GymHeader, inputCls, pageCls, papi, ReviewBox, Social, type PublicGym } from "../public-ui";
import { JoinRequest, type JoinPlan } from "../join-request";

// Counter / gate QR — mobile + PIN (ya janam tareekh) → apna plan. ?checkin=1 = gate wala (hazri bhi lagti hai).
// Naya banda — join / free trial form.

interface CheckinResult {
  ok: boolean;
  already?: boolean;
  reason?: string;
  status?: string;
  daysLeft?: number | null;
  dues?: number;
  name?: string;
}

function CounterInner({ token }: { token: string }) {
  const router = useRouter();
  const params = useSearchParams();
  const gate = params.get("checkin") === "1";
  const [gym, setGym] = useState<PublicGym | null>(null);
  const [err, setErr] = useState("");
  const [phone, setPhone] = useState("");
  const [secret, setSecret] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [result, setResult] = useState<{ portalToken: string; checkin?: CheckinResult } | null>(null);
  const [join, setJoin] = useState(false);
  const [plans, setPlans] = useState<JoinPlan[]>([]);

  useEffect(() => {
    papi<{ gym: PublicGym; plans: JoinPlan[] }>(`counter?t=${token}`).then((d) => { setGym(d.gym); setPlans(d.plans); }).catch((e) => setErr(e.message));
    // Isi phone pe pehle khola tha — mobile yaad
    try {
      setPhone(localStorage.getItem("gym-phone") || "");
    } catch {}
  }, [token]);

  if (err) return <div className={`${pageCls} flex items-center justify-center p-6 text-center text-gray-600`}>{err}</div>;
  if (!gym) return <div className={pageCls}><div className="h-32 bg-[#0F2E57]" /></div>;

  const submit = async (checkin: boolean) => {
    setMsg("");
    if (phone.replace(/\D/g, "").length < 10) return setMsg("Enter your 10 digit mobile number");
    if (!secret.trim()) return setMsg("Enter your 4 digit PIN or birth date");
    setBusy(true);
    try {
      const r = await papi<{ portalToken: string; checkin?: CheckinResult }>("counter", { action: checkin ? "checkin" : "login", t: token, phone, secret });
      try {
        localStorage.setItem("gym-phone", phone);
      } catch {}
      if (checkin) setResult(r);
      else router.push(`/m/${r.portalToken}`);
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  // Gate check-in ka jawab
  if (result?.checkin) {
    const c = result.checkin;
    const ok = c.ok;
    return (
      <div className={pageCls}>
        <GymHeader gym={gym} />
        <div className="max-w-md mx-auto px-4 -mt-4 space-y-3">
          <div className={`${boxCls} text-center py-8`}>
            {ok ? <CheckCircle2 className="w-20 h-20 text-emerald-500 mx-auto" /> : <XCircle className="w-20 h-20 text-red-500 mx-auto" />}
            <p className="text-2xl font-extrabold mt-3">{ok ? (c.already ? "Already checked in today" : `Welcome, ${c.name?.split(" ")[0]}! 💪`) : "Plan not active"}</p>
            {ok && c.daysLeft != null && c.status === "ACTIVE" && (
              <p className={`mt-2 font-semibold ${c.daysLeft <= 7 ? "text-orange-600" : "text-gray-600"}`}>Plan ends in {c.daysLeft} day{c.daysLeft === 1 ? "" : "s"}</p>
            )}
            {!ok && <p className="mt-2 text-gray-600">{c.reason === "FROZEN" ? "Your plan is frozen. Please ask the desk." : "Your plan has ended. Please renew to continue."}</p>}
            {!!c.dues && c.dues > 0 && <p className="mt-1 text-red-600 font-semibold">₹{Math.round(c.dues)} pending</p>}
          </div>
          <button className={btnCls} onClick={() => router.push(`/m/${result.portalToken}`)}>{ok ? "See my plan" : "Renew now"}</button>
        </div>
      </div>
    );
  }

  return (
    <div className={pageCls}>
      <GymHeader gym={gym} />
      <div className="max-w-md mx-auto px-4 -mt-4 space-y-3">
        <div className={boxCls}>
          <p className="font-bold text-gray-900 text-lg">{gate ? "Check in" : "My membership"}</p>
          <p className="text-sm text-gray-500 mb-3">{gate ? "Mark your attendance for today" : "See days left, renew & pay by UPI"}</p>
          <div className="space-y-2">
            <input className={inputCls} inputMode="tel" placeholder="Mobile number" value={phone} onChange={(e) => setPhone(e.target.value)} />
            <input className={inputCls} inputMode="numeric" placeholder="4 digit PIN  or  birth date (DDMMYYYY)" value={secret} onChange={(e) => setSecret(e.target.value)} />
            {msg && <p className="text-sm text-red-600">{msg}</p>}
            {gate || gym.qrCheckIn ? (
              <div className="grid grid-cols-2 gap-2">
                <button disabled={busy} className={`${btnCls} ${gate ? "" : "!bg-emerald-600"}`} onClick={() => submit(true)}><ScanLine className="w-4 h-4 inline mr-1" />Check in</button>
                <button disabled={busy} className={`${btnCls} ${gate ? "!bg-gray-700" : ""}`} onClick={() => submit(false)}>My plan</button>
              </div>
            ) : (
              <button disabled={busy} className={btnCls} onClick={() => submit(false)}>Show my plan</button>
            )}
            <p className="text-xs text-gray-400">Don&apos;t know your PIN? Ask the front desk.</p>
          </div>
        </div>

        <div className={boxCls}>
          {!join ? (
            <button className="w-full text-left" onClick={() => setJoin(true)}>
              <p className="font-bold text-gray-900">New here? 👋</p>
              <p className="text-sm text-[#1E6FD9] font-semibold">Become a member / book a free trial →</p>
            </button>
          ) : (
            <JoinRequest gym={gym} plans={plans} source={{ t: token }} />
          )}
        </div>

        <a href={`/gym/fit/${gym.slug}`} className="block bg-gradient-to-r from-[#0F2E57] to-[#1E6FD9] text-white rounded-2xl p-4">
          <p className="font-extrabold">💪 Fitness Corner</p>
          <p className="text-sm text-blue-100">Free workout plans, Indian diet & health tips →</p>
        </a>

        {gym.renewalOffer && <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-amber-900 font-semibold">🎁 {gym.renewalOffer}</div>}

        <ReviewBox send={(rating, comment) => papi("counter", { action: "review", t: token, rating, comment })} />
        <Social gym={gym} />
        <p className="text-center text-xs text-gray-400">Powered by AADANT28</p>
      </div>
    </div>
  );
}

export default function CounterPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  return (
    <Suspense>
      <CounterInner token={token} />
    </Suspense>
  );
}
