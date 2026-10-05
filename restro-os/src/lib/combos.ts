import { db } from "@/lib/db";

// Smart combo sujhav — pichhle 60 din mein kaunsi 2–3 dishes ek hi table (session) pe baar-baar saath aayi.
// Combo = ek MenuItem jiska comboOf mein andar ki dishes; daam alag-alag se ~10% kam (₹..9 pe khatam).

const DAY_MS = 86_400_000;
const MIN_SESSIONS = 3; // kam se kam itni tables pe saath aaye
const MIN_SHARE = 0.05; // aur kul tables ka 5%+

export interface ComboPart {
  menuItemId: string;
  name: string;
  qty: number;
  price: number; // ek ka daam (combo banate waqt)
}

export interface ComboIdea {
  key: string;
  parts: ComboPart[];
  sessions: number;
  sharePct: number;
  fullPrice: number;
  suggestedPrice: number;
  name: string;
}

// ₹329 → ~10% kam, ₹9 pe khatam (₹299)
export function suggestComboPrice(full: number) {
  const target = Math.round((full * 0.9) / 10) * 10 - 1;
  return Math.max(1, Math.min(target, Math.floor(full) - 1));
}

export function comboPartsText(parts: { name: string; qty: number }[]) {
  return parts.map((p) => `${p.qty}× ${p.name}`).join(", ");
}

// comboOf JSON → parts (galat data ho toh khaali)
export function readComboParts(v: unknown): ComboPart[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((p) => p && typeof p.menuItemId === "string" && typeof p.name === "string")
    .map((p) => ({ menuItemId: p.menuItemId, name: p.name, qty: Math.max(1, Math.round(Number(p.qty) || 1)), price: Number(p.price) || 0 }));
}

export async function getComboIdeas(restaurantId: string, outletId: string): Promise<ComboIdea[]> {
  const since = new Date(Date.now() - 60 * DAY_MS);
  const [rows, menu] = await Promise.all([
    db.$queryRaw<{ sessionId: string; menuItemId: string; qty: number }[]>`
      SELECT o."sessionId", i."menuItemId", SUM(i.quantity)::int AS qty
      FROM order_items i JOIN orders o ON o.id = i."orderId"
      WHERE o."restaurantId" = ${restaurantId} AND o."createdAt" >= ${since}
        AND o.status NOT IN ('CANCELLED', 'AWAITING_PAYMENT')
      GROUP BY 1, 2`,
    db.menuItem.findMany({
      where: { outletId, isAvailable: true, category: { isActive: true } },
      select: { id: true, name: true, basePrice: true, comboOf: true, variants: { select: { id: true } } },
    }),
  ]);

  // Sirf saadi dishes (combo nahi, size/variant wali nahi — unka daam pakka nahi)
  const usable = new Map(menu.filter((m) => !m.comboOf && m.variants.length === 0).map((m) => [m.id, m]));
  const existing = new Set(
    menu.filter((m) => m.comboOf).map((m) => readComboParts(m.comboOf).map((p) => p.menuItemId).sort().join("+"))
  );

  const dishes = new Map(Array.from(usable, ([id, m]) => [id, { name: m.name, price: Number(m.basePrice) }]));
  return findCombos(rows, dishes, existing);
}

// Pure hisaab (test ho sake): order rows → combo ideas
export function findCombos(
  rows: { sessionId: string; menuItemId: string; qty: number }[],
  usable: Map<string, { name: string; price: number }>,
  existing: Set<string>
): ComboIdea[] {
  // Session → dishes (qty)
  const sessions = new Map<string, Map<string, number>>();
  for (const r of rows) {
    if (!usable.has(r.menuItemId)) continue;
    const s = sessions.get(r.sessionId) ?? new Map<string, number>();
    s.set(r.menuItemId, Number(r.qty));
    sessions.set(r.sessionId, s);
  }
  const totalSessions = sessions.size;
  if (totalSessions === 0) return [];

  // 2 aur 3 dishes ke jode ginna (session mein max 12 dishes tak — warna bahut jode)
  const counts = new Map<string, { ids: string[]; n: number; qty: number[][] }>();
  for (const s of Array.from(sessions.values())) {
    const ids = Array.from(s.keys()).sort().slice(0, 12);
    const add = (set: string[]) => {
      const key = set.join("+");
      const e = counts.get(key) ?? { ids: set, n: 0, qty: set.map(() => [] as number[]) };
      e.n++;
      set.forEach((id, k) => e.qty[k].push(s.get(id) ?? 1));
      counts.set(key, e);
    };
    for (let a = 0; a < ids.length; a++)
      for (let b = a + 1; b < ids.length; b++) {
        add([ids[a], ids[b]]);
        for (let c = b + 1; c < ids.length; c++) add([ids[a], ids[b], ids[c]]);
      }
  }

  const median = (xs: number[]) => {
    const s = xs.slice().sort((x, y) => x - y);
    return s[Math.floor(s.length / 2)] ?? 1;
  };

  const existingSets = Array.from(existing, (k) => k.split("+"));
  const ideas: ComboIdea[] = [];
  const candidates = Array.from(counts.entries())
    // Pehle se bane combo ya uske hisse dobara nahi
    .filter(([, e]) => e.n >= MIN_SESSIONS && e.n / totalSessions >= MIN_SHARE && !existingSets.some((set) => e.ids.every((id) => set.includes(id))))
    // 3 dishes wale ko thodi badhat — bada combo, bada bill
    .sort((x, y) => y[1].n * (y[1].ids.length === 3 ? 1.15 : 1) - x[1].n * (x[1].ids.length === 3 ? 1.15 : 1));

  for (const [key, e] of candidates) {
    // Pehle chune combo ka hissa (2 dishes jo kisi 3 wale mein aa chuki) dobara nahi
    if (ideas.some((i) => e.ids.every((id) => i.parts.some((p) => p.menuItemId === id)))) continue;
    // Mehngi (main) dish pehle — "Paneer Tikka + Lassi + Roti"
    const parts = e.ids
      .map((id, k) => {
        const m = usable.get(id)!;
        return { menuItemId: id, name: m.name, qty: Math.min(4, Math.max(1, median(e.qty[k]))), price: m.price };
      })
      .sort((a, b) => b.price - a.price);
    const fullPrice = parts.reduce((a, p) => a + p.price * p.qty, 0);
    if (fullPrice < 50) continue;
    ideas.push({
      key,
      parts,
      sessions: e.n,
      sharePct: Math.round((e.n / totalSessions) * 100),
      fullPrice,
      suggestedPrice: suggestComboPrice(fullPrice),
      name: parts.map((p) => p.name).join(" + ") + " Combo",
    });
    if (ideas.length >= 5) break;
  }
  return ideas;
}
