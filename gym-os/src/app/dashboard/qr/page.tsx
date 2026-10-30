"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Copy, Download, ExternalLink, RefreshCw } from "lucide-react";
import { confirmDialog } from "@/components/dialogs";
import { api, btnPrimary, btnSoft, Card, Field, inputCls } from "../gym-ui";
import { loadGymLogo, makePoster, POSTERS, qrWithLogo } from "@/lib/qr-poster";

type QrKey = keyof typeof POSTERS;

// Counter QR — ek QR poore gym ka: member apna plan / renewal ke din dekhe, UPI se pay kare, review de,
// social media follow kare, gate pe check-in kare. Naya banda join / free trial form bhare.

interface Settings {
  counterToken: string;
  reminderDays: number;
  riskDays: number;
  qrCheckIn: boolean;
  allowExpiredEntry: boolean;
  youtubeUrl: string | null;
  whatsappGroupUrl: string | null;
  timings: string | null;
  referralReward: string | null;
  renewalOffer: string | null;
  reportHour: number | null;
  // Staff check-in QR
  staffToken: string | null;
  staffQrOnly: boolean;
}

interface Data {
  settings: Settings;
  restaurant: { name: string; slug: string; googleReviewUrl: string | null; instagramUrl: string | null; facebookUrl: string | null; whatsappNumber: string | null };
  upiId: string | null;
}

export default function QrPage() {
  const [d, setD] = useState<Data | null>(null);
  const [s, setS] = useState<Record<string, unknown>>({});
  const [qr, setQr] = useState<Record<QrKey, string> | null>(null);
  const [logo, setLogo] = useState<HTMLImageElement | null>(null);
  const origin = typeof window !== "undefined" ? window.location.origin : "";

  const load = useCallback(async () => {
    try {
      const data = await api<Data>("settings");
      setD(data);
      setS({
        ...data.settings,
        googleReviewUrl: data.restaurant.googleReviewUrl ?? "",
        instagramUrl: data.restaurant.instagramUrl ?? "",
        facebookUrl: data.restaurant.facebookUrl ?? "",
        whatsappNumber: data.restaurant.whatsappNumber ?? "",
      });
      const o = window.location.origin;
      // Beech mein gym ka logo (Settings mein lagaya ho; warna naam ke akshar)
      const lg = await loadGymLogo();
      setLogo(lg);
      const name = data.restaurant.name;
      setQr({
        counter: await qrWithLogo(`${o}/gym/g/${data.settings.counterToken}`, lg, name),
        gate: await qrWithLogo(`${o}/gym/g/${data.settings.counterToken}?checkin=1`, lg, name),
        join: await qrWithLogo(`${o}/gym/join/${data.restaurant.slug}`, lg, name),
        staff: data.settings.staffToken ? await qrWithLogo(`${o}/gym/s/${data.settings.staffToken}`, lg, name) : "",
        fitness: await qrWithLogo(`${o}/gym/fit/${data.restaurant.slug}`, lg, name),
      });
    } catch (e) {
      toast.error((e as Error).message);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  if (!d || !qr) return <div className="h-40 bg-white rounded-xl border animate-pulse max-w-4xl" />;
  const counterLink = `${origin}/gym/g/${d.settings.counterToken}`;
  const joinLink = `${origin}/gym/join/${d.restaurant.slug}`;

  // Poster — logo, gym naam, "ye QR kis kaam ka", QR, neeche kya hota hai
  const download = async (key: QrKey) => {
    const a = document.createElement("a");
    a.href = await makePoster(qr[key], d.restaurant.name, logo, POSTERS[key]);
    a.download = `${key}-qr-poster.png`;
    a.click();
  };

  const str = (k: string) => (s[k] as string | null) ?? "";
  const save = async (extra: Record<string, unknown> = {}) => {
    try {
      await api("settings", {
        method: "PATCH",
        json: {
          reminderDays: Number(s.reminderDays) || 7,
          riskDays: Number(s.riskDays) || 7,
          qrCheckIn: !!s.qrCheckIn,
          allowExpiredEntry: !!s.allowExpiredEntry,
          youtubeUrl: str("youtubeUrl"),
          whatsappGroupUrl: str("whatsappGroupUrl"),
          timings: str("timings") || null,
          referralReward: str("referralReward") || null,
          renewalOffer: str("renewalOffer") || null,
          reportHour: s.reportHour === "" || s.reportHour === null ? null : Number(s.reportHour),
          googleReviewUrl: str("googleReviewUrl"),
          instagramUrl: str("instagramUrl"),
          facebookUrl: str("facebookUrl"),
          whatsappNumber: str("whatsappNumber") || null,
          staffQrOnly: !!s.staffQrOnly,
          ...extra,
        },
      });
      toast.success("Saved");
      load();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const input = (k: string, label: string, placeholder = "", hint?: string) => (
    <Field label={label} hint={hint}><input className={inputCls} value={str(k)} placeholder={placeholder} onChange={(e) => setS({ ...s, [k]: e.target.value })} /></Field>
  );

  return (
    <div className="max-w-5xl">
      <h1 className="text-2xl font-bold text-gray-900 mb-1">Counter QR</h1>
      <p className="text-sm text-gray-500 mb-4">Print and stick it on the counter. Members scan → enter mobile + PIN / birth date → see days left for renewal, pay by UPI, give a review, follow you on social media.</p>

      {!d.upiId && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 mb-4 text-sm text-amber-800">
          Add your UPI ID in <a className="font-semibold underline" href="/gym/dashboard/payments">Payments</a> so members can pay from the QR.
        </div>
      )}

      <div className="grid md:grid-cols-3 gap-4 mb-4">
        <Card title="Counter QR">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qr.counter} alt="Counter QR" className="w-full max-w-[220px] mx-auto" />
          <div className="flex flex-wrap gap-2 mt-3 justify-center">
            <button className={btnPrimary} onClick={() => download("counter")}><Download className="w-4 h-4" />Poster</button>
            <a className={btnSoft} href={counterLink} target="_blank"><ExternalLink className="w-4 h-4" /></a>
          </div>
        </Card>
        <Card title="Gate check-in QR">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qr.gate} alt="Gate QR" className="w-full max-w-[220px] mx-auto" />
          <p className="text-xs text-gray-500 text-center">Member scans at entry → attendance marked. No biometric machine needed.</p>
          <div className="flex justify-center mt-2">
            <button className={btnPrimary} onClick={() => download("gate")}><Download className="w-4 h-4" />Poster</button>
          </div>
        </Card>
        <Card title="Online join page">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qr.join} alt="Join QR" className="w-full max-w-[220px] mx-auto" />
          <p className="text-xs text-gray-500 text-center">Share on Instagram / WhatsApp. People see plans & book a free trial — it comes to Inquiries.</p>
          <div className="flex flex-wrap gap-2 mt-2 justify-center">
            <button className={btnSoft} onClick={() => { navigator.clipboard.writeText(joinLink); toast.success("Link copied"); }}><Copy className="w-4 h-4" />Copy link</button>
            <button className={btnPrimary} onClick={() => download("join")}><Download className="w-4 h-4" />Poster</button>
          </div>
        </Card>
      </div>

      <Card title="Fitness Corner QR — free plans & tips for everyone" className="mb-4">
        <div className="flex flex-wrap items-center gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qr.fitness} alt="Fitness Corner QR" className="w-40 h-40" />
          <div className="flex-1 min-w-[220px] space-y-2">
            <p className="text-sm text-gray-600">Stick it on the gym wall / mirror. Anyone scans → your workout plans, Indian diet and health tips (choose them in <a className="font-semibold text-[#1E6FD9]" href="/gym/dashboard/training">Workout &amp; Diet</a>). The same Fitness Corner also shows on the counter QR and join page.</p>
            <div className="flex flex-wrap gap-2">
              <button className={btnPrimary} onClick={() => download("fitness")}><Download className="w-4 h-4" />Poster</button>
              <a className={btnSoft} href={`/gym/fit/${d.restaurant.slug}`} target="_blank"><ExternalLink className="w-4 h-4" />Open</a>
            </div>
          </div>
        </div>
      </Card>

      {!logo && (
        <p className="text-xs text-gray-500 mb-4">Tip: add your gym logo in <a className="font-semibold text-[#1E6FD9]" href="/gym/dashboard/settings">Settings</a> — it shows in the middle of every QR and on the posters.</p>
      )}

      {qr.staff && (
        <Card title="Staff check-in QR (trainers, reception)" className="mb-4">
          <div className="flex flex-wrap items-center gap-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={qr.staff} alt="Staff QR" className="w-40 h-40" />
            <div className="flex-1 min-w-[220px] space-y-2">
              <p className="text-sm text-gray-600">Stick it at the counter. Staff scan it with their own phone → log in → <b>Check in / Check out</b>. It goes to Attendance &amp; Salary.</p>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!s.staffQrOnly} onChange={(e) => setS({ ...s, staffQrOnly: e.target.checked })} />Staff can check in <b>only</b> by scanning this QR (not from home) — then press Save settings</label>
              <div className="flex flex-wrap gap-2">
                <button className={btnPrimary} onClick={() => download("staff")}><Download className="w-4 h-4" />Poster</button>
                <button className={btnSoft} onClick={async () => {
                  if (await confirmDialog("Make a new staff QR? The old printed one will stop working.")) save({ newStaffToken: true });
                }}>New staff QR</button>
              </div>
            </div>
          </div>
        </Card>
      )}

      <Card title="What members see on the QR" className="mb-4">
        <div className="grid sm:grid-cols-2 gap-3">
          {input("googleReviewUrl", "Google review link", "https://g.page/r/…/review", "4–5 star reviews go here")}
          {input("instagramUrl", "Instagram", "https://instagram.com/yourgym")}
          {input("facebookUrl", "Facebook", "https://facebook.com/yourgym")}
          {input("youtubeUrl", "YouTube", "https://youtube.com/@yourgym")}
          {input("whatsappGroupUrl", "WhatsApp group / channel link", "https://chat.whatsapp.com/…")}
          {input("whatsappNumber", "Gym WhatsApp number", "98765 43210")}
          {input("timings", "Gym timings", "5 AM – 11 PM (Sunday 7 AM – 12 PM)")}
          {input("renewalOffer", "Renewal offer", "Renew before expiry and get 10% off")}
          {input("referralReward", "Referral reward", "Bring a friend — both get 15 days free")}
        </div>
      </Card>

      <Card title="Reminders & rules" className="mb-4">
        <div className="grid sm:grid-cols-2 gap-3">
          <Field label="Show renewals this many days before expiry"><input type="number" className={inputCls} value={String(s.reminderDays ?? 7)} onChange={(e) => setS({ ...s, reminderDays: e.target.value })} /></Field>
          <Field label="'At risk' if a regular member is not seen for (days)"><input type="number" className={inputCls} value={String(s.riskDays ?? 7)} onChange={(e) => setS({ ...s, riskDays: e.target.value })} /></Field>
          <Field label="Day's summary on phone (10 PM)" hint="Turn on phone notifications in Settings">
            <select className={inputCls} value={s.reportHour === null || s.reportHour === undefined ? "" : "22"} onChange={(e) => setS({ ...s, reportHour: e.target.value === "" ? null : 22 })}>
              <option value="22">On</option>
              <option value="">Off</option>
            </select>
          </Field>
        </div>
        <label className="flex items-center gap-2 text-sm mt-3"><input type="checkbox" checked={!!s.qrCheckIn} onChange={(e) => setS({ ...s, qrCheckIn: e.target.checked })} />Members can check in by scanning the QR</label>
        <label className="flex items-center gap-2 text-sm mt-2"><input type="checkbox" checked={!!s.allowExpiredEntry} onChange={(e) => setS({ ...s, allowExpiredEntry: e.target.checked })} />Allow check-in even if the plan has expired (otherwise they see &quot;please renew&quot;)</label>
      </Card>

      <div className="flex flex-wrap gap-2">
        <button className={btnPrimary} onClick={() => save()}>Save settings</button>
        <button className={btnSoft} onClick={async () => {
          if (await confirmDialog("Make a new counter QR? The old printed QR will stop working.")) save({ newCounterToken: true });
        }}><RefreshCw className="w-4 h-4" />New QR code</button>
      </div>
    </div>
  );
}
