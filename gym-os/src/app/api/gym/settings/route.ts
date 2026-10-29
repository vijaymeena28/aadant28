import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAuth, jsonError } from "@/lib/api";
import { gymSettings, newToken } from "@/lib/gym";

// Gym settings — counter QR, reminder/risk din, social links, Google review, timings
export async function GET() {
  try {
    const auth = await requireAuth("settings");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const [s0, restaurant, pay] = await Promise.all([
      gymSettings(ctx.restaurantId),
      db.restaurant.findUnique({
        where: { id: ctx.restaurantId },
        select: { name: true, slug: true, phone: true, address: true, city: true, googleReviewUrl: true, instagramUrl: true, facebookUrl: true, whatsappNumber: true },
      }),
      db.paymentSettings.findUnique({ where: { restaurantId: ctx.restaurantId }, select: { upiEnabled: true, upiId: true } }),
    ]);
    // Staff check-in QR ka token — pehli baar yahin banta hai
    const settings = s0.staffToken ? s0 : await db.gymSettings.update({ where: { restaurantId: ctx.restaurantId }, data: { staffToken: newToken() } });
    return NextResponse.json({ success: true, data: { settings, restaurant, upiId: pay?.upiEnabled ? pay.upiId : null } });
  } catch (error) {
    console.error("Gym settings GET error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const url = z.string().trim().max(300).url().nullable().optional().or(z.literal(""));
const schema = z.object({
  reminderDays: z.number().int().min(1).max(60).optional(),
  riskDays: z.number().int().min(2).max(60).optional(),
  qrCheckIn: z.boolean().optional(),
  allowExpiredEntry: z.boolean().optional(),
  youtubeUrl: url,
  whatsappGroupUrl: url,
  timings: z.string().max(100).nullable().optional(),
  referralReward: z.string().max(150).nullable().optional(),
  renewalOffer: z.string().max(150).nullable().optional(),
  // Renewal reminder ke din — pehle (0 = usi din) aur baad mein
  remindBefore: z.array(z.number().int().min(0).max(60)).max(6).optional(),
  remindAfter: z.array(z.number().int().min(1).max(365)).max(6).optional(),
  remindText: z.string().max(600).nullable().optional(),
  remindTextAfter: z.string().max(600).nullable().optional(),
  reportHour: z.number().int().min(0).max(23).nullable().optional(),
  googleReviewUrl: url,
  instagramUrl: url,
  facebookUrl: url,
  whatsappNumber: z.string().max(15).nullable().optional(),
  // Purana QR band, naya banao (kisi ne photo le li ho)
  newCounterToken: z.boolean().optional(),
  newStaffToken: z.boolean().optional(),
  // Staff sirf counter ka Staff QR scan karke check-in kar sake
  staffQrOnly: z.boolean().optional(),
});

export async function PATCH(request: Request) {
  try {
    const auth = await requireAuth("settings");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.path.join(".") + ": please check this value", 400);
    const { googleReviewUrl, instagramUrl, facebookUrl, whatsappNumber, newCounterToken, newStaffToken, ...gym } = parsed.data;
    const blank = (v: string | null | undefined) => (v === undefined ? undefined : v || null);
    await gymSettings(ctx.restaurantId);
    await db.$transaction([
      db.gymSettings.update({
        where: { restaurantId: ctx.restaurantId },
        data: {
          ...gym,
          youtubeUrl: blank(gym.youtubeUrl),
          whatsappGroupUrl: blank(gym.whatsappGroupUrl),
          remindText: blank(gym.remindText),
          remindTextAfter: blank(gym.remindTextAfter),
          // Dohraav hatao, bade se chhota
          ...(gym.remindBefore ? { remindBefore: [...new Set(gym.remindBefore)].sort((a, b) => b - a) } : {}),
          ...(gym.remindAfter ? { remindAfter: [...new Set(gym.remindAfter)].sort((a, b) => a - b) } : {}),
          ...(newCounterToken ? { counterToken: newToken() } : {}),
          ...(newStaffToken ? { staffToken: newToken() } : {}),
        },
      }),
      db.restaurant.update({
        where: { id: ctx.restaurantId },
        data: {
          googleReviewUrl: blank(googleReviewUrl),
          instagramUrl: blank(instagramUrl),
          facebookUrl: blank(facebookUrl),
          whatsappNumber: whatsappNumber === undefined ? undefined : whatsappNumber?.replace(/\D/g, "").slice(-10) || null,
        },
      }),
    ]);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Gym settings PATCH error:", error);
    return jsonError("Something went wrong", 500);
  }
}
