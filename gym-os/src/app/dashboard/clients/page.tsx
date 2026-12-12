"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Dumbbell, MessageCircle, Plus, Search, Utensils } from "lucide-react";
import { fmtDate, WA } from "@/lib/gym-shared";
import { api, peekApi, Card, inputCls, portalUrl, StatusBadge, WaButton } from "../gym-ui";

// Trainer ke apne clients — PT sessions, workout / diet dena, WhatsApp pe bhejna

interface Row {
  id: string;
  memberNo: number;
  name: string;
  phone: string;
  photo: string | null;
  portalToken: string;
  medicalNotes: string | null;
  status: string;
  daysLeft: number | null;
  planName: string | null;
  lastVisitAt: string | null;
  pt: { membershipId: string; used: number; total: number; endDate: string } | null;
  charts: number;
  lastPt: string | null;
}

export default function ClientsPage() {
  const [d, setD] = useState<{ rows: Row[]; gymName: string; trainerName: string | null; linked: boolean } | null>(() => peekApi("clients"));
  const [q, setQ] = useState("");

  const load = useCallback(async () => {
    try {
      setD(await api("clients"));
    } catch (e) {
      toast.error((e as Error).message);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const markPt = async (r: Row) => {
    if (!r.pt) return;
    try {
      await api(`memberships/${r.pt.membershipId}`, { method: "PATCH", json: { action: "pt" } });
      toast.success(`PT session marked for ${r.name}`);
      load();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  if (!d) return <div className="h-40 bg-white rounded-xl border animate-pulse max-w-4xl" />;
  const rows = d.rows.filter((r) => !q || r.name.toLowerCase().includes(q.toLowerCase()) || r.phone.includes(q) || String(r.memberNo) === q);
  const ptCount = d.rows.filter((r) => r.pt).length;

  return (
    <div className="max-w-4xl">
      <h1 className="text-2xl font-bold text-gray-900 mb-1">My clients</h1>
      <p className="text-sm text-gray-500 mb-4">
        Members given to you{d.trainerName ? ` (${d.trainerName})` : ""}. Mark PT sessions, give workout & diet, and send it on WhatsApp — the member also sees it by scanning the gym QR.
      </p>

      {!d.linked && (
        <Card><p className="text-sm text-gray-600 py-4">Your trainer profile is not set up yet. Ask the owner to open Staff once.</p></Card>
      )}

      {d.linked && (
        <>
          <div className="grid grid-cols-2 gap-2 mb-3">
            <div className="bg-indigo-50 rounded-xl p-3"><p className="text-xs text-indigo-700">My clients</p><p className="text-2xl font-bold text-indigo-700">{d.rows.length}</p></div>
            <div className="bg-violet-50 rounded-xl p-3"><p className="text-xs text-violet-700">Personal training (PT)</p><p className="text-2xl font-bold text-violet-700">{ptCount}</p></div>
          </div>
          <div className="relative mb-3">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name, phone or member no" className={`${inputCls} pl-9`} />
          </div>
          {rows.length === 0 && (
            <Card><p className="text-sm text-gray-500 py-6 text-center">No clients yet. The owner / reception gives members to you (Member → Details → Trainer, or a PT plan).</p></Card>
          )}
          <div className="space-y-2">
            {rows.map((r) => (
              <div key={r.id} className="bg-white rounded-xl border border-gray-200 p-3">
                <div className="flex items-start gap-3">
                  {r.photo ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={r.photo} alt="" className="w-12 h-12 rounded-full object-cover border" />
                  ) : (
                    <span className="w-12 h-12 rounded-full bg-pink-50 text-pink-700 font-bold flex items-center justify-center">{r.name.slice(0, 1)}</span>
                  )}
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link href={`/dashboard/members/${r.id}`} className="font-semibold text-gray-900">{r.name}</Link>
                      <span className="text-xs text-gray-400">#{r.memberNo}</span>
                      <StatusBadge status={r.status} daysLeft={r.daysLeft} />
                    </div>
                    <p className="text-xs text-gray-500">
                      {r.planName ?? "No plan"}
                      {r.lastVisitAt ? ` · last visit ${fmtDate(r.lastVisitAt)}` : " · no visits yet"}
                      {` · ${r.charts} chart${r.charts === 1 ? "" : "s"}`}
                    </p>
                    {r.medicalNotes && <p className="text-xs font-semibold text-amber-700">⚠ {r.medicalNotes}</p>}
                    {r.pt && (
                      <div className="mt-1.5 flex items-center gap-2">
                        <span className="text-xs font-semibold text-indigo-700">PT {r.pt.used}/{r.pt.total}</span>
                        <div className="flex-1 max-w-[160px] h-1.5 bg-gray-100 rounded-full overflow-hidden">
                          <div className="h-full bg-indigo-500" style={{ width: `${Math.min(100, (r.pt.used / Math.max(1, r.pt.total)) * 100)}%` }} />
                        </div>
                        <span className="text-[11px] text-gray-400">till {fmtDate(r.pt.endDate)}{r.lastPt ? ` · last ${fmtDate(r.lastPt)}` : ""}</span>
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5 mt-2.5">
                  {r.pt && r.pt.used < r.pt.total && (
                    <button className="inline-flex items-center gap-1 text-xs font-semibold rounded-lg px-2.5 py-1.5 bg-indigo-600 text-white" onClick={() => markPt(r)}>
                      <Plus className="w-3.5 h-3.5" />PT session
                    </button>
                  )}
                  <Link href={`/dashboard/members/${r.id}?tab=diet`} className="inline-flex items-center gap-1 text-xs font-semibold rounded-lg px-2.5 py-1.5 bg-gray-100 text-gray-700">
                    <Dumbbell className="w-3.5 h-3.5" /><Utensils className="w-3.5 h-3.5" />Workout & diet
                  </Link>
                  <Link href={`/dashboard/members/${r.id}?tab=progress`} className="inline-flex items-center gap-1 text-xs font-semibold rounded-lg px-2.5 py-1.5 bg-gray-100 text-gray-700">Progress</Link>
                  <WaButton small phone={r.phone} label="Send plan" text={WA.plan(r.name, d.gymName, d.trainerName, portalUrl(r.portalToken))} />
                  <a href={`https://wa.me/91${r.phone}`} target="_blank" className="inline-flex items-center gap-1 text-xs font-semibold rounded-lg px-2.5 py-1.5 bg-emerald-50 text-emerald-700">
                    <MessageCircle className="w-3.5 h-3.5" />Chat
                  </a>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
