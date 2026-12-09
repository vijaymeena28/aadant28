import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getLiveSession } from "@/lib/live-session";
import { rateLimit, clientIp } from "@/lib/rate-limit";
import { PRODUCT } from "@/lib/product";
import { checkoutPrice, findUsableCoupon } from "@/lib/plan-pricing";

function jsonError(error: string, status: number) {
  return NextResponse.json({ success: false, error }, { status });
}

const schema = z.object({ code: z.string().trim().min(2).max(40) });

// POST — Subscribe page pe coupon daala: har plan pe kitna lagega (asli payment POST /api/subscription pe dobara check hota hai)
export async function POST(request: Request) {
  try {
    const session = await getLiveSession();
    if (!session.userId) return jsonError("Not logged in", 401);

    // Code guess karne se rokne ke liye
    if (
      !(await rateLimit(`coupon:u:${session.userId}`, 15, 15 * 60_000)) ||
      !(await rateLimit(`coupon:ip:${clientIp(request)}`, 30, 15 * 60_000))
    ) {
      return jsonError("Too many attempts. Please try again in 15 minutes.", 429);
    }

    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError("Please enter a coupon code", 400);

    const check = await findUsableCoupon(parsed.data.code, PRODUCT, session.userId);
    if (!check.ok) return jsonError(check.error, 400);

    const plans = await db.plan.findMany({ where: { isActive: true, product: PRODUCT } });
    const prices: Record<string, { amount: number; couponOff: number }> = {};
    for (const p of plans) {
      const price = checkoutPrice(p, check.coupon);
      if (price.couponOff > 0) prices[p.id] = { amount: price.amount, couponOff: price.couponOff };
    }
    if (Object.keys(prices).length === 0) return jsonError("This coupon does not apply to any plan", 400);

    return NextResponse.json({ success: true, data: { code: check.coupon.code, prices } });
  } catch (error) {
    console.error("Check coupon error:", error);
    return jsonError("Something went wrong. Please try again.", 500);
  }
}
