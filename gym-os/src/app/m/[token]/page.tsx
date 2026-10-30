"use client";

import { use, useCallback, useEffect, useState } from "react";
import { CalendarDays, Dumbbell, Gift, Trophy, Wallet } from "lucide-react";
import { fmtDate, fmtTime, inr } from "@/lib/gym-shared";
import { boxCls, btnCls, GymHeader, inputCls, pageCls, papi, ReviewBox, Social, upiLink, type PublicGym } from "../../g/public-ui";
import { ChartView, type ChartDay } from "../../dashboard/training/chart-editor";
import { WeightChart } from "../../dashboard/members/[id]/progress";
import { disableMemberPush, enableMemberPush, getPushSubscription, isIosNotInstalled, pushSupported } from "@/lib/push-client";

// Member ka apna page — QR / WhatsApp link se. App download nahi.

interface Data {
  gym: PublicGym;
  member: { name: string; memberNo: number; photo: string | null; joinedAt: string; left: boolean };
  state: {
    status: string;
    daysLeft: number | null;
    dues: number;
    lastEnd: string | null;
    current: { planName: string; startDate: string; endDate: string; ptSessions: number; ptUsed: number; frozen: boolean } | null;
  };
  visitsThisMonth: string[];
  totalVisits: number;
  charts: { id: string; kind: string; name: string; days: ChartDay[] }[];
  progress: { date: string; weight: number | null; bodyFat: number | null; waist: number | null; photo: string | null }[];
  plans: { id: string; name: string; category: string; durationDays: number; price: number; ptSessions: number }[];
  slots: { classId: string; name: string; date: string; startTime: string; durationMin: number; trainerName: string | null; capacity: number; booked: number; mine: boolean }[];
  leaders: { name: string; value: number; me: boolean }[];
  challenges: { name: string; kind: string; target: number; endDate: string; reward: string | null; mine: number; rank: number | null; top: { name: string; value: number }[] }[];
  payments: { amount: number; method: string; receiptNo: number | null; date: string }[];
  pending: { amount: number; date: string }[];
}

const t12 = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
};

export default function MemberPortal({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const [d, setD] = useState<Data | null>(null);
  const [err, setErr] = useState("");
  const [pay, setPay] = useState<{ amount: number; planId?: string; label: string } | null>(null);
  const [tab, setTab] = useState<"home" | "workout" | "classes" | "progress">("home");

  const load = useCallback(() => {
    papi<Data>(`member?t=${token}`).then(setD).catch((e) => setErr(e.message));
  }, [token]);
  useEffect(load, [load]);

  if (err) return <div className={`${pageCls} flex items-center justify-center p-6 text-center text-gray-600`}>{err}</div>;
  if (!d) return <div className={pageCls}><div className="h-32 bg-[#0F2E57]" /></div>;

  const s = d.state;
  const cur = s.current;
  const days = s.daysLeft;
  const active = s.status === "ACTIVE";
  const total = cur ? Math.max(1, (new Date(cur.endDate).getTime() - new Date(cur.startDate).getTime()) / 86400000 + 1) : 1;
  const used = cur ? Math.min(total, Math.max(0, total - (days ?? 0) - 1)) : 0;
  const tone = !active ? "text-red-600" : (days ?? 99) <= 7 ? "text-orange-600" : "text-emerald-600";
  const hasWorkout = d.charts.length > 0;

  return (
    <div className={pageCls}>
      <GymHeader gym={d.gym} />
      <div className="max-w-md mx-auto px-4 -mt-4 space-y-3">
        {/* Plan card */}
        <div className={boxCls}>
          <div className="flex items-center gap-3">
            {d.member.photo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={d.member.photo} alt="" className="w-14 h-14 rounded-full object-cover" />
            ) : (
              <span className="w-14 h-14 rounded-full bg-pink-50 text-pink-700 text-xl font-bold flex items-center justify-center">{d.member.name.slice(0, 1)}</span>
            )}
            <div>
              <p className="font-bold text-lg text-gray-900">Hi, {d.member.name.split(" ")[0]} 👋</p>
              <p className="text-xs text-gray-500">Member #{d.member.memberNo} · {d.totalVisits} visits</p>
            </div>
          </div>
          <div className="text-center mt-4">
            {cur?.frozen ? (
              <p className="text-2xl font-extrabold text-sky-600">❄ Plan is frozen</p>
            ) : active ? (
              <>
                <p className={`text-5xl font-black ${tone}`}>{days}</p>
                <p className={`font-bold ${tone}`}>{days === 0 ? "Last day today!" : `day${days === 1 ? "" : "s"} left in your plan`}</p>
              </>
            ) : s.status === "NO_PLAN" ? (
              <p className="text-xl font-bold text-gray-600">No active plan</p>
            ) : (
              <>
                <p className="text-2xl font-extrabold text-red-600">Plan ended</p>
                {days != null && <p className="text-sm text-red-500">{-days} day{days === -1 ? "" : "s"} ago</p>}
              </>
            )}
          </div>
          {cur && (
            <>
              <div className="h-2.5 bg-gray-100 rounded-full overflow-hidden mt-3">
                <div className={`h-full ${active && (days ?? 99) <= 7 ? "bg-orange-500" : active ? "bg-emerald-500" : "bg-red-500"}`} style={{ width: `${(used / total) * 100}%` }} />
              </div>
              <div className="flex justify-between text-xs text-gray-500 mt-1">
                <span>{fmtDate(cur.startDate)}</span>
                <span className="font-semibold text-gray-700">{cur.planName}</span>
                <span>{fmtDate(cur.endDate)}</span>
              </div>
              {cur.ptSessions > 0 && <p className="text-sm text-indigo-700 font-semibold mt-2 text-center">PT sessions: {cur.ptSessions - cur.ptUsed} left of {cur.ptSessions}</p>}
            </>
          )}
        </div>

        {!d.member.left && <RemindToggle token={token} />}

        {/* Baaki paisa */}
        {s.dues > 0 && (
          <div className={`${boxCls} border-red-200`}>
            <p className="font-bold text-red-700 flex items-center gap-2"><Wallet className="w-5 h-5" />{inr(s.dues)} pending</p>
            {d.gym.upi ? (
              <button className={`${btnCls} mt-3`} onClick={() => setPay({ amount: s.dues, label: "Pending amount" })}>Pay {inr(s.dues)} by UPI</button>
            ) : <p className="text-sm text-gray-500 mt-1">Please pay at the desk.</p>}
          </div>
        )}

        {d.pending.length > 0 && (
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3 text-sm text-amber-800">
            ⏳ Your UPI payment of {inr(d.pending.reduce((a, p) => a + p.amount, 0))} is waiting for the gym to confirm.
          </div>
        )}

        {/* Renew */}
        {(!active || (days ?? 99) <= 15) && d.plans.length > 0 && (
          <div className={boxCls}>
            <p className="font-bold text-gray-900">Renew your plan</p>
            {d.gym.renewalOffer && <p className="text-sm text-amber-700 font-semibold mt-1">🎁 {d.gym.renewalOffer}</p>}
            <div className="space-y-2 mt-3">
              {d.plans.map((p) => (
                <button key={p.id} disabled={!d.gym.upi} onClick={() => setPay({ amount: p.price, planId: p.id, label: p.name })} className="w-full flex items-center justify-between border rounded-xl px-3 py-3 text-left hover:border-[#1E6FD9] disabled:opacity-60">
                  <span>
                    <span className="block font-semibold">{p.name}</span>
                    <span className="block text-xs text-gray-500">{p.category} · {p.durationDays} days{p.ptSessions ? ` · ${p.ptSessions} PT` : ""}</span>
                  </span>
                  <span className="font-bold">{inr(p.price)}</span>
                </button>
              ))}
            </div>
            {!d.gym.upi && <p className="text-xs text-gray-500 mt-2">Please renew at the desk.</p>}
          </div>
        )}

        {/* Tabs */}
        <div className="grid grid-cols-4 gap-1 bg-white rounded-2xl border p-1">
          {([["home", "Home"], ["workout", "Workout"], ["classes", "Classes"], ["progress", "Progress"]] as const).map(([k, l]) => (
            <button key={k} onClick={() => setTab(k)} className={`py-2 rounded-xl text-sm font-semibold ${tab === k ? "bg-[#0F2E57] text-white" : "text-gray-600"}`}>{l}</button>
          ))}
        </div>

        {tab === "home" && (
          <>
            <div className={boxCls}>
              <p className="font-bold text-gray-900 flex items-center gap-2"><CalendarDays className="w-5 h-5 text-emerald-600" />This month: {d.visitsThisMonth.length} visits</p>
              <MonthDots visits={d.visitsThisMonth} />
            </div>

            {d.challenges.map((c) => (
              <div key={c.name} className={boxCls}>
                <p className="font-bold text-gray-900 flex items-center gap-2"><Trophy className="w-5 h-5 text-yellow-500" />{c.name}</p>
                <p className="text-xs text-gray-500">{c.kind === "ATTENDANCE" ? `Come ${c.target} times` : `Lose ${c.target} kg`} by {fmtDate(c.endDate)}{c.reward ? ` · Prize: ${c.reward}` : ""}</p>
                <div className="h-2.5 bg-gray-100 rounded-full overflow-hidden mt-2">
                  <div className="h-full bg-yellow-400" style={{ width: `${Math.min(100, (c.mine / c.target) * 100)}%` }} />
                </div>
                <p className="text-sm mt-1">You: <b>{c.mine}</b> / {c.target}{c.rank ? ` · Rank #${c.rank}` : ""}</p>
              </div>
            ))}

            {d.leaders.length > 0 && (
              <div className={boxCls}>
                <p className="font-bold text-gray-900 mb-2">🏆 Top members this month</p>
                {d.leaders.map((l, i) => (
                  <div key={i} className={`flex justify-between text-sm py-1 ${l.me ? "font-bold text-[#1E6FD9]" : ""}`}>
                    <span>{i < 3 ? ["🥇", "🥈", "🥉"][i] : `${i + 1}.`} {l.name}{l.me ? " (you)" : ""}</span>
                    <span>{l.value} visits</span>
                  </div>
                ))}
              </div>
            )}

            {d.gym.referralReward && (
              <div className="bg-gradient-to-br from-violet-500 to-fuchsia-500 text-white rounded-2xl p-4">
                <p className="font-bold flex items-center gap-2"><Gift className="w-5 h-5" />Bring a friend</p>
                <p className="text-sm mt-1">{d.gym.referralReward}</p>
                <button
                  className="mt-3 w-full py-2.5 rounded-xl bg-white text-violet-700 font-bold"
                  onClick={() => {
                    const link = `${window.location.origin}/gym/join/${d.gym.slug}?ref=${d.member.memberNo}`;
                    const text = `Join me at ${d.gym.name}! 💪 Book a free trial: ${link}`;
                    if (navigator.share) navigator.share({ text }).catch(() => {});
                    else window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank");
                  }}
                >
                  Share invite
                </button>
              </div>
            )}

            {d.payments.length > 0 && (
              <div className={boxCls}>
                <p className="font-bold text-gray-900 mb-2">My payments</p>
                {d.payments.map((p, i) => (
                  <div key={i} className="flex justify-between text-sm py-1 border-b last:border-0">
                    <span>{fmtDate(p.date)} {fmtTime(p.date)}{p.receiptNo ? ` · #${p.receiptNo}` : ""}</span>
                    <b>{inr(p.amount)}</b>
                  </div>
                ))}
              </div>
            )}

            <ReviewBox send={(rating, comment) => papi("member", { action: "review", t: token, rating, comment })} />
            <a href={`/gym/fit/${d.gym.slug}`} className="block bg-gradient-to-r from-[#0F2E57] to-[#1E6FD9] text-white rounded-2xl p-4">
          <p className="font-extrabold">💪 Fitness Corner</p>
          <p className="text-sm text-blue-100">Free workout plans, Indian diet & health tips →</p>
        </a>
            <Social gym={d.gym} />
          </>
        )}

        {tab === "workout" && (
          hasWorkout ? d.charts.map((c) => (
            <div key={c.id} className={boxCls}>
              <p className="font-bold text-gray-900 mb-2 flex items-center gap-2">{c.kind === "DIET" ? "🥗" : <Dumbbell className="w-5 h-5 text-indigo-600" />}{c.name}</p>
              <ChartView days={c.days} />
            </div>
          )) : <div className={`${boxCls} text-center text-gray-500`}>Your trainer has not added a workout / diet plan yet.</div>
        )}

        {tab === "classes" && <Classes slots={d.slots} token={token} onChange={load} active={active} />}

        {tab === "progress" && (
          <div className={boxCls}>
            <p className="font-bold text-gray-900 mb-2">My progress</p>
            {d.progress.length ? <WeightChart rows={d.progress.map((p) => ({ date: p.date, weight: p.weight === null ? null : String(p.weight) }))} /> : <p className="text-sm text-gray-500">Ask your trainer to record your weight & measurements.</p>}
            {d.progress.filter((p) => p.photo).length >= 2 && (() => {
              const ph = d.progress.filter((p) => p.photo);
              return (
                <div className="grid grid-cols-2 gap-2 mt-3">
                  {[ph[0], ph[ph.length - 1]].map((p, i) => (
                    <div key={i} className="text-center">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={p.photo!} alt="" className="w-full aspect-[3/4] object-cover rounded-xl" />
                      <p className="text-xs text-gray-500">{i ? "Now" : "Before"} · {fmtDate(p.date)}</p>
                    </div>
                  ))}
                </div>
              );
            })()}
          </div>
        )}

        <p className="text-center text-xs text-gray-400 pt-2">Save this page — it is your personal gym card · Powered by AADANT28</p>
      </div>

      {pay && d.gym.upi && <PaySheet gym={d.gym} member={d.member} pay={pay} token={token} onClose={() => setPay(null)} onDone={() => { setPay(null); load(); }} />}
    </div>
  );
}

function MonthDots({ visits }: { visits: string[] }) {
  const now = new Date(Date.now() + 5.5 * 3600000);
  const y = now.getUTCFullYear(), mo = now.getUTCMonth();
  const n = new Date(Date.UTC(y, mo + 1, 0)).getUTCDate();
  const set = new Set(visits);
  return (
    <div className="grid grid-cols-7 gap-1.5 mt-3">
      {Array.from({ length: n }, (_, i) => {
        const k = `${y}-${String(mo + 1).padStart(2, "0")}-${String(i + 1).padStart(2, "0")}`;
        const came = set.has(k);
        const future = i + 1 > now.getUTCDate();
        return <span key={k} className={`h-8 rounded-lg text-xs flex items-center justify-center font-semibold ${came ? "bg-emerald-500 text-white" : future ? "bg-gray-50 text-gray-300" : "bg-gray-100 text-gray-500"}`}>{i + 1}</span>;
      })}
    </div>
  );
}

function Classes({ slots, token, onChange, active }: { slots: Data["slots"]; token: string; onChange: () => void; active: boolean }) {
  const [busy, setBusy] = useState("");
  if (!slots.length) return <div className={`${boxCls} text-center text-gray-500`}>No classes this week.</div>;
  const byDate = slots.reduce<Record<string, Data["slots"]>>((a, s) => ((a[s.date] ||= []).push(s), a), {});
  return (
    <>
      {Object.entries(byDate).map(([date, list]) => (
        <div key={date} className={boxCls}>
          <p className="font-bold text-gray-900 mb-2">{new Date(`${date}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "short", timeZone: "UTC" })}</p>
          {list.map((s) => {
            const full = s.booked >= s.capacity && !s.mine;
            const key = `${s.classId}${s.date}`;
            return (
              <div key={key} className="flex items-center gap-2 py-2 border-b last:border-0">
                <div className="flex-1">
                  <p className="font-semibold">{s.name}</p>
                  <p className="text-xs text-gray-500">{t12(s.startTime)} · {s.durationMin} min{s.trainerName ? ` · ${s.trainerName}` : ""} · {s.capacity - s.booked} seats left</p>
                </div>
                <button
                  disabled={busy === key || full || (!active && !s.mine)}
                  className={`px-3 py-2 rounded-xl text-sm font-bold disabled:opacity-50 ${s.mine ? "bg-emerald-50 text-emerald-700" : "bg-[#1E6FD9] text-white"}`}
                  onClick={async () => {
                    setBusy(key);
                    try {
                      await papi("member", { action: s.mine ? "unbook" : "book", t: token, classId: s.classId, date: s.date });
                      onChange();
                    } catch (e) {
                      alert((e as Error).message);
                    } finally {
                      setBusy("");
                    }
                  }}
                >
                  {s.mine ? "Booked ✓" : full ? "Full" : "Book"}
                </button>
              </div>
            );
          })}
        </div>
      ))}
    </>
  );
}

function PaySheet({ gym, member, pay, token, onClose, onDone }: { gym: PublicGym; member: Data["member"]; pay: { amount: number; planId?: string; label: string }; token: string; onClose: () => void; onDone: () => void }) {
  const [step, setStep] = useState<"pay" | "confirm">("pay");
  const [utr, setUtr] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const link = upiLink(gym.upi!, pay.amount, `${gym.name} #${member.memberNo} ${pay.label}`);
  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-end justify-center" onClick={onClose}>
      <div className="bg-white w-full max-w-md rounded-t-3xl p-5 space-y-3" onClick={(e) => e.stopPropagation()}>
        <p className="font-bold text-lg">{pay.label}</p>
        <p className="text-3xl font-black">{inr(pay.amount)}</p>
        {step === "pay" ? (
          <>
            <a href={link} className={`${btnCls} block text-center`} onClick={() => setTimeout(() => setStep("confirm"), 800)}>Pay with GPay / PhonePe / Paytm</a>
            <p className="text-xs text-gray-500 text-center">UPI ID: {gym.upi!.id}</p>
            <button className="w-full text-sm text-[#1E6FD9] font-semibold" onClick={() => setStep("confirm")}>I have paid →</button>
          </>
        ) : (
          <>
            <p className="text-sm text-gray-600">Done? Enter the UPI reference / UTR number (12 digits, in your payment app) so the gym can match it.</p>
            <input className={inputCls} inputMode="numeric" placeholder="UTR / reference no (optional)" value={utr} onChange={(e) => setUtr(e.target.value)} />
            {msg && <p className="text-sm text-red-600">{msg}</p>}
            <button disabled={busy} className={btnCls} onClick={async () => {
              setBusy(true);
              try {
                await papi("member", { action: "pay", t: token, amount: pay.amount, utr: utr || undefined, planId: pay.planId });
                alert("Thank you! The gym will confirm your payment shortly.");
                onDone();
              } catch (e) {
                setMsg((e as Error).message);
              } finally {
                setBusy(false);
              }
            }}>I have paid {inr(pay.amount)}</button>
          </>
        )}
        <button className="w-full text-sm text-gray-500" onClick={onClose}>Cancel</button>
      </div>
    </div>
  );
}

// "Plan khatam hone se pehle yaad dilao" — is phone pe notification (free, apne aap). iPhone pe pehle Home Screen pe add.
function RemindToggle({ token }: { token: string }) {
  const key = `gym-remind-${token}`;
  const [on, setOn] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  useEffect(() => {
    let flag = false;
    try {
      flag = localStorage.getItem(key) === "1";
    } catch {}
    getPushSubscription()
      .then((sub) => setOn(!!sub && flag))
      .catch(() => setOn(false));
  }, [key]);
  if (on === null || (!pushSupported() && !isIosNotInstalled())) return null;
  const save = (v: boolean) => {
    try {
      if (v) localStorage.setItem(key, "1");
      else localStorage.removeItem(key);
    } catch {}
    setOn(v);
  };
  return (
    <div className={boxCls}>
      {on ? (
        <div className="flex items-center gap-3">
          <span className="text-2xl">🔔</span>
          <p className="flex-1 text-sm text-gray-700"><b>Reminders are on</b> for this phone. We will tell you before your plan ends.</p>
          <button
            className="text-xs text-gray-500 underline"
            onClick={async () => {
              await disableMemberPush(token);
              save(false);
            }}
          >
            Turn off
          </button>
        </div>
      ) : (
        <>
          <p className="font-bold text-gray-900">🔔 Remind me before my plan ends</p>
          <p className="text-sm text-gray-500">Get a notification on this phone a few days before, and on the last day. Free, no app needed.</p>
          {msg && <p className="text-sm text-red-600 mt-1">{msg}</p>}
          <button
            disabled={busy}
            className={`${btnCls} mt-2`}
            onClick={async () => {
              setBusy(true);
              setMsg("");
              const r = await enableMemberPush(token).catch((e: Error) => ({ ok: false, error: e.message }));
              setBusy(false);
              if (r.ok) save(true);
              else setMsg(r.error || "Could not turn on reminders");
            }}
          >
            {busy ? "Turning on…" : "Turn on reminders"}
          </button>
        </>
      )}
    </div>
  );
}
