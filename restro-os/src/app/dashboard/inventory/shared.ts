import { toast } from "sonner";
// Inventory page ke tabs ke common types + helpers

export interface StockItem {
  id: string;
  name: string;
  unit: string;
  category: string | null;
  currentQty: number;
  lowStockLevel: number;
  avgCost: number;
  value: number;
  supplierId: string | null;
  low: boolean;
}

export interface Supplier {
  id: string;
  name: string;
  phone: string | null;
  notes: string | null;
}

export const UNIT_LABEL: Record<string, string> = { kg: "kg", g: "g", l: "litre", ml: "ml", pcs: "pcs" };

export const qtyText = (n: number, unit: string) => `${Number(n.toFixed(3))} ${UNIT_LABEL[unit] || unit}`;
export const rupees = (n: number) => `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

export const input =
  "w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#1E6FD9]";

export async function api(url: string, method = "GET", body?: object) {
  try {
    const res = await fetch(url, {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json();
    if (!data.success && method !== "GET") toast.error(data.error);
    return data;
  } catch {
    if (method !== "GET") toast.error("Something went wrong");
    return { success: false };
  }
}
