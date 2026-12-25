"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Copy, Globe, RefreshCw, Sparkles, Trash2 } from "lucide-react";
import { confirmDialog } from "@/components/dialogs";
import { PageSkeleton } from "@/app/dashboard/page-skeleton";
import { api, btnPrimary, btnSoft, input, peekApi } from "@/lib/hotel/ui";
import { OtaCounts } from "./ota-counts";
import { OtaEmails } from "./ota-emails";
import { SetupGuide } from "./setup-guide";

// OTA calendar sync (iCal) — Airbnb / Booking.com / Agoda. Ek room do jagah se book na ho.
interface Imp {
  id: string;
  name: string;
  url: string;
  lastSyncAt: string | null;
  lastError: string | null;
  upcoming: number;
}
interface Room {
  id: string;
  number: string;
  roomType: string;
  exportUrl: string;
  imports: Imp[];
}

const SITES = ["Airbnb", "Booking.com", "Agoda", "Expedia", "Other"];
const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

export default function ChannelsPage() {
  const [rooms, setRooms] = useState<Room[] | null>(() => peekApi<Room[]>("/hotel/api/channels"));
  const [adding, setAdding] = useState<{ roomId: string; name: string; url: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const r = await api<Room[]>("/hotel/api/channels");
    if (r.ok) setRooms(r.data);
    else toast.error(r.error);
  };
  useEffect(() => {
    load();
  }, []);

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Link copied");
    } catch {
      toast.error("Could not copy");
    }
  };

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adding) return;
    setBusy(true);
    const r = await api<{ ok: boolean; count?: number; error?: string }>("/hotel/api/channels", "POST", adding);
    setBusy(false);
    if (!r.ok) return toast.error(r.error);
    if (r.data.ok) toast.success(`Connected · ${r.data.count} booking${r.data.count === 1 ? "" : "s"} found`);
    else toast.error(`Saved, but sync failed: ${r.data.error}`);
    setAdding(null);
    load();
  };

  const sync = async (id?: string) => {
    setBusy(true);
    const r = await api<{ ok: number; failed: number }>("/hotel/api/channels", "PATCH", id ? { id } : {});
    setBusy(false);
    if (!r.ok) return toast.error(r.error);
    if (r.data.failed) toast.error(`${r.data.ok} synced, ${r.data.failed} failed`);
    else toast.success(`${r.data.ok} calendar${r.data.ok === 1 ? "" : "s"} synced`);
    load();
  };

  const remove = async (i: Imp) => {
    if (!(await confirmDialog(`Disconnect ${i.name}? Its bookings will no longer block this room.`))) return;
    const r = await api(`/hotel/api/channels?id=${i.id}`, "DELETE");
    if (!r.ok) return toast.error(r.error);
    load();
  };

  if (!rooms) return <PageSkeleton />;
  const anyImports = rooms.some((r) => r.imports.length);

  return (
    <div className="max-w-5xl">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 mb-1">OTA calendar sync</h1>
          <p className="text-gray-500 text-sm">Airbnb, Booking.com, Agoda and other sites that support iCal. If a site counts rooms by room type (MakeMyTrip, or Booking.com with more than one room in a type), use Room counts below.</p>
        </div>
        {anyImports && <button disabled={busy} onClick={() => sync()} className={`${btnSoft} inline-flex items-center gap-2`}><RefreshCw className="w-4 h-4" aria-hidden="true" /> Sync all now</button>}
      </div>

      {/* Channel manager (OTA ke saath apne aap do-tarfa sync) — abhi bana nahi, sirf "Coming soon". Neeche ka iCal sync + Room counts chalta rahega. */}
      <div className="relative overflow-hidden rounded-xl border border-blue-200 bg-gradient-to-r from-[#0B2545] to-[#1E6FD9] p-4 sm:p-5 mb-4 text-white">
        <div className="flex flex-wrap items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white/15"><Sparkles className="h-5 w-5" aria-hidden="true" /></span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold">Channel manager</h2>
              <span className="rounded-full bg-amber-300 px-2.5 py-0.5 text-xs font-bold uppercase tracking-wide text-amber-950">Coming soon</span>
            </div>
            <p className="mt-1 text-sm text-white/85">
              Rooms and bookings will sync on their own with MakeMyTrip, Goibibo, Booking.com, Agoda and Airbnb, with no room counts to change by hand.
              Until then, keep using the calendar sync and Room counts below.
            </p>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 p-4 mb-4 text-sm text-gray-700 space-y-1">
        <p><b>1. Our calendar → the site:</b> copy the room&apos;s link and paste it in the site&apos;s &ldquo;Import calendar&rdquo;. Our bookings then block the room there.</p>
        <p><b>2. Site&apos;s calendar → here:</b> copy the site&apos;s &ldquo;Export calendar&rdquo; link and add it here. Their bookings block the room here.</p>
        <p className="text-xs text-gray-500">
          Calendars here update by themselves every hour, and right away when you press <b>Sync</b>. Sites also take a few hours to read our calendar,
          so press <b>Sync all now</b> when a site sends you a new booking and before giving a room to a walk-in.
        </p>
      </div>

      <SetupGuide />

      <OtaCounts />

      {/* MMT / Goibibo iCal nahi dete — bina channel manager ke double booking se bachne ke tips */}
      <details className="bg-amber-50 rounded-xl border border-amber-200 p-4 mb-4 text-sm text-gray-700">
        <summary className="font-semibold text-gray-900 cursor-pointer">Using MakeMyTrip / Goibibo? Avoid double bookings without a channel manager</summary>
        <ul className="mt-3 space-y-2 list-disc pl-5">
          <li><b>Keep all rooms open and use Room counts above.</b> When rooms here get booked or freed, we show the exact number to set in the InGo-MMT app.</li>
          <li><b>Or open only a few rooms there.</b> MakeMyTrip counts rooms by room type, not room number. If you have 5 Standard rooms, show only 2 on MakeMyTrip and keep those 2 for their guests.</li>
          <li><b>Add their bookings here right away.</b> When the InGo-MMT app shows a new booking, add it in Bookings with MakeMyTrip or Goibibo as the Source, so the room is blocked here too.</li>
        </ul>
        <p className="mt-3 text-xs text-gray-500">MakeMyTrip and Goibibo share one extranet (InGo-MMT), so doing this once covers both. A paid channel manager (like STAAH or eZee) can sync them automatically.</p>
      </details>

      <OtaEmails />

      {rooms.length === 0 ? (
        <p className="bg-white rounded-xl border p-8 text-center text-gray-500">Add rooms first in Rooms &amp; rates.</p>
      ) : (
        <div className="grid gap-3">
          {rooms.map((r) => (
            <div key={r.id} className="bg-white rounded-xl border border-gray-200 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-gray-900">Room {r.number} <span className="text-xs font-normal text-gray-500">{r.roomType}</span></p>
                <div className="flex flex-wrap gap-2">
                  <button onClick={() => copy(r.exportUrl)} className={`${btnSoft} inline-flex items-center gap-1.5`}><Copy className="w-4 h-4" aria-hidden="true" /> Copy our link</button>
                  <button onClick={() => setAdding({ roomId: r.id, name: "Airbnb", url: "" })} className={`${btnPrimary} inline-flex items-center gap-1.5`}><Globe className="w-4 h-4" aria-hidden="true" /> Add site</button>
                </div>
              </div>
              {r.imports.length > 0 && (
                <ul className="mt-3 divide-y text-sm">
                  {r.imports.map((i) => (
                    <li key={i.id} className="py-2 flex flex-wrap items-center gap-2">
                      <span className="font-medium text-gray-900">{i.name}</span>
                      <span className="text-xs text-gray-500">{i.upcoming} upcoming booking{i.upcoming === 1 ? "" : "s"}{i.lastSyncAt ? ` · synced ${when(i.lastSyncAt)}` : ""}</span>
                      {i.lastError && <span className="text-xs text-red-600">⚠ {i.lastError}</span>}
                      <span className="ml-auto flex gap-1">
                        <button disabled={busy} onClick={() => sync(i.id)} aria-label={`Sync ${i.name}`} title="Sync now" className="w-9 h-9 rounded-lg hover:bg-gray-100 flex items-center justify-center text-gray-600"><RefreshCw className="w-4 h-4" /></button>
                        <button onClick={() => remove(i)} aria-label={`Disconnect ${i.name}`} className="w-9 h-9 rounded-lg hover:bg-red-50 text-red-600 flex items-center justify-center"><Trash2 className="w-4 h-4" /></button>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      )}

      {adding && (
        <div className="fixed inset-0 bg-black/50 flex items-end sm:items-center justify-center z-50 sm:p-4">
          <form onSubmit={add} className="bg-white rounded-t-2xl sm:rounded-2xl p-5 max-w-md w-full space-y-3">
            <h3 className="text-lg font-bold text-gray-900">Add site calendar · Room {rooms.find((r) => r.id === adding.roomId)?.number}</h3>
            <label className="block text-sm font-medium text-gray-700">
              Site
              <select className={`${input} mt-1`} value={SITES.includes(adding.name) ? adding.name : "Other"} onChange={(e) => setAdding({ ...adding, name: e.target.value })}>
                {SITES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </label>
            <label className="block text-sm font-medium text-gray-700">
              Calendar link (.ics) from the site
              <input className={`${input} mt-1`} value={adding.url} onChange={(e) => setAdding({ ...adding, url: e.target.value })} placeholder="https://www.airbnb.com/calendar/ical/….ics" required />
            </label>
            <div className="flex gap-2">
              <button disabled={busy} className={`${btnPrimary} flex-1`}>{busy ? "Connecting…" : "Connect"}</button>
              <button type="button" onClick={() => setAdding(null)} className={btnSoft}>Cancel</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
