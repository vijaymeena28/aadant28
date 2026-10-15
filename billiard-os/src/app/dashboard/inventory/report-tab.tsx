"use client";

import { useCallback, useEffect, useState } from "react";
import { api, qtyText, rupees } from "./shared";

interface Report {
  salesTotal: number;
  usedCost: number;
  wastageCost: number;
  purchaseCost: number;
  foodCostPct: number | null;
  topUsed: { name: string; unit: string; qty: number; cost: number }[];
}

const RANGES = [
  { key: "today", label: "Today" },
  { key: "7d", label: "Last 7 days" },
  { key: "month", label: "Last 30 days" },
];

export function ReportTab() {
  const [range, setRange] = useState("7d");
  const [r, setR] = useState<Report | null>(null);

  const load = useCallback(async () => {
    setR(null);
    const d = await api(`/billiard/api/inventory/report?range=${range}`);
    if (d.success) setR(d.data);
  }, [range]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div>
      <div className="flex gap-2 mb-4">
        {RANGES.map((x) => (
          <button key={x.key} onClick={() => setRange(x.key)} className={`px-3 py-1.5 rounded-lg text-sm font-medium ${range === x.key ? "bg-[#1E6FD9] text-white" : "bg-white border text-gray-600"}`}>
            {x.label}
          </button>
        ))}
      </div>

      {!r ? (
        <p className="text-gray-500 py-10 text-center">Loading report...</p>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 mb-6">
            {[
              { label: "Sales (before tax)", value: rupees(r.salesTotal) },
              { label: "Stock used in orders", value: rupees(r.usedCost) },
              {
                label: "Food cost",
                value: r.foodCostPct != null ? `${r.foodCostPct}%` : "—",
                color: r.foodCostPct != null && r.foodCostPct > 40 ? "text-red-600" : "text-emerald-600",
              },
              { label: "Wastage", value: rupees(r.wastageCost), color: r.wastageCost > 0 ? "text-red-600" : "" },
              { label: "Purchases", value: rupees(r.purchaseCost) },
            ].map((c) => (
              <div key={c.label} className="bg-white rounded-xl border p-4">
                <p className="text-xs text-gray-500">{c.label}</p>
                <p className={`text-xl font-bold mt-1 ${c.color || "text-gray-900"}`}>{c.value}</p>
              </div>
            ))}
          </div>
          <p className="text-xs text-gray-500 mb-4">
            Food cost = stock used in orders ÷ sales. It needs recipes and automatic deduction to be ON. Most restaurants aim for 25–35%.
          </p>

          <h3 className="font-semibold text-gray-900 mb-2">Most used stock</h3>
          {r.topUsed.length === 0 ? (
            <p className="text-sm text-gray-500">No stock used in this period.</p>
          ) : (
            <div className="bg-white rounded-xl border divide-y">
              {r.topUsed.map((t) => (
                <div key={t.name} className="flex flex-wrap justify-between p-3 text-sm gap-2">
                  <span className="text-gray-900">{t.name}</span>
                  <span className="text-gray-600">
                    {qtyText(t.qty, t.unit)} · <b>{rupees(t.cost)}</b>
                  </span>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
