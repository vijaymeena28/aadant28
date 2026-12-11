import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { GYM_TX } from "@/lib/gym-tx";
import { jsonError } from "@/lib/api";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { addDays, dateKey, dayDate, memberState, num, todayDate } from "@/lib/gym";
import { gymInfo, gymOpen, publicGym } from "@/lib/gym-public";
import { activeChallenges, attendanceLeaders, challengeStandings } from "@/lib/gym-engage";
import { notifyRestaurant } from "@/lib/push";
import { todayKey } from "@/lib/time";

// Member ka personal portal (aadant28.in/gym/m/<token>) — bina login, link hi pehchaan hai.
// Plan / din bache / baaki paisa, UPI se pay / renew, chart, progress, class booking, leaderboard, review.

async function load(token: string) {
  return db.gymMember.findUnique({
    where: { portalToken: token },
    include: {
      memberships: { where: { status: "ACTIVE" }, orderBy: { startDate: "desc" } },
      progress: { orderBy: { date: "asc" }, select: { date: true, weight: true, bodyFat: true, waist: true, photo: true } },
    },
  });
}

export async function GET(request: Request) {
  try {
    const token = new URL(request.url).searchParams.get("t") || "";
    const m = await load(token);
    if (!m) return jsonError("This link is not valid any more. Please ask the gym for a new one.", 404);
    const gym = await gymInfo(m.restaurantId);
    if (!gym) return jsonError("Gym not found", 404);

    const today = todayDate();
    const monthStart = new Date(`${todayKey().slice(0, 7)}-01T00:00:00Z`);
    const [visits, totalVisits, charts, plans, classes, myBookings, leaders, challenges, payments, pending] = await Promise.all([
      db.gymAttendance.findMany({ where: { memberId: m.id, date: { gte: monthStart } }, select: { date: true } }),
      db.gymAttendance.count({ where: { memberId: m.id } }),
      db.gymChart.findMany({ where: { memberId: m.id }, orderBy: { updatedAt: "desc" }, select: { id: true, kind: true, name: true, days: true } }),
      db.gymPlan.findMany({
        where: { outletId: m.outletId, isActive: true },
        orderBy: [{ sortOrder: "asc" }, { durationDays: "asc" }],
        select: { id: true, name: true, category: true, durationDays: true, price: true, ptSessions: true },
      }),
      db.gymClass.findMany({ where: { outletId: m.outletId, isActive: true }, orderBy: { startTime: "asc" } }),
      db.gymClassBooking.findMany({ where: { memberId: m.id, date: { gte: today } }, select: { id: true, classId: true, date: true } }),
      attendanceLeaders(m.outletId, 10),
      activeChallenges(m.outletId),
      db.gymPayment.findMany({ where: { memberId: m.id, status: "PAID" }, orderBy: { createdAt: "desc" }, take: 10, select: { amount: true, method: true, receiptNo: true, createdAt: true } }),
      db.gymPayment.findMany({ where: { memberId: m.id, status: "PENDING" }, select: { amount: true, createdAt: true } }),
    ]);

    // Agle 7 din ki classes + kitni bhari
    const days = Array.from({ length: 7 }, (_, i) => addDays(today, i));
    const counts = classes.length
      ? await db.gymClassBooking.groupBy({ by: ["classId", "date"], where: { classId: { in: classes.map((c) => c.id) }, date: { gte: today, lt: addDays(today, 7) } }, _count: true })
      : [];
    const slotCount = new Map(counts.map((c) => [`${c.classId}:${dateKey(c.date)}`, c._count]));
    const slots = days.flatMap((d) =>
      classes
        .filter((c) => c.weekdays.includes(d.getUTCDay()))
        .map((c) => ({
          classId: c.id, name: c.name, date: dateKey(d)!, startTime: c.startTime, durationMin: c.durationMin, trainerName: c.trainerName,
          capacity: c.capacity, booked: slotCount.get(`${c.id}:${dateKey(d)}`) ?? 0,
          mine: myBookings.some((b) => b.classId === c.id && dateKey(b.date) === dateKey(d)),
        }))
    );
    const challengeRows = await Promise.all(
      challenges.map(async (c) => {
        const st = await challengeStandings(c, 50);
        const mine = st.find((x) => x.memberId === m.id);
        return { name: c.name, kind: c.kind, target: num(c.target), endDate: dateKey(c.endDate), reward: c.reward, mine: mine?.value ?? 0, rank: mine ? st.indexOf(mine) + 1 : null, top: st.slice(0, 5).map((x) => ({ name: x.name.split(" ")[0], value: x.value })) };
      })
    );

    const st = memberState(m, today);
    return NextResponse.json({
      success: true,
      data: {
        gym: publicGym(gym),
        member: { name: m.name, memberNo: m.memberNo, photo: m.photo, joinedAt: dateKey(m.joinedAt), left: !!m.leftAt },
        state: {
          status: st.status, daysLeft: st.daysLeft, dues: st.dues, lastEnd: dateKey(st.lastEnd),
          current: st.current && {
            planName: st.current.planName, startDate: dateKey(st.current.startDate), endDate: dateKey(st.current.endDate),
            ptSessions: st.current.ptSessions, ptUsed: st.current.ptUsed, frozen: !!st.current.frozenFrom,
          },
        },
        visitsThisMonth: visits.map((v) => dateKey(v.date)),
        totalVisits,
        charts,
        progress: m.progress.map((p) => ({ date: dateKey(p.date), weight: p.weight ? num(p.weight) : null, bodyFat: p.bodyFat ? num(p.bodyFat) : null, waist: p.waist ? num(p.waist) : null, photo: p.photo })),
        plans: plans.map((p) => ({ ...p, price: num(p.price) })),
        slots,
        leaders: leaders.map((l) => ({ name: l.name.split(" ")[0], value: l.value, me: l.memberId === m.id })),
        challenges: challengeRows,
        payments: payments.map((p) => ({ amount: num(p.amount), method: p.method, receiptNo: p.receiptNo, date: p.createdAt })),
        pending: pending.map((p) => ({ amount: num(p.amount), date: p.createdAt })),
      },
    });
  } catch (error) {
    console.error("Gym member portal GET error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const schema = z.discriminatedUnion("action", [
  // UPI se pay kiya — owner pakka karega. planId = renew
  z.object({ action: z.literal("pay"), t: z.string(), amount: z.number().positive().max(1_000_000), utr: z.string().trim().max(40).optional(), planId: z.string().optional() }),
  z.object({ action: z.literal("book"), t: z.string(), classId: z.string(), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }),
  z.object({ action: z.literal("unbook"), t: z.string(), classId: z.string(), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }),
  z.object({ action: z.literal("review"), t: z.string(), rating: z.number().int().min(1).max(5), comment: z.string().max(1000).optional() }),
]);

export async function POST(request: Request) {
  try {
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return jsonError("Please check what you entered", 400);
    const b = parsed.data;
    if (!(await rateLimit(`gym-portal:${clientIp(request)}`, 30, 10 * 60_000))) return jsonError("Too many tries. Please wait a few minutes.", 429);
    const m = await db.gymMember.findUnique({ where: { portalToken: b.t }, select: { id: true, name: true, memberNo: true, restaurantId: true, outletId: true } });
    if (!m || !(await gymOpen(m.restaurantId))) return jsonError("This link is not valid any more", 404);

    if (b.action === "pay") {
      let amount = b.amount;
      if (b.planId) {
        const plan = await db.gymPlan.findFirst({ where: { id: b.planId, outletId: m.outletId, isActive: true } });
        if (!plan) return jsonError("Plan not found", 404);
        amount = num(plan.price);
      }
      // Ek saath bahut saare pending na banein
      const open = await db.gymPayment.count({ where: { memberId: m.id, status: "PENDING" } });
      if (open >= 3) return jsonError("Your earlier payment is waiting for the gym to confirm. Please ask the desk.", 400);
      await db.gymPayment.create({
        data: {
          restaurantId: m.restaurantId, outletId: m.outletId, memberId: m.id, amount, method: "UPI", status: "PENDING",
          utr: b.utr || null, note: b.planId ? `RENEW:${b.planId}` : "Paid from member QR",
        },
      });
      notifyRestaurant(m.restaurantId, { title: "UPI payment to confirm", body: `${m.name} #${m.memberNo} paid ₹${Math.round(amount)} — check & confirm`, url: "/gym/dashboard/billing" }, "billing", m.outletId).catch(() => {});
      return NextResponse.json({ success: true });
    }

    if (b.action === "book" || b.action === "unbook") {
      const c = await db.gymClass.findFirst({ where: { id: b.classId, outletId: m.outletId, isActive: true } });
      if (!c) return jsonError("Class not found", 404);
      const date = dayDate(b.date);
      if (b.action === "unbook") {
        await db.gymClassBooking.deleteMany({ where: { classId: c.id, memberId: m.id, date } });
        return NextResponse.json({ success: true });
      }
      if (!c.weekdays.includes(date.getUTCDay()) || date < todayDate()) return jsonError("No class on this day", 400);
      const st = memberState(
        await db.gymMember.findUniqueOrThrow({ where: { id: m.id }, select: { leftAt: true, memberships: { where: { status: "ACTIVE" } } } })
      );
      if (st.status !== "ACTIVE") return jsonError("Your plan is not active — please renew to book", 400);
      // Jagah check + booking ek transaction mein (aakhri seat pe do log na takraayein)
      const ok = await db.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`gym-class:${c.id}:${b.date}`}))`;
        const n = await tx.gymClassBooking.count({ where: { classId: c.id, date } });
        if (n >= c.capacity) return false;
        await tx.gymClassBooking.upsert({
          where: { classId_memberId_date: { classId: c.id, memberId: m.id, date } },
          create: { classId: c.id, memberId: m.id, date },
          update: {},
        });
        return true;
      }, GYM_TX);
      if (!ok) return jsonError("This class is full", 400);
      return NextResponse.json({ success: true });
    }

    // review
    const gym = await gymInfo(m.restaurantId);
    await db.gymReview.create({
      data: { restaurantId: m.restaurantId, outletId: m.outletId, memberId: m.id, name: m.name, rating: b.rating, comment: b.comment || null },
    });
    return NextResponse.json({ success: true, data: { googleReviewUrl: b.rating >= 4 ? gym?.googleReviewUrl ?? null : null } });
  } catch (error) {
    console.error("Gym member portal POST error:", error);
    return jsonError("Something went wrong", 500);
  }
}
