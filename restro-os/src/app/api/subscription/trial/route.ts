import { NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { rateLimit, clientIp } from "@/lib/rate-limit";
import { activeSubscriptionForRestaurant, activeSubscriptionForUser, isFreeUser } from "@/lib/subscription";
import { normalizeCode } from "@/lib/trial";

function jsonError(error: string, status: number) {
  return NextResponse.json({ success: false, error }, { status });
}

// Transaction ke andar pata chala — rollback + saaf message
class AlreadyUsedError extends Error {}
class LimitReachedError extends Error {}

const LIMIT_MSG = "This trial code has reached its usage limit. Please contact us for a new one.";

const schema = z.object({ code: z.string().trim().min(4).max(40) });

// POST — Owner trial code daale (jo admin ne diya) — sahi aur chalu ho toh free trial shuru
export async function POST(request: Request) {
  try {
    const session = await getSession();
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

    const user = await db.user.findUnique({
      where: { id: session.userId },
      select: { id: true, email: true, isSaasAdmin: true },
    });
    if (!user) return jsonError("Not logged in", 401);

    // Staff trial nahi le sakta — sirf owner (ya jiska abhi restaurant nahi bana)
    if (session.restaurantId) {
      const membership = await db.restaurantUser.findUnique({
        where: { userId_restaurantId: { userId: user.id, restaurantId: session.restaurantId } },
        select: { role: true },
      });
      if (membership?.role !== "OWNER") return jsonError("Only the restaurant owner can apply a trial code", 403);
    }

    if (isFreeUser(user)) return jsonError("This account already has free access", 400);

    const code = await db.trialCode.findUnique({ where: { code: normalizeCode(parsed.data.code) } });
    if (!code) return jsonError("This code is not valid. Please check the code or contact us.", 400);
    if (!code.isActive || (code.expiresAt && code.expiresAt < new Date())) {
      return jsonError("This trial code has expired. Please contact us for a new one.", 400);
    }
    if (code.maxUses != null && code.usedCount >= code.maxUses) return jsonError(LIMIT_MSG, 400);

    if (await db.trialRedemption.findUnique({ where: { userId: user.id } })) {
      return jsonError("You have already used a free trial on this account", 400);
    }

    const active = session.restaurantId
      ? await activeSubscriptionForRestaurant(session.restaurantId)
      : await activeSubscriptionForUser(user.id);
    if (active) return jsonError("You already have an active plan", 400);

    const startDate = new Date();
    const endDate = new Date(startDate.getTime() + code.days * 86400000);

    const sub = await db.$transaction(async (tx) => {
      // Limit ka atomic check — aakhri jagah pe do log ek saath aayein toh bhi limit paar na ho
      const counted = await tx.$executeRaw`
        UPDATE trial_codes SET "usedCount" = "usedCount" + 1
        WHERE id = ${code.id} AND ("maxUses" IS NULL OR "usedCount" < "maxUses")
      `;
      if (counted === 0) throw new LimitReachedError();

      const created = await tx.subscription.create({
        data: {
          userId: user.id,
          restaurantId: session.restaurantId || null,
          planId: code.planId,
          status: "ACTIVE",
          amount: 0,
          source: "TRIAL_CODE",
          note: `Trial code ${code.code}`,
          startDate,
          endDate,
        },
      });
      try {
        // userId unique — do request ek saath aayein toh bhi ek hi trial
        await tx.trialRedemption.create({ data: { codeId: code.id, userId: user.id, subscriptionId: created.id } });
      } catch (err) {
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") throw new AlreadyUsedError();
        throw err;
      }
      return created;
    });

    return NextResponse.json({ success: true, data: { days: code.days, endDate: sub.endDate } });
  } catch (error) {
    if (error instanceof AlreadyUsedError) return jsonError("You have already used a free trial on this account", 400);
    if (error instanceof LimitReachedError) return jsonError(LIMIT_MSG, 400);
    console.error("Apply trial code error:", error);
    return jsonError("Something went wrong. Please try again.", 500);
  }
}
