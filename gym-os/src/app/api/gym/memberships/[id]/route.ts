import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { canSeeMember, myStaffId, requireAuth, jsonError } from "@/lib/api";
import { canAccess } from "@/lib/permissions";
import { getSession } from "@/lib/auth";
import { addDays, dayDate, daysBetween, todayDate } from "@/lib/gym";

type Params = { params: Promise<{ id: string }> };

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("freeze"), from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() }),
  z.object({ action: z.literal("unfreeze") }),
  z.object({ action: z.literal("cancel") }),
  // Din badhao / ghatao (compensation, galti sudhaar)
  z.object({ action: z.literal("extend"), days: z.number().int().min(-365).max(365) }),
  z.object({ action: z.literal("dates"), startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }),
  // PT session — trainer tick kare
  z.object({ action: z.literal("pt"), note: z.string().max(200).optional() }),
  z.object({ action: z.literal("ptUndo") }),
]);

export async function PATCH(request: Request, { params }: Params) {
  try {
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return jsonError("Invalid request", 400);
    const body = parsed.data;
    // PT tick trainer bhi kar sake; baaki sab billing waale
    const auth = await requireAuth(body.action === "pt" || body.action === "ptUndo" ? "training" : "billing");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const { id } = await params;

    const ms = await db.gymMembership.findFirst({ where: { id, outletId: ctx.outletId } });
    if (!ms) return jsonError("Plan not found", 404);
    if (!(await canSeeMember(ctx, ms.memberId))) return jsonError("Plan not found", 404);
    const today = todayDate();

    switch (body.action) {
      case "freeze": {
        if (ms.frozenFrom) return jsonError("Already frozen", 400);
        if (ms.status !== "ACTIVE") return jsonError("This plan is cancelled", 400);
        const from = body.from ? dayDate(body.from) : today;
        // Bahut purani tareekh se freeze karke unfreeze = muft ke din — 7 din se zyada peeche se nahi
        if (from < addDays(today, -7)) return jsonError("Freeze can start at most 7 days back", 400);
        await db.gymMembership.update({ where: { id }, data: { frozenFrom: from < ms.startDate ? ms.startDate : from } });
        break;
      }
      case "unfreeze": {
        if (!ms.frozenFrom) return jsonError("Plan is not frozen", 400);
        // Jitne din freeze raha, utne din plan aage
        const days = Math.max(0, daysBetween(ms.frozenFrom, today));
        await db.gymMembership.update({
          where: { id },
          data: { frozenFrom: null, endDate: addDays(ms.endDate, days), freezeDaysUsed: ms.freezeDaysUsed + days },
        });
        // Kisne kitne din jode — record
        await db.auditLog.create({ data: { userId: ctx.userId, restaurantId: ctx.restaurantId, action: "GYM_PLAN_UNFREEZE", entity: "GymMembership", entityId: id, details: { days } } });
        return NextResponse.json({ success: true, data: { days } });
      }
      case "cancel": {
        if (!canAccess(ctx.role, "settings", ctx.access)) return jsonError("Only owner / manager can cancel a plan", 403);
        await db.gymMembership.update({ where: { id }, data: { status: "CANCELLED", frozenFrom: null } });
        break;
      }
      case "extend": {
        await db.gymMembership.update({ where: { id }, data: { endDate: addDays(ms.endDate, body.days) } });
        // Kisne kitne din jode / ghataaye — record
        await db.auditLog.create({ data: { userId: ctx.userId, restaurantId: ctx.restaurantId, action: "GYM_PLAN_EXTEND", entity: "GymMembership", entityId: id, details: { days: body.days } } });
        break;
      }
      case "dates": {
        if (!canAccess(ctx.role, "settings", ctx.access)) return jsonError("Only owner / manager can change dates", 403);
        if (body.endDate < body.startDate) return jsonError("End date must be after start date", 400);
        await db.gymMembership.update({ where: { id }, data: { startDate: dayDate(body.startDate), endDate: dayDate(body.endDate) } });
        break;
      }
      case "pt": {
        if (ms.ptSessions > 0 && ms.ptUsed >= ms.ptSessions) return jsonError("All PT sessions are used", 400);
        const session = await getSession();
        await db.$transaction([
          db.gymPtSession.create({
            data: { restaurantId: ctx.restaurantId, outletId: ctx.outletId, membershipId: id, memberId: ms.memberId, byName: session.name || null, note: body.note || null,
              // PT plan ka trainer; na ho toh jisne tick kiya
              byStaffId: ms.trainerId ?? (await myStaffId(ctx)) },
          }),
          db.gymMembership.update({ where: { id }, data: { ptUsed: { increment: 1 } } }),
        ]);
        break;
      }
      case "ptUndo": {
        const last = await db.gymPtSession.findFirst({ where: { membershipId: id }, orderBy: { createdAt: "desc" } });
        if (!last) return jsonError("No session to undo", 400);
        await db.$transaction([
          db.gymPtSession.delete({ where: { id: last.id } }),
          db.gymMembership.update({ where: { id }, data: { ptUsed: { decrement: 1 } } }),
        ]);
        break;
      }
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Gym membership PATCH error:", error);
    return jsonError("Something went wrong", 500);
  }
}
