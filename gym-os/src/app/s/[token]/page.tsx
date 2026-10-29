"use client";

import { use, useEffect, useState } from "react";
import { CheckCircle2, LogIn, LogOut } from "lucide-react";

// Staff check-in QR (counter pe) — trainer / reception apne phone se scan → login → Check in / out.
// Owner "sirf QR se" chalu kare toh ghar se check-in nahi ho sakta.

export default function StaffQrPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const [gym, setGym] = useState<{ name: string; logo: string | null } | null>(null);
  const [me, setMe] = useState<{ name: string } | null | undefined>(undefined);
  const [err, setErr] = useState("");
  const [done, setDone] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch(`/gym/api/public/gym/staff-qr?t=${encodeURIComponent(token)}`)
      .then((r) => r.json())
      .then((j) => (j.success ? setGym(j.data) : setErr(j.error)))
      .catch(() => setErr("Could not open. Check your internet."));
    fetch("/gym/api/auth/me")
      .then((r) => r.json())
      .then((j) => setMe(j.success && j.data ? { name: j.data.name } : null))
      .catch(() => setMe(null));
  }, [token]);

  const act = async (action: "checkin" | "checkout") => {
    setBusy(true);
    setErr("");
    try {
      const r = await fetch("/gym/api/hr/attendance", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, qr: token }) });
      const j = await r.json();
      if (r.status === 401) setMe(null);
      else if (!j.success) setErr(j.error || "Something went wrong");
      else setDone(`${action === "checkin" ? "Checked in" : "Checked out"} at ${new Date().toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}`);
    } catch {
      setErr("Could not save. Check your internet.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F3F6FB] flex items-center justify-center p-5">
      <div className="bg-white rounded-2xl border p-6 w-full max-w-sm text-center">
        {gym?.logo && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={gym.logo} alt="" className="w-16 h-16 rounded-2xl object-cover mx-auto mb-2" />
        )}
        <h1 className="text-xl font-extrabold text-gray-900">{gym?.name ?? "Gym"}</h1>
        <p className="text-sm text-gray-500 mb-5">Staff attendance</p>

        {done ? (
          <>
            <CheckCircle2 className="w-14 h-14 text-emerald-500 mx-auto" />
            <p className="text-lg font-bold mt-2">{done} ✅</p>
            <p className="text-sm text-gray-500">{me?.name}</p>
          </>
        ) : me === undefined || (!gym && !err) ? (
          <div className="h-24 animate-pulse bg-gray-100 rounded-xl" />
        ) : me === null ? (
          <>
            <p className="text-sm text-gray-600 mb-3">Log in with your staff email to mark your attendance.</p>
            <a href={`/gym/login?next=${encodeURIComponent(`/s/${token}`)}`} className="block w-full py-3 rounded-xl bg-[#1E6FD9] text-white font-bold">Staff login</a>
          </>
        ) : gym ? (
          <>
            <p className="text-sm text-gray-700 mb-4">Hi <b>{me.name.split(" ")[0]}</b> 👋</p>
            <div className="grid grid-cols-2 gap-2">
              <button disabled={busy} onClick={() => act("checkin")} className="py-4 rounded-xl bg-emerald-600 text-white font-bold disabled:opacity-50"><LogIn className="w-5 h-5 mx-auto mb-1" />Check in</button>
              <button disabled={busy} onClick={() => act("checkout")} className="py-4 rounded-xl bg-[#1E6FD9] text-white font-bold disabled:opacity-50"><LogOut className="w-5 h-5 mx-auto mb-1" />Check out</button>
            </div>
          </>
        ) : null}
        {err && <p className="text-sm text-red-600 mt-3">{err}</p>}
        <a href="/gym/dashboard" className="block text-xs text-gray-400 mt-5">Open my dashboard →</a>
      </div>
    </div>
  );
}
