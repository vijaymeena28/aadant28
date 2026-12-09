"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { PageSkeleton } from "@/app/dashboard/page-skeleton";
import { api, btnPrimary, input } from "@/lib/hotel/ui";

// Guest se advance kaise lena hai — paisa seedha hotel ke UPI / Razorpay account mein
interface Settings {
  cashEnabled: boolean;
  upiEnabled: boolean;
  upiId: string;
  upiPayeeName: string;
  razorpayEnabled: boolean;
  razorpayKeyId: string;
  razorpaySecretSaved: boolean;
  canEditRazorpay: boolean;
}

export default function PaymentsPage() {
  const [s, setS] = useState<Settings | null>(null);
  const [secret, setSecret] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api<Settings>("/hotel/api/payment-settings").then((r) => {
      if (r.ok) setS(r.data);
      else toast.error(r.error);
    });
  }, []);

  if (!s) return <PageSkeleton />;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const body: Record<string, unknown> = { cashEnabled: s.cashEnabled, upiEnabled: s.upiEnabled, upiId: s.upiId, upiPayeeName: s.upiPayeeName };
    if (s.canEditRazorpay) Object.assign(body, { razorpayEnabled: s.razorpayEnabled, razorpayKeyId: s.razorpayKeyId, razorpayKeySecret: secret || undefined });
    const r = await api("/hotel/api/payment-settings", "PATCH", body);
    setSaving(false);
    if (!r.ok) return toast.error(r.error);
    toast.success("Payment settings saved");
    if (secret) setS({ ...s, razorpaySecretSaved: true });
    setSecret("");
  };

  const toggle = (key: "cashEnabled" | "upiEnabled" | "razorpayEnabled", title: string, sub: string, disabled = false) => (
    <label className={`flex items-start gap-3 ${disabled ? "opacity-60" : "cursor-pointer"}`}>
      <input type="checkbox" checked={s[key]} disabled={disabled} onChange={(e) => setS({ ...s, [key]: e.target.checked })} className="w-5 h-5 mt-0.5 accent-[#1E6FD9]" />
      <span>
        <span className="block font-semibold text-gray-900">{title}</span>
        <span className="block text-xs text-gray-500">{sub}</span>
      </span>
    </label>
  );

  return (
    <form onSubmit={save} className="max-w-2xl space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-gray-900 mb-1">Payments</h1>
        <p className="text-gray-500">How guests pay the advance after you accept a QR booking request. Money goes straight to your account.</p>
      </div>

      <div className="bg-white rounded-xl border p-5">
        {toggle("cashEnabled", "Cash at reception", "The guest taps “I will pay cash”. You mark it received in Online requests.")}
      </div>

      <div className="bg-white rounded-xl border p-5 space-y-3">
        {/* UPI ID = guest ka paisa kis account mein jaaye — Razorpay ki tarah sirf owner badle */}
        {toggle("upiEnabled", "UPI to your UPI ID", "The guest sees a UPI QR with the amount filled in. They tap “I have paid”; you check your bank app and mark it received.", !s.canEditRazorpay)}
        <div className="grid sm:grid-cols-2 gap-3">
          <label className="text-sm font-medium text-gray-700">
            UPI ID
            <input className={`${input} mt-1`} value={s.upiId} onChange={(e) => setS({ ...s, upiId: e.target.value })} placeholder="hotelname@okaxis" disabled={!s.canEditRazorpay} />
          </label>
          <label className="text-sm font-medium text-gray-700">
            Name shown in UPI app
            <input className={`${input} mt-1`} value={s.upiPayeeName} onChange={(e) => setS({ ...s, upiPayeeName: e.target.value })} placeholder="Hotel Sunrise" disabled={!s.canEditRazorpay} />
          </label>
        </div>
        {!s.canEditRazorpay && <p className="text-xs text-gray-500">Only the owner can change the UPI details.</p>}
      </div>

      <div className="bg-white rounded-xl border p-5 space-y-3">
        {toggle("razorpayEnabled", "Razorpay (card / UPI / netbanking)", "Paid online and marked received by itself. Uses your own Razorpay account.", !s.canEditRazorpay)}
        {s.canEditRazorpay ? (
          <div className="grid sm:grid-cols-2 gap-3">
            <label className="text-sm font-medium text-gray-700">
              Key ID
              <input className={`${input} mt-1`} value={s.razorpayKeyId} onChange={(e) => setS({ ...s, razorpayKeyId: e.target.value.trim() })} placeholder="rzp_live_…" autoComplete="off" />
            </label>
            <label className="text-sm font-medium text-gray-700">
              Key Secret
              <input type="password" className={`${input} mt-1`} value={secret} onChange={(e) => setSecret(e.target.value)} placeholder={s.razorpaySecretSaved ? "Saved — type to change" : "Paste key secret"} autoComplete="new-password" />
            </label>
            <p className="sm:col-span-2 text-xs text-gray-500">Get these from Razorpay Dashboard → Account &amp; Settings → API Keys. The secret is stored encrypted and never shown again.</p>
          </div>
        ) : (
          <p className="text-xs text-gray-500">Only the owner can change Razorpay keys.</p>
        )}
      </div>

      <button disabled={saving} className={btnPrimary}>{saving ? "Saving…" : "Save"}</button>
    </form>
  );
}
