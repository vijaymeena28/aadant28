import { NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/api";
import { hourlySetting } from "@/lib/hotel/hourly";
import { readRates } from "@/lib/hotel/hourly-calc";

// Ghante wale stay ki setting — chalu / band, room type ke hisaab se rate, chhoot ke minute.
// GET: front desk bhi (Bookings page ka button, form). PUT: sirf owner / manager (rooms).
export async function GET() {
  try {
    const auth = await requireAuth("frontdesk");
    if (auth.error) return auth.error;
    return NextResponse.json({ success: true, data: await hourlySetting(auth.ctx.outletId) });
  } catch (error) {
    console.error("Hourly settings error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const putSchema = z.object({
  enabled: z.boolean(),
  rates: z.record(z.string(), z.record(z.string(), z.union([z.number(), z.string(), z.null()]))),
  graceMinutes: z.coerce.number().int().min(0, "Grace minutes cannot be negative").max(60, "Grace can be at most 60 minutes"),
});

export async function PUT(request: Request) {
  try {
    const auth = await requireAuth("rooms");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const parsed = putSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Invalid details", 400);
    const d = parsed.data;

    // Sirf is branch ke room types; galat number chupchaap nahi — batao
    const types = await db.roomType.findMany({ where: { outletId: ctx.outletId, isActive: true }, select: { id: true, name: true } });
    for (const [typeId, slabs] of Object.entries(d.rates)) {
      const t = types.find((x) => x.id === typeId);
      if (!t) continue;
      for (const v of Object.values(slabs)) {
        if (v === null || v === "") continue;
        const n = Number(v);
        if (!Number.isFinite(n) || n < 0 || n > 500000) return jsonError(`${t.name}: enter a valid rate`, 400);
      }
    }
    const rates = readRates(Object.fromEntries(Object.entries(d.rates).filter(([id]) => types.some((t) => t.id === id))));
    if (d.enabled && !Object.values(rates).some((r) => Object.keys(r).length > 0)) {
      return jsonError("Add at least one hourly rate before turning hourly stays on", 400);
    }

    const data = { enabled: d.enabled, rates: rates as Prisma.InputJsonValue, graceMinutes: d.graceMinutes };
    await db.hourlySetting.upsert({
      where: { outletId: ctx.outletId },
      create: { outletId: ctx.outletId, restaurantId: ctx.restaurantId, ...data },
      update: data,
    });
    return NextResponse.json({ success: true, data: await hourlySetting(ctx.outletId) });
  } catch (error) {
    console.error("Save hourly settings error:", error);
    return jsonError("Something went wrong", 500);
  }
}
