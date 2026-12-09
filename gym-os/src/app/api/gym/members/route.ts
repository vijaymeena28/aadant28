import { NextResponse } from "next/server";
import { memberData, memberFields, membershipFields } from "@/lib/gym-schemas";
import { PhotoError, resolvePhoto } from "@/lib/photo-store";
import { z } from "zod";
import { db } from "@/lib/db";
import { GYM_TX } from "@/lib/gym-tx";
import { requireAuth, jsonError } from "@/lib/api";
import {
  addDays, createMembership, dateKey, daysBetween, gymSettings, GymError, MEMBERSHIP_LITE,
  memberState, newPin, newToken, nextMemberNo, todayDate,
} from "@/lib/gym";

// Members ki list — tab: all | active | expiring | expired | dues | risk | frozen | left | noplan | birthdays
export async function GET(request: Request) {
  try {
    const auth = await requireAuth("members");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const url = new URL(request.url);
    const tab = url.searchParams.get("tab") || "all";
    const q = (url.searchParams.get("q") || "").trim().toLowerCase();

    const today = todayDate();
    const settings = await gymSettings(ctx.restaurantId);
    const [members, visits] = await Promise.all([
      db.gymMember.findMany({
        where: { outletId: ctx.outletId, ...(tab === "left" ? { leftAt: { not: null } } : tab === "all" ? {} : { leftAt: null }) },
        select: {
          id: true, memberNo: true, name: true, phone: true, gender: true, dob: true, anniversary: true, leftAt: true,
          lastVisitAt: true, joinedAt: true, trainerId: true, portalToken: true, pin: true,
          memberships: { where: { status: "ACTIVE" }, select: MEMBERSHIP_LITE },
        },
        orderBy: { memberNo: "desc" },
      }),
      // Risk ke liye — pichhle 45 din mein kitni baar aaya
      db.gymAttendance.groupBy({
        by: ["memberId"],
        where: { outletId: ctx.outletId, date: { gte: addDays(today, -45) } },
        _count: true,
      }),
    ]);
    const visitCount = new Map(visits.map((v) => [v.memberId, v._count]));
    const mmdd = dateKey(today)!.slice(5);

    let rows = members.map((m) => {
      const st = memberState(m, today);
      const sinceVisit = m.lastVisitAt ? daysBetween(m.lastVisitAt, new Date()) : null;
      // Pehle aata tha (45 din mein 4+ baar) par ab riskDays se nahi aaya
      const risk =
        st.status === "ACTIVE" && (visitCount.get(m.id) ?? 0) >= 4 && sinceVisit !== null && sinceVisit >= settings.riskDays;
      return {
        id: m.id,
        memberNo: m.memberNo,
        name: m.name,
        phone: m.phone,
        gender: m.gender,
        status: st.status,
        planName: st.current?.planName ?? null,
        endDate: dateKey(st.lastEnd),
        daysLeft: st.daysLeft,
        dues: st.dues,
        lastVisitAt: m.lastVisitAt,
        sinceVisit,
        risk,
        trainerId: m.trainerId,
        portalToken: m.portalToken,
        pin: m.pin,
        birthday: dateKey(m.dob)?.slice(5) === mmdd,
        anniversary: dateKey(m.anniversary)?.slice(5) === mmdd,
      };
    });

    if (q) rows = rows.filter((r) => r.name.toLowerCase().includes(q) || r.phone.includes(q) || String(r.memberNo) === q);
    const counts = {
      all: rows.length,
      active: rows.filter((r) => r.status === "ACTIVE").length,
      expiring: rows.filter((r) => r.status === "ACTIVE" && r.daysLeft !== null && r.daysLeft <= settings.reminderDays).length,
      expired: rows.filter((r) => r.status === "EXPIRED").length,
      dues: rows.filter((r) => r.dues > 0).length,
      risk: rows.filter((r) => r.risk).length,
      frozen: rows.filter((r) => r.status === "FROZEN").length,
      birthdays: rows.filter((r) => r.birthday || r.anniversary).length,
    };
    const filter: Record<string, (r: (typeof rows)[number]) => boolean> = {
      active: (r) => r.status === "ACTIVE",
      expiring: (r) => r.status === "ACTIVE" && r.daysLeft !== null && r.daysLeft <= settings.reminderDays,
      expired: (r) => r.status === "EXPIRED",
      dues: (r) => r.dues > 0,
      risk: (r) => r.risk,
      frozen: (r) => r.status === "FROZEN",
      noplan: (r) => r.status === "NO_PLAN",
      birthdays: (r) => r.birthday || r.anniversary,
    };
    if (filter[tab]) rows = rows.filter(filter[tab]);
    if (tab === "expiring") rows.sort((a, b) => (a.daysLeft ?? 0) - (b.daysLeft ?? 0));
    if (tab === "expired") rows.sort((a, b) => (b.daysLeft ?? 0) - (a.daysLeft ?? 0));
    if (tab === "dues") rows.sort((a, b) => b.dues - a.dues);

    return NextResponse.json({
      success: true,
      data: { rows, counts, reminderDays: settings.reminderDays, riskDays: settings.riskDays, renewalOffer: settings.renewalOffer },
    });
  } catch (error) {
    console.error("Gym members GET error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const createSchema = memberFields.extend({ membership: membershipFields.nullable().optional(), inquiryId: z.string().optional() });

// Naya member (+ plan + paisa saath mein)
export async function POST(request: Request) {
  try {
    const auth = await requireAuth("billing");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const parsed = createSchema.safeParse(await request.json());
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Please check the details", 400);
    const { membership, inquiryId, ...fields } = parsed.data;
    const data = memberData(fields);
    if (data.phone?.length !== 10) return jsonError("Enter a 10 digit mobile number", 400);
    // Refer karne wala isi gym (branch) ka member ho — warna doosre gym ke member ka id daal ke uska naam/number dikh jaata
    if (data.referredById && !(await db.gymMember.findFirst({ where: { id: data.referredById, outletId: ctx.outletId }, select: { id: true } }))) {
      return jsonError("Referrer not found", 400);
    }
    // Photo Blob pe, DB mein link
    const photo = await resolvePhoto(fields.photo, ctx.restaurantId, "members");
    if (photo.value !== undefined) data.photo = photo.value;

    const result = await db.$transaction(async (tx) => {
      const memberNo = await nextMemberNo(tx, ctx.outletId);
      const member = await tx.gymMember.create({
        data: {
          ...data,
          name: fields.name,
          phone: data.phone!,
          restaurantId: ctx.restaurantId,
          outletId: ctx.outletId,
          memberNo,
          pin: newPin(),
          portalToken: newToken(),
          source: fields.source || (inquiryId ? "INQUIRY" : "WALKIN"),
        },
      });
      const made = membership ? await createMembership(tx, ctx, member.id, membership, todayDate()) : null;
      if (inquiryId) {
        await tx.gymInquiry.updateMany({
          where: { id: inquiryId, outletId: ctx.outletId },
          data: { status: "JOINED", memberId: member.id },
        });
      }
      return { member, payment: made?.payment ?? null };
    }, GYM_TX);

    return NextResponse.json({
      success: true,
      data: { id: result.member.id, memberNo: result.member.memberNo, pin: result.member.pin, portalToken: result.member.portalToken, receiptNo: result.payment?.receiptNo ?? null },
    });
  } catch (error) {
    if (error instanceof GymError || error instanceof PhotoError) return jsonError(error.message, 400);
    console.error("Gym members POST error:", error);
    return jsonError("Something went wrong", 500);
  }
}
