import { randomInt } from "crypto";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { activeSubscriptionForRestaurant, activeSubscriptionForUser, isFreeUser } from "@/lib/subscription";
import { PRODUCT } from "@/lib/product";

// Trial code helpers — admin API aur owner redeem API dono yahi use karte hain

// 0/O, 1/I/L jaise confuse karne wale letters nahi — phone pe bolna/likhna aasaan
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export function generateTrialCode() {
  const part = () => Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
  return `TRIAL-${part()}-${part()}`;
}

// Owner jo type kare — spaces hatao, capital karo
export function normalizeCode(input: string) {
  return input.trim().toUpperCase().replace(/\s+/g, "");
}

// ---------------------------------------------------------------------------
// Trial lagao — Subscription page ka "Apply code" aur Register (code ke saath) dono yahi use karte hain.
// Fail ho toh owner ko dikhane layak message lautata hai (throw nahi karta).

class AlreadyUsedError extends Error {}
class LimitReachedError extends Error {}

const LIMIT_MSG = "This trial code has reached its usage limit. Please contact us for a new one.";
const ALREADY_MSG = "You have already used a free trial on this account";

export type RedeemResult = { ok: true; days: number; endDate: Date } | { ok: false; error: string; status: number };

export async function redeemTrialCode(params: {
  userId: string;
  restaurantId?: string;
  code: string;
}): Promise<RedeemResult> {
  const { userId, restaurantId } = params;
  const fail = (error: string, status = 400): RedeemResult => ({ ok: false, error, status });

  const user = await db.user.findUnique({ where: { id: userId }, select: { id: true, email: true, isSaasAdmin: true } });
  if (!user) return fail("Not logged in", 401);

  // Staff trial nahi le sakta — sirf owner (ya jiska abhi restaurant nahi bana)
  if (restaurantId) {
    const membership = await db.restaurantUser.findUnique({
      where: { userId_restaurantId: { userId, restaurantId } },
      select: { role: true },
    });
    if (membership?.role !== "OWNER") return fail("Only the restaurant owner can apply a trial code", 403);
  }

  if (isFreeUser(user)) return fail("This account already has free access");

  const code = await db.trialCode.findUnique({
    where: { code: normalizeCode(params.code) },
    // Sales person ka code — uska account band ho toh code bhi nahi chalta
    include: { salesAgent: { select: { isActive: true } } },
  });
  if (!code) return fail("This code is not valid. Please check the code or contact us.");
  if (!code.isActive || (code.expiresAt && code.expiresAt < new Date()) || (code.salesAgent && !code.salesAgent.isActive)) {
    return fail("This trial code has expired. Please contact us for a new one.");
  }
  if (code.maxUses != null && code.usedCount >= code.maxUses) return fail(LIMIT_MSG);

  // Trial isi product (restaurant / hotel) pe — doosre product ka trial alag
  if (await db.trialRedemption.findUnique({ where: { userId_product: { userId, product: PRODUCT } } })) return fail(ALREADY_MSG);

  const active = restaurantId
    ? await activeSubscriptionForRestaurant(restaurantId)
    : await activeSubscriptionForUser(userId);
  if (active) return fail("You already have an active plan");

  const startDate = new Date();
  const endDate = new Date(startDate.getTime() + code.days * 86400000);

  try {
    await db.$transaction(async (tx) => {
      // Limit ka atomic check — aakhri jagah pe do log ek saath aayein toh bhi limit paar na ho
      const counted = await tx.$executeRaw`
        UPDATE trial_codes SET "usedCount" = "usedCount" + 1
        WHERE id = ${code.id} AND ("maxUses" IS NULL OR "usedCount" < "maxUses")
      `;
      if (counted === 0) throw new LimitReachedError();

      const created = await tx.subscription.create({
        data: {
          userId,
          restaurantId: restaurantId || null,
          planId: code.planId,
          product: PRODUCT,
          status: "ACTIVE",
          amount: 0,
          source: "TRIAL_CODE",
          note: `Trial code ${code.code}`,
          startDate,
          endDate,
        },
      });
      try {
        // userId + product unique — do request ek saath aayein toh bhi ek hi trial
        await tx.trialRedemption.create({ data: { codeId: code.id, userId, product: PRODUCT, subscriptionId: created.id } });
      } catch (err) {
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") throw new AlreadyUsedError();
        throw err;
      }
    });
  } catch (err) {
    if (err instanceof AlreadyUsedError) return fail(ALREADY_MSG);
    if (err instanceof LimitReachedError) return fail(LIMIT_MSG);
    throw err;
  }

  return { ok: true, days: code.days, endDate };
}
