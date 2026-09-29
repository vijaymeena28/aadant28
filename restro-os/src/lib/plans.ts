import { db } from "@/lib/db";

export type PlanCard = { id: string; displayName: string; price: number; duration: number; features: string[] };

// Plan ke features — JSON array ho toh wahi, warna description ko comma se todo
function planFeatures(features: unknown, description: string | null) {
  if (Array.isArray(features)) return features.map(String).filter(Boolean);
  return (description || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => (s.length <= 4 ? s.toUpperCase() : s.charAt(0).toUpperCase() + s.slice(1)));
}

export async function getPublicPlans(): Promise<PlanCard[]> {
  const rows = await db.plan
    .findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" } })
    .catch(() => []);
  return rows.map((p) => ({
    id: p.id,
    displayName: p.displayName,
    price: Number(p.price),
    duration: p.duration,
    features: planFeatures(p.features, p.description),
  }));
}

export function periodLabel(days: number) {
  return days === 30 ? "month" : days === 365 ? "year" : `${days} days`;
}
