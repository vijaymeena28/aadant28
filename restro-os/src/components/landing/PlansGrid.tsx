import Link from "next/link";
import { Check } from "lucide-react";
import { periodLabel, type PlanCard } from "@/lib/plans";

export function PlansGrid({ plans }: { plans: PlanCard[] }) {
  if (plans.length === 0) {
    return <p className="mt-10 text-center text-[#5B6B82]">Plans will be announced soon.</p>;
  }

  return (
    <div className={`mt-10 grid gap-6 ${plans.length === 1 ? "max-w-md mx-auto" : "md:grid-cols-2 max-w-4xl mx-auto"}`}>
      {plans.map((plan) => (
        <div key={plan.id} className="bg-white rounded-3xl border-2 border-[#1E6FD9] p-7 sm:p-8 shadow-[0_20px_50px_-28px_rgba(30,111,217,0.7)]">
          <p className="font-[family-name:var(--font-display)] font-bold text-2xl">{plan.displayName}</p>
          <p className="mt-4 flex items-baseline gap-1">
            <span className="font-[family-name:var(--font-display)] font-extrabold text-5xl tracking-tight">
              ₹{plan.price.toLocaleString("en-IN")}
            </span>
            <span className="text-[#5B6B82]">/ {periodLabel(plan.duration)}</span>
          </p>
          <p className="mt-1 text-xs text-[#5B6B82]">Inclusive of all taxes · Valid for {plan.duration} days</p>
          <ul className="mt-6 space-y-2.5">
            {plan.features.map((feat) => (
              <li key={feat} className="flex items-start gap-2.5">
                <Check size={18} className="text-[#1E6FD9] mt-0.5 shrink-0" strokeWidth={2.5} />
                <span>{feat}</span>
              </li>
            ))}
          </ul>
          <Link href="/register" className="mt-8 block text-center px-6 py-3.5 font-semibold text-white bg-[#1E6FD9] hover:bg-[#1558B0] rounded-xl transition">
            Get started with {plan.displayName}
          </Link>
        </div>
      ))}
    </div>
  );
}
