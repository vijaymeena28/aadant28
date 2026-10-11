"use client";

import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Building2 } from "lucide-react";
import { usePolling } from "@/lib/use-polling";
import { PageSkeleton } from "@/app/dashboard/page-skeleton";
import { api, inr, shortDate, peekApi } from "@/lib/hotel/ui";

// Saari properties ek screen par — owner ke liye. Kisi property pe kaam karna ho toh "Open" (branch badalti hai)
interface Prop {
  id: string;
  name: string;
  city: string | null;
  rooms: number;
  occupied: number;
  occupancy: number;
  arrivals: number;
  departures: number;
  todayIncome: number;
  todayReceived: number;
  monthIncome: number;
  monthOccupancy: number;
  pendingDue: number;
  requests: number;
  service: number;
  tickets: number;
}
interface Data {
  today: string;
  current: string;
  properties: Prop[];
  total: Omit<Prop, "id" | "name" | "city" | "monthOccupancy" | "pendingDue">;
}

export default function OverviewPage() {
  const [d, setD] = useState<Data | null>(() => peekApi<Data>("/hotel/api/overview"));

  const load = async () => {
    const r = await api<Data>("/hotel/api/overview");
    if (r.ok) setD(r.data);
  };
  usePolling(load, 60000);

  const open = async (id: string) => {
    const r = await api("/hotel/api/outlets/switch", "POST", { outletId: id });
    if (!r.ok) return toast.error(r.error);
    window.location.href = "/hotel/dashboard";
  };

  if (!d) return <PageSkeleton />;
  const t = d.total;
  const card = (label: string, value: string, sub?: string) => (
    <div className="bg-white rounded-xl border border-gray-200 p-4">
      <p className="text-xs text-gray-500">{label}</p>
      <p className="text-2xl font-bold text-gray-900">{value}</p>
      {sub && <p className="text-[11px] text-gray-400">{sub}</p>}
    </div>
  );

  return (
    <div className="max-w-6xl">
      <h1 className="text-2xl font-bold text-gray-900 mb-1">All properties</h1>
      <p className="text-gray-500 text-sm mb-4">Today, {shortDate(d.today)} · {d.properties.length} propert{d.properties.length === 1 ? "y" : "ies"}. Add more in Branches.</p>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        {card("Rooms occupied", `${t.occupied}/${t.rooms}`, `${t.occupancy}% today`)}
        {card("Income today", inr(t.todayIncome), `received ${inr(t.todayReceived)}`)}
        {card("Income this month", inr(t.monthIncome))}
        {card("Today", `${t.arrivals} in · ${t.departures} out`, "arrivals · check-outs due")}
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        {d.properties.map((p) => (
          <div key={p.id} className={`bg-white rounded-xl border-2 p-4 ${p.id === d.current ? "border-[#1E6FD9]" : "border-gray-200"}`}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-semibold text-gray-900 flex items-center gap-2"><Building2 className="w-4 h-4 text-[#1E6FD9]" aria-hidden="true" /> {p.name}</p>
                {p.city && <p className="text-xs text-gray-500">{p.city}</p>}
              </div>
              {p.id === d.current ? (
                <Link href="/dashboard" className="text-xs font-semibold text-[#1558B0]">Open now</Link>
              ) : (
                <button onClick={() => open(p.id)} className="text-xs font-semibold text-[#1558B0] underline">Open</button>
              )}
            </div>
            <div className="mt-3">
              <div className="flex justify-between text-sm"><span className="text-gray-600">Occupied</span><span className="font-semibold">{p.occupied}/{p.rooms} ({p.occupancy}%)</span></div>
              <div className="h-2 rounded-full bg-gray-100 mt-1"><div className="h-2 rounded-full bg-[#1E6FD9]" style={{ width: `${p.occupancy}%` }} /></div>
            </div>
            <table className="w-full text-sm mt-3">
              <tbody className="divide-y">
                <tr><td className="py-1 text-gray-600">Income today</td><td className="py-1 text-right font-medium">{inr(p.todayIncome)}</td></tr>
                <tr><td className="py-1 text-gray-600">This month</td><td className="py-1 text-right font-medium">{inr(p.monthIncome)} <span className="text-xs text-gray-400">({p.monthOccupancy}% occ.)</span></td></tr>
                <tr><td className="py-1 text-gray-600">Arrivals / check-outs</td><td className="py-1 text-right">{p.arrivals} / {p.departures}</td></tr>
                {p.pendingDue > 0 && <tr><td className="py-1 text-gray-600">Due from guests</td><td className="py-1 text-right text-red-600">{inr(p.pendingDue)}</td></tr>}
              </tbody>
            </table>
            {(p.requests > 0 || p.service > 0 || p.tickets > 0) && (
              <p className="text-xs text-amber-800 bg-amber-50 rounded-lg px-2 py-1 mt-2">
                {[p.requests ? `${p.requests} booking request${p.requests === 1 ? "" : "s"}` : "", p.service ? `${p.service} room service` : "", p.tickets ? `${p.tickets} repair${p.tickets === 1 ? "" : "s"}` : ""].filter(Boolean).join(" · ")}
              </p>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
