"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Bell, BellOff } from "lucide-react";
import { disablePush, enablePush, getPushSubscription, pushSupported } from "@/lib/push-client";

// Is phone / computer pe notification — roz raat ka report, nayi booking request, room service
export function PhoneAlerts() {
  const [supported, setSupported] = useState(true);
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!pushSupported()) return setSupported(false);
    getPushSubscription().then((s) => setOn(!!s)).catch(() => {});
  }, []);

  const toggle = async () => {
    setBusy(true);
    try {
      if (on) {
        await disablePush();
        setOn(false);
        toast.success("Notifications turned off on this device");
      } else {
        const r = await enablePush();
        if (!r.ok) return toast.error(r.error || "Could not turn on notifications");
        setOn(true);
        toast.success("Notifications on for this device");
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bg-white rounded-xl border p-6 mb-6">
      <h2 className="font-semibold text-gray-900 mb-1">Phone notifications</h2>
      <p className="text-xs text-gray-500 mb-3">Daily report at night, new booking requests and room service — even when the app is closed. Turn on separately on each phone or computer.</p>
      {supported ? (
        <button disabled={busy} onClick={toggle}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold ${on ? "bg-green-50 text-green-800 border border-green-200" : "bg-[#1E6FD9] text-white"}`}>
          {on ? <Bell className="w-4 h-4" aria-hidden="true" /> : <BellOff className="w-4 h-4" aria-hidden="true" />}
          {busy ? "Please wait…" : on ? "On for this device · turn off" : "Turn on for this device"}
        </button>
      ) : (
        <p className="text-sm text-gray-600">This browser does not support notifications. On iPhone, add the app to the Home Screen first.</p>
      )}
    </div>
  );
}
