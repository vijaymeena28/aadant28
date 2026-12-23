import Link from "next/link";
import { ArrowRight, BadgePercent, CalendarDays, Check, CircleCheck, ShieldCheck } from "lucide-react";
import { FEATURE_GROUPS, periodLabel, planFeatureList, withSavings, type PlanBasic, type PlanOffer } from "@/lib/plan-display";

// Pricing — plan cards (yearly pe discount) + features ke naam + chhote trust boxes.
// Landing, /pricing aur dashboard Subscription page teeno pe same. `cta` se button badalta hai.

const inr = (n: number) => `₹${n.toLocaleString("en-IN")}`;
const endDate = (d: string | Date) =>
  new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });

export function PlanCards<T extends PlanBasic>({
  plans,
  cta,
  note,
}: {
  plans: T[];
  // Har plan ka button — public pages pe Register link, dashboard pe Pay button
  cta: (plan: PlanOffer<T>) => React.ReactNode;
  // Card ke neeche chhoti line (jaise renewal ki tareekh)
  note?: (plan: PlanOffer<T>) => React.ReactNode;
}) {
  if (plans.length === 0) {
    return <p className="mt-10 text-center text-[#5B6B82]">Plans will be announced soon.</p>;
  }
  const offers = withSavings(plans);
  const cols = offers.length === 1 ? "max-w-md mx-auto" : offers.length === 2 ? "md:grid-cols-2 max-w-4xl mx-auto" : "md:grid-cols-2 lg:grid-cols-3 max-w-6xl mx-auto";

  return (
    <div className={`grid gap-5 ${cols}`}>
      {offers.map((plan) => {
        const dark = plan.yearly;
        // Admin ka sale offer ya coupon — asli price kata hua
        const onOffer = plan.listPrice != null && plan.listPrice > plan.price;
        const features = planFeatureList(plan.features);
        return (
          <div
            key={plan.id}
            className={`relative rounded-3xl p-7 sm:p-8 flex flex-col ${
              dark
                ? "bg-[#0F2E57] text-white shadow-[0_30px_60px_-30px_rgba(15,46,87,0.9)]"
                : "bg-white border border-[#D5E7FB] text-[#0B2545]"
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <p className={`font-[family-name:var(--font-display)] font-bold text-2xl ${dark ? "!text-white" : "!text-[#0B2545]"}`}>{plan.displayName}</p>
              {onOffer ? (
                <span className="inline-flex items-center gap-1 text-xs font-bold rounded-full px-3 py-1 bg-orange-700 text-white text-center">
                  <BadgePercent className="w-3.5 h-3.5" aria-hidden="true" /> {plan.offerLabel || "Offer"}
                </span>
              ) : plan.savePct ? (
                <span className="inline-flex items-center gap-1 text-xs font-bold rounded-full px-3 py-1 bg-green-700 text-white">
                  <BadgePercent className="w-3.5 h-3.5" aria-hidden="true" /> Save {plan.savePct}%
                </span>
              ) : (
                <span className="text-xs font-semibold rounded-full px-3 py-1 bg-[#E8F3FE] text-[#1558B0]">All features</span>
              )}
            </div>
            <p className={`mt-1 text-sm ${dark ? "text-white/70" : "text-[#5B6B82]"}`}>
              {plan.description || (dark ? "Best value — pay once for the whole year." : "Start small, renew month by month.")}
            </p>

            <div className={`my-6 border-t ${dark ? "border-white/10" : "border-[#E3EDF7]"}`} />

            <div className="flex items-end gap-2 flex-wrap">
              <span className="font-[family-name:var(--font-display)] font-extrabold text-5xl sm:text-6xl tracking-tight leading-none">
                {inr(plan.price)}
              </span>
              <span className={`pb-1 ${dark ? "text-white/70" : "text-[#5B6B82]"}`}>/ {periodLabel(plan.duration)}</span>
            </div>
            {onOffer ? (
              <p className="mt-2 text-sm">
                <span className={`line-through mr-2 ${dark ? "text-white/50" : "text-[#5B6B82]"}`}>{inr(plan.listPrice!)}</span>
                <span className={`font-semibold ${dark ? "text-[#86EFAC]" : "text-emerald-700"}`}>You save {inr(plan.listPrice! - plan.price)}</span>
                {plan.offerEndsAt && (
                  <span className={dark ? "text-white/70" : "text-[#5B6B82]"}> · offer ends {endDate(plan.offerEndsAt)}</span>
                )}
              </p>
            ) : plan.fullPrice ? (
              <p className="mt-2 text-sm">
                <span className="line-through text-white/50 mr-2">{inr(plan.fullPrice)}</span>
                <span className="font-semibold text-[#86EFAC]">You save {inr(plan.saveAmount!)}</span>
                <span className="text-white/70"> · just {inr(plan.perMonth!)}/month</span>
              </p>
            ) : (
              <p className={`mt-2 text-sm ${dark ? "text-white/70" : "text-[#5B6B82]"}`}>
                {plan.duration === 30 ? "Billed every month" : `One payment for ${plan.duration} days`}
              </p>
            )}
            <p className={`mt-1 text-xs ${dark ? "!text-white/60" : "!text-[#5B6B82]"}`}>
              Inclusive of all taxes · Valid for {plan.duration} days
            </p>

            {features.length > 0 && (
              <ul className="mt-5 space-y-2 !pl-0 !list-none">
                {features.map((f) => (
                  <li key={f} className={`flex items-start gap-2 text-sm ${dark ? "!text-white/90" : "!text-[#0B2545]"}`}>
                    <Check className={`mt-0.5 w-4 h-4 shrink-0 ${dark ? "text-[#86EFAC]" : "text-[#1E6FD9]"}`} strokeWidth={3} aria-hidden="true" />
                    {f}
                  </li>
                ))}
              </ul>
            )}

            <div className="mt-auto pt-7">{cta(plan)}</div>
            {note && <div className={`mt-2 text-xs text-center ${dark ? "text-white/60" : "text-[#5B6B82]"}`}>{note(plan)}</div>}
          </div>
        );
      })}
    </div>
  );
}

// Sab plans mein sab kuch — sirf naam (explanation landing ke Features mein)
export function IncludedFeatures() {
  return (
    <div className="mt-6 max-w-4xl mx-auto rounded-3xl bg-white border border-[#D5E7FB] p-6 sm:p-8">
      <p className="text-xs font-semibold tracking-[0.16em] text-[#5B6B82] uppercase">What&apos;s included in every plan</p>
      <div className="mt-5 grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
        {FEATURE_GROUPS.map((g) => (
          <div key={g.title}>
            <p className="font-semibold text-[#0B2545] mb-2.5">{g.title}</p>
            <ul className="space-y-2">
              {g.items.map((item) => (
                <li key={item} className="flex items-start gap-2 text-sm text-[#0B2545]">
                  <span className="mt-0.5 w-4 h-4 rounded-full bg-[#E8F3FE] flex items-center justify-center shrink-0">
                    <Check className="w-2.5 h-2.5 text-[#1E6FD9]" strokeWidth={3.5} aria-hidden="true" />
                  </span>
                  {item}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}

export function PricingTrust() {
  const items = [
    { icon: CircleCheck, title: "No setup fee", text: "Pay only for the plan" },
    { icon: ShieldCheck, title: "Taxes included", text: "The price you see is the full price" },
    { icon: CalendarDays, title: "No auto-renew", text: "Renew from your dashboard when you choose" },
  ];
  return (
    <div className="mt-6 max-w-4xl mx-auto grid sm:grid-cols-3 gap-3">
      {items.map((i) => (
        <div key={i.title} className="flex items-center gap-3 rounded-2xl bg-white border border-[#E3EDF7] px-4 py-3.5">
          <i.icon className="w-5 h-5 text-[#1E6FD9]" aria-hidden="true" />
          <div>
            <p className="text-sm font-semibold text-[#0B2545]">{i.title}</p>
            <p className="text-xs text-[#5B6B82]">{i.text}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

// Public pages (landing, /pricing) — button Register pe le jaata hai
// business = hotel / billiard: unke plans, button unke register pe (features ki lambi list restaurant wali hai, isliye nahi)
const REGISTER = { restaurant: "/register?b=restaurant",hotel: "/hotel/register", billiard: "/billiard/register", gym: "/gym/register" };

export function PlansGrid({ plans, business = "restaurant" }: { plans: PlanBasic[]; business?: keyof typeof REGISTER }) {
  return (
    <div className="mt-10">
      <PlanCards
        plans={plans}
        cta={(plan) => (
          <Link
            href={REGISTER[business]}
            // ! — /pricing pe legal-prose ka link rang (neela + underline) button pe na chadhe
            className={`flex items-center justify-center gap-2 w-full px-6 py-3.5 font-semibold rounded-xl transition !no-underline ${
              plan.yearly ? "bg-white !text-[#0F2E57] hover:bg-[#E8F3FE]" : "bg-[#1E6FD9] !text-white hover:bg-[#1558B0]"
            }`}
          >
            Get started with {plan.displayName} <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        )}
      />
      {business === "restaurant" && <IncludedFeatures />}
      <PricingTrust />
      <p className="mt-8 text-center text-sm text-[#5B6B82]">
        Questions about the plans?{" "}
        <Link href="/contact" className="text-[#1E6FD9] font-medium underline">
          Talk to us
        </Link>
      </p>
    </div>
  );
}
