"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Inbox, Search, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { inr, WA } from "@/lib/gym-shared";
import { api, peekApi, portalUrl, StatusBadge, WaButton, btnPrimary, inputCls } from "../gym-ui";

interface Row {
  id: string;
  memberNo: number;
  name: string;
  phone: string;
  status: string;
  planName: string | null;
  endDate: string | null;
  daysLeft: number | null;
  dues: number;
  sinceVisit: number | null;
  risk: boolean;
  portalToken: string;
  birthday: boolean;
  anniversary: boolean;
}

interface Data {
  rows: Row[];
  counts: Record<string, number>;
  reminderDays: number;
  riskDays: number;
  renewalOffer: string | null;
}

const TABS: { key: string; label: string }[] = [
  { key: "all", label: "All" },
  { key: "active", label: "Active" },
  { key: "expiring", label: "Expiring" },
  { key: "expired", label: "Expired" },
  { key: "dues", label: "Dues" },
  { key: "risk", label: "At risk" },
  { key: "frozen", label: "Frozen" },
  { key: "birthdays", label: "Birthdays" },
  { key: "noplan", label: "No plan" },
  { key: "left", label: "Left" },
];

function MembersInner() {
  const params = useSearchParams();
  const router = useRouter();
  const tab = params.get("tab") || "all";
  const [q, setQ] = useState("");
  const [data, setData] = useState<Data | null>(() => peekApi<Data>(`members?tab=${tab}&q=`));
  const [gymName, setGymName] = useState("our gym");

  const load = useCallback(async () => {
    try {
      setData(await api<Data>(`members?tab=${tab}&q=${encodeURIComponent(q)}`));
    } catch (e) {
      toast.error((e as Error).message);
    }
  }, [tab, q]);

  useEffect(() => {
    const t = setTimeout(load, q ? 250 : 0);
    return () => clearTimeout(t);
  }, [load, q]);

  // Naye bando ki requests — GymAlerts har 30 sec batata hai, pehli baar khud lao
  const [joinCount, setJoinCount] = useState(0);
  useEffect(() => {
    const on = (e: Event) => setJoinCount(Number((e as CustomEvent).detail) || 0);
    window.addEventListener("restroos:join-requests", on);
    fetch("/gym/api/gym/alerts").then((r) => r.json()).then((j) => setJoinCount(Number(j?.data?.joinRequests) || 0)).catch(() => {});
    return () => window.removeEventListener("restroos:join-requests", on);
  }, []);

  useEffect(() => {
    fetch("/gym/api/auth/me").then((r) => r.json()).then((j) => j?.data?.restaurantName && setGymName(j.data.restaurantName)).catch(() => {});
  }, []);

  const msgFor = (r: Row) => {
    const link = portalUrl(r.portalToken);
    if (tab === "dues" || (r.dues > 0 && tab !== "expiring" && tab !== "expired")) return WA.dues(r.name, gymName, r.dues, link);
    if (tab === "risk") return WA.absent(r.name);
    if (tab === "birthdays") return r.birthday ? WA.birthday(r.name, gymName) : WA.anniversary(r.name, gymName);
    return WA.renewal(r.name, gymName, r.daysLeft ?? 0, link, data?.renewalOffer);
  };

  return (
    <div className="max-w-6xl">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <h1 className="text-2xl font-bold text-gray-900">Members</h1>
        <div className="flex gap-2">
          <Link href="/dashboard/members/requests" className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-gray-100 text-gray-700 text-sm font-medium">
            <Inbox className="w-4 h-4" /> Join requests{joinCount > 0 && <span className="min-w-5 h-5 px-1.5 rounded-full bg-red-500 text-white text-[11px] font-bold flex items-center justify-center">{joinCount}</span>}
          </Link>
          <Link href="/dashboard/members/new" className={btnPrimary}>
            <UserPlus className="w-4 h-4" /> New member
          </Link>
        </div>
      </div>

      {joinCount > 0 && (
        <Link href="/dashboard/members/requests" className="flex items-center gap-2 mb-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <Inbox className="w-4 h-4 shrink-0" />
          <span className="flex-1"><b>{joinCount} new join request{joinCount === 1 ? "" : "s"}</b> from the gym QR — check details & payment, then accept.</span>
          <span className="font-semibold">Open →</span>
        </Link>
      )}

      <div className="relative mb-3">
        <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name, phone or member no" className={`${inputCls} pl-9`} />
      </div>

      <div className="flex gap-1.5 overflow-x-auto pb-2 mb-3" style={{ scrollbarWidth: "thin" }}>
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => router.replace(`/dashboard/members?tab=${t.key}`)}
            className={`shrink-0 px-3 py-1.5 rounded-full text-sm font-medium border transition ${
              tab === t.key ? "bg-[#0F2E57] text-white border-[#0F2E57]" : "bg-white text-gray-700 border-gray-200 hover:bg-gray-50"
            }`}
          >
            {t.label}
            {data?.counts[t.key] !== undefined && <span className="ml-1 opacity-70">{data.counts[t.key]}</span>}
          </button>
        ))}
      </div>

      {tab === "expiring" && data && <p className="text-xs text-gray-500 mb-2">Plans ending in the next {data.reminderDays} days (change in Counter QR → settings)</p>}
      {tab === "risk" && data && <p className="text-xs text-gray-500 mb-2">Members who came regularly but have not come for {data.riskDays}+ days — message them before they leave</p>}

      {!data ? (
        <div className="space-y-2">{[1, 2, 3, 4].map((i) => <div key={i} className="h-16 bg-white rounded-xl border animate-pulse" />)}</div>
      ) : data.rows.length === 0 ? (
        <div className="bg-white rounded-xl border p-10 text-center text-gray-500">
          No members here.{" "}
          {tab === "all" && !q && (
            <>
              <Link href="/dashboard/members/new" className="text-[#1E6FD9] font-semibold">Add a member</Link> or{" "}
              <Link href="/dashboard/import" className="text-[#1E6FD9] font-semibold">import from Excel</Link>
            </>
          )}
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-gray-200 divide-y divide-gray-100">
          {data.rows.map((r) => (
            <Link key={r.id} href={`/dashboard/members/${r.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-gray-50">
              <span className="w-10 h-10 rounded-full bg-pink-50 text-pink-700 font-bold text-sm flex items-center justify-center shrink-0">
                {r.name.slice(0, 1).toUpperCase()}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-gray-900 truncate">
                  {r.name} <span className="text-gray-400 font-normal">#{r.memberNo}</span>
                  {r.birthday && " 🎂"}
                </span>
                <span className="block text-xs text-gray-500 truncate">
                  {r.phone} · {r.planName ?? "No plan"}
                  {r.sinceVisit !== null && ` · last visit ${r.sinceVisit === 0 ? "today" : `${r.sinceVisit}d ago`}`}
                </span>
              </span>
              <span className="hidden sm:flex flex-col items-end gap-1">
                <StatusBadge status={r.status} daysLeft={r.daysLeft} />
                {r.dues > 0 && <span className="text-xs font-bold text-red-600">Due {inr(r.dues)}</span>}
              </span>
              <span className="sm:hidden">
                <StatusBadge status={r.status} daysLeft={r.daysLeft} />
              </span>
              <WaButton small label="" phone={r.phone} text={() => msgFor(r)} />
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export default function MembersPage() {
  return (
    <Suspense>
      <MembersInner />
    </Suspense>
  );
}
