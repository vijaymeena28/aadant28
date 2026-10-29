import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAuth, jsonError } from "@/lib/api";
import { canAccess } from "@/lib/permissions";
import { dueReminders } from "@/lib/gym-reminders";
import { todayDate } from "@/lib/gym";

// Aaj ke renewal reminders — staff ek-ek tap mein WhatsApp bhejta hai (owner ke apne WhatsApp se, free).
// POST = "bhej diya" mark (kal wahi dobara na aaye).

export async function GET() {
  try {
    const auth = await requireAuth("members");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const [{ rows, settings }, restaurant, sentToday] = await Promise.all([
      dueReminders(ctx.restaurantId, ctx.outletId),
      db.restaurant.findUnique({ where: { id: ctx.restaurantId }, select: { name: true } }),
      db.gymReminder.count({ where: { outletId: ctx.outletId, channel: "WHATSAPP", createdAt: { gte: new Date(todayDate().getTime() - 5.5 * 3600000) } } }),
    ]);
    return NextResponse.json({
      success: true,
      data: {
        rows,
        gymName: restaurant?.name ?? "our gym",
        sentToday,
        canEdit: canAccess(ctx.role, "settings", ctx.access),
        settings: {
          remindBefore: settings.remindBefore,
          remindAfter: settings.remindAfter,
          remindText: settings.remindText,
          remindTextAfter: settings.remindTextAfter,
          renewalOffer: settings.renewalOffer,
        },
      },
    });
  } catch (error) {
    console.error("Gym reminders GET error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const postSchema = z.object({ membershipId: z.string(), offset: z.number().int().min(-400).max(400), undo: z.boolean().optional() });

export async function POST(request: Request) {
  try {
    const auth = await requireAuth("members");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const parsed = postSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError("Invalid data", 400);
    const b = parsed.data;
    const ms = await db.gymMembership.findFirst({ where: { id: b.membershipId, outletId: ctx.outletId }, select: { id: true, memberId: true } });
    if (!ms) return jsonError("Plan not found", 404);
    if (b.undo) {
      await db.gymReminder.deleteMany({ where: { membershipId: ms.id, offset: b.offset, channel: "WHATSAPP" } });
    } else {
      await db.gymReminder.createMany({
        data: [{ restaurantId: ctx.restaurantId, outletId: ctx.outletId, memberId: ms.memberId, membershipId: ms.id, offset: b.offset, channel: "WHATSAPP", sentById: ctx.userId }],
        skipDuplicates: true,
      });
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Gym reminders POST error:", error);
    return jsonError("Something went wrong", 500);
  }
}
