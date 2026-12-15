"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { CalendarClock } from "lucide-react";
import { api, btnPrimary, input } from "@/lib/hotel/ui";
import { OTA_COUNT_SITES, OTA_SITE_LABEL } from "@/lib/hotel/ota-sites";
import { OtaCountList, type OtaCountData } from "../ota-count-todo";

// OTA par room ki ginti haath se (bina channel manager) — setting + "site pe ab ye number karo" ki list
type Settings = OtaCountData["settings"];

export function OtaCounts() {
  const [data, setData] = useState<OtaCountData | null>(null);
  const [form, setForm] = useState<Settings | null>(null);
  const [saving, setSaving] = useState(false);

  const load = async (resetForm = false) => {
    const r = await api<OtaCountData>("/hotel/api/ota-counts");
    if (!r.ok) return toast.error(r.error);
    setData(r.data);
    if (resetForm) setForm(r.data.settings);
  };
  useEffect(() => {
    load(true);
  }, []);

  if (!data || !form) return null;

  const toggleSite = (site: string) =>
    setForm({ ...form, sites: form.sites.includes(site) ? form.sites.filter((x) => x !== site) : [...form.sites, site] });

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const r = await api<{ message: string }>("/hotel/api/ota-counts", "PUT", form);
    setSaving(false);
    if (!r.ok) return toast.error(r.error);
    toast.success(r.data.message);
    load(true);
  };

  const s = data.settings;
  const changed = JSON.stringify(form) !== JSON.stringify(s);

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-4 mb-4 text-sm text-gray-700">
      <h2 className="font-semibold text-gray-900 flex items-center gap-2 mb-1">
        <CalendarClock className="w-4 h-4 text-sky-700" aria-hidden="true" /> Room counts on Booking.com, MakeMyTrip and Agoda
      </h2>
      <p className="text-gray-600">
        For sites where you set how many rooms of each type to sell, without a channel manager. Keep all your rooms open there. When a room here is booked
        or freed, we show the exact number to set on the site: on the Room board, and as a phone alert for the next 7 days.
      </p>

      {data.canEdit ? (
        <form onSubmit={save} className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="flex items-center gap-2 font-medium text-gray-900 sm:col-span-2">
            <input type="checkbox" checked={form.enabled} onChange={(e) => setForm({ ...form, enabled: e.target.checked })} className="w-4 h-4" />
            Turn on room counts
          </label>
          {form.enabled && (
            <>
              <fieldset className="sm:col-span-2">
                <legend className="font-medium text-gray-700 mb-1">Sites where you set room counts by hand</legend>
                <div className="flex flex-wrap gap-3">
                  {OTA_COUNT_SITES.map((x) => (
                    <label key={x} className="flex items-center gap-2">
                      <input type="checkbox" checked={form.sites.includes(x)} onChange={() => toggleSite(x)} className="w-4 h-4" />
                      {OTA_SITE_LABEL[x]}
                    </label>
                  ))}
                </div>
              </fieldset>
              <label className="block font-medium text-gray-700">
                Rooms to keep back from each site
                <select className={`${input} mt-1`} value={form.keepBack} onChange={(e) => setForm({ ...form, keepBack: Number(e.target.value) })}>
                  <option value={0}>None (sell every free room)</option>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <option key={n} value={n}>
                      {n} room{n === 1 ? "" : "s"} of each type
                    </option>
                  ))}
                </select>
                <span className="block text-xs font-normal text-gray-500 mt-1">Keeping 1 room back saves you if a walk-in and the site take the last room at the same time.</span>
              </label>
              <label className="block font-medium text-gray-700">
                Days ahead to check
                <select className={`${input} mt-1`} value={form.days} onChange={(e) => setForm({ ...form, days: Number(e.target.value) })}>
                  {[30, 60, 90].map((n) => (
                    <option key={n} value={n}>
                      {n} days
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}
          {changed && (
            <div className="sm:col-span-2">
              <button disabled={saving} className={btnPrimary}>
                {saving ? "Saving…" : "Save"}
              </button>
              {s.enabled && !form.enabled && <span className="ml-3 text-xs text-gray-500">Turning off clears what was marked done. Turning on again starts fresh.</span>}
            </div>
          )}
        </form>
      ) : (
        !s.enabled && <p className="mt-2 text-gray-500">Ask the owner or manager to turn this on.</p>
      )}

      {s.enabled && (
        <>
          <ul className="mt-3 space-y-1 list-disc pl-5 text-xs text-gray-500">
            <li>When a guest books on one of these sites, choose that site as <b>Source</b> in the booking. The site already lowered its own count, so we will not ask you again.</li>
            <li>Do not also connect these room types to the same site with a calendar link (.ics) below.</li>
            <li>Always type the exact number shown, not plus or minus one.</li>
          </ul>
          <div className="mt-4">
            <OtaCountList sites={data.sites} onChanged={() => load()} />
          </div>
        </>
      )}
    </div>
  );
}
