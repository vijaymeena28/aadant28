"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { CheckCircle2, Printer } from "lucide-react";
import { WA } from "@/lib/gym-shared";
import { api, btnPrimary, btnSoft, Card, Field, inputCls, portalUrl, WaButton } from "../../gym-ui";
import { emptyMember, MemberForm, memberPayload } from "../member-form";
import { emptyPlanValue, PlanPicker, planPayload } from "../plan-picker";

interface Done {
  id: string;
  memberNo: number;
  pin: string;
  portalToken: string;
  receiptNo: number | null;
}

function NewMemberInner() {
  const params = useSearchParams();
  const [member, setMember] = useState(() => ({ ...emptyMember(), name: params.get("name") || "", phone: params.get("phone") || "" }));
  const [plan, setPlan] = useState(emptyPlanValue());
  const [withPlan, setWithPlan] = useState(true);
  const [referral, setReferral] = useState("");
  const [trainers, setTrainers] = useState<{ id: string; name: string }[]>([]);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState<Done | null>(null);
  const [gymName, setGymName] = useState("our gym");

  useEffect(() => {
    api<{ id: string; name: string }[]>("trainers").then(setTrainers).catch(() => {});
    fetch("/gym/api/auth/me").then((r) => r.json()).then((j) => j?.data?.restaurantName && setGymName(j.data.restaurantName)).catch(() => {});
  }, []);

  const save = async () => {
    if (!member.name.trim()) return toast.error("Please enter the name");
    if (member.phone.replace(/\D/g, "").length < 10) return toast.error("Please enter a 10 digit mobile number");
    if (withPlan && !plan.planId && !plan.planName) return toast.error("Please choose a plan (or untick 'Give a plan now')");
    setSaving(true);
    try {
      // Refer karne wala — member no ya phone se dhoondo
      let referredById: string | null = null;
      if (referral.trim()) {
        const r = await api<{ rows: { id: string; memberNo: number; phone: string }[] }>(`members?tab=all&q=${encodeURIComponent(referral.trim())}`);
        const hit = r.rows.find((x) => String(x.memberNo) === referral.trim() || x.phone === referral.replace(/\D/g, "").slice(-10));
        if (!hit) {
          setSaving(false);
          return toast.error("Referred-by member not found — check the member no / phone");
        }
        referredById = hit.id;
      }
      const res = await api<Done>("members", {
        method: "POST",
        json: {
          ...memberPayload(member),
          referredById,
          source: referredById ? "REFERRAL" : undefined,
          inquiryId: params.get("inquiryId") || undefined,
          membership: withPlan ? planPayload(plan) : null,
        },
      });
      setDone(res);
      toast.success(`Member #${res.memberNo} added`);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  if (done) {
    const link = portalUrl(done.portalToken);
    return (
      <div className="max-w-lg">
        <Card>
          <div className="text-center pt-4">
            <CheckCircle2 className="w-14 h-14 text-emerald-500 mx-auto" />
            <h1 className="text-xl font-bold mt-2">{member.name} added!</h1>
            <p className="text-gray-500 text-sm">Member no <b>#{done.memberNo}</b> · PIN <b>{done.pin}</b></p>
            <p className="text-xs text-gray-400 mt-1">The member uses mobile + PIN (or date of birth) on the counter QR to see their plan.</p>
          </div>
          <div className="flex flex-wrap justify-center gap-2 mt-5">
            <WaButton phone={member.phone} label="Send welcome + PIN" text={WA.welcome(member.name, gymName, done.memberNo, done.pin, link)} />
            {done.receiptNo && (
              <a href={`/gym/print/receipt/${done.id}?latest=1`} target="_blank" className={btnSoft}>
                <Printer className="w-4 h-4" /> Receipt #{done.receiptNo}
              </a>
            )}
          </div>
          <div className="flex justify-center gap-2 mt-4">
            <Link href={`/dashboard/members/${done.id}`} className={btnPrimary}>Open profile</Link>
            <button
              className={btnSoft}
              onClick={() => {
                setDone(null);
                setMember(emptyMember());
                setPlan(emptyPlanValue());
                setReferral("");
              }}
            >
              Add another
            </button>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="max-w-2xl">
      <h1 className="text-2xl font-bold text-gray-900 mb-4">New member</h1>
      <div className="space-y-4">
        <Card title="Member details">
          <MemberForm value={member} onChange={setMember} trainers={trainers} />
          <div className="mt-3">
            <Field label="Referred by (member no or phone)" hint="Shows on the referral leaderboard">
              <input className={inputCls} value={referral} onChange={(e) => setReferral(e.target.value)} />
            </Field>
          </div>
        </Card>
        <Card title={<label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={withPlan} onChange={(e) => setWithPlan(e.target.checked)} />Give a plan now</label>}>
          {withPlan ? <PlanPicker value={plan} onChange={setPlan} withAdmission trainers={trainers} /> : <p className="text-sm text-gray-400">You can add a plan later from the profile.</p>}
        </Card>
        <button onClick={save} disabled={saving} className={`${btnPrimary} w-full py-3`}>
          {saving ? "Saving…" : "Save member"}
        </button>
      </div>
    </div>
  );
}

export default function NewMemberPage() {
  return (
    <Suspense>
      <NewMemberInner />
    </Suspense>
  );
}
