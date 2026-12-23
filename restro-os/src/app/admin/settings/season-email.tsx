"use client";

import { useEffect, useState } from "react";
import { Gift } from "lucide-react";

interface Status {
  total: number;
  sent: number;
  left: number;
  live: boolean;
  configured: boolean;
  batch: number;
  startsAt: string;
  endsAt: string;
  lastSent?: number;
  lastFailed?: number;
  stopped?: string | null;
}

const day = (d: string) => new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });

// Christmas + New Year offer ka email — kitnon ko gaya, namuna apne pate pe, agla batch abhi
export function SeasonEmail() {
  const [status, setStatus] = useState<Status | null>(null);
  const [to, setTo] = useState("");
  const [busy, setBusy] = useState<"test" | "batch" | null>(null);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    fetch("/api/admin/season-email")
      .then((r) => r.json())
      .then((j) => j.success && setStatus(j.data))
      .catch(() => {});
  }, []);

  const post = async (body: object, kind: "test" | "batch") => {
    setResult(null);
    setBusy(kind);
    try {
      const j = await (await fetch("/api/admin/season-email", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })).json();
      if (!j.success) return setResult({ ok: false, text: j.error || "Could not send" });
      setStatus(j.data);
      if (kind === "test") return setResult({ ok: true, text: `Test sent to ${to}. Check the inbox (and spam) in a minute.` });
      const d = j.data as Status;
      setResult({
        ok: !d.stopped,
        text: `${d.lastSent} sent${d.lastFailed ? `, ${d.lastFailed} could not be delivered` : ""}. ${d.left} left.${d.stopped ? ` Stopped: ${d.stopped}` : ""}`,
      });
    } catch {
      setResult({ ok: false, text: "Network problem. Check the numbers above before trying again." });
    } finally {
      setBusy(null);
    }
  };

  if (!status) return null;
  const over = new Date(status.endsAt).getTime() < Date.now();

  return (
    <section className="bg-white rounded-xl border p-5 sm:p-6 mt-6 grid gap-4">
      <div>
        <h2 className="font-semibold text-[#0B2545] flex items-center gap-2">
          <Gift className="w-5 h-5 text-[#1E6FD9]" aria-hidden="true" /> Christmas + New Year offer email
        </h2>
        <p className="text-sm text-gray-500 mt-1">
          Goes to every registered owner ({status.total} people), {status.batch} a day at 10:30 AM from {day(status.startsAt)} to {day(status.endsAt)}, because
          Resend allows 100 emails a day. Nobody gets it twice.
        </p>
      </div>

      <p className="text-[15px] text-[#0B2545]">
        <b>{status.sent}</b> of {status.total} sent · <b>{status.left}</b> left
        {over ? " · the offer has ended" : status.live ? " · offer is running" : ` · starts ${day(status.startsAt)}`}
      </p>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          post({ action: "test", to }, "test");
        }}
        className="flex flex-col sm:flex-row gap-2"
      >
        <input type="email" value={to} onChange={(e) => setTo(e.target.value)} placeholder="Send a sample of the offer email to…" className="flex-1 h-11 px-3 border rounded-lg text-[15px]" required />
        <button type="submit" disabled={!!busy} className="h-11 px-5 rounded-lg bg-[#1E6FD9] hover:bg-[#1558B0] disabled:opacity-60 text-white font-semibold">
          {busy === "test" ? "Sending…" : "Send sample"}
        </button>
      </form>

      {status.live && status.left > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center gap-2">
          <button
            type="button"
            disabled={!!busy}
            onClick={() => post({ action: "batch" }, "batch")}
            className="h-11 px-5 rounded-lg border border-[#1E6FD9] text-[#1558B0] font-semibold hover:bg-[#E8F3FE] disabled:opacity-60"
          >
            {busy === "batch" ? "Sending, about 1 minute…" : `Send the next ${Math.min(status.batch, status.left)} now`}
          </button>
          <p className="text-xs text-gray-500">Only if you do not want to wait for 10:30 AM. Not more than once a day, or sign-up codes can stop for that day.</p>
        </div>
      )}

      {result && (
        <p role="alert" className={`text-sm rounded-lg px-3 py-2 ${result.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700"}`}>
          {result.text}
        </p>
      )}
    </section>
  );
}
