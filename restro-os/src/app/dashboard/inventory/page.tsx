"use client";

import { useCallback, useEffect, useState } from "react";
import { api, rupees, type StockItem, type Supplier } from "./shared";
import { StockTab } from "./stock-tab";
import { RecipesTab } from "./recipes-tab";
import { SuppliersTab } from "./suppliers-tab";
import { ReportTab } from "./report-tab";
import { DishProfitTab } from "./dish-profit-tab";
import { PageSkeleton } from "../page-skeleton";
import { BarChart3, CookingPot, IndianRupee, Package, Truck } from "lucide-react";
import { peekCache, putCache } from "@/lib/page-cache";

interface Settings {
  autoDeduct: boolean;
  deductAt: "KITCHEN" | "BILL";
}

export default function InventoryPage() {
  const [tab, setTab] = useState("stock");
  // Pichhli baar ka stock turant (isi tab mein), naya peeche se
  const [cached] = useState(() => peekCache<{ items: StockItem[]; suppliers: Supplier[]; settings: Settings; canManage: boolean; stockValue: number }>("inventory"));
  const [items, setItems] = useState<StockItem[]>(cached?.items ?? []);
  const [suppliers, setSuppliers] = useState<Supplier[]>(cached?.suppliers ?? []);
  const [settings, setSettings] = useState<Settings>(cached?.settings ?? { autoDeduct: false, deductAt: "KITCHEN" });
  const [canManage, setCanManage] = useState(cached?.canManage ?? false);
  const [stockValue, setStockValue] = useState(cached?.stockValue ?? 0);
  const [loading, setLoading] = useState(!cached);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const d = await api("/api/inventory");
    if (d.success) {
      setItems(d.data.items);
      setSuppliers(d.data.suppliers);
      setSettings(d.data.settings);
      setCanManage(d.data.canManage);
      setStockValue(d.data.stockValue);
      putCache("inventory", d.data);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const saveSettings = async (patch: Partial<Settings>) => {
    setSaving(true);
    const d = await api("/api/inventory", "PATCH", patch);
    setSaving(false);
    if (d.success) setSettings(d.data);
  };

  if (loading) return <PageSkeleton />;

  const tabs = [
    { key: "stock", label: "Stock", icon: Package },
    ...(canManage
      ? [
          { key: "recipes", label: "Recipes", icon: CookingPot },
          { key: "suppliers", label: "Suppliers", icon: Truck },
          { key: "report", label: "Reports", icon: BarChart3 },
          { key: "profit", label: "Dish profit", icon: IndianRupee },
        ]
      : []),
  ];

  return (
    <div className="max-w-6xl">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Inventory</h1>
          <p className="text-gray-500 text-sm">
            {items.length} items · Stock value {rupees(stockValue)}
          </p>
        </div>
      </div>

      {canManage && (
        <div className="bg-white rounded-xl border p-4 mb-5 flex flex-col md:flex-row md:items-center gap-4 md:gap-8">
          <label className="flex items-center gap-3 cursor-pointer">
            <button
              onClick={() => saveSettings({ autoDeduct: !settings.autoDeduct })}
              disabled={saving}
              className={`relative w-12 h-7 rounded-full transition shrink-0 ${settings.autoDeduct ? "bg-green-500" : "bg-gray-300"}`}
              aria-pressed={settings.autoDeduct}
              aria-label="Automatic stock deduction"
            >
              <span className={`absolute top-1 w-5 h-5 bg-white rounded-full shadow transition-all ${settings.autoDeduct ? "left-6" : "left-1"}`} />
            </button>
            <span>
              <span className="block text-sm font-semibold text-gray-900">Deduct stock automatically from recipes</span>
              <span className="block text-xs text-gray-500">{settings.autoDeduct ? "ON — dishes with a recipe reduce stock" : "OFF — record stock by hand only"}</span>
            </span>
          </label>
          {settings.autoDeduct && (
            <div className="flex items-center gap-2 text-sm">
              <span className="text-gray-600">Deduct when:</span>
              {(
                [
                  ["KITCHEN", "Order goes to kitchen"],
                  ["BILL", "Bill is settled"],
                ] as const
              ).map(([k, l]) => (
                <button
                  key={k}
                  onClick={() => saveSettings({ deductAt: k })}
                  disabled={saving}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-medium ${settings.deductAt === k ? "bg-[#1E6FD9] text-white border-[#1E6FD9]" : "bg-white"}`}
                >
                  {l}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="flex gap-2 mb-5 overflow-x-auto" style={{ scrollbarWidth: "none" }}>
        {tabs.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`whitespace-nowrap px-4 py-2 rounded-lg text-sm font-medium ${tab === t.key ? "bg-[#1E6FD9] text-white" : "bg-white border text-gray-600"}`}
          >
            <t.icon className="w-4 h-4" aria-hidden="true" /> {t.label}
          </button>
        ))}
      </div>

      {tab === "stock" && <StockTab items={items} suppliers={suppliers} canManage={canManage} reload={load} />}
      {tab === "recipes" && <RecipesTab items={items} canManage={canManage} />}
      {tab === "suppliers" && <SuppliersTab suppliers={suppliers} canManage={canManage} reload={load} />}
      {tab === "report" && <ReportTab />}
      {tab === "profit" && <DishProfitTab onOpenRecipes={() => setTab("recipes")} />}
    </div>
  );
}
