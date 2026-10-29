import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { GYM_TX } from "@/lib/gym-tx";
import { requireAuth, jsonError } from "@/lib/api";
import { membershipFields } from "@/lib/gym-schemas";
import { createMembership, GymError, renewStart } from "@/lib/gym";

// Renew / naya plan — chal raha plan ho toh uske khatam hone ke agle din se shuru
export async function POST(request: Request) {
  try {
    const auth = await requireAuth("billing");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const parsed = membershipFields.extend({ memberId: z.string() }).safeParse(await request.json());
    if (!parsed.success) return jsonError("Please check the plan details", 400);
    const { memberId, ...input } = parsed.data;

    const member = await db.gymMember.findFirst({ where: { id: memberId, outletId: ctx.outletId }, select: { id: true } });
    if (!member) return jsonError("Member not found", 404);
    const start = await renewStart(memberId);
    const made = await db.$transaction(async (tx) => {
      const r = await createMembership(tx, ctx, memberId, input, start);
      // Gym chhod chuka tha — wapas aa gaya
      await tx.gymMember.update({ where: { id: memberId }, data: { leftAt: null } });
      return r;
    }, GYM_TX);
    return NextResponse.json({ success: true, data: { id: made.membership.id, receiptNo: made.payment?.receiptNo ?? null } });
  } catch (error) {
    if (error instanceof GymError) return jsonError(error.message, 400);
    console.error("Gym membership POST error:", error);
    return jsonError("Something went wrong", 500);
  }
}
