import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { jsonError } from "@/lib/api";
import { rateLimit, clientIp } from "@/lib/rate-limit";
import { getPublicSite } from "@/lib/my-site";
import { SITE_NAME_RE } from "@/lib/my-site-rules";
import { getPaymentSettings, verifyCheckoutSignature } from "@/lib/payments";
import type { OrderPaymentMode } from "@prisma/client";
import { checkoutPaid, checkoutStatus, settleCheckout } from "@/lib/site-checkout";

// Website ke order / table booking ka payment. Bina login; chaabi = checkout id (uuid, andaaza nahi lag sakta).
// POST — Razorpay checkout ke baad signature jaanch, phir order / booking banti hai.
// GET  — haal (order number, token, taiyaar hua ya nahi). Payment adhoora dikhe toh Razorpay se pooch bhi leta hai.
const schema = z.object({
  checkoutId: z.string().uuid(),
  razorpay_order_id: z.string().min(1).max(100),
  razorpay_payment_id: z.string().min(1).max(100),
  razorpay_signature: z.string().min(1).max(200),
});

async function siteOf(name: string) {
  return SITE_NAME_RE.test(name) ? getPublicSite(name) : null;
}

export async function POST(request: Request, { params }: { params: Promise<{ name: string }> }) {
  try {
    const { name } = await params;
    const site = await siteOf(name);
    if (!site) return jsonError("Not found", 404);
    if (!(await rateLimit(`sitepay:${clientIp(request)}`, 40, 60_000))) return jsonError("Too many requests. Please wait a moment.", 429);
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError("Invalid request", 400);
    const d = parsed.data;

    const c = await db.siteCheckout.findFirst({ where: { id: d.checkoutId, restaurantId: site.restaurantId }, select: { id: true, mode: true, razorpayOrderId: true } });
    if (!c || c.mode === "COUNTER" || !c.razorpayOrderId || c.razorpayOrderId !== d.razorpay_order_id) return jsonError("Invalid payment", 400);
    const settings = await getPaymentSettings(site.restaurantId);
    // Galat signature pe kuch mat badlo
    if (!verifyCheckoutSignature(c.mode as OrderPaymentMode, settings, d.razorpay_order_id, d.razorpay_payment_id, d.razorpay_signature)) {
      return jsonError("Payment verification failed", 400);
    }
    await checkoutPaid(c.id, d.razorpay_payment_id);
    return NextResponse.json({ success: true, data: await checkoutStatus(c.id, site.restaurantId) });
  } catch (error) {
    console.error("Site pay verify error:", error);
    return jsonError("Something went wrong", 500);
  }
}

export async function GET(request: Request, { params }: { params: Promise<{ name: string }> }) {
  try {
    const { name } = await params;
    const site = await siteOf(name);
    if (!site) return jsonError("Not found", 404);
    if (!(await rateLimit(`sitepay:${clientIp(request)}`, 40, 60_000))) return jsonError("Too many requests. Please wait a moment.", 429);
    const id = new URL(request.url).searchParams.get("id") || "";
    if (!z.string().uuid().safeParse(id).success) return jsonError("Not found", 404);
    let status = await checkoutStatus(id, site.restaurantId);
    if (!status) return jsonError("Not found", 404);
    // Payment adhoora / order abhi nahi bana — Razorpay se pooch lo (30 second mein ek baar), phir taaza haal
    if (status.state === "PAYMENT" || status.state === "CONFIRMING") {
      await settleCheckout(id);
      status = (await checkoutStatus(id, site.restaurantId)) ?? status;
    }
    return NextResponse.json({ success: true, data: status });
  } catch (error) {
    console.error("Site pay status error:", error);
    return jsonError("Something went wrong", 500);
  }
}
