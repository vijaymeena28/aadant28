import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/api";
import { addDays, nightsBetween, parseDateKey } from "@/lib/hotel";
import { nightlyRates } from "@/lib/hotel/rates";

// Rate calendar — ?roomTypeId=&month=YYYY-MM → us mahine ke har din ka rate (normal / weekend / khaas)
export async function GET(request: Request) {
  try {
    const auth = await requireAuth("rooms");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const url = new URL(request.url);
    const month = url.searchParams.get("month") || "";
    const start = parseDateKey(`${month}-01`);
    if (!start) return jsonError("Choose a month", 400);
    const type = await db.roomType.findFirst({ where: { id: url.searchParams.get("roomTypeId") || "", outletId: ctx.outletId, isActive: true }, select: { id: true } });
    if (!type) return jsonError("Room type not found", 404);
    const next = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1));
    return NextResponse.json({ success: true, data: await nightlyRates(db, type.id, start, next) });
  } catch (error) {
    console.error("Rate calendar error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const setSchema = z.object({
  roomTypeIds: z.array(z.string().min(1)).min(1, "Choose a room type").max(50),
  from: z.string(),
  to: z.string(),
  rate: z.coerce.number().positive("Enter a rate").max(500000),
  label: z.string().trim().max(40).optional(),
});

// Khaas rate lagao — from..to (dono din shamil), ek ya kai room types
export async function POST(request: Request) {
  try {
    const auth = await requireAuth("rooms");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const parsed = setSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Invalid details", 400);
    const d = parsed.data;
    const from = parseDateKey(d.from);
    const to = parseDateKey(d.to);
    if (!from || !to || to < from) return jsonError("Choose valid dates", 400);
    const days = nightsBetween(from, addDays(to, 1));
    if (days > 366) return jsonError("At most one year at a time", 400);

    const types = await db.roomType.findMany({ where: { id: { in: d.roomTypeIds }, outletId: ctx.outletId, isActive: true }, select: { id: true } });
    if (!types.length) return jsonError("Room type not found", 404);

    await db.$transaction(async (tx) => {
      for (const t of types) {
        for (let i = 0; i < days; i++) {
          const date = addDays(from, i);
          await tx.rateOverride.upsert({
            where: { roomTypeId_date: { roomTypeId: t.id, date } },
            create: { outletId: ctx.outletId, roomTypeId: t.id, date, rate: d.rate, label: d.label || null },
            update: { rate: d.rate, label: d.label || null },
          });
        }
      }
    }, { timeout: 30000 });
    return NextResponse.json({ success: true, data: { days, types: types.length } });
  } catch (error) {
    console.error("Set special rate error:", error);
    return jsonError("Something went wrong", 500);
  }
}

// Khaas rate hatao — ?roomTypeId=&from=&to=
export async function DELETE(request: Request) {
  try {
    const auth = await requireAuth("rooms");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const url = new URL(request.url);
    const from = parseDateKey(url.searchParams.get("from"));
    const to = parseDateKey(url.searchParams.get("to"));
    if (!from || !to || to < from) return jsonError("Choose valid dates", 400);
    const { count } = await db.rateOverride.deleteMany({
      where: { outletId: ctx.outletId, roomTypeId: url.searchParams.get("roomTypeId") || "", date: { gte: from, lte: to } },
    });
    return NextResponse.json({ success: true, data: { removed: count } });
  } catch (error) {
    console.error("Remove special rate error:", error);
    return jsonError("Something went wrong", 500);
  }
}
