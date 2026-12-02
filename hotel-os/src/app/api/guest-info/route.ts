import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/api";
import { DEFAULT_EMERGENCY } from "@/lib/hotel/services";
import { clearGuestPageCache } from "@/lib/hotel/guest-cache";

// Room page pe guest ko dikhne wali jaankari — WiFi, WhatsApp, reception, review, info, emergency (har property alag)
export async function GET() {
  try {
    const auth = await requireAuth("rooms");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const [info, hotel] = await Promise.all([
      db.guestInfo.findUnique({ where: { outletId: ctx.outletId } }),
      db.restaurant.findUnique({ where: { id: ctx.restaurantId }, select: { phone: true, whatsappNumber: true, googleReviewUrl: true } }),
    ]);
    return NextResponse.json({
      success: true,
      data: {
        // Pehli baar — hotel ki details se bhar do
        wifiName: info?.wifiName ?? "",
        wifiPassword: info?.wifiPassword ?? "",
        whatsappNumber: info?.whatsappNumber ?? hotel?.whatsappNumber ?? "",
        receptionPhone: info?.receptionPhone ?? hotel?.phone ?? "",
        reviewUrl: info?.reviewUrl ?? hotel?.googleReviewUrl ?? "",
        infoText: info?.infoText ?? "",
        emergency: Array.isArray(info?.emergency) ? info.emergency : DEFAULT_EMERGENCY,
      },
    });
  } catch (error) {
    console.error("Get guest info error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const phone = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s-]/g, ""))
  .refine((v) => v === "" || /^\+?\d{3,15}$/.test(v), "Phone number looks wrong");

const schema = z.object({
  wifiName: z.string().trim().max(64),
  wifiPassword: z.string().max(64),
  whatsappNumber: z
    .string()
    .trim()
    .transform((v) => v.replace(/\D/g, "").slice(-10))
    .refine((v) => v === "" || /^[6-9]\d{9}$/.test(v), "WhatsApp number must be a 10-digit mobile number"),
  receptionPhone: phone,
  reviewUrl: z.string().trim().max(300).refine((v) => v === "" || /^https?:\/\/\S+\.\S+/i.test(v), "Review link must start with https://"),
  infoText: z.string().trim().max(2000),
  emergency: z.array(z.object({ label: z.string().trim().min(1).max(40), phone })).max(10),
});

export async function PUT(request: Request) {
  try {
    const auth = await requireAuth("rooms");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Invalid details", 400);
    const d = parsed.data;
    const data = {
      wifiName: d.wifiName || null,
      wifiPassword: d.wifiPassword || null,
      whatsappNumber: d.whatsappNumber || null,
      receptionPhone: d.receptionPhone || null,
      reviewUrl: d.reviewUrl || null,
      infoText: d.infoText || null,
      emergency: d.emergency.filter((e) => e.phone),
    };
    await db.guestInfo.upsert({ where: { outletId: ctx.outletId }, create: { outletId: ctx.outletId, ...data }, update: data });
    clearGuestPageCache(ctx.outletId); // guest ke room page ka cache turant taaza
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Save guest info error:", error);
    return jsonError("Something went wrong", 500);
  }
}
