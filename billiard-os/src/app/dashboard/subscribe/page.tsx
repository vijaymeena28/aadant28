"use client";

import { toast } from "sonner";
import { useCallback, useEffect, useState } from "react";
import Script from "next/script";
import { trackPixel } from "@/lib/meta-pixel";
import Link from "next/link";
import { PageSkeleton } from "../page-skeleton";
import { IncludedFeatures, PlanCards } from "@/components/landing/PlansGrid";
import { CircleCheck, PartyPopper } from "lucide-react";

interface Plan {
  id: string;
  displayName: string;
  description: string | null;
  // Abhi ka price (offer ho toh offer price); listPrice = asli
  price: number;
  listPrice: number;
  offerLabel: string | null;
  offerEndsAt: string | null;
  duration: number;
  features: unknown;
}

// Coupon lag gaya — har plan ka naya price (jis plan pe na lage woh list mein nahi)
interface AppliedCoupon {
  code: string;
  prices: Record<string, { amount: number; couponOff: number }>;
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


const formatDate = (d: string) =>
  new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

export default function SubscribePage() {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [active, setActive] = useState<ActiveSub | null>(null);
  // Doosri branch ka plan ho toh uska naam
  const [branch, setBranch] = useState<{ name: string } | null>(null);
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
  const [couponInput, setCouponInput] = useState("");
  const [coupon, setCoupon] = useState<AppliedCoupon | null>(null);
  const [checkingCoupon, setCheckingCoupon] = useState(false);
  // Website pe chal raha event offer (Diwali...) — ek tap mein lagao
  const [websiteOffer, setWebsiteOffer] = useState<{ code: string; title: string } | null>(null);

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
      const res = await fetch("/billiard/api/subscription");
      const data = await res.json();
      if (data.success) {
        setPlans(data.data.plans);
        setActive(data.data.activeSubscription);
        setBranch(data.data.branch ?? null);
        setFreeAccess(data.data.freeAccess);
        setPaymentsAvailable(data.data.paymentsAvailable);
        setWebsiteOffer(data.data.websiteOffer ?? null);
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
      const res = await fetch("/billiard/api/subscription", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        // Coupon sirf us plan pe bhejo jis pe lagta hai — price server dobara nikaalta hai
        body: JSON.stringify({ planId: plan.id, couponCode: coupon?.prices[plan.id] ? coupon.code : undefined }),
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
            const verifyRes = await fetch("/billiard/api/subscription", {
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
              // Meta ads — payment hui (₹ kharch vs ₹ aaye ka hisaab)
              trackPixel("Purchase", { value: d.amount / 100, currency: d.currency, content_name: d.planName });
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
      const res = await fetch("/billiard/api/subscription/trial", {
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

  const applyCoupon = async (e?: React.FormEvent, codeArg?: string) => {
    e?.preventDefault();
    const code = codeArg ?? couponInput;
    if (!code.trim() || checkingCoupon) return;
    setCouponInput(code);
    setCheckingCoupon(true);
    try {
      const res = await fetch("/billiard/api/subscription/coupon", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const data = await res.json();
      if (data.success) {
        setCoupon(data.data);
        toast.success(`Coupon ${data.data.code} applied`);
      } else {
        setCoupon(null);
        toast.error(data.error || "Could not apply the coupon");
      }
    } catch {
      toast.error("Network problem — please try again");
    } finally {
      setCheckingCoupon(false);
    }
  };

  // Coupon laga ho toh card pe naya price, asli kata hua
  const shownPlans = plans.map((p) => {
    const c = coupon?.prices[p.id];
    return c ? { ...p, price: c.amount, offerLabel: `Coupon ${coupon!.code}`, offerEndsAt: null } : p;
  });

  if (loading) return <PageSkeleton />;

  const daysLeft = active ? Math.max(0, Math.ceil((new Date(active.endDate).getTime() - Date.now()) / 86400000)) : 0;

  return (
    <div className="max-w-4xl">
      <Script src="https://checkout.razorpay.com/v1/checkout.js" strategy="afterInteractive" />

      <h1 className="text-2xl font-bold text-gray-900 mb-1">Subscription</h1>
      <p className="text-gray-500 mb-6">Your AADANT28 plan and payments</p>
      {branch && (
        <p className="mb-6 text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3">
          This plan is for the branch <b>{branch.name}</b>. Each branch has its own plan. To manage another branch, switch it from the branch box in the sidebar.
        </p>
      )}

      {success && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-5 mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="font-semibold text-emerald-800"><PartyPopper className="w-4 h-4" aria-hidden="true" /> Payment successful — your plan is active!</p>
            <p className="text-sm text-emerald-700">You can now set up your restaurant and start taking orders.</p>
          </div>
          <a href="/billiard/dashboard" className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg text-sm text-center">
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
          <a href="/billiard/dashboard" className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg text-sm text-center">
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
          {active.isTrial && (
            <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 rounded-full px-3 py-1 self-start sm:self-center">
              Choose a plan below to continue after the trial
            </span>
          )}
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

      {/* Coupon — admin ke banaye code (DIWALI30 jaise) */}
      {!freeAccess && plans.length > 0 && (
        <form onSubmit={applyCoupon} className="bg-white border border-[#D5E7FB] rounded-xl p-4 mb-6">
          <label htmlFor="coupon-code" className="block text-sm font-semibold text-[#0B2545] mb-2">Have a coupon code?</label>
          {websiteOffer && !coupon && (
            <button
              type="button"
              onClick={() => applyCoupon(undefined, websiteOffer.code)}
              disabled={checkingCoupon}
              className="mb-3 w-full text-left text-sm rounded-lg bg-orange-50 border border-orange-200 text-orange-900 px-3 py-2 hover:bg-orange-100"
            >
              🎉 <b>{websiteOffer.title}:</b> tap to apply code <b className="font-mono tracking-wider">{websiteOffer.code}</b>
            </button>
          )}
          {coupon ? (
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-mono font-bold tracking-wider text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                {coupon.code} applied
              </span>
              <button
                type="button"
                onClick={() => {
                  setCoupon(null);
                  setCouponInput("");
                }}
                className="text-sm text-red-600 underline"
              >
                Remove
              </button>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="coupon-code"
                value={couponInput}
                onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                placeholder="e.g. DIWALI30"
                autoComplete="off"
                maxLength={40}
                className="flex-1 px-4 h-11 border border-gray-300 rounded-xl font-mono tracking-wider focus:outline-none focus:ring-2 focus:ring-[#1E6FD9]"
              />
              <button
                type="submit"
                disabled={checkingCoupon || !couponInput.trim()}
                className="px-6 h-11 bg-[#0F2E57] hover:bg-[#0B2545] disabled:opacity-50 text-white font-semibold rounded-xl"
              >
                {checkingCoupon ? "Checking…" : "Apply"}
              </button>
            </div>
          )}
        </form>
      )}

      {/* Plans */}
      <h2 className="font-semibold text-gray-900 mb-3">{active ? "Renew or extend" : "Plans"}</h2>
      <PlanCards
        plans={shownPlans}
        cta={(plan) => (
          <button
            onClick={() => handlePayment(plan)}
            disabled={paying !== null || !paymentsAvailable || freeAccess}
            className={`w-full py-3.5 font-semibold rounded-xl transition disabled:opacity-60 ${
              plan.yearly ? "bg-white text-[#0F2E57] hover:bg-[#E8F3FE]" : "bg-[#1E6FD9] hover:bg-[#1558B0] text-white"
            }`}
          >
            {paying === plan.id
              ? "Opening payment..."
              : active
              ? `Renew — Pay ₹${plan.price.toLocaleString("en-IN")}`
              : `Pay ₹${plan.price.toLocaleString("en-IN")} & Activate`}
          </button>
        )}
        note={active ? (plan) => `${plan.duration} days will be added after ${formatDate(active.endDate)}.` : undefined}
      />
      <IncludedFeatures />

      <p className="text-xs text-[#5B6B82] mt-8">
        Payments are processed securely by Razorpay. Plans do not renew automatically. See our{" "}
        <Link href="/refund-policy" className="text-[#1E6FD9] underline">Refund &amp; Cancellation Policy</Link> and{" "}
        <Link href="/terms" className="text-[#1E6FD9] underline">Terms</Link>.
      </p>
    </div>
  );
}
