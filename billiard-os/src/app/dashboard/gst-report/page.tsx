"use client";

import { useState } from "react";
import { Download, FileCode2, FileSpreadsheet } from "lucide-react";

// GST / CA report — mahina ya tareekh chuno, Excel download (Summary, Bills, Items)

const ist = () => new Date(Date.now() + 5.5 * 3600_000);
const pad = (n: number) => String(n).padStart(2, "0");
const lastDay = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate(); // m = 1..12

function monthRange(ym: string) {
  const [y, m] = ym.split("-").map(Number);
  const today = ist().toISOString().slice(0, 10);
  const end = `${ym}-${pad(lastDay(y, m))}`;
  return { from: `${ym}-01`, to: end > today ? today : end };
}

export default function GstReportPage() {
  const now = ist();
  const thisMonth = `${now.getUTCFullYear()}-${pad(now.getUTCMonth() + 1)}`;
  const prev = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
  const lastMonth = `${prev.getUTCFullYear()}-${pad(prev.getUTCMonth() + 1)}`;
  const [mode, setMode] = useState<"month" | "custom">("month");
  const [month, setMonth] = useState(lastMonth);
  const [from, setFrom] = useState(`${thisMonth}-01`);
  const [to, setTo] = useState(now.toISOString().slice(0, 10));
  const [error, setError] = useState("");

  const range = mode === "month" ? monthRange(month) : { from, to };

  // Seedha file download — browser khud save karta hai (Excel ya Tally XML)
  const download = (kind: "gst" | "tally" = "gst") => {
    setError("");
    if (!range.from || !range.to || range.from > range.to) return setError("Pick a valid date range");
    window.location.href = `/billiard/api/reports/${kind}?from=${range.from}&to=${range.to}`;
  };

  return (
    <div className="max-w-xl">
      <h1 className="text-2xl font-bold text-gray-900 mb-1 flex items-center gap-2">
        <FileSpreadsheet className="w-6 h-6 text-emerald-600" aria-hidden="true" /> GST report
      </h1>
      <p className="text-gray-500 mb-5">Download an Excel file for your CA — sales, CGST / SGST, every bill and dish-wise sales.</p>

      <div className="bg-white rounded-xl border p-5 sm:p-6 grid gap-4">
        <div className="grid grid-cols-2 gap-2">
          {([["month", "A month"], ["custom", "Custom dates"]] as const).map(([k, l]) => (
            <button key={k} onClick={() => setMode(k)} className={`h-10 rounded-lg border text-sm font-semibold ${mode === k ? "bg-[#E8F3FE] border-[#1E6FD9] text-[#1558B0]" : "bg-white text-gray-700"}`}>
              {l}
            </button>
          ))}
        </div>

        {mode === "month" ? (
          <label className="grid gap-1 text-sm font-medium">
            Month
            <input type="month" value={month} max={thisMonth} onChange={(e) => e.target.value && setMonth(e.target.value)} className="h-11 px-3 border rounded-lg" />
            <span className="flex gap-2 mt-1">
              <button type="button" onClick={() => setMonth(lastMonth)} className="text-xs font-semibold text-[#1E6FD9]">Last month</button>
              <button type="button" onClick={() => setMonth(thisMonth)} className="text-xs font-semibold text-[#1E6FD9]">This month</button>
            </span>
          </label>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            <label className="grid gap-1 text-sm font-medium">From<input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="h-11 px-3 border rounded-lg" /></label>
            <label className="grid gap-1 text-sm font-medium">To<input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="h-11 px-3 border rounded-lg" /></label>
          </div>
        )}

        {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
        <button onClick={() => download()} className="h-12 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold flex items-center justify-center gap-2">
          <Download className="w-5 h-5" aria-hidden="true" /> Download Excel ({range.from} to {range.to})
        </button>
        {/* Accountant ke liye — Tally mein seedha import */}
        <button onClick={() => download("tally")} className="h-11 rounded-xl border border-emerald-300 bg-white hover:bg-emerald-50 text-emerald-800 font-semibold flex items-center justify-center gap-2">
          <FileCode2 className="w-5 h-5" aria-hidden="true" /> Download for Tally (XML)
        </button>
        <p className="text-xs text-gray-500 -mt-2">In Tally: Gateway of Tally → Import → Vouchers → choose this file. Ledgers (Restaurant Sales, Output CGST / SGST, Cash, UPI Collections…) are created automatically.</p>

        <div className="text-sm text-gray-600 bg-gray-50 rounded-lg p-3">
          <p className="font-semibold text-gray-800 mb-1">The file has 3 sheets</p>
          <ul className="list-disc pl-5 space-y-0.5">
            <li><b>Summary</b> — total sales, discount, taxable value, CGST, SGST and cash / UPI / card split</li>
            <li><b>Bills</b> — every settled bill with its GST</li>
            <li><b>Items</b> — how many of each dish were sold</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
