import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAuth, jsonError, getOutlet } from "@/lib/api";
import { clearMenuCache } from "@/lib/menu-cache";

// Sab daam ek saath badlo — pehle preview, phir apply; aakhri badlav undo ho sakta hai

interface Change {
  kind: "item" | "variant";
  id: string;
  name: string;
  before: number;
  after: number;
}

const schema = z.object({
  categoryIds: z.array(z.string().max(100)).max(100).default([]), // khaali = poora menu
  mode: z.enum(["percent", "flat"]),
  value: z.coerce.number().refine((v) => v !== 0, "Enter how much to change").refine((v) => Math.abs(v) <= 1000, "That change is too large"),
  roundTo: z.coerce.number().refine((v) => [1, 5, 10].includes(v), "Pick a rounding option"),
  apply: z.boolean().default(false),
});

const newPrice = (old: number, mode: "percent" | "flat", value: number, roundTo: number) => {
  const raw = mode === "percent" ? old * (1 + value / 100) : old + value;
  const rounded = Math.round(raw / roundTo) * roundTo;
  return Math.max(roundTo, rounded);
};

// GET — aakhri (undo ho sakne wala) badlav
export async function GET() {
  try {
    const auth = await requireAuth("menu");
    if (auth.error) return auth.error;
    const last = await db.priceChange.findFirst({
      where: { restaurantId: auth.ctx.restaurantId, undoneAt: null },
      orderBy: { createdAt: "desc" },
      select: { id: true, summary: true, createdAt: true },
    });
    return NextResponse.json({ success: true, data: last });
  } catch (error) {
    console.error("Price change load error:", error);
    return jsonError("Something went wrong", 500);
  }
}

// POST — preview (apply: false) ya lagao (apply: true)
export async function POST(request: Request) {
  try {
    const auth = await requireAuth("menu");
    if (auth.error) return auth.error;
    const { restaurantId, userId } = auth.ctx;
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Invalid request", 400);
    const { categoryIds, mode, value, roundTo, apply } = parsed.data;
    const outlet = await getOutlet(restaurantId, auth.ctx.outletId);
    if (!outlet) return jsonError("Outlet not found", 404);

    const categories = await db.menuCategory.findMany({
      where: { outletId: outlet.id, ...(categoryIds.length ? { id: { in: categoryIds } } : {}) },
      orderBy: { sortOrder: "asc" },
      select: {
        name: true,
        items: {
          orderBy: { sortOrder: "asc" },
          select: { id: true, name: true, basePrice: true, variants: { select: { id: true, name: true, price: true } } },
        },
      },
    });

    const changes: Change[] = [];
    for (const c of categories) {
      for (const it of c.items) {
        const b = Number(it.basePrice);
        changes.push({ kind: "item", id: it.id, name: it.name, before: b, after: newPrice(b, mode, value, roundTo) });
        for (const v of it.variants) {
          const vb = Number(v.price);
          changes.push({ kind: "variant", id: v.id, name: `${it.name} (${v.name})`, before: vb, after: newPrice(vb, mode, value, roundTo) });
        }
      }
    }
    const real = changes.filter((c) => c.after !== c.before);
    if (!apply) return NextResponse.json({ success: true, data: { changes: real, unchanged: changes.length - real.length } });
    if (!real.length) return jsonError("No prices would change", 400);

    const what = categoryIds.length ? `${categories.map((c) => c.name).join(", ")}` : "the whole menu";
    const summary = `${value > 0 ? "+" : ""}${mode === "percent" ? `${value}%` : `₹${value}`} on ${what}`;
    await db.$transaction([
      ...real.map((c) =>
        c.kind === "item"
          ? db.menuItem.update({ where: { id: c.id }, data: { basePrice: c.after } })
          : db.menuVariant.update({ where: { id: c.id }, data: { price: c.after } })
      ),
      db.priceChange.create({ data: { restaurantId, summary, changes: real.map(({ kind, id, before, after }) => ({ kind, id, before, after })), createdBy: userId } }),
    ]);
    clearMenuCache(restaurantId);
    return NextResponse.json({ success: true, data: { updated: real.length, summary } });
  } catch (error) {
    console.error("Price change error:", error);
    return jsonError("Something went wrong", 500);
  }
}

// DELETE — aakhri badlav wapas
export async function DELETE() {
  try {
    const auth = await requireAuth("menu");
    if (auth.error) return auth.error;
    const { restaurantId } = auth.ctx;
    const last = await db.priceChange.findFirst({ where: { restaurantId, undoneAt: null }, orderBy: { createdAt: "desc" } });
    if (!last) return jsonError("Nothing to undo", 404);
    const changes = (Array.isArray(last.changes) ? last.changes : []) as { kind: string; id: string; before: number }[];
    // Beech mein dish delete ho gayi ho toh use chhod do. Restaurant ki koi bhi branch ho sakti hai
    // ("Menu sync" ek saath kai branches ke daam badalta hai).
    const ids = (kind: string) => changes.filter((c) => c.kind === kind).map((c) => c.id);
    const mine = { outlet: { restaurantId } };
    const [items, variants, addons] = await Promise.all([
      db.menuItem.findMany({ where: { id: { in: ids("item") }, ...mine }, select: { id: true } }),
      db.menuVariant.findMany({ where: { id: { in: ids("variant") }, menuItem: mine }, select: { id: true } }),
      db.menuAddon.findMany({ where: { id: { in: ids("addon") }, menuItem: mine }, select: { id: true } }),
    ]);
    const ok = new Set([...items.map((i) => i.id), ...variants.map((v) => v.id), ...addons.map((a) => a.id)]);
    await db.$transaction([
      ...changes
        .filter((c) => ok.has(c.id))
        .map((c) =>
          c.kind === "item"
            ? db.menuItem.update({ where: { id: c.id }, data: { basePrice: c.before } })
            : c.kind === "addon"
              ? db.menuAddon.update({ where: { id: c.id }, data: { price: c.before } })
              : db.menuVariant.update({ where: { id: c.id }, data: { price: c.before } })
        ),
      db.priceChange.update({ where: { id: last.id }, data: { undoneAt: new Date() } }),
    ]);
    clearMenuCache(restaurantId);
    return NextResponse.json({ success: true, data: { restored: ok.size, summary: last.summary } });
  } catch (error) {
    console.error("Price undo error:", error);
    return jsonError("Something went wrong", 500);
  }
}
