import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/api";

// Saare room rates ek saath badlo (type-wise) — pehle preview, phir apply; aakhri badlav undo ho sakta hai.
// Purani bookings ka rate un mein save hai, woh nahi badalta. Khaas din ke rate (Rate calendar) bhi nahi badalte.
// Undo record restaurant wali price_changes table mein: changes = [{ kind: "roomType", id, field, before, after }]

type Field = "baseRate" | "weekendRate" | "extraBedRate";
interface Change {
  kind: "roomType";
  id: string;
  field: Field;
  name: string;
  before: number;
  after: number;
}

const FIELD_LABEL: Record<Field, string> = { baseRate: "normal", weekendRate: "weekend", extraBedRate: "extra bed" };

const schema = z.object({
  roomTypeIds: z.array(z.string().max(100)).max(100).default([]), // khaali = saare types
  fields: z.array(z.enum(["baseRate", "weekendRate", "extraBedRate"])).min(1, "Pick which rates to change"),
  mode: z.enum(["percent", "flat"]),
  value: z.coerce.number().refine((v) => v !== 0, "Enter how much to change").refine((v) => Math.abs(v) <= 100000, "That change is too large"),
  roundTo: z.coerce.number().refine((v) => [1, 10, 50, 100].includes(v), "Pick a rounding option"),
  apply: z.boolean().default(false),
});

const newRate = (old: number, mode: "percent" | "flat", value: number, roundTo: number) => {
  const raw = mode === "percent" ? old * (1 + value / 100) : old + value;
  return Math.max(0, Math.round(raw / roundTo) * roundTo);
};

const isManager = (role: string) => role === "OWNER" || role === "MANAGER";

// Is property (outlet) ka aakhri undo ho sakne wala badlav — ek restaurant ki kai branches ho sakti hain
async function lastChange(restaurantId: string, outletId: string) {
  const [recent, types] = await Promise.all([
    db.priceChange.findMany({ where: { restaurantId, undoneAt: null }, orderBy: { createdAt: "desc" }, take: 20 }),
    db.roomType.findMany({ where: { outletId }, select: { id: true } }),
  ]);
  const mine = new Set(types.map((t) => t.id));
  return recent.find((p) => Array.isArray(p.changes) && (p.changes as { id?: string }[]).some((c) => c?.id && mine.has(c.id))) ?? null;
}

// GET — aakhri badlav (Undo dikhane ke liye)
export async function GET() {
  try {
    const auth = await requireAuth("rooms");
    if (auth.error) return auth.error;
    const last = await lastChange(auth.ctx.restaurantId, auth.ctx.outletId);
    return NextResponse.json({ success: true, data: last ? { summary: last.summary, createdAt: last.createdAt } : null });
  } catch (error) {
    console.error("Room price change load error:", error);
    return jsonError("Something went wrong", 500);
  }
}

// POST — preview (apply: false) ya lagao (apply: true). Sirf owner / manager
export async function POST(request: Request) {
  try {
    const auth = await requireAuth("rooms");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    if (!isManager(ctx.role)) return jsonError("Only the owner or a manager can change rates", 403);
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Invalid request", 400);
    const { roomTypeIds, fields, mode, value, roundTo, apply } = parsed.data;

    const types = await db.roomType.findMany({
      where: { outletId: ctx.outletId, isActive: true, ...(roomTypeIds.length ? { id: { in: roomTypeIds } } : {}) },
      orderBy: { sortOrder: "asc" },
      select: { id: true, name: true, baseRate: true, weekendRate: true, extraBedRate: true },
    });

    const changes: Change[] = [];
    for (const t of types) {
      for (const field of fields) {
        // Weekend rate khaali = normal rate hi lagta hai; use chhedo mat. Extra bed ₹0 = extra bed nahi hai.
        const cur = t[field];
        if (cur == null) continue;
        const before = Number(cur);
        if (field === "extraBedRate" && before === 0) continue;
        changes.push({ kind: "roomType", id: t.id, field, name: `${t.name} · ${FIELD_LABEL[field]}`, before, after: newRate(before, mode, value, roundTo) });
      }
    }
    const real = changes.filter((c) => c.after !== c.before);
    if (!apply) return NextResponse.json({ success: true, data: { changes: real, unchanged: changes.length - real.length } });
    if (!real.length) return jsonError("No rates would change", 400);
    if (real.some((c) => c.field === "baseRate" && c.after <= 0)) return jsonError("A room rate would become ₹0. Use a smaller decrease.", 400);

    const what = roomTypeIds.length ? types.map((t) => t.name).join(", ") : "all room types";
    const summary = `${value > 0 ? "+" : ""}${mode === "percent" ? `${value}%` : `₹${value}`} on ${what}`;
    await db.$transaction([
      ...real.map((c) => db.roomType.update({ where: { id: c.id }, data: { [c.field]: c.after } })),
      db.priceChange.create({
        data: { restaurantId: ctx.restaurantId, summary, changes: real.map(({ kind, id, field, before, after }) => ({ kind, id, field, before, after })), createdBy: ctx.userId },
      }),
    ]);
    return NextResponse.json({ success: true, data: { updated: real.length, summary } });
  } catch (error) {
    console.error("Room price change error:", error);
    return jsonError("Something went wrong", 500);
  }
}

// DELETE — aakhri badlav wapas
export async function DELETE() {
  try {
    const auth = await requireAuth("rooms");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    if (!isManager(ctx.role)) return jsonError("Only the owner or a manager can change rates", 403);
    const last = await lastChange(ctx.restaurantId, ctx.outletId);
    if (!last) return jsonError("Nothing to undo", 404);
    const changes = (last.changes as { kind: string; id: string; field: Field; before: number }[]).filter((c) => c.kind === "roomType");
    // Beech mein type delete ho gaya ho toh use chhod do
    const alive = await db.roomType.findMany({ where: { id: { in: changes.map((c) => c.id) }, outletId: ctx.outletId, isActive: true }, select: { id: true } });
    const ok = new Set(alive.map((t) => t.id));
    const todo = changes.filter((c) => ok.has(c.id) && ["baseRate", "weekendRate", "extraBedRate"].includes(c.field));
    await db.$transaction([
      ...todo.map((c) => db.roomType.update({ where: { id: c.id }, data: { [c.field]: c.before } })),
      db.priceChange.update({ where: { id: last.id }, data: { undoneAt: new Date() } }),
    ]);
    return NextResponse.json({ success: true, data: { restored: todo.length, summary: last.summary } });
  } catch (error) {
    console.error("Room price undo error:", error);
    return jsonError("Something went wrong", 500);
  }
}
