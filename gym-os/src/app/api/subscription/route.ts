import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getLiveSession } from "@/lib/live-session";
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
import { checkoutPrice, COUPON_HOLD_MS, findUsableCoupon, getWebsiteOffer, normalizeCoupon, planPrice } from "@/lib/plan-pricing";

function jsonError(error: string, status: number) {
  return NextResponse.json({ success: false, error }, { status });
}

async function currentUser() {
  const session = await getLiveSession();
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

    // Sirf isi app (restaurant / hotel) ke plans — offer chalu ho toh offer price
    const [plans, websiteOffer] = await Promise.all([
      db.plan.findMany({ where: { isActive: true, product: PRODUCT }, orderBy: { sortOrder: "asc" } }),
      getWebsiteOffer(PRODUCT),
    ]);
    const active =
      user.restaurantId && user.outlet && !user.outlet.isMain
        ? await activeSubscriptionForOutlet(user.outlet.id)
        : user.restaurantId
          ? await activeSubscriptionForRestaurant(user.restaurantId)
          : await activeSubscriptionForUser(user.id);

    return NextResponse.json({
      success: true,
      data: {
        plans: plans.map((p) => {
          const offer = planPrice(p);
          return {
            id: p.id,
            displayName: p.displayName,
            description: p.description,
            duration: p.duration,
            features: p.features,
            price: offer.price,
            listPrice: offer.listPrice,
            offerLabel: offer.offerLabel,
            offerEndsAt: offer.offerEndsAt,
          };
        }),
        activeSubscription: active
          ? {
              id: active.id,
              planName: active.plan.displayName,
              startDate: active.startDate,
              endDate: active.endDate,
              amount: Number(active.amount),
              isTrial: active.source === "TRIAL_CODE" || active.source === "FREE_TRIAL",
            }
          : null,
        freeAccess: subscriptionRequired() ? isFreeUser(user) : true,
        // Doosri branch ho toh plan uske naam pe — page pe dikhane ke liye
        branch: user.outlet && !user.outlet.isMain ? { name: user.outlet.name } : null,
        paymentsAvailable: platformReady(),
        // Website wala event offer — Subscribe page pe "ye code lagao" hint
        websiteOffer: websiteOffer ? { code: websiteOffer.code, title: websiteOffer.title } : null,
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
    if (!platformReady()) {
      // console.error = admin ko alert email (lib/alert.ts) — koi plan khareedna chahta tha par Razorpay keys nahi hain
      console.error("Plan payment could not start: Razorpay keys (RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET) are not set");
      return jsonError("Payments are not configured yet. Please try again later.", 503);
    }

    const body = await request.json().catch(() => ({}));
    const plan = body.planId
      ? await db.plan.findFirst({ where: { id: String(body.planId), isActive: true, product: PRODUCT } })
      : null;
    if (!plan) return jsonError("Please select a plan", 400);

    // Isi coupon se pehle khola hua checkout (COUPON_HOLD_MS ke andar, abhi pay nahi hua): usi plan ka ho toh wahi
    // Razorpay order dobara kholo (naya nahi), doosre plan ka ho toh purana band karo. Warna ek "sirf ek baar" wala
    // coupon kai checkout khol ke sab pay karke kai baar lag jaata.
    if (typeof body.couponCode === "string" && body.couponCode.trim()) {
      const open = await db.subscription.findFirst({
        where: {
          userId: user.id,
          product: PRODUCT,
          status: "PENDING",
          createdAt: { gte: new Date(Date.now() - COUPON_HOLD_MS) },
          coupon: { code: normalizeCoupon(body.couponCode) },
        },
        orderBy: { createdAt: "desc" },
      });
      if (open?.razorpayOrderId && open.planId === plan.id) {
        return NextResponse.json({
          success: true,
          data: {
            subscriptionId: open.id,
            keyId: process.env.RAZORPAY_KEY_ID,
            orderId: open.razorpayOrderId,
            amount: Math.round(Number(open.amount) * 100),
            currency: "INR",
            planName: plan.displayName,
            prefill: { name: user.name, email: user.email, contact: user.phone || undefined },
          },
        });
      }
      // FAILED = adhoora/chhoda hua (PENDING jaisa hi gina jaata hai, asli plan nahi). Baad mein pay ho gaya toh bhi
      // activateSubscription use chalu kar deta hai — kisi ka paisa nahi atakta.
      if (open) await db.subscription.updateMany({ where: { id: open.id, status: "PENDING" }, data: { status: "FAILED" } });
    }

    // Coupon dala ho toh dobara poori jaanch — price server pe hi banta hai
    let coupon = null;
    if (typeof body.couponCode === "string" && body.couponCode.trim()) {
      const check = await findUsableCoupon(body.couponCode, PRODUCT, user.id);
      if (!check.ok) return jsonError(check.error, 400);
      coupon = check.coupon;
    }
    const price = checkoutPrice(plan, coupon);
    if (coupon && price.couponOff === 0) return jsonError("This coupon does not apply to this plan", 400);

    const amountInPaise = Math.round(price.amount * 100);
    const rzpOrder = await platformClient().orders.create({
      amount: amountInPaise,
      currency: "INR",
      receipt: `sub_${Date.now()}`,
      notes: { type: "subscription", product: PRODUCT, userId: user.id, planId: plan.id, planName: plan.displayName, coupon: coupon?.code ?? "" },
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
        amount: price.amount,
        listPrice: price.listPrice,
        discount: price.discount,
        couponId: coupon?.id ?? null,
        note: [price.offerLabel, coupon && `Coupon ${coupon.code}`].filter(Boolean).join(" · ") || null,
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
      console.error("Plan payment check failed: Razorpay signature did not match");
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
