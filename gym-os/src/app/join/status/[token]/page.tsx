"use client";

import { use, useCallback, useEffect, useState } from "react";
import { CheckCircle2, Hourglass, XCircle } from "lucide-react";
import { inr } from "@/lib/gym-shared";
import { boxCls, btnCls, pageCls, papi } from "../../../g/public-ui";

// Naye bande ka request status — owner Accept kare toh yahin member no, PIN aur apna member page

interface Status {
  status: "PENDING" | "ACCEPTED" | "REJECTED";
  reason: string | null;
  name: string;
  planName: string | null;
  amount: number;
  payMethod: string;
  utr: string | null;
  gym: { name: string; logo: string | null; phone: string | null; whatsappNumber: string | null; timings: string | null } | null;
  member: { memberNo: number; pin: string; portalToken: string } | null;
}

export default function JoinStatusPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const [d, setD] = useState<Status | null>(null);
  const [err, setErr] = useState("");

  const load = useCallback(() => {
    papi<Status>(`join?r=${encodeURIComponent(token)}`).then(setD).catch((e) => setErr(e.message));
  }, [token]);
  useEffect(() => {
    load();
    // Owner ke Accept ka intezaar — har 10 sec
    const id = setInterval(() => {
      if (document.visibilityState === "visible") load();
    }, 10000);
    return () => clearInterval(id);
  }, [load]);

  if (err) return <div className={`${pageCls} flex items-center justify-center p-6 text-center text-gray-600`}>{err}</div>;
  if (!d) return <div className={pageCls}><div className="h-32 bg-[#0F2E57]" /></div>;
  const g = d.gym;

  return (
    <div className={pageCls}>
      <div className="bg-[#0F2E57] text-white px-5 pt-6 pb-8 text-center">
        {g?.logo && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={g.logo} alt="" className="w-16 h-16 rounded-2xl object-cover mx-auto mb-2 bg-white" />
        )}
        <h1 className="text-2xl font-extrabold">{g?.name ?? "Gym"}</h1>
        {g?.timings && <p className="text-sm text-blue-100 mt-1">🕐 {g.timings}</p>}
      </div>
      <div className="max-w-md mx-auto px-4 -mt-4 space-y-3">
        <div className={`${boxCls} text-center`}>
          {d.status === "PENDING" && (
            <>
              <Hourglass className="w-12 h-12 text-amber-500 mx-auto" />
              <p className="text-xl font-bold mt-2">Request sent, {d.name.split(" ")[0]}!</p>
              <p className="text-sm text-gray-600 mt-1">The gym is checking your details{d.payMethod === "UPI" ? " and payment" : ""}. This page updates by itself — keep it open or come back to this link.</p>
            </>
          )}
          {d.status === "ACCEPTED" && (
            <>
              <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto" />
              <p className="text-xl font-bold mt-2">Welcome to {g?.name}! 🎉</p>
              {d.member && (
                <>
                  <p className="text-sm text-gray-600 mt-1">You are now a member.</p>
                  <div className="grid grid-cols-2 gap-2 my-3">
                    <div className="bg-gray-50 rounded-xl p-3"><p className="text-xs text-gray-500">Member no</p><p className="text-2xl font-black">#{d.member.memberNo}</p></div>
                    <div className="bg-gray-50 rounded-xl p-3"><p className="text-xs text-gray-500">Your PIN</p><p className="text-2xl font-black tracking-widest">{d.member.pin}</p></div>
                  </div>
                  <p className="text-xs text-gray-500 mb-3">Use your mobile + PIN on the gym QR to check in. Save this page or take a screenshot.</p>
                  <a href={`/gym/m/${d.member.portalToken}`} className={`${btnCls} block`}>Open my member page →</a>
                  <p className="text-xs text-gray-500 mt-2">See your plan, days left, payments & receipts there.</p>
                </>
              )}
            </>
          )}
          {d.status === "REJECTED" && (
            <>
              <XCircle className="w-12 h-12 text-red-500 mx-auto" />
              <p className="text-xl font-bold mt-2">Request not accepted</p>
              {d.reason && <p className="text-sm text-gray-700 mt-1">Reason: {d.reason}</p>}
              <p className="text-sm text-gray-500 mt-1">Please talk to the gym desk.</p>
            </>
          )}
        </div>

        <div className={boxCls}>
          <p className="font-bold text-gray-900 mb-1">Your request</p>
          <p className="text-sm text-gray-600">{d.planName ?? "No plan chosen"}{d.amount > 0 && ` · ${inr(d.amount)}`}</p>
          <p className="text-sm text-gray-600">{d.payMethod === "UPI" ? `Paid by UPI${d.utr ? ` · UTR ${d.utr}` : ""}` : d.amount > 0 ? "Pay at the gym desk" : ""}</p>
        </div>

        {(g?.phone || g?.whatsappNumber) && (
          <div className="grid grid-cols-2 gap-2">
            {g.phone && <a href={`tel:${g.phone}`} className="text-center py-3 rounded-xl bg-white border font-semibold">📞 Call gym</a>}
            {g.whatsappNumber && <a href={`https://wa.me/91${g.whatsappNumber}`} className="text-center py-3 rounded-xl bg-[#25D366] text-white font-semibold">WhatsApp</a>}
          </div>
        )}
        <p className="text-center text-xs text-gray-400">Powered by AADANT28</p>
      </div>
    </div>
  );
}
