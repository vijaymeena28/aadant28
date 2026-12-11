import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { canSeeMember, requireAuth, jsonError } from "@/lib/api";
import { canAccess } from "@/lib/permissions";
import { memberData, memberFields } from "@/lib/gym-schemas";
import { deletePhotos, PhotoError, resolvePhoto } from "@/lib/photo-store";
import { gymSettings, memberState, newPin, newToken, num, todayDate } from "@/lib/gym";
import { clientIp } from "@/lib/rate-limit";

// DPDP — member ka data hatana: sirf owner / manager
const CAN_DELETE = ["OWNER", "MANAGER"];

type Params = { params: Promise<{ id: string }> };

// Member ki poori profile — plan, paisa, hazri, progress, chart, PT
export async function GET(_request: Request, { params }: Params) {
  try {
    const auth = await requireAuth(["members", "clients"]);
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const { id } = await params;
    // Trainer — sirf apne clients
    if (!(await canSeeMember(ctx, id))) return jsonError("Member not found", 404);

    const member = await db.gymMember.findFirst({
      where: { id, outletId: ctx.outletId },
      include: {
        memberships: { orderBy: { startDate: "desc" } },
        payments: { orderBy: { createdAt: "desc" }, take: 500 },
        attendance: { orderBy: { date: "desc" }, take: 60 },
        progress: { orderBy: { date: "desc" } },
      },
    });
    if (!member) return jsonError("Member not found", 404);

    const [charts, pt, trainers, referredBy, referrals, restaurant, settings, visits] = await Promise.all([
      db.gymChart.findMany({ where: { memberId: id }, orderBy: { updatedAt: "desc" } }),
      db.gymPtSession.findMany({ where: { memberId: id }, orderBy: { createdAt: "desc" }, take: 50 }),
      db.staffMember.findMany({ where: { restaurantId: ctx.restaurantId, isActive: true }, select: { id: true, name: true, designation: true } }),
      // Referrer sirf isi branch ka dikhe
      member.referredById ? db.gymMember.findFirst({ where: { id: member.referredById, outletId: ctx.outletId }, select: { id: true, name: true, memberNo: true } }) : null,
      db.gymMember.findMany({ where: { referredById: id }, select: { id: true, name: true, memberNo: true } }),
      db.restaurant.findUnique({ where: { id: ctx.restaurantId }, select: { name: true } }),
      gymSettings(ctx.restaurantId),
      // History tab — kul kitni baar aaya
      db.gymAttendance.aggregate({ where: { memberId: id }, _count: true, _min: { date: true } }),
    ]);

    // Chart kisne banaya
    const makers = [...new Set(charts.map((c) => c.createdById).filter(Boolean))] as string[];
    const makerNames = makers.length ? await db.user.findMany({ where: { id: { in: makers } }, select: { id: true, name: true } }) : [];
    const state = memberState(member, todayDate());
    // Trainer ko paisa nahi dikhana
    const showMoney = canAccess(ctx.role, "billing", ctx.access);
    return NextResponse.json({
      success: true,
      data: {
        member: { ...member, payments: showMoney ? member.payments : [] },
        state: { ...state, dues: showMoney ? state.dues : 0 },
        charts: charts.map((c) => ({ ...c, madeBy: makerNames.find((u) => u.id === c.createdById)?.name ?? null })),
        pt,
        trainers,
        referredBy,
        referrals,
        gymName: restaurant?.name ?? "Gym",
        renewalOffer: settings.renewalOffer,
        showMoney,
        canDelete: CAN_DELETE.includes(ctx.role),
        visits: { count: visits._count, first: visits._min.date },
        totalPaid: showMoney ? member.payments.filter((p) => p.status === "PAID").reduce((s, p) => s + num(p.amount), 0) : 0,
      },
    });
  } catch (error) {
    console.error("Gym member GET error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const patchSchema = memberFields.partial().extend({
  action: z.enum(["left", "rejoin", "resetPin", "newLink", "remindOff", "remindOn"]).optional(),
});

export async function PATCH(request: Request, { params }: Params) {
  try {
    const auth = await requireAuth(["members", "clients"]);
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const { id } = await params;
    // Trainer — sirf apne clients
    if (!(await canSeeMember(ctx, id))) return jsonError("Member not found", 404);
    const parsed = patchSchema.safeParse(await request.json());
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Please check the details", 400);
    const { action, ...fields } = parsed.data;

    const member = await db.gymMember.findFirst({ where: { id, outletId: ctx.outletId }, select: { id: true, photo: true } });
    if (!member) return jsonError("Member not found", 404);
    // Trainer sirf trainer / notes badal sake; baaki reception/owner
    const fullEdit = canAccess(ctx.role, "billing", ctx.access);

    if (action) {
      if (!fullEdit) return jsonError("You do not have permission to do this", 403);
      const data =
        action === "left" ? { leftAt: new Date() }
        : action === "rejoin" ? { leftAt: null }
        : action === "resetPin" ? { pin: newPin() }
        : action === "remindOff" ? { noReminders: true }
        : action === "remindOn" ? { noReminders: false }
        : { portalToken: newToken() };
      const updated = await db.gymMember.update({ where: { id }, data, select: { pin: true, portalToken: true, leftAt: true } });
      return NextResponse.json({ success: true, data: updated });
    }

    // Trainer (sirf "My clients") — sirf notes; trainer badalna reception / owner ka kaam
    const data = fullEdit
      ? memberData(fields)
      : canAccess(ctx.role, "members", ctx.access)
        ? memberData({ trainerId: fields.trainerId, notes: fields.notes })
        : memberData({ notes: fields.notes });
    if (data.phone !== undefined && data.phone.length !== 10) return jsonError("Enter a 10 digit mobile number", 400);
    // Refer karne wala isi gym (branch) ka member ho — warna doosre gym ke member ka id daal ke uska naam/number dikh jaata
    if (data.referredById && !(await db.gymMember.findFirst({ where: { id: data.referredById, outletId: ctx.outletId }, select: { id: true } }))) {
      return jsonError("Referrer not found", 400);
    }
    // Nayi photo Blob pe; purani hatao
    const photo = fullEdit ? await resolvePhoto(fields.photo, ctx.restaurantId, "members", member.photo) : { value: undefined, remove: [] as string[] };
    if (photo.value !== undefined) data.photo = photo.value;
    await db.gymMember.update({ where: { id }, data });
    await deletePhotos(photo.remove);
    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof PhotoError) return jsonError(error.message, 400);
    console.error("Gym member PATCH error:", error);
    return jsonError("Something went wrong", 500);
  }
}

// DELETE — DPDP: member ne apna data hatane ko kaha. Sirf owner / manager.
// Hatta hai: member (naam, phone, photo, medical notes…), plans, attendance, progress (+ photo), charts, PT sessions,
// class bookings, reminders, phone alerts, review, uski inquiry / join request. Rehta hai: payments (bina naam ke) — gym ka hisaab.
export async function DELETE(request: Request, { params }: Params) {
  try {
    const auth = await requireAuth("members");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    if (!CAN_DELETE.includes(ctx.role)) return jsonError("Only the owner or manager can delete a member", 403);
    const { id } = await params;

    const member = await db.gymMember.findFirst({
      where: { id, outletId: ctx.outletId },
      select: { id: true, photo: true, progress: { select: { photo: true } } },
    });
    if (!member) return jsonError("Member not found", 404);
    const requests = await db.gymJoinRequest.findMany({ where: { memberId: id, outletId: ctx.outletId }, select: { photo: true } });

    await db.$transaction(async (tx) => {
      await tx.gymReminder.deleteMany({ where: { memberId: id } });
      await tx.gymMemberPush.deleteMany({ where: { memberId: id } });
      await tx.gymChart.deleteMany({ where: { memberId: id } });
      await tx.gymPtSession.deleteMany({ where: { memberId: id } });
      await tx.gymClassBooking.deleteMany({ where: { memberId: id } });
      await tx.gymReview.deleteMany({ where: { memberId: id } });
      await tx.gymInquiry.deleteMany({ where: { memberId: id, outletId: ctx.outletId } });
      await tx.gymJoinRequest.deleteMany({ where: { memberId: id, outletId: ctx.outletId } });
      // Jinhe ye member laaya tha — unka "referred by" khaali
      await tx.gymMember.updateMany({ where: { referredById: id }, data: { referredById: null } });
      // Plans, attendance, progress saath mein hatte hain; payments ka memberId khaali (database ka niyam)
      await tx.gymMember.delete({ where: { id } });
      // Kisne, kab hataya — naam / phone record mein nahi
      await tx.auditLog.create({
        data: {
          userId: ctx.userId,
          restaurantId: ctx.restaurantId,
          action: "MEMBER_DATA_DELETE",
          entity: "GymMember",
          entityId: id,
          ipAddress: clientIp(request).slice(0, 64),
        },
      });
    });
    await deletePhotos([member.photo, ...member.progress.map((x) => x.photo), ...requests.map((x) => x.photo)]);
    return NextResponse.json({ success: true, data: { message: "Member deleted" } });
  } catch (error) {
    console.error("Gym member DELETE error:", error);
    return jsonError("Something went wrong. Please try again.", 500);
  }
}
