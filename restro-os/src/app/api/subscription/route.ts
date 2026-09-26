import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import Razorpay from "razorpay";

const razorpay = new Razorpay({
  key_id: process.env.RAZORPAY_KEY_ID!,
  key_secret: process.env.RAZORPAY_KEY_SECRET!,
});

// GET — Plans list + user subscription status
export async function GET() {
  try {
    const session = await getSession();
    if (!session.userId) {
      return NextResponse.json({ success: false, error: "Not logged in" }, { status: 401 });
    }

    const plans = await db.plan.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: "asc" },
    });

    const activeSubscription = await db.subscription.findFirst({
      where: {
        userId: session.userId,
        status: "ACTIVE",
        endDate: { gte: new Date() },
      },
      include: { plan: true },
    });

    return NextResponse.json({
      success: true,
      data: { plans, activeSubscription },
    });
  } catch (error) {
    console.error("Get plans error:", error);
    return NextResponse.json({ success: false, error: "Something went wrong" }, { status: 500 });
  }
}

// POST — Razorpay order create karo
export async function POST(request: Request) {
  try {
    const session = await getSession();
    if (!session.userId) {
      return NextResponse.json({ success: false, error: "Not logged in" }, { status: 401 });
    }

    const body = await request.json();
    const { planId } = body;

    if (!planId) {
      return NextResponse.json({ success: false, error: "Plan select karo" }, { status: 400 });
    }

    const plan = await db.plan.findUnique({ where: { id: planId } });
    if (!plan) {
      return NextResponse.json({ success: false, error: "Plan not found" }, { status: 404 });
    }

    // Razorpay order create karo
    const amountInPaise = Math.round(Number(plan.price) * 100);

    const razorpayOrder = await razorpay.orders.create({
      amount: amountInPaise,
      currency: "INR",
      receipt: `sub_${session.userId}_${Date.now()}`,
      notes: {
        userId: session.userId,
        planId: plan.id,
        planName: plan.displayName,
      },
    });

    // Subscription record banao (PENDING status)
    const subscription = await db.subscription.create({
      data: {
        userId: session.userId,
        planId: plan.id,
        status: "PENDING",
        razorpayOrderId: razorpayOrder.id,
        amount: Number(plan.price),
      },
    });

    return NextResponse.json({
      success: true,
      data: {
        subscriptionId: subscription.id,
        orderId: razorpayOrder.id,
        amount: amountInPaise,
        currency: "INR",
        planName: plan.displayName,
      },
    });
  } catch (error) {
    console.error("Create order error:", error);
    return NextResponse.json({ success: false, error: "Something went wrong" }, { status: 500 });
  }
}

// PATCH — Payment verify karo
export async function PATCH(request: Request) {
  try {
    const session = await getSession();
    if (!session.userId) {
      return NextResponse.json({ success: false, error: "Not logged in" }, { status: 401 });
    }

    const body = await request.json();
    const { subscriptionId, razorpayPaymentId, razorpayOrderId, razorpaySignature } = body;

    // Subscription dhundho
    const subscription = await db.subscription.findUnique({
      where: { id: subscriptionId },
      include: { plan: true },
    });

    if (!subscription || subscription.userId !== session.userId) {
      return NextResponse.json({ success: false, error: "Subscription not found" }, { status: 404 });
    }

    // Signature verify karo
    const crypto = require("crypto");
    const expectedSignature = crypto
      .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET!)
      .update(`${razorpayOrderId}|${razorpayPaymentId}`)
      .digest("hex");

    if (expectedSignature !== razorpaySignature) {
      await db.subscription.update({
        where: { id: subscriptionId },
        data: { status: "FAILED" },
      });
      return NextResponse.json({ success: false, error: "Payment verification failed" }, { status: 400 });
    }

    // Payment verified — subscription activate karo
    const startDate = new Date();
    const endDate = new Date();
    endDate.setDate(endDate.getDate() + subscription.plan.duration);

    await db.subscription.update({
      where: { id: subscriptionId },
      data: {
        status: "ACTIVE",
        razorpayPaymentId,
        startDate,
        endDate,
      },
    });

    return NextResponse.json({ success: true, data: { status: "ACTIVE" } });
  } catch (error) {
    console.error("Verify payment error:", error);
    return NextResponse.json({ success: false, error: "Something went wrong" }, { status: 500 });
  }
}