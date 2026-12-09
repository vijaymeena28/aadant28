import { NextResponse } from "next/server";
import { z } from "zod";
import { getLiveSession } from "@/lib/live-session";
import { rateLimit, clientIp } from "@/lib/rate-limit";
import { redeemTrialCode } from "@/lib/trial";

function jsonError(error: string, status: number) {
  return NextResponse.json({ success: false, error }, { status });
}

const schema = z.object({ code: z.string().trim().min(4).max(40) });

// POST — Owner trial code daale (jo admin ne diya) — sahi aur chalu ho toh free trial shuru
export async function POST(request: Request) {
  try {
    const session = await getLiveSession();
    if (!session.userId) return jsonError("Not logged in", 401);

    // Code guess karne se rokne ke liye
    if (
      !(await rateLimit(`trial:u:${session.userId}`, 10, 15 * 60_000)) ||
      !(await rateLimit(`trial:ip:${clientIp(request)}`, 20, 15 * 60_000))
    ) {
      return jsonError("Too many attempts. Please try again in 15 minutes.", 429);
    }

    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError("Please enter your trial code", 400);

    const result = await redeemTrialCode({
      userId: session.userId,
      restaurantId: session.restaurantId,
      code: parsed.data.code,
    });
    if (!result.ok) return jsonError(result.error, result.status);

    return NextResponse.json({ success: true, data: { days: result.days, endDate: result.endDate } });
  } catch (error) {
    console.error("Apply trial code error:", error);
    return jsonError("Something went wrong. Please try again.", 500);
  }
}
