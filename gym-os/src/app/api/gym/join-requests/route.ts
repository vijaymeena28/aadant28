import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { GYM_TX } from "@/lib/gym-tx";
import { requireAuth, jsonError } from "@/lib/api";
import { canAccess } from "@/lib/permissions";
import { deletePhotos } from "@/lib/photo-store";
import { createMembership, dayDate, GymError, newPin, newToken, nextMemberNo, num, todayDate } from "@/lib/gym";

// QR / join page se aayi membership requests — Accept = member + plan (+ payment), Reject = reason ke saath

export async function GET() {
  try {
    const auth = await requireAuth("members");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const [pending, recent] = await Promise.all([
      db.gymJoinRequest.findMany({ where: { outletId: ctx.outletId, status: "PENDING" }, orderBy: { createdAt: "desc" }, take: 200 }),
      db.gymJoinRequest.findMany({
        where: { outletId: ctx.outletId, status: { not: "PENDING" } },
        orderBy: { decidedAt: "desc" },
        take: 30,
        select: { id: true, name: true, phone: true, planName: true, amount: true, status: true, reason: true, memberId: true, decidedAt: true },
      }),
    ]);
    const showMoney = canAccess(ctx.role, "billing", ctx.access);
    return NextResponse.json({
      success: true,
      data: {
        pending: pending.map((r) => ({ ...r, amount: num(r.amount), utr: showMoney ? r.utr : null })),
        recent: recent.map((r) => ({ ...r, amount: num(r.amount) })),
        showMoney,
      },
    });
  } catch (error) {
    console.error("Gym join requests GET error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const patchSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("accept"),
    id: z.string(),
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    // Abhi kitna paisa pakka aaya (UPI dekh liya / desk pe cash liya); 0 = baad mein
    payAmount: z.number().min(0).max(10_000_000).default(0),
    payMethod: z.enum(["CASH", "UPI", "CARD", "BANK"]).default("UPI"),
    utr: z.string().trim().max(40).nullable().optional(),
  }),
  z.object({ action: z.literal("reject"), id: z.string(), reason: z.string().trim().max(200).optional() }),
]);

export async function PATCH(request: Request) {
  try {
    const auth = await requireAuth("members");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const parsed = patchSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Please check the details", 400);
    const b = parsed.data;

    if (b.action === "reject") {
      const r = await db.gymJoinRequest.findFirst({ where: { id: b.id, outletId: ctx.outletId }, select: { photo: true } });
      const res = await db.gymJoinRequest.updateMany({
        where: { id: b.id, outletId: ctx.outletId, status: "PENDING" },
        data: { status: "REJECTED", reason: b.reason || null, decidedById: ctx.userId, decidedAt: new Date(), photo: null },
      });
      if (!res.count) return jsonError("This request was already handled", 400);
      // Member nahi bana — photo rakhne ki zaroorat nahi
      await deletePhotos([r?.photo]);
      return NextResponse.json({ success: true });
    }

    // Trainer jaise role paisa nahi le sakte — member + plan ban jaata hai, paisa baaki
    const payAmount = canAccess(ctx.role, "billing", ctx.access) ? b.payAmount : 0;
    const result = await db.$transaction(async (tx) => {
      const r = await tx.gymJoinRequest.findFirst({ where: { id: b.id, outletId: ctx.outletId } });
      if (!r) throw new GymError("Request not found");
      // Do log ek saath Accept dabaayein toh ek hi member bane
      const lock = await tx.gymJoinRequest.updateMany({
        where: { id: r.id, status: "PENDING" },
        data: { status: "ACCEPTED", decidedById: ctx.userId, decidedAt: new Date() },
      });
      if (!lock.count) throw new GymError("This request was already handled");
      const dup = await tx.gymMember.findFirst({ where: { outletId: ctx.outletId, phone: r.phone, leftAt: null }, select: { name: true, memberNo: true } });
      if (dup) throw new GymError(`${dup.name} #${dup.memberNo} already has this mobile — renew them instead, or reject this request`);

      const referredBy = r.ref
        ? await tx.gymMember.findFirst({ where: { outletId: ctx.outletId, memberNo: Number(r.ref) || -1 }, select: { id: true } })
        : null;
      const member = await tx.gymMember.create({
        data: {
          restaurantId: ctx.restaurantId,
          outletId: ctx.outletId,
          memberNo: await nextMemberNo(tx, ctx.outletId),
          name: r.name,
          phone: r.phone,
          email: r.email,
          gender: r.gender,
          dob: r.dob,
          address: r.address,
          emergencyPhone: r.emergencyPhone,
          medicalNotes: r.medicalNotes,
          photo: r.photo,
          notes: r.interest ? `Goal: ${r.interest}` : null,
          referredById: referredBy?.id ?? null,
          pin: newPin(),
          portalToken: newToken(),
          source: r.source,
        },
      });
      // Plan ab bhi hai toh wahi; owner ne hata diya toh member bina plan (baad mein Renew)
      const plan = r.planId ? await tx.gymPlan.findFirst({ where: { id: r.planId, outletId: ctx.outletId }, select: { id: true } }) : null;
      const made = plan
        ? await createMembership(
            tx,
            ctx,
            member.id,
            { planId: plan.id, payAmount, payMethod: b.payMethod, utr: b.payMethod === "UPI" || b.payMethod === "BANK" ? b.utr || r.utr : null },
            b.startDate ? dayDate(b.startDate) : todayDate()
          )
        : null;
      await tx.gymJoinRequest.update({ where: { id: r.id }, data: { memberId: member.id } });
      // Isi mobile ki inquiry thi toh "Joined"
      await tx.gymInquiry.updateMany({
        where: { outletId: ctx.outletId, phone: r.phone, status: { in: ["HOT", "WARM", "COLD"] } },
        data: { status: "JOINED", memberId: member.id },
      });
      return { member, payment: made?.payment ?? null };
    }, GYM_TX);

    return NextResponse.json({
      success: true,
      data: {
        id: result.member.id,
        memberNo: result.member.memberNo,
        pin: result.member.pin,
        portalToken: result.member.portalToken,
        receiptNo: result.payment?.receiptNo ?? null,
        paymentId: result.payment?.id ?? null,
      },
    });
  } catch (error) {
    if (error instanceof GymError) return jsonError(error.message, 400);
    console.error("Gym join requests PATCH error:", error);
    return jsonError("Something went wrong", 500);
  }
}
