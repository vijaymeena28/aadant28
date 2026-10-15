"use client";

import { toast } from "sonner";
import { useCallback, useEffect, useState } from "react";
import { PageSkeleton } from "../page-skeleton";
import { Banknote, CreditCard, Landmark, Smartphone } from "lucide-react";

interface Settings {
  counterEnabled: boolean;
  upiEnabled: boolean;
  upiId: string | null;
  upiPayeeName: string | null;
  razorpayEnabled: boolean;
  razorpayKeyId: string | null;
  hasRazorpaySecret: boolean;
  hasWebhookSecret: boolean;
  webhookUrl: string;
  platformEnabled: boolean;
  platformAvailable: boolean;
  platformFeePercent: number;
  linkedAccountId: string | null;
  linkedAccountStatus: string | null;
  settlementAccountLast4: string | null;
}

const STATUS_LABEL: Record<string, { label: string; color: string }> = {
  activated: { label: "Active", color: "bg-green-100 text-green-700" },
  under_review: { label: "Under review by Razorpay", color: "bg-yellow-100 text-yellow-700" },
  needs_clarification: { label: "Needs clarification", color: "bg-red-100 text-red-700" },
  requested: { label: "Requested", color: "bg-yellow-100 text-yellow-700" },
  created: { label: "Setup incomplete", color: "bg-gray-100 text-gray-700" },
  stakeholder_added: { label: "Setup incomplete", color: "bg-gray-100 text-gray-700" },
  suspended: { label: "Suspended", color: "bg-red-100 text-red-700" },
};

const input =
  "w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#1E6FD9]";

const emptyBank = {
  legalBusinessName: "",
  businessType: "proprietorship",
  contactName: "",
  email: "",
  phone: "",
  pan: "",
  street1: "",
  street2: "",
  city: "",
  state: "",
  postalCode: "",
  accountNumber: "",
  confirmAccountNumber: "",
  ifsc: "",
  beneficiaryName: "",
};

function Toggle({ on, onChange, disabled }: { on: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => onChange(!on)}
      className={`relative w-12 h-7 rounded-full transition shrink-0 disabled:opacity-40 ${on ? "bg-green-500" : "bg-gray-300"}`}
      aria-pressed={on}
    >
      <span className={`absolute top-1 w-5 h-5 bg-white rounded-full shadow transition-all ${on ? "left-6" : "left-1"}`} />
    </button>
  );
}

export default function PaymentsPage() {
  const [s, setS] = useState<Settings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState("");

  const [upiId, setUpiId] = useState("");
  const [upiName, setUpiName] = useState("");
  const [keyId, setKeyId] = useState("");
  const [keySecret, setKeySecret] = useState("");
  const [webhookSecret, setWebhookSecret] = useState("");
  const [bank, setBank] = useState(emptyBank);
  const [showBankForm, setShowBankForm] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/billiard/api/payment-settings");
      const data = await res.json();
      if (data.success) {
        setS(data.data);
        setUpiId(data.data.upiId || "");
        setUpiName(data.data.upiPayeeName || "");
        setKeyId(data.data.razorpayKeyId || "");
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const save = async (key: string, body: object) => {
    setSaving(key);
    try {
      const res = await fetch("/billiard/api/payment-settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (data.success) {
        setS(data.data);
        return true;
      }
      toast.error(data.error);
      return false;
    } catch {
      toast.error("Something went wrong");
      return false;
    } finally {
      setSaving("");
    }
  };

  const saveRazorpayKeys = async () => {
    const body: Record<string, string> = {};
    if (keyId !== (s?.razorpayKeyId || "") || keySecret) {
      body.razorpayKeyId = keyId.trim();
      body.razorpayKeySecret = keySecret.trim();
    }
    if (webhookSecret) body.razorpayWebhookSecret = webhookSecret.trim();
    if (Object.keys(body).length === 0) return;
    if (await save("rzp", body)) {
      setKeySecret("");
      setWebhookSecret("");
    }
  };

  const submitBank = async () => {
    if (bank.accountNumber !== bank.confirmAccountNumber) {
      toast.error("Bank account numbers do not match");
      return;
    }
    setSaving("bank");
    try {
      const { confirmAccountNumber: _confirm, ...payload } = bank;
      void _confirm;
      const res = await fetch("/billiard/api/payment-settings/linked-account", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, street2: payload.street2 || undefined }),
      });
      const data = await res.json();
      if (data.success) {
        setShowBankForm(false);
        setBank(emptyBank);
        load();
      } else {
        toast.error(data.error);
        load();
      }
    } finally {
      setSaving("");
    }
  };

  const refreshStatus = async () => {
    setSaving("status");
    try {
      const res = await fetch("/billiard/api/payment-settings/linked-account");
      const data = await res.json();
      if (!data.success) toast.error(data.error);
      load();
    } finally {
      setSaving("");
    }
  };

  if (loading || !s) return <PageSkeleton />;

  const linkedStatus = s.linkedAccountStatus ? STATUS_LABEL[s.linkedAccountStatus] || { label: s.linkedAccountStatus, color: "bg-gray-100 text-gray-700" } : null;
  const bankFormAllowed = !s.linkedAccountStatus || ["created", "stakeholder_added", "needs_clarification"].includes(s.linkedAccountStatus);
  const field = (key: keyof typeof emptyBank, placeholder: string, extra?: object) => (
    <input
      placeholder={placeholder}
      value={bank[key]}
      onChange={(e) => setBank({ ...bank, [key]: e.target.value })}
      className={input}
      {...extra}
    />
  );

  return (
    <div className="max-w-3xl">
      <h1 className="text-2xl font-bold text-gray-900 mb-1">Payments</h1>
      <p className="text-gray-500 mb-6">
        Choose how customers pay. Online orders are sent to the kitchen only after payment.
      </p>

      {/* Pay at counter */}
      <section className="bg-white rounded-xl border p-5 mb-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="font-semibold text-gray-900"><Banknote className="w-4 h-4" aria-hidden="true" /> Pay at Counter</h2>
            <p className="text-sm text-gray-500">Customer orders now and pays cash/card at the end. Order goes to the kitchen immediately.</p>
          </div>
          <Toggle on={s.counterEnabled} disabled={saving !== ""} onChange={(v) => save("counter", { counterEnabled: v })} />
        </div>
      </section>

      {/* Option 1: UPI */}
      <section className="bg-white rounded-xl border p-5 mb-4">
        <div className="flex flex-wrap items-start justify-between gap-4 mb-4">
          <div>
            <h2 className="font-semibold text-gray-900"><Smartphone className="w-4 h-4" aria-hidden="true" /> UPI (Direct to your account)</h2>
            <p className="text-sm text-gray-500">
              Customer pays to your UPI ID from GPay/PhonePe/Paytm — <b>0% fees</b>. You check your UPI app and tap
              &ldquo;Payment Received&rdquo; on Live Orders to send the order to the kitchen.
            </p>
          </div>
          <Toggle on={s.upiEnabled} disabled={saving !== "" || !s.upiId} onChange={(v) => save("upi", { upiEnabled: v })} />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input value={upiId} onChange={(e) => setUpiId(e.target.value)} placeholder="UPI ID (e.g. billiard@okaxis)" className={input} />
          <input value={upiName} onChange={(e) => setUpiName(e.target.value)} placeholder="Name shown in UPI app" className={input} />
        </div>
        <button
          onClick={() => save("upi", { upiId: upiId.trim(), upiPayeeName: upiName.trim() })}
          disabled={saving !== "" || !upiId.trim()}
          className="mt-3 px-4 py-2 bg-[#1E6FD9] hover:bg-[#1558B0] disabled:bg-[#9CC4F0] text-white font-medium rounded-lg text-sm transition"
        >
          {saving === "upi" ? "Saving..." : "Save UPI Details"}
        </button>
      </section>

      {/* Option 2: Own Razorpay */}
      <section className="bg-white rounded-xl border p-5 mb-4">
        <div className="flex flex-wrap items-start justify-between gap-4 mb-4">
          <div>
            <h2 className="font-semibold text-gray-900"><CreditCard className="w-4 h-4" aria-hidden="true" /> Your Razorpay Account</h2>
            <p className="text-sm text-gray-500">
              Customers pay by UPI, card, netbanking or wallet. Payments are verified automatically and settled to your
              bank by Razorpay.
            </p>
          </div>
          <Toggle
            on={s.razorpayEnabled}
            disabled={saving !== "" || !s.hasRazorpaySecret}
            onChange={(v) => save("rzp", { razorpayEnabled: v })}
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input value={keyId} onChange={(e) => setKeyId(e.target.value)} placeholder="Key ID (rzp_live_...)" className={input} />
          <input
            type="password"
            value={keySecret}
            onChange={(e) => setKeySecret(e.target.value)}
            placeholder={s.hasRazorpaySecret ? "Key Secret (saved — enter to change)" : "Key Secret"}
            className={input}
            autoComplete="new-password"
          />
          <input
            type="password"
            value={webhookSecret}
            onChange={(e) => setWebhookSecret(e.target.value)}
            placeholder={s.hasWebhookSecret ? "Webhook Secret (saved — enter to change)" : "Webhook Secret (recommended)"}
            className={`${input} sm:col-span-2`}
            autoComplete="new-password"
          />
        </div>
        <button
          onClick={saveRazorpayKeys}
          disabled={saving !== ""}
          className="mt-3 px-4 py-2 bg-[#1E6FD9] hover:bg-[#1558B0] disabled:bg-[#9CC4F0] text-white font-medium rounded-lg text-sm transition"
        >
          {saving === "rzp" ? "Verifying keys..." : "Save Razorpay Keys"}
        </button>
        <details className="mt-4 text-sm text-gray-600">
          <summary className="cursor-pointer font-medium text-gray-800">How to set up (2 minutes)</summary>
          <ol className="list-decimal ml-5 mt-2 space-y-1">
            <li>Razorpay Dashboard → Account &amp; Settings → API Keys → Generate key. Paste Key ID and Key Secret above.</li>
            <li>
              Razorpay Dashboard → Webhooks → Add New Webhook. URL:
              <code className="block bg-gray-100 rounded px-2 py-1 my-1 break-all text-xs">{s.webhookUrl}</code>
            </li>
            <li>Choose a secret, select events <b>payment.captured</b> and <b>order.paid</b>, and paste the same secret above.</li>
          </ol>
          <p className="mt-2 text-xs text-gray-500">The webhook makes sure payments are recorded even if the customer closes their browser.</p>
        </details>
      </section>

      {/* Option 3: AADANT28 Payments (Route) */}
      <section className="bg-white rounded-xl border p-5 mb-4">
        <div className="flex flex-wrap items-start justify-between gap-4 mb-3">
          <div>
            <h2 className="font-semibold text-gray-900"><Landmark className="w-4 h-4" aria-hidden="true" /> AADANT28 Payments</h2>
            <p className="text-sm text-gray-500">
              No Razorpay account? Accept online payments through AADANT28. Razorpay sends the money
              <b> directly to your bank account</b> — AADANT28 never holds it. Platform fee: <b>{s.platformFeePercent}%</b> per payment.
            </p>
          </div>
          <Toggle
            on={s.platformEnabled}
            disabled={saving !== "" || s.linkedAccountStatus !== "activated" || s.razorpayEnabled}
            onChange={(v) => save("platform", { platformEnabled: v })}
          />
        </div>

        {s.razorpayEnabled && (
          <p className="text-xs text-gray-500 mb-3">Your own Razorpay account is active, so it will be used instead.</p>
        )}

        {!s.platformAvailable ? (
          <p className="text-sm text-gray-500">AADANT28 Payments is not available yet.</p>
        ) : (
          <>
            {linkedStatus && (
              <div className="flex flex-wrap items-center gap-3 mb-3">
                <span className={`text-xs px-2 py-1 rounded-full font-medium ${linkedStatus.color}`}>{linkedStatus.label}</span>
                {s.settlementAccountLast4 && <span className="text-sm text-gray-600">Bank account ••••{s.settlementAccountLast4}</span>}
                <button onClick={refreshStatus} disabled={saving !== ""} className="text-sm text-[#1558B0] hover:text-[#1558B0]">
                  {saving === "status" ? "Checking..." : "↻ Refresh status"}
                </button>
              </div>
            )}

            {bankFormAllowed && !showBankForm && (
              <button
                onClick={() => setShowBankForm(true)}
                className="px-4 py-2 bg-gray-900 hover:bg-gray-800 text-white font-medium rounded-lg text-sm transition"
              >
                {s.linkedAccountStatus ? "Complete bank account setup" : "+ Add Bank Account"}
              </button>
            )}

            {showBankForm && (
              <div className="border rounded-lg p-4 mt-2 bg-gray-50">
                <p className="text-xs text-gray-500 mb-3">
                  These details are sent securely to Razorpay for KYC. AADANT28 does not store your full bank account number.
                </p>
                <p className="text-xs font-semibold text-gray-700 mb-2">Business</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
                  {field("legalBusinessName", "Legal business name")}
                  <select value={bank.businessType} onChange={(e) => setBank({ ...bank, businessType: e.target.value })} className={input}>
                    <option value="proprietorship">Proprietorship</option>
                    <option value="individual">Individual</option>
                    <option value="partnership">Partnership</option>
                    <option value="private_limited">Private Limited</option>
                    <option value="llp">LLP</option>
                    <option value="not_yet_registered">Not yet registered</option>
                  </select>
                  {field("contactName", "Owner full name (as per PAN)")}
                  {field("pan", "Owner PAN (ABCDE1234F)")}
                  {field("email", "Email", { type: "email" })}
                  {field("phone", "Mobile number")}
                </div>
                <p className="text-xs font-semibold text-gray-700 mb-2">Address</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
                  {field("street1", "Address line 1")}
                  {field("street2", "Address line 2 (optional)")}
                  {field("city", "City")}
                  {field("state", "State")}
                  {field("postalCode", "PIN code")}
                </div>
                <p className="text-xs font-semibold text-gray-700 mb-2">Bank account (payments are settled here)</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
                  {field("beneficiaryName", "Account holder name")}
                  {field("ifsc", "IFSC code")}
                  {field("accountNumber", "Account number", { type: "password", autoComplete: "off" })}
                  {field("confirmAccountNumber", "Confirm account number", { autoComplete: "off" })}
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={submitBank}
                    disabled={saving !== ""}
                    className="px-4 py-2 bg-[#1E6FD9] hover:bg-[#1558B0] disabled:bg-[#9CC4F0] text-white font-medium rounded-lg text-sm transition"
                  >
                    {saving === "bank" ? "Submitting to Razorpay..." : "Submit for Verification"}
                  </button>
                  <button onClick={() => setShowBankForm(false)} className="px-4 py-2 bg-gray-100 hover:bg-gray-200 rounded-lg text-sm">
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {s.linkedAccountStatus && s.linkedAccountStatus !== "activated" && !showBankForm && (
              <p className="text-xs text-gray-500 mt-3">
                Razorpay usually verifies accounts within 1–3 working days. You can enable AADANT28 Payments once the status is Active.
              </p>
            )}
          </>
        )}
      </section>
    </div>
  );
}
