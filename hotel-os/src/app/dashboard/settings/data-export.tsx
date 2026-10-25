"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Download } from "lucide-react";

// "Download your data" — owner ka poora data ek Excel mein (Settings ke neeche)
const pad = (n: number) => String(n).padStart(2, "0");
const day = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

// future = aage ki tareekh bhi (hotel ki aane wali bookings)
export function DataExportCard({ api = "/api/export", what, future = false }: { api?: string; what: string; future?: boolean }) {
  const now = new Date();
  const [from, setFrom] = useState(day(new Date(now.getFullYear(), now.getMonth(), 1)));
  const [to, setTo] = useState(day(now));
  const [busy, setBusy] = useState(false);

  const download = async () => {
    if (!from || !to || from > to) return toast.error("Pick a valid date range");
    setBusy(true);
    try {
      const res = await fetch(`${api}?from=${from}&to=${to}`);
      if (!res.ok || !res.headers.get("Content-Type")?.includes("spreadsheet")) {
        const j = await res.json().catch(() => null);
        throw new Error(j?.error || "Could not create the file");
      }
      const name = /filename="([^"]+)"/.exec(res.headers.get("Content-Disposition") || "")?.[1] || `AADANT28-data-${from}-to-${to}.xlsx`;
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      toast.success("Downloaded");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not create the file");
    } finally {
      setBusy(false);
    }
  };

  const input = "w-full px-4 py-2.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#1E6FD9]";
  return (
    <div className="bg-white rounded-xl border p-6 space-y-4 mb-6">
      <div>
        <h2 className="font-semibold text-gray-900">Download your data</h2>
        <p className="text-sm text-gray-500 mt-1">Your data is yours. Get everything in one Excel file — {what}. Only the owner can download this.</p>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <span className="block text-sm font-medium text-gray-700 mb-1">From</span>
          <input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} className={input} />
        </label>
        <label className="block">
          <span className="block text-sm font-medium text-gray-700 mb-1">To</span>
          <input type="date" value={to} min={from} max={future ? undefined : day(now)} onChange={(e) => setTo(e.target.value)} className={input} />
        </label>
      </div>
      <p className="text-xs text-gray-500">The dates apply to bills and bookings (up to one year at a time). Lists like customers and menu are always complete.</p>
      <button onClick={download} disabled={busy}
        className="h-11 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-semibold inline-flex items-center gap-2">
        <Download className="w-4 h-4" aria-hidden="true" />
        {busy ? "Preparing file…" : "Download Excel"}
      </button>
    </div>
  );
}
