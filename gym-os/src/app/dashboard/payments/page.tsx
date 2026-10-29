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
      const res = await fetch("/gym/api/payment-settings");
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
      const res = await fetch("/gym/api/payment-settings", {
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
      const res = await fetch("/gym/api/payment-settings/linked-account", {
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
      const res = await fetch("/gym/api/payment-settings/linked-account");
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
        Members pay to this UPI ID from the counter QR / their member page. You confirm each payment in Billing & Dues after checking your bank.
      </p>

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
          <input value={upiId} onChange={(e) => setUpiId(e.target.value)} placeholder="UPI ID (e.g. gym@okaxis)" className={input} />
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

    </div>
  );
}
