import { NextResponse } from "next/server";
import Razorpay from "razorpay";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAuth, jsonError } from "@/lib/api";
import { encrypt } from "@/lib/crypto";
import { refreshSite } from "@/lib/my-site";
import { getPaymentSettings, platformFeePercent, platformReady, type PaymentSettingsRow } from "@/lib/payments";

function publicView(s: PaymentSettingsRow) {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "";
  return {
    counterEnabled: s.counterEnabled,
    upiEnabled: s.upiEnabled,
    upiId: s.upiId,
    upiPayeeName: s.upiPayeeName,
    razorpayEnabled: s.razorpayEnabled,
    razorpayKeyId: s.razorpayKeyId,
    hasRazorpaySecret: !!s.razorpayKeySecretEnc,
    hasWebhookSecret: !!s.razorpayWebhookSecretEnc,
    webhookUrl: `${appUrl}/api/webhooks/razorpay/${s.restaurantId}`,
    platformEnabled: s.platformEnabled,
    platformAvailable: platformReady(),
    platformFeePercent: platformFeePercent(),
    linkedAccountId: s.linkedAccountId,
    linkedAccountStatus: s.linkedAccountStatus,
    settlementAccountLast4: s.settlementAccountLast4,
  };
}

// GET — Payment settings (secrets kabhi wapas nahi bhejte)
export async function GET() {
  try {
    const auth = await requireAuth("payments");
    if (auth.error) return auth.error;
    const settings = await getPaymentSettings(auth.ctx.restaurantId);
    return NextResponse.json({ success: true, data: publicView(settings) });
  } catch (error) {
    console.error("Get payment settings error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const updateSchema = z.object({
  counterEnabled: z.boolean().optional(),
  upiEnabled: z.boolean().optional(),
  upiId: z
    .string()
    .trim()
    .regex(/^[a-zA-Z0-9._-]{2,256}@[a-zA-Z]{2,64}$/, "Please enter a valid UPI ID (e.g. name@okaxis)")
    .optional(),
  upiPayeeName: z.string().trim().max(60).optional(),
  razorpayEnabled: z.boolean().optional(),
  razorpayKeyId: z.string().trim().regex(/^rzp_(test|live)_[A-Za-z0-9]+$/, "Invalid Razorpay Key ID").optional(),
  razorpayKeySecret: z.string().trim().min(10).max(100).optional(),
  razorpayWebhookSecret: z.string().trim().min(8).max(100).optional(),
  platformEnabled: z.boolean().optional(),
});

// PATCH — Owner payment options update kare
export async function PATCH(request: Request) {
  try {
    const auth = await requireAuth("payments");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const parsed = updateSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Invalid data", 400);
    const body = parsed.data;

    const current = await getPaymentSettings(ctx.restaurantId);
    const next = { ...current };

    if (body.counterEnabled !== undefined) next.counterEnabled = body.counterEnabled;
    if (body.upiId !== undefined) next.upiId = body.upiId;
    if (body.upiPayeeName !== undefined) next.upiPayeeName = body.upiPayeeName || null;
    if (body.upiEnabled !== undefined) next.upiEnabled = body.upiEnabled;
    if (next.upiEnabled && !next.upiId) return jsonError("Please enter your UPI ID first", 400);

    // Nayi Razorpay keys — pehle Razorpay se check karo ki sahi hain
    const keyChanged = body.razorpayKeyId !== undefined || body.razorpayKeySecret !== undefined;
    if (keyChanged) {
      const keyId = body.razorpayKeyId ?? current.razorpayKeyId;
      if (!keyId || !body.razorpayKeySecret) {
        return jsonError("Please enter both Razorpay Key ID and Key Secret", 400);
      }
      try {
        await new Razorpay({ key_id: keyId, key_secret: body.razorpayKeySecret }).orders.all({ count: 1 });
      } catch {
        return jsonError("Razorpay rejected these keys. Please check the Key ID and Key Secret.", 400);
      }
      next.razorpayKeyId = keyId;
      next.razorpayKeySecretEnc = encrypt(body.razorpayKeySecret);
    }
    if (body.razorpayWebhookSecret) next.razorpayWebhookSecretEnc = encrypt(body.razorpayWebhookSecret);
    if (body.razorpayEnabled !== undefined) next.razorpayEnabled = body.razorpayEnabled;
    if (next.razorpayEnabled && !(next.razorpayKeyId && next.razorpayKeySecretEnc)) {
      return jsonError("Please add your Razorpay keys first", 400);
    }

    if (body.platformEnabled !== undefined) next.platformEnabled = body.platformEnabled;
    if (next.platformEnabled && next.linkedAccountStatus !== "activated") {
      return jsonError("AADANT28 Payments can be enabled once your bank account is activated", 400);
    }

    if (!next.counterEnabled && !next.upiEnabled && !next.razorpayEnabled && !next.platformEnabled) {
      return jsonError("Keep at least one payment option enabled, or customers cannot order", 400);
    }

    const data = {
      counterEnabled: next.counterEnabled,
      upiEnabled: next.upiEnabled,
      upiId: next.upiId,
      upiPayeeName: next.upiPayeeName,
      razorpayEnabled: next.razorpayEnabled,
      razorpayKeyId: next.razorpayKeyId,
      razorpayKeySecretEnc: next.razorpayKeySecretEnc,
      razorpayWebhookSecretEnc: next.razorpayWebhookSecretEnc,
      platformEnabled: next.platformEnabled,
    };

    const saved = await db.paymentSettings.upsert({
      where: { restaurantId: ctx.restaurantId },
      update: data,
      create: { restaurantId: ctx.restaurantId, ...data },
    });

    // Website par "Order online" / booking rakam isi par tika hai — site ka cache turant naya
    const site = await db.businessSite.findUnique({ where: { restaurantId: auth.ctx.restaurantId }, select: { name: true } }).catch(() => null);
    if (site) refreshSite(site.name);
    return NextResponse.json({ success: true, data: publicView(saved) });
  } catch (error) {
    console.error("Update payment settings error:", error);
    return jsonError("Something went wrong", 500);
  }
}
