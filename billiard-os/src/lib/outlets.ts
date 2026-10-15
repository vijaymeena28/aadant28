import { db } from "@/lib/db";

// Branches (outlets) — pehli bani branch "main" hai (purana plan isi ka).
// Har request pe DB na jaaye — 30 sec cache; branch jodne/badalne pe forgetOutlets().

export interface OutletInfo {
  id: string;
  name: string;
  isMain: boolean;
}

const TTL_MS = 30_000;
const cache = new Map<string, { at: number; list: OutletInfo[] }>();

export async function listOutlets(restaurantId: string): Promise<OutletInfo[]> {
  const hit = cache.get(restaurantId);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.list;
  const rows = await db.outlet.findMany({
    where: { restaurantId, isActive: true },
    orderBy: { createdAt: "asc" },
    select: { id: true, name: true },
  });
  const list = rows.map((o, i) => ({ id: o.id, name: o.name, isMain: i === 0 }));
  if (cache.size > 5000) cache.clear();
  cache.set(restaurantId, { at: Date.now(), list });
  return list;
}

export function forgetOutlets(restaurantId: string) {
  cache.delete(restaurantId);
}

// Kaunsi branch chalani hai: staff ko di gayi branch > session mein chuni > main
export async function resolveOutlet(restaurantId: string, opts: { assigned?: string | null; chosen?: string | null }) {
  const list = await listOutlets(restaurantId);
  const main = list[0] ?? null;
  const pick = (id?: string | null) => (id ? list.find((o) => o.id === id) ?? null : null);
  const outlet = pick(opts.assigned) ?? (opts.assigned ? main : pick(opts.chosen) ?? main);
  return { outlet, main, all: list };
}

// Customer QR ke liye — table ki branch (main hai ya nahi) ke saath
export async function outletRef(restaurantId: string, outletId: string) {
  const list = await listOutlets(restaurantId);
  const o = list.find((x) => x.id === outletId);
  return { id: outletId, isMain: o ? o.isMain : false };
}
