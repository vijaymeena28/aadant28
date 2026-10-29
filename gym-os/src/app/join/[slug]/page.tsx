"use client";

import { Suspense, use, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { inr } from "@/lib/gym-shared";
import { boxCls, GymHeader, JoinForm, pageCls, papi, Social, type PublicGym } from "../../g/public-ui";

// Online join page — Instagram / WhatsApp pe share. Plans dikhte hain, free trial book → Inquiry
interface Plan {
  id: string;
  name: string;
  category: string;
  durationDays: number;
  price: string;
  admissionFee: string;
  ptSessions: number;
}

function JoinInner({ slug }: { slug: string }) {
  const ref = useSearchParams().get("ref") || undefined;
  const [d, setD] = useState<{ gym: PublicGym; plans: Plan[] } | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    papi<{ gym: PublicGym; plans: Plan[] }>(`counter?slug=${encodeURIComponent(slug)}`).then(setD).catch((e) => setErr(e.message));
  }, [slug]);
  if (err) return <div className={`${pageCls} flex items-center justify-center p-6 text-gray-600`}>{err}</div>;
  if (!d) return <div className={pageCls}><div className="h-32 bg-[#0F2E57]" /></div>;
  const months = (days: number) => (days % 30 === 0 ? `${days / 30} month${days === 30 ? "" : "s"}` : days === 365 ? "1 year" : `${days} days`);
  return (
    <div className={pageCls}>
      <GymHeader gym={d.gym} />
      <div className="max-w-md mx-auto px-4 -mt-4 space-y-3">
        <div className={boxCls}>
          <JoinForm send={(b) => papi("counter", { action: "join", slug, ref, ...b })} />
        </div>
        {d.plans.length > 0 && (
          <div className={boxCls}>
            <p className="font-bold text-gray-900 mb-2">Plans</p>
            <div className="space-y-2">
              {d.plans.map((p) => (
                <div key={p.id} className="flex items-center justify-between border rounded-xl px-3 py-3">
                  <span>
                    <span className="block font-semibold">{p.name}</span>
                    <span className="block text-xs text-gray-500">{p.category} · {months(p.durationDays)}{p.ptSessions ? ` · ${p.ptSessions} PT sessions` : ""}</span>
                  </span>
                  <span className="text-right">
                    <span className="block font-bold">{inr(Number(p.price))}</span>
                    {Number(p.admissionFee) > 0 && <span className="block text-[11px] text-gray-400">+ {inr(Number(p.admissionFee))} joining</span>}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
        <Social gym={d.gym} />
        <p className="text-center text-xs text-gray-400">Powered by AADANT28</p>
      </div>
    </div>
  );
}

export default function JoinPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  return (
    <Suspense>
      <JoinInner slug={slug} />
    </Suspense>
  );
}
