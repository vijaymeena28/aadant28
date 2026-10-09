import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { platformClient, platformReady, verifyPlatformCheckout } from "@/lib/payments";
import { activateSubscription } from "@/lib/subscription-payments";
import {
  activeSubscriptionForOutlet,
  activeSubscriptionForRestaurant,
  activeSubscriptionForUser,
  isFreeUser,
  subscriptionRequired,
} from "@/lib/subscription";
import { getMembership } from "@/lib/api";
import { resolveOutlet } from "@/lib/outlets";
import { PRODUCT } from "@/lib/product";

function jsonError(error: string, status: number) {
  return NextResponse.json({ success: false, error }, { status });
}

async function currentUser() {
  const session = await getSession();
  if (!session.userId) return null;
  const user = await db.user.findUnique({
    where: { id: session.userId },
    select: { id: true, email: true, name: true, phone: true, isSaasAdmin: true },
  });
  if (!user) return null;
  // Kaunsi branch ka plan — main branch ya doosri branch (har branch ka plan alag)
  let outlet: { id: string; name: string; isMain: boolean } | null = null;
  if (session.restaurantId) {
    const m = await getMembership(session.userId, session.restaurantId);
    outlet = (await resolveOutlet(session.restaurantId, { assigned: m?.outletId, chosen: session.outletId })).outlet;
  }
  return { ...user, restaurantId: session.restaurantId, outlet };
}

// GET — Plans + is user/restaurant ka current plan
export async function GET() {
  try {
    const user = await currentUser();
    if (!user) return jsonError("Not logged in", 401);

    const plans = await db.plan.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" } });
    const active =
      user.restaurantId && user.outlet && !user.outlet.isMain
        ? await activeSubscriptionForOutlet(user.outlet.id)
        : user.restaurantId
          ? await activeSubscriptionForRestaurant(user.restaurantId)
          : await activeSubscriptionForUser(user.id);

    return NextResponse.json({
      success: true,
      data: {
        plans: plans.map((p) => ({ ...p, price: Number(p.price) })),
        activeSubscription: active
          ? {
              id: active.id,
              planName: active.plan.displayName,
              startDate: active.startDate,
              endDate: active.endDate,
              amount: Number(active.amount),
              isTrial: active.source === "TRIAL_CODE",
            }
          : null,
        freeAccess: subscriptionRequired() ? isFreeUser(user) : true,
        // Doosri branch ho toh plan uske naam pe — page pe dikhane ke liye
        branch: user.outlet && !user.outlet.isMain ? { name: user.outlet.name } : null,
        paymentsAvailable: platformReady(),
      },
    });
  } catch (error) {
    console.error("Get plans error:", error);
    return jsonError("Something went wrong", 500);
  }
}

// POST — Razorpay order banao (naya plan ya renewal)
export async function POST(request: Request) {
  try {
    const user = await currentUser();
    if (!user) return jsonError("Not logged in", 401);
    if (!platformReady()) return jsonError("Payments are not configured yet. Please try again later.", 503);

    const body = await request.json().catch(() => ({}));
    const plan = body.planId
      ? await db.plan.findFirst({ where: { id: String(body.planId), isActive: true } })
      : null;
    if (!plan) return jsonError("Please select a plan", 400);

    const amountInPaise = Math.round(Number(plan.price) * 100);
    const rzpOrder = await platformClient().orders.create({
      amount: amountInPaise,
      currency: "INR",
      receipt: `sub_${Date.now()}`,
      notes: { type: "subscription", product: PRODUCT, userId: user.id, planId: plan.id, planName: plan.displayName },
    });

    const subscription = await db.subscription.create({
      data: {
        userId: user.id,
        restaurantId: user.restaurantId || null,
        // Main branch = null (purana tareeka), doosri branch = uska id
        outletId: user.outlet && !user.outlet.isMain ? user.outlet.id : null,
        planId: plan.id,
        product: PRODUCT,
        status: "PENDING",
        razorpayOrderId: rzpOrder.id,
        amount: Number(plan.price),
      },
    });

    return NextResponse.json({
      success: true,
      data: {
        subscriptionId: subscription.id,
        keyId: process.env.RAZORPAY_KEY_ID,
        orderId: rzpOrder.id,
        amount: amountInPaise,
        currency: "INR",
        planName: plan.displayName,
        prefill: { name: user.name, email: user.email, contact: user.phone || undefined },
      },
    });
  } catch (error) {
    console.error("Create subscription order error:", error);
    return jsonError("Could not start the payment. Please try again.", 500);
  }
}

const verifySchema = z.object({
  subscriptionId: z.string().min(1),
  razorpayPaymentId: z.string().min(1),
  razorpayOrderId: z.string().min(1),
  razorpaySignature: z.string().min(1),
});

// PATCH — Checkout ke baad payment verify karke plan ACTIVE
export async function PATCH(request: Request) {
  try {
    const user = await currentUser();
    if (!user) return jsonError("Not logged in", 401);

    const parsed = verifySchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError("Invalid payment details", 400);
    const { subscriptionId, razorpayPaymentId, razorpayOrderId, razorpaySignature } = parsed.data;

    const subscription = await db.subscription.findUnique({ where: { id: subscriptionId } });
    // Order ID bhi match hona chahiye — kisi aur payment ka signature yahan nahi chalega
    if (!subscription || subscription.userId !== user.id || subscription.razorpayOrderId !== razorpayOrderId) {
      return jsonError("Subscription not found", 404);
    }

    const valid = verifyPlatformCheckout(razorpayOrderId, razorpayPaymentId, razorpaySignature);
    if (!valid) {
      if (subscription.status === "PENDING") {
        await db.subscription.update({ where: { id: subscriptionId }, data: { status: "FAILED" } });
      }
      return jsonError("Payment verification failed", 400);
    }

    const active = await activateSubscription(subscriptionId, razorpayPaymentId);
    return NextResponse.json({ success: true, data: { status: "ACTIVE", endDate: active?.endDate } });
  } catch (error) {
    console.error("Verify subscription payment error:", error);
    return jsonError("Something went wrong", 500);
  }
}
