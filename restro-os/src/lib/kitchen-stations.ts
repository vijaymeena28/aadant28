import type { Prisma } from "@prisma/client";

// Kitchen stations — menu category ka station ("Bar", "Tandoor"…). Khaali = main kitchen.
// KOT banate waqt har item pe station likh dete hain, taaki baad mein category badle toh purana KOT na badle.

export const MAIN_KITCHEN = "Kitchen";

// Owner ka likha naam — saaf, chhota; khaali = main kitchen
export function cleanStation(v: unknown): string | null {
  const s = String(v ?? "").replace(/\s+/g, " ").trim().slice(0, 30);
  return s ? s : null;
}

// menuItemId → station naam (category se)
export async function stationsFor(tx: Prisma.TransactionClient, menuItemIds: string[]) {
  const ids = [...new Set(menuItemIds)];
  if (!ids.length) return new Map<string, string>();
  const items = await tx.menuItem.findMany({ where: { id: { in: ids } }, select: { id: true, category: { select: { station: true } } } });
  return new Map(items.map((i) => [i.id, i.category.station || ""]));
}

export const stationLabel = (s: string) => s || MAIN_KITCHEN;

// KOT ke items station ke hisaab se — ek hi station ho toh ek parchi
export function kotByStation<T extends { station?: string | null }>(items: T[]) {
  const groups = new Map<string, T[]>();
  for (const i of items) {
    const s = i.station || "";
    groups.set(s, [...(groups.get(s) ?? []), i]);
  }
  return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b));
}
