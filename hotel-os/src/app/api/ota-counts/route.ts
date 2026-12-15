import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/api";
import { canAccess } from "@/lib/permissions";
import { dateKey, today } from "@/lib/hotel";
import { COUNT_DAYS, MAX_KEEP_BACK, checkOtaCounts, markDone, pendingCount, readBases } from "@/lib/hotel/ota-counts";
import { OTA_COUNT_SITES } from "@/lib/hotel/ota-sites";

// OTA par room ki ginti haath se — front desk ko "site pe ab ye number karo" ki list, owner/manager ki setting

// GET ?count=1 → sirf badge ki ginti (har 10 sec aata hai — sasta); warna poori list + setting
export async function GET(request: Request) {
  try {
    const auth = await requireAuth("frontdesk");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const s = await db.otaCountSetting.findUnique({ where: { outletId: ctx.outletId } });
    if (new URL(request.url).searchParams.get("count") === "1") {
      return NextResponse.json({ success: true, data: { pending: s?.enabled ? s.pending : 0 } });
    }
    const p = s?.enabled ? await checkOtaCounts(ctx.outletId) : null;
    return NextResponse.json({
      success: true,
      data: {
        settings: { enabled: !!s?.enabled, sites: s?.sites.length ? s.sites : ["BOOKING_COM"], keepBack: s?.keepBack ?? 0, days: s?.days ?? 60 },
        canEdit: canAccess(ctx.role, "rooms"),
        sites: p?.sites ?? [],
        pending: p ? pendingCount(p.sites) : 0,
        today: dateKey(p?.start ?? today()),
      },
    });
  } catch (error) {
    console.error("OTA room counts error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const settingsSchema = z.object({
  enabled: z.boolean(),
  sites: z.array(z.enum(OTA_COUNT_SITES)).max(OTA_COUNT_SITES.length),
  keepBack: z.coerce.number().int().min(0).max(MAX_KEEP_BACK),
  days: z.coerce
    .number()
    .int()
    .refine((d) => (COUNT_DAYS as readonly number[]).includes(d), "Please choose 30, 60 or 90 days"),
});

// Setting — owner / manager
export async function PUT(request: Request) {
  try {
    const auth = await requireAuth("rooms");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const parsed = settingsSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Invalid details", 400);
    const d = { ...parsed.data, sites: Array.from(new Set(parsed.data.sites)) };
    if (d.enabled && !d.sites.length) return jsonError("Please choose at least one site", 400);

    await db.$transaction(async (tx) => {
      const old = await tx.otaCountSetting.findUnique({ where: { outletId: ctx.outletId } });
      // Band ki ya site hatayi — uska purana hisaab mitao (dobara chalu ho toh pehli baar ki tarah, purana galat number na maane)
      const dropped = (old?.sites ?? []).filter((x) => !d.enabled || !d.sites.includes(x as (typeof d.sites)[number]));
      const bases = readBases(old?.bases);
      for (const x of dropped) delete bases[x as keyof typeof bases];
      if (dropped.length) await tx.otaCount.deleteMany({ where: { outletId: ctx.outletId, site: { in: dropped } } });
      const data = { enabled: d.enabled, sites: d.sites, keepBack: d.keepBack, days: d.days, bases };
      await tx.otaCountSetting.upsert({
        where: { outletId: ctx.outletId },
        create: { outletId: ctx.outletId, restaurantId: ctx.restaurantId, ...data },
        update: data,
      });
    });
    await checkOtaCounts(ctx.outletId);
    return NextResponse.json({ success: true, data: { message: d.enabled ? "Room counts are on" : "Room counts are off" } });
  } catch (error) {
    console.error("Save OTA room counts error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const doneSchema = z.object({
  site: z.enum(OTA_COUNT_SITES),
  base: z.array(z.object({ roomTypeId: z.string().min(1).max(60), count: z.number().int().min(0).max(1000) })).max(100).default([]),
  items: z
    .array(z.object({ roomTypeId: z.string().min(1).max(60), from: dateStr, to: dateStr, count: z.number().int().min(0).max(1000) }))
    .max(2000)
    .default([]),
});

// Front desk ne site pe number daal diya — "Done"
export async function POST(request: Request) {
  try {
    const auth = await requireAuth("frontdesk");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const parsed = doneSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Invalid details", 400);
    try {
      await markDone(ctx.outletId, parsed.data.site, parsed.data);
    } catch (e) {
      if (e instanceof Error && e.message === "not-enabled") return jsonError("Room counts are off for this site", 400);
      throw e;
    }
    const p = await checkOtaCounts(ctx.outletId);
    return NextResponse.json({ success: true, data: { pending: p ? pendingCount(p.sites) : 0 } });
  } catch (error) {
    console.error("OTA room count done error:", error);
    return jsonError("Something went wrong", 500);
  }
}
