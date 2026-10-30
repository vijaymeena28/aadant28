"use client";

import { Suspense, use, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { boxCls, GymHeader, pageCls, papi, Social, type PublicGym } from "../../g/public-ui";
import { JoinRequest, type JoinPlan } from "../../g/join-request";

// Online join page — Instagram / WhatsApp pe share. Details + plan + UPI → join request (owner accept kare); free trial → Inquiry

function JoinInner({ slug }: { slug: string }) {
  const ref = useSearchParams().get("ref") || undefined;
  const [d, setD] = useState<{ gym: PublicGym; plans: JoinPlan[] } | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    papi<{ gym: PublicGym; plans: JoinPlan[] }>(`counter?slug=${encodeURIComponent(slug)}`).then(setD).catch((e) => setErr(e.message));
  }, [slug]);
  if (err) return <div className={`${pageCls} flex items-center justify-center p-6 text-gray-600`}>{err}</div>;
  if (!d) return <div className={pageCls}><div className="h-32 bg-[#0F2E57]" /></div>;
  return (
    <div className={pageCls}>
      <GymHeader gym={d.gym} />
      <div className="max-w-md mx-auto px-4 -mt-4 space-y-3">
        <div className={boxCls}>
          <JoinRequest gym={d.gym} plans={d.plans} source={{ slug, ref }} />
        </div>
        <a href={`/gym/fit/${slug}`} className="block bg-gradient-to-r from-[#0F2E57] to-[#1E6FD9] text-white rounded-2xl p-4">
          <p className="font-extrabold">💪 Fitness Corner</p>
          <p className="text-sm text-blue-100">Free workout plans, Indian diet & health tips →</p>
        </a>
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
