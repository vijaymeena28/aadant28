"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api } from "@/lib/hotel/ui";

// Auto WhatsApp — guest ko booking confirm, kal aane ka reminder, bill, review; owner ko raat ki summary.
// Apna Save button (Settings ke common Save se alag). Badal sirf owner.

interface Settings {
  enabled: boolean;
  bookingConfirm: boolean;
  arrivalReminder: boolean;
  checkoutBill: boolean;
  reviewRequest: boolean;
  ownerSummary: boolean;
  ownerPhone: string;
}
interface Data {
  configured: boolean;
  canEdit: boolean;
  settings: Settings;
  recent: { id: string; label: string; to: string; status: string; error: string | null; createdAt: string }[];
}

const MESSAGES: [keyof Settings, string, string][] = [
  ["bookingConfirm", "Booking confirmed", "When you make a booking for a later date or accept a booking request"],
  ["arrivalReminder", "Day before arrival", "Check-in time, map link and reception number"],
  ["checkoutBill", "Bill at check-out", "Link to view or download the bill"],
  ["reviewRequest", "Google review request", "2 hours after check-out. Needs your Google review link in Room service → Items & guest info"],
  ["ownerSummary", "Nightly report to owner", "Same as the daily report, on your WhatsApp"],
];

const field = "w-full px-4 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#1E6FD9]";
const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

export function WhatsAppSettings() {
  const [data, setData] = useState<Data | null>(null);
  const [form, setForm] = useState<Settings | null>(null);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    const r = await api<Data>("/hotel/api/whatsapp-settings");
    if (r.ok) {
      setData(r.data);
      setForm(r.data.settings);
    }
  };
  useEffect(() => {
    load();
  }, []);

  // Meta (WhatsApp Cloud API) ki keys server pe nahi — section mat dikhao; tab tak Room board se haath se bhejte hain
  if (!data || !form || !data.configured) return null;
  const locked = !data.canEdit;

  const save = async () => {
    setSaving(true);
    const r = await api("/hotel/api/whatsapp-settings", "PATCH", form);
    setSaving(false);
    if (!r.ok) return toast.error(r.error);
    toast.success("WhatsApp messages saved");
    load();
  };

  return (
    <div className="bg-white rounded-xl border p-6 mb-6 space-y-4">
      <div>
        <h2 className="font-semibold text-gray-900 mb-1">Automatic WhatsApp messages</h2>
        <p className="text-xs text-gray-500">Sent by themselves from our WhatsApp Business number, with your hotel&apos;s name in every message.</p>
      </div>

      <label className="flex items-start gap-3 cursor-pointer">
        <input type="checkbox" disabled={locked} checked={form.enabled} onChange={(e) => setForm({ ...form, enabled: e.target.checked })} className="w-4 h-4 mt-0.5 accent-[#1E6FD9]" />
        <span>
          <span className="text-sm font-medium text-gray-900">Send WhatsApp messages automatically</span>
          <span className="block text-xs text-gray-500">Turn off to stop all automatic messages. You can still send messages by hand from a booking.</span>
        </span>
      </label>

      {form.enabled && (
        <div className="space-y-3 pl-7">
          {MESSAGES.map(([key, label, hint]) => (
            <label key={key} className="flex items-start gap-3 cursor-pointer">
              <input type="checkbox" disabled={locked} checked={!!form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.checked })} className="w-4 h-4 mt-0.5 accent-[#1E6FD9]" />
              <span>
                <span className="text-sm font-medium text-gray-900">{label}</span>
                <span className="block text-xs text-gray-500">{hint}</span>
              </span>
            </label>
          ))}
          {form.ownerSummary && (
            <div className="max-w-xs">
              <label htmlFor="wa-owner" className="block text-sm font-medium text-gray-700 mb-1">Owner&apos;s WhatsApp number</label>
              <input id="wa-owner" inputMode="tel" disabled={locked} value={form.ownerPhone} onChange={(e) => setForm({ ...form, ownerPhone: e.target.value })} placeholder="98765 43210" className={field} />
            </div>
          )}
        </div>
      )}

      {locked ? (
        <p className="text-xs text-gray-500">Only the owner can change these.</p>
      ) : (
        <button disabled={saving} onClick={save} className="px-4 py-2.5 bg-[#1E6FD9] hover:bg-[#1558B0] disabled:bg-[#9CC4F0] text-white font-medium rounded-lg text-sm">
          {saving ? "Saving…" : "Save WhatsApp messages"}
        </button>
      )}

      {data.recent.length > 0 && (
        <div>
          <p className="text-sm font-medium text-gray-700 mb-1">Recently sent</p>
          <ul className="divide-y border rounded-lg text-sm">
            {data.recent.map((m) => (
              <li key={m.id} className="px-3 py-2 flex flex-wrap items-center gap-x-3 gap-y-0.5">
                <span className="font-medium text-gray-900">{m.label}</span>
                <span className="text-xs text-gray-500">to {m.to} · {when(m.createdAt)}</span>
                <span className={`ml-auto text-xs font-semibold ${m.status === "SENT" ? "text-green-700" : m.status === "FAILED" ? "text-red-700" : "text-gray-500"}`}>
                  {m.status === "SENT" ? "Sent" : m.status === "FAILED" ? "Failed" : m.status === "MANUAL" ? "Sent by hand" : m.status === "SKIPPED" ? "Skipped" : "Sending"}
                </span>
                {m.status === "FAILED" && m.error && <span className="basis-full text-xs text-red-600">{m.error}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
