"use client";

import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { CalendarClock, Check, Settings } from "lucide-react";
import { usePolling } from "@/lib/use-polling";
import { api, shortDate } from "@/lib/hotel/ui";

// Booking.com / MakeMyTrip pe room ki ginti haath se — "site pe ab ye number karo" ki list.
// Room board pe card (front desk), OTA sync page pe setting ke saath (owner / manager).

export interface BaseItem {
  roomTypeId: string;
  type: string;
  count: number;
  was: number | null;
}
export interface RangeItem {
  roomTypeId: string;
  type: string;
  from: string;
  to: string;
  count: number;
  was: number;
}
export interface SiteData {
  site: string;
  label: string;
  setUp: boolean;
  base: BaseItem[];
  items: RangeItem[];
}
export interface OtaCountData {
  settings: { enabled: boolean; sites: string[]; keepBack: number; days: number };
  canEdit: boolean;
  sites: SiteData[];
  pending: number;
  today: string;
}

const rangeText = (it: { from: string; to: string }) => (it.from === it.to ? shortDate(it.from) : `${shortDate(it.from)} – ${shortDate(it.to)}`);

function Count({ n }: { n: number }) {
  return n === 0 ? (
    <span className="inline-flex items-center rounded-md bg-red-600 text-white px-2 h-7 text-sm font-bold">Close (0)</span>
  ) : (
    <span className="inline-flex items-center rounded-md bg-[#0F2E57] text-white px-2.5 h-7 text-sm font-bold">{n}</span>
  );
}

export function OtaCountList({ sites, onChanged }: { sites: SiteData[]; onChanged: () => void }) {
  const [busy, setBusy] = useState<string | null>(null);

  const done = async (site: string, body: { base?: BaseItem[]; items?: RangeItem[] }, key: string) => {
    setBusy(key);
    const r = await api<{ pending: number }>("/hotel/api/ota-counts", "POST", {
      site,
      base: (body.base ?? []).map((b) => ({ roomTypeId: b.roomTypeId, count: b.count })),
      items: (body.items ?? []).map((i) => ({ roomTypeId: i.roomTypeId, from: i.from, to: i.to, count: i.count })),
    });
    setBusy(null);
    if (!r.ok) return toast.error(r.error);
    onChanged();
  };

  return (
    <div className="space-y-4">
      {sites.map((s) => {
        const total = s.base.length + s.items.length;
        if (!total) {
          return (
            <p key={s.site} className="text-sm text-green-700 flex items-center gap-1.5">
              <Check className="w-4 h-4" aria-hidden="true" /> <span>{s.label}</span>: <span>up to date</span>
            </p>
          );
        }
        return (
          <div key={s.site}>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
              <p className="font-semibold text-gray-900">
                {s.label} <span className="font-normal text-gray-500">({total})</span>
              </p>
              <button
                disabled={!!busy}
                onClick={() => done(s.site, { base: s.base, items: s.items }, `${s.site}:all`)}
                className="h-9 px-3 rounded-lg bg-green-600 hover:bg-green-700 text-white text-xs font-semibold disabled:opacity-60"
              >
                All done
              </button>
            </div>
            {!s.setUp && (
              <p className="text-xs text-blue-900 bg-blue-50 border border-blue-200 rounded-lg px-3 py-2 mb-2">
                {`First time: on ${s.label}, set the number below for every room type for all future dates (use bulk edit for the next 12 months). Then set the dates below and tap Done.`}
              </p>
            )}
            <ul className="divide-y rounded-lg border border-gray-200 bg-white">
              {s.base.map((b) => (
                <li key={`b:${b.roomTypeId}`} className="flex items-center gap-2 px-3 py-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-gray-900 truncate">{b.type}</p>
                    <p className="text-xs text-gray-500">
                      <span>All future dates</span>
                      {b.was !== null && (
                        <>
                          {" · "}
                          <span>now</span> {b.was}
                        </>
                      )}
                    </p>
                  </div>
                  <Count n={b.count} />
                  <button
                    disabled={!!busy}
                    onClick={() => done(s.site, { base: [b] }, `${s.site}:b:${b.roomTypeId}`)}
                    className="shrink-0 h-9 px-3 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-800 text-xs font-semibold disabled:opacity-60"
                  >
                    Done
                  </button>
                </li>
              ))}
              {s.items.map((i) => (
                <li key={`${i.roomTypeId}:${i.from}`} className={`flex items-center gap-2 px-3 py-2 ${i.count === 0 ? "bg-red-50" : ""}`}>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-gray-900 truncate">{i.type}</p>
                    <p className="text-xs text-gray-500">
                      {rangeText(i)} · <span>now</span> {i.was}
                    </p>
                  </div>
                  <Count n={i.count} />
                  <button
                    disabled={!!busy}
                    onClick={() => done(s.site, { items: [i] }, `${s.site}:${i.roomTypeId}:${i.from}`)}
                    className="shrink-0 h-9 px-3 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-800 text-xs font-semibold disabled:opacity-60"
                  >
                    Done
                  </button>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}

// Room board pe — kuch badalna ho tabhi dikhe (room bhar gaya toh laal)
export function OtaCountTodo() {
  const [data, setData] = useState<OtaCountData | null>(null);
  const load = async () => {
    const r = await api<OtaCountData>("/hotel/api/ota-counts");
    if (r.ok) setData(r.data);
  };
  usePolling(load, 60000);

  if (!data?.settings.enabled || !data.pending) return null;
  const sites = data.sites.filter((s) => s.base.length + s.items.length);
  const full = sites.some((s) => s.items.some((i) => i.count === 0));

  return (
    <div className={`rounded-xl border p-4 mb-5 ${full ? "bg-red-50/60 border-red-200" : "bg-white border-gray-200"}`}>
      <div className="flex flex-wrap items-start justify-between gap-2 mb-1">
        <h2 className="font-semibold text-gray-900 flex items-center gap-2">
          <CalendarClock className={`w-4 h-4 ${full ? "text-red-600" : "text-sky-700"}`} aria-hidden="true" /> <span>Update room counts on OTA sites</span>{" "}
          <span className="font-normal text-gray-500">({data.pending})</span>
        </h2>
        {data.canEdit && (
          <Link href="/dashboard/channels" className="text-xs text-[#1E6FD9] hover:underline inline-flex items-center gap-1">
            <Settings className="w-3.5 h-3.5" aria-hidden="true" /> Settings
          </Link>
        )}
      </div>
      <p className="text-xs text-gray-500 mb-3">Open the site&apos;s app or extranet, type the exact number shown for those dates, then tap Done.</p>
      <div className="max-h-[28rem] overflow-y-auto pr-1">
        <OtaCountList sites={sites} onChanged={load} />
      </div>
    </div>
  );
}
