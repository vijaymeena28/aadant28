"use client";

import { toast } from "sonner";
import { useCallback, useEffect, useState } from "react";
import Script from "next/script";
import Link from "next/link";
import { PageSkeleton } from "../page-skeleton";
import { Check, CircleCheck, PartyPopper } from "lucide-react";

interface Plan {
  id: string;
  displayName: string;
  description: string | null;
  price: number;
  duration: number;
  features: unknown;
}

interface ActiveSub {
  planName: string;
  startDate: string;
  endDate: string;
  amount: number;
  isTrial: boolean;
}

type RazorpayCtor = new (options: Record<string, unknown>) => { open: () => void };
const getRazorpay = () => (window as unknown as { Razorpay?: RazorpayCtor }).Razorpay;

// Plan ke features — JSON array ho toh wahi, warna description comma se
function planFeatures(p: Plan) {
  if (Array.isArray(p.features)) return p.features.map(String);
  return (p.description || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => (s.length <= 4 ? s.toUpperCase() : s.charAt(0).toUpperCase() + s.slice(1)));
}

const formatDate = (d: string) =>
  new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

export default function SubscribePage() {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [active, setActive] = useState<ActiveSub | null>(null);
  const [freeAccess, setFreeAccess] = useState(false);
  const [paymentsAvailable, setPaymentsAvailable] = useState(true);
  const [loading, setLoading] = useState(true);
  const [paying, setPaying] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [trialCode, setTrialCode] = useState("");
  const [applying, setApplying] = useState(false);
  const [trialStarted, setTrialStarted] = useState(false);
  // Register pe code nahi chala — kaaran yahan dikhao
  const [trialError, setTrialError] = useState("");

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const err = q.get("trialError");
    if (err) {
      setTrialError(err);
      setTrialCode((q.get("code") || "").toUpperCase());
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, []);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/subscription");
      const data = await res.json();
      if (data.success) {
        setPlans(data.data.plans);
        setActive(data.data.activeSubscription);
        setFreeAccess(data.data.freeAccess);
        setPaymentsAvailable(data.data.paymentsAvailable);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handlePayment = async (plan: Plan) => {
    const Razorpay = getRazorpay();
    if (!Razorpay) {
      toast.error("The payment page is still loading. Please try again in a moment.");
      return;
    }
    setPaying(plan.id);
    try {
      const res = await fetch("/api/subscription", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planId: plan.id }),
      });
      const data = await res.json();
      if (!data.success) {
        toast.error(data.error);
        setPaying(null);
        return;
      }
      const d = data.data;
      const rzp = new Razorpay({
        key: d.keyId,
        amount: d.amount,
        currency: d.currency,
        name: "AADANT28",
        description: `${d.planName} subscription`,
        order_id: d.orderId,
        prefill: d.prefill,
        theme: { color: "#1E6FD9" },
        handler: async (response: { razorpay_payment_id: string; razorpay_order_id: string; razorpay_signature: string }) => {
          try {
            const verifyRes = await fetch("/api/subscription", {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                subscriptionId: d.subscriptionId,
                razorpayPaymentId: response.razorpay_payment_id,
                razorpayOrderId: response.razorpay_order_id,
                razorpaySignature: response.razorpay_signature,
              }),
            });
            const verifyData = await verifyRes.json();
            if (verifyData.success) {
              setSuccess(true);
              load();
            } else {
              toast.error(`${verifyData.error}. If money was deducted, please contact support with your payment ID ${response.razorpay_payment_id}.`);
            }
          } finally {
            setPaying(null);
          }
        },
        modal: { ondismiss: () => setPaying(null) },
      });
      rzp.open();
    } catch {
      toast.error("Could not start the payment. Please try again.");
      setPaying(null);
    }
  };

  // Admin ka diya trial code — allowed owner ko turant free trial
  const applyTrial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trialCode.trim() || applying) return;
    setApplying(true);
    try {
      const res = await fetch("/api/subscription/trial", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: trialCode }),
      });
      const data = await res.json();
      if (data.success) {
        setTrialError("");
        setTrialStarted(true);
        setTrialCode("");
        toast.success(`Free trial started — ${data.data.days} days`);
        load();
      } else {
        toast.error(data.error || "Could not apply the code");
      }
    } catch {
      toast.error("Network problem — please try again");
    } finally {
      setApplying(false);
    }
  };

  if (loading) return <PageSkeleton />;

  const daysLeft = active ? Math.max(0, Math.ceil((new Date(active.endDate).getTime() - Date.now()) / 86400000)) : 0;

  return (
    <div className="max-w-4xl">
      <Script src="https://checkout.razorpay.com/v1/checkout.js" strategy="afterInteractive" />

      <h1 className="text-2xl font-bold text-gray-900 mb-1">Subscription</h1>
      <p className="text-gray-500 mb-6">Your AADANT28 plan and payments</p>

      {success && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-5 mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="font-semibold text-emerald-800"><PartyPopper className="w-4 h-4" aria-hidden="true" /> Payment successful — your plan is active!</p>
            <p className="text-sm text-emerald-700">You can now set up your restaurant and start taking orders.</p>
          </div>
          <a href="/dashboard" className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg text-sm text-center">
            Go to Dashboard →
          </a>
        </div>
      )}

      {trialStarted && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-5 mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="font-semibold text-emerald-800"><PartyPopper className="w-4 h-4" aria-hidden="true" /> Your free trial is active!</p>
            <p className="text-sm text-emerald-700">Set up your restaurant, add your menu and start taking orders.</p>
          </div>
          <a href="/dashboard" className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg text-sm text-center">
            Go to Dashboard →
          </a>
        </div>
      )}

      {/* Current status */}
      {freeAccess ? (
        <div className="bg-[#E8F3FE] border border-[#CFE3F9] rounded-xl p-5 mb-8">
          <p className="font-semibold text-[#0B2545]"><CircleCheck className="w-4 h-4" aria-hidden="true" /> Free access account</p>
          <p className="text-sm text-[#5B6B82]">This account can use every feature without a subscription (test/demo account).</p>
        </div>
      ) : active ? (
        <div className="bg-white border-2 border-[#1E6FD9] rounded-xl p-5 mb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-[#1558B0] uppercase tracking-wide">{active.isTrial ? "Free trial" : "Active plan"}</p>
            <p className="text-xl font-bold text-[#0B2545]">{active.planName}</p>
            <p className="text-sm text-[#5B6B82]">
              Valid till <b>{formatDate(active.endDate)}</b> · {daysLeft} day{daysLeft === 1 ? "" : "s"} left
            </p>
          </div>
          {daysLeft <= 7 && !active.isTrial && (
            <span className="text-xs font-semibold text-amber-700 bg-amber-50 rounded-full px-3 py-1 self-start sm:self-center">
              Renew soon to avoid interruption
            </span>
          )}
        </div>
      ) : (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-5 mb-8">
          <p className="font-semibold text-amber-900">Choose a plan to start using AADANT28</p>
          <p className="text-sm text-amber-800">
            After payment you can set up your restaurant, add your menu and start taking orders.
            Got a trial code from us? Enter it below.
          </p>
        </div>
      )}

      {/* Trial code — sirf jab koi plan nahi chal raha */}
      {!active && !freeAccess && (
        <form onSubmit={applyTrial} className="bg-white border border-[#D5E7FB] rounded-xl p-5 mb-8">
          <label htmlFor="trial-code" className="block font-semibold text-[#0B2545] mb-1">Have a trial code?</label>
          <p className="text-sm text-[#5B6B82] mb-3">
            Enter the code you got from the AADANT28 team to start your free trial.
          </p>
          {trialError && (
            <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg p-3 mb-3">
              Your account was created, but the trial code didn&apos;t work: {trialError}
            </p>
          )}
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              id="trial-code"
              value={trialCode}
              onChange={(e) => setTrialCode(e.target.value.toUpperCase())}
              placeholder="TRIAL-XXXX-XXXX"
              autoComplete="off"
              maxLength={40}
              className="flex-1 px-4 h-12 border border-gray-300 rounded-xl font-mono tracking-wider focus:outline-none focus:ring-2 focus:ring-[#1E6FD9]"
            />
            <button
              type="submit"
              disabled={applying || !trialCode.trim()}
              className="px-6 h-12 bg-[#1E6FD9] hover:bg-[#1558B0] disabled:bg-[#9CC4F0] text-white font-semibold rounded-xl"
            >
              {applying ? "Checking…" : "Apply code"}
            </button>
          </div>
        </form>
      )}

      {!paymentsAvailable && !freeAccess && (
        <p className="text-sm text-red-600 bg-red-50 rounded-lg p-3 mb-6">
          Online payments are not configured yet. Please contact support.
        </p>
      )}

      {/* Plans */}
      <h2 className="font-semibold text-gray-900 mb-3">{active ? "Renew or extend" : "Plans"}</h2>
      {plans.length === 0 ? (
        <p className="text-gray-500">No plans are available right now.</p>
      ) : (
        <div className="grid md:grid-cols-2 gap-5">
          {plans.map((plan) => (
            <div key={plan.id} className="bg-white rounded-2xl border border-[#D5E7FB] p-6">
              <p className="font-bold text-xl text-[#0B2545]">{plan.displayName}</p>
              <p className="mt-3 flex items-baseline gap-1">
                <span className="text-4xl font-extrabold text-[#0B2545]">₹{plan.price.toLocaleString("en-IN")}</span>
                <span className="text-[#5B6B82]">/ {plan.duration} days</span>
              </p>
              <ul className="mt-5 space-y-2">
                {planFeatures(plan).map((f) => (
                  <li key={f} className="flex gap-2 text-sm text-[#0B2545]">
                    <span className="text-[#1E6FD9] font-bold"><Check className="w-4 h-4" aria-hidden="true" /> </span>
                    {f}
                  </li>
                ))}
              </ul>
              <button
                onClick={() => handlePayment(plan)}
                disabled={paying !== null || !paymentsAvailable || freeAccess}
                className="mt-6 w-full py-3 bg-[#1E6FD9] hover:bg-[#1558B0] disabled:bg-[#9CC4F0] text-white font-semibold rounded-xl transition"
              >
                {paying === plan.id
                  ? "Opening payment..."
                  : active
                  ? `Renew — Pay ₹${plan.price.toLocaleString("en-IN")}`
                  : `Pay ₹${plan.price.toLocaleString("en-IN")} & Activate`}
              </button>
              {active && (
                <p className="text-xs text-[#5B6B82] mt-2 text-center">
                  {plan.duration} days will be added after {formatDate(active.endDate)}.
                </p>
              )}
            </div>
          ))}
        </div>
      )}

      <p className="text-xs text-[#5B6B82] mt-8">
        Payments are processed securely by Razorpay. Plans do not renew automatically. See our{" "}
        <Link href="/refund-policy" className="text-[#1E6FD9] underline">Refund &amp; Cancellation Policy</Link> and{" "}
        <Link href="/terms" className="text-[#1E6FD9] underline">Terms</Link>.
      </p>
    </div>
  );
}
