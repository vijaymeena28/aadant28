"use client";

import { Fragment, useCallback, useEffect, useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { api, qtyText, rupees } from "./shared";

interface Row {
  id: string;
  name: string;
  category: string;
  price: number;
  missingRate: boolean;
  cost: number;
  profit: number;
  profitPct: number | null;
  recipe: { name: string; unit: string; qty: number; cost: number }[];
  sold: number;
  revenue: number;
  totalProfit: number;
}
interface Data {
  summary: { revenue: number; cost: number; profit: number; foodCostPct: number | null; dishes: number; withRecipe: number; uncostedRevenue: number };
  rows: Row[];
  noRecipe: { id: string; name: string; category: string; sold: number; revenue: number }[];
}

const RANGES = [
  { key: "today", label: "Today" },
  { key: "7d", label: "Last 7 days" },
  { key: "month", label: "Last 30 days" },
];

// Munafa % ka rang — 65%+ achha, 50-65 theek, usse kam dhyan do
const pctColor = (p: number | null) => (p == null ? "text-gray-500" : p >= 65 ? "text-emerald-700" : p >= 50 ? "text-amber-700" : "text-red-600");

// Har dish ka kharcha aur munafa — recipe × stock ka average khareed rate
export function DishProfitTab({ onOpenRecipes }: { onOpenRecipes: () => void }) {
  const [range, setRange] = useState("7d");
  const [d, setD] = useState<Data | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  const load = useCallback(async () => {
    setD(null);
    const r = await api(`/api/inventory/dish-profit?range=${range}`);
    if (r.success) setD(r.data);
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

      {!d ? (
        <p className="text-gray-500 py-10 text-center">Loading...</p>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-3">
            {[
              { label: "Sales of costed dishes", value: rupees(d.summary.revenue) },
              { label: "Ingredient cost", value: rupees(d.summary.cost) },
              { label: "Profit on food", value: rupees(d.summary.profit), color: d.summary.profit >= 0 ? "text-emerald-700" : "text-red-600" },
              { label: "Food cost", value: d.summary.foodCostPct != null ? `${d.summary.foodCostPct}%` : "—", color: d.summary.foodCostPct != null && d.summary.foodCostPct > 35 ? "text-red-600" : "text-emerald-700" },
            ].map((c) => (
              <div key={c.label} className="bg-white rounded-xl border p-4">
                <p className="text-xs text-gray-500">{c.label}</p>
                <p className={`text-xl font-bold mt-1 ${c.color || "text-gray-900"}`}>{c.value}</p>
              </div>
            ))}
          </div>
          <p className="text-xs text-gray-500 mb-5">
            Cost of one plate = recipe × the average price you paid for each stock item. Rent, salary and gas are not included.
            {d.summary.uncostedRevenue > 0 && <> Sales of {rupees(d.summary.uncostedRevenue)} are from dishes without a recipe, so they are not counted above.</>}
          </p>

          <h3 className="font-semibold text-gray-900 mb-2">Dishes — lowest profit first</h3>
          {d.rows.length === 0 ? (
            <div className="bg-white rounded-xl border p-6 text-sm text-gray-600">
              No dish has a recipe yet. Add recipes to see the cost and profit of each dish.{" "}
              <button onClick={onOpenRecipes} className="text-[#1E6FD9] font-medium underline">Add recipes</button>
            </div>
          ) : (
            <div className="bg-white rounded-xl border overflow-x-auto mb-6">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 border-b text-left text-gray-600">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Dish</th>
                    <th className="px-3 py-2 font-semibold text-right">Price</th>
                    <th className="px-3 py-2 font-semibold text-right">Cost</th>
                    <th className="px-3 py-2 font-semibold text-right">Profit / plate</th>
                    <th className="px-3 py-2 font-semibold text-right">Sold</th>
                    <th className="px-3 py-2 font-semibold text-right">Profit made</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {d.rows.map((r) => (
                    <Fragment key={r.id}>
                      <tr className="hover:bg-gray-50 cursor-pointer" onClick={() => setOpen(open === r.id ? null : r.id)} aria-expanded={open === r.id}>
                        <td className="px-3 py-2">
                          <span className="inline-flex items-center gap-1 font-medium text-gray-900">
                            {open === r.id ? <ChevronDown className="w-4 h-4" aria-hidden="true" /> : <ChevronRight className="w-4 h-4" aria-hidden="true" />}
                            {r.name}
                          </span>
                          <span className="block text-xs text-gray-500 ml-5">{r.category}{r.missingRate ? " · some stock has no price yet" : ""}</span>
                        </td>
                        <td className="px-3 py-2 text-right">{rupees(r.price)}</td>
                        <td className="px-3 py-2 text-right">{rupees(r.cost)}</td>
                        <td className={`px-3 py-2 text-right font-semibold ${pctColor(r.profitPct)}`}>
                          {rupees(r.profit)}
                          {r.profitPct != null && <span className="block text-xs font-medium">{r.profitPct}%</span>}
                        </td>
                        <td className="px-3 py-2 text-right">{r.sold}</td>
                        <td className="px-3 py-2 text-right font-medium">{r.sold ? rupees(r.totalProfit) : "—"}</td>
                      </tr>
                      {open === r.id && (
                        <tr className="bg-gray-50">
                          <td colSpan={6} className="px-8 py-2 text-xs text-gray-700">
                            {r.recipe.map((l) => (
                              <span key={l.name} className="inline-block mr-4">
                                {l.name}: {qtyText(l.qty, l.unit)} = <b>{rupees(l.cost)}</b>
                              </span>
                            ))}
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {d.noRecipe.length > 0 && (
            <>
              <h3 className="font-semibold text-gray-900 mb-1">No recipe yet ({d.noRecipe.length})</h3>
              <p className="text-xs text-gray-500 mb-2">
                Add a recipe to know their cost. Best-selling first.{" "}
                <button onClick={onOpenRecipes} className="text-[#1E6FD9] font-medium underline">Add recipes</button>
              </p>
              <div className="bg-white rounded-xl border divide-y">
                {d.noRecipe.slice(0, 30).map((r) => (
                  <div key={r.id} className="flex flex-wrap justify-between gap-2 p-3 text-sm">
                    <span>
                      <span className="text-gray-900">{r.name}</span> <span className="text-xs text-gray-500">{r.category}</span>
                    </span>
                    <span className="text-gray-600">{r.sold ? `${r.sold} sold · ${rupees(r.revenue)}` : "Not sold in this period"}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
