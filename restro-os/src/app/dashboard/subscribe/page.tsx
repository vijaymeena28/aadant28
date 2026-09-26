"use client";
import { useState, useEffect } from "react";
import Script from "next/script";
import Image from "next/image";

declare global { interface Window { Razorpay: any; } }

// ===== cafora28 brand colors (yahan se poore page ka color badal sakte ho) =====
const GOLD = "#d4a24c";
const GOLD_LIGHT = "#f0c96e";
const CREAM = "#f5e6d3";
const MUTED = "#b8a58f";

const FEATURES = [
  { icon: "📱", title: "QR Menu & Ordering", desc: "Customer table pe QR scan karke order kare — koi app nahi" },
  { icon: "🔔", title: "Live Orders", desc: "Naye orders turant dashboard pe" },
  { icon: "🍳", title: "Kitchen KOT", desc: "Chef ke liye saaf kitchen tickets" },
  { icon: "🧾", title: "Billing & GST", desc: "Bill, tax aur payment tracking" },
  { icon: "👥", title: "Customer CRM", desc: "Customers, visits aur spend ka record" },
  { icon: "🪑", title: "Tables & QR", desc: "Har table ka unique QR code" },
];

const PLAN_POINTS = [
  "Unlimited menu items & categories",
  "Unlimited tables with QR codes",
  "Live orders + Kitchen KOT",
  "Billing with GST",
  "Customer CRM",
  "Google Review button",
];

export default function SubscribePage() {
  const [plans, setPlans] = useState<any[]>([]);
  const [activeSub, setActiveSub] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [paying, setPaying] = useState(false);

  useEffect(() => {
    fetch("/api/subscription")
      .then((res) => res.json())
      .then((data) => {
        if (data.success) {
          setPlans(data.data.plans);
          setActiveSub(data.data.activeSubscription);
        }
      })
      .finally(() => setLoading(false));
  }, []);

  const handlePayment = async (planId: string) => {
    setPaying(true);
    try {
      const res = await fetch("/api/subscription", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planId }),
      });
      const data = await res.json();
      if (!data.success) { alert(data.error); return; }

      const rzp = new window.Razorpay({
        key: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID,
        amount: data.data.amount,
        currency: data.data.currency,
        name: "cafora28",
        description: data.data.planName,
        order_id: data.data.orderId,
        handler: async (response: any) => {
          const verifyRes = await fetch("/api/subscription", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              subscriptionId: data.data.subscriptionId,
              razorpayPaymentId: response.razorpay_payment_id,
              razorpayOrderId: response.razorpay_order_id,
              razorpaySignature: response.razorpay_signature,
            }),
          });
          const verifyData = await verifyRes.json();
          if (verifyData.success) { alert("🎉 Payment Successful!"); window.location.href = "/dashboard"; }
          else alert("Payment verification failed");
        },
        theme: { color: GOLD },
      });
      rzp.open();
    } catch {
      alert("Payment abhi available nahi hai. Thodi der baad try karo.");
    } finally {
      setPaying(false);
    }
  };

  if (loading) {
    return (
      <div className="-m-6 min-h-screen flex items-center justify-center" style={{ background: "#140d08" }}>
        <div className="w-10 h-10 border-4 border-t-transparent rounded-full animate-spin" style={{ borderColor: GOLD, borderTopColor: "transparent" }} />
      </div>
    );
  }

  return (
    // -m-6 dashboard ki white padding hata deta hai, taaki dark background poori jagah bhare
    <div className="-m-6 min-h-screen relative overflow-hidden" style={{ background: "radial-gradient(ellipse at top, #2a1a0e 0%, #140d08 55%, #0b0704 100%)" }}>
      <Script src="https://checkout.razorpay.com/v1/checkout.js" />

      <style>{`
        @keyframes cafora-float { 0%,100% { transform: translateY(0) rotateX(8deg) rotateY(-8deg); } 50% { transform: translateY(-10px) rotateX(8deg) rotateY(8deg); } }
        @keyframes cafora-glow { 0%,100% { opacity: .35; } 50% { opacity: .6; } }
      `}</style>

      {/* Soft golden glows */}
      <div className="absolute -top-40 left-1/2 -translate-x-1/2 w-[700px] h-[700px] rounded-full blur-[140px] pointer-events-none"
        style={{ background: GOLD, animation: "cafora-glow 6s ease-in-out infinite" }} />
      <div className="absolute bottom-0 -right-40 w-[500px] h-[500px] rounded-full blur-[140px] opacity-20 pointer-events-none" style={{ background: "#8b4a1c" }} />

      <div className="relative z-10 px-6">
        {/* ===== HERO ===== */}
        <section className="text-center pt-14 pb-10">
          <div className="inline-block" style={{ perspective: "800px" }}>
            <div className="w-28 h-28 rounded-3xl flex items-center justify-center mx-auto"
              style={{
                background: "linear-gradient(145deg, #2e1f12, #1a110a)",
                border: `1px solid ${GOLD}55`,
                boxShadow: `0 25px 50px -12px rgba(0,0,0,.8), 0 0 60px ${GOLD}40, inset 0 1px 0 ${GOLD}40`,
                animation: "cafora-float 6s ease-in-out infinite",
              }}>
              <Image src="/logo.png" alt="cafora28" width={80} height={80} className="object-contain" />
            </div>
          </div>

          {/* 3D brand name — layered shadows se asli 3D depth */}
          <h1 className="mt-8 font-black leading-none select-none text-6xl sm:text-7xl md:text-8xl"
            style={{
              color: GOLD_LIGHT,
              letterSpacing: "-1px",
              textShadow: `
                0 1px 0 #d9b25a, 0 2px 0 #c9a04a, 0 3px 0 #b88e3c,
                0 4px 0 #a67c30, 0 5px 0 #946b25, 0 6px 0 #7f5a1c,
                0 8px 2px rgba(0,0,0,.35), 0 14px 20px rgba(0,0,0,.55),
                0 0 40px ${GOLD}55`,
            }}>
            cafora28
          </h1>

          <p className="mt-6 text-lg sm:text-xl max-w-xl mx-auto" style={{ color: CREAM }}>
            Aapke restaurant ka smart digital partner
          </p>
          <p className="mt-2 text-sm" style={{ color: MUTED }}>
            QR Menu • Live Orders • Kitchen KOT • Billing • CRM
          </p>
        </section>

        {/* ===== PLAN CARD ===== */}
        <section className="max-w-lg mx-auto">
          {activeSub && (
            <div className="rounded-2xl p-4 mb-6 text-center" style={{ background: "rgba(34,197,94,.08)", border: "1px solid rgba(34,197,94,.3)" }}>
              <p className="font-semibold text-green-400">✅ Active: {activeSub.plan.displayName}</p>
              <p className="text-sm text-green-400/70">
                Valid till {new Date(activeSub.endDate).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
              </p>
            </div>
          )}

          {plans.map((plan: any) => {
            const isCurrent = activeSub?.plan.id === plan.id;
            return (
              <div key={plan.id} className="relative rounded-3xl p-8 backdrop-blur-xl"
                style={{
                  background: "linear-gradient(160deg, rgba(255,255,255,.07), rgba(255,255,255,.02))",
                  border: `1px solid ${GOLD}50`,
                  boxShadow: `0 30px 60px -15px rgba(0,0,0,.7), inset 0 1px 0 rgba(255,255,255,.08)`,
                }}>
                <span className="absolute -top-3.5 left-1/2 -translate-x-1/2 text-xs font-bold px-5 py-1.5 rounded-full"
                  style={{ background: `linear-gradient(90deg, ${GOLD}, ${GOLD_LIGHT})`, color: "#1a110a" }}>
                  ⭐ LAUNCH PLAN
                </span>

                <div className="text-center">
                  <h2 className="text-2xl font-bold" style={{ color: CREAM }}>{plan.displayName}</h2>
                  <div className="my-5">
                    <span className="text-5xl font-black" style={{ color: GOLD_LIGHT }}>₹{Number(plan.price)}</span>
                    <span className="text-base ml-1" style={{ color: MUTED }}>/ {plan.duration} din</span>
                  </div>
                </div>

                <ul className="space-y-2.5 mb-7">
                  {PLAN_POINTS.map((p) => (
                    <li key={p} className="flex items-center gap-3 text-sm" style={{ color: CREAM }}>
                      <span className="w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0"
                        style={{ background: `${GOLD}25`, color: GOLD_LIGHT }}>✓</span>
                      {p}
                    </li>
                  ))}
                </ul>

                <button onClick={() => handlePayment(plan.id)} disabled={paying || isCurrent}
                  className="w-full py-4 rounded-2xl font-bold text-lg transition hover:brightness-110 active:scale-[0.99] disabled:opacity-60 disabled:cursor-not-allowed"
                  style={{
                    background: isCurrent ? "rgba(34,197,94,.15)" : `linear-gradient(90deg, ${GOLD}, ${GOLD_LIGHT})`,
                    color: isCurrent ? "#4ade80" : "#1a110a",
                    boxShadow: isCurrent ? "none" : `0 10px 30px -5px ${GOLD}80`,
                  }}>
                  {isCurrent ? "✅ Current Plan" : paying ? "Processing..." : "Subscribe Now →"}
                </button>
                <p className="text-xs text-center mt-3" style={{ color: MUTED }}>🔒 Secure payment via Razorpay</p>
              </div>
            );
          })}
        </section>

        {/* ===== FEATURES ===== */}
        <section className="max-w-5xl mx-auto mt-20">
          <h2 className="text-center text-3xl font-bold" style={{ color: CREAM }}>Sab kuch ek jagah</h2>
          <p className="text-center mt-2 mb-10" style={{ color: MUTED }}>Subscribe karte hi ye saare features unlock</p>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {FEATURES.map((f) => (
              <div key={f.title} className="rounded-2xl p-6 transition duration-300 hover:-translate-y-1"
                style={{ background: "rgba(255,255,255,.03)", border: `1px solid ${GOLD}25` }}>
                <div className="w-12 h-12 rounded-xl flex items-center justify-center text-2xl mb-4"
                  style={{ background: `${GOLD}18`, border: `1px solid ${GOLD}35` }}>
                  {f.icon}
                </div>
                <h3 className="font-semibold" style={{ color: CREAM }}>{f.title}</h3>
                <p className="text-sm mt-1" style={{ color: MUTED }}>{f.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* ===== HOW IT WORKS ===== */}
        <section className="max-w-5xl mx-auto mt-20">
          <h2 className="text-center text-3xl font-bold mb-10" style={{ color: CREAM }}>Kaise shuru karein</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
            {[
              { n: "1", t: "Subscribe", d: "Plan lo, secure payment" },
              { n: "2", t: "Restaurant Setup", d: "Naam, address, GST" },
              { n: "3", t: "Menu & QR", d: "Items daalo, QR print karo" },
              { n: "4", t: "Orders Shuru", d: "Customer scan karke order kare" },
            ].map((s) => (
              <div key={s.n} className="text-center">
                <div className="w-14 h-14 rounded-full flex items-center justify-center mx-auto mb-3 text-xl font-black"
                  style={{ background: `linear-gradient(145deg, ${GOLD}, #8a6424)`, color: "#1a110a", boxShadow: `0 8px 20px -4px ${GOLD}70` }}>
                  {s.n}
                </div>
                <h3 className="font-semibold text-sm" style={{ color: CREAM }}>{s.t}</h3>
                <p className="text-xs mt-1" style={{ color: MUTED }}>{s.d}</p>
              </div>
            ))}
          </div>
        </section>

        {/* ===== BOTTOM CTA ===== */}
        <section className="max-w-3xl mx-auto mt-20 pb-16">
          <div className="rounded-3xl p-10 text-center"
            style={{ background: `linear-gradient(135deg, ${GOLD}18, rgba(139,74,28,.12))`, border: `1px solid ${GOLD}40` }}>
            <h2 className="text-2xl sm:text-3xl font-bold" style={{ color: CREAM }}>Apne restaurant ko digital banao</h2>
            <p className="mt-2 mb-6" style={{ color: MUTED }}>Setup sirf kuch minute ka kaam hai</p>
            <button onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
              className="px-10 py-4 rounded-2xl font-bold text-lg transition hover:brightness-110"
              style={{ background: `linear-gradient(90deg, ${GOLD}, ${GOLD_LIGHT})`, color: "#1a110a", boxShadow: `0 10px 30px -5px ${GOLD}80` }}>
              Get Started →
            </button>
          </div>
          <p className="text-center text-sm mt-10" style={{ color: `${MUTED}90` }}>© 2026 cafora28. All rights reserved.</p>
        </section>
      </div>
    </div>
  );
}
