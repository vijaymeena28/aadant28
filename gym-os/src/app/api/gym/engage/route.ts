import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAuth, jsonError } from "@/lib/api";
import { dayDate, addDays, todayDate } from "@/lib/gym";
import { attendanceLeaders, challengeStandings, referralLeaders, weightLossLeaders } from "@/lib/gym-engage";

// Leaderboard, challenges, referrals, reviews
export async function GET() {
  try {
    const auth = await requireAuth("engage");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const today = todayDate();
    const [attendance, weight, referrals, challenges, reviews, ratingAgg] = await Promise.all([
      attendanceLeaders(ctx.outletId),
      weightLossLeaders(ctx.restaurantId, ctx.outletId, addDays(today, -30), today),
      referralLeaders(ctx.outletId),
      db.gymChallenge.findMany({ where: { outletId: ctx.outletId }, orderBy: { endDate: "desc" }, take: 20 }),
      db.gymReview.findMany({ where: { outletId: ctx.outletId }, orderBy: { createdAt: "desc" }, take: 100 }),
      db.gymReview.aggregate({ where: { outletId: ctx.outletId }, _avg: { rating: true }, _count: true }),
    ]);
    const withStandings = await Promise.all(
      challenges.map(async (c) => ({ ...c, standings: await challengeStandings(c, 10) }))
    );
    return NextResponse.json({
      success: true,
      data: {
        attendance, weight, referrals, challenges: withStandings, reviews,
        rating: { avg: ratingAgg._avg.rating ?? 0, count: ratingAgg._count },
      },
    });
  } catch (error) {
    console.error("Gym engage GET error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const challengeSchema = z.object({
  name: z.string().trim().min(1).max(80),
  kind: z.enum(["ATTENDANCE", "WEIGHT_LOSS"]),
  target: z.number().positive().max(1000),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  reward: z.string().max(150).nullable().optional(),
});

export async function POST(request: Request) {
  try {
    const auth = await requireAuth("engage");
    if (auth.error) return auth.error;
    const parsed = challengeSchema.safeParse(await request.json());
    if (!parsed.success) return jsonError("Please fill name, target and dates", 400);
    const d = parsed.data;
    if (d.endDate < d.startDate) return jsonError("End date must be after start date", 400);
    const row = await db.gymChallenge.create({
      data: { ...d, startDate: dayDate(d.startDate), endDate: dayDate(d.endDate), restaurantId: auth.ctx.restaurantId, outletId: auth.ctx.outletId },
    });
    return NextResponse.json({ success: true, data: row });
  } catch (error) {
    console.error("Gym engage POST error:", error);
    return jsonError("Something went wrong", 500);
  }
}

// Review padh liya / challenge hatao
export async function PATCH(request: Request) {
  try {
    const auth = await requireAuth("engage");
    if (auth.error) return auth.error;
    const parsed = z.object({ reviewId: z.string().optional(), deleteChallenge: z.string().optional() }).safeParse(await request.json());
    if (!parsed.success) return jsonError("Invalid request", 400);
    if (parsed.data.reviewId) await db.gymReview.updateMany({ where: { id: parsed.data.reviewId, outletId: auth.ctx.outletId }, data: { status: "SEEN" } });
    if (parsed.data.deleteChallenge) await db.gymChallenge.deleteMany({ where: { id: parsed.data.deleteChallenge, outletId: auth.ctx.outletId } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Gym engage PATCH error:", error);
    return jsonError("Something went wrong", 500);
  }
}
