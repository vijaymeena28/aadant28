import { refreshSite } from "@/lib/hotel/site";
import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/api";
import { encrypt } from "@/lib/crypto";

// Advance lene ke tareeke — UPI (owner ka UPI ID), Cash (reception), Razorpay (owner ka apna account)
export async function GET() {
  try {
    const auth = await requireAuth("settings");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const s = await db.paymentSettings.findUnique({ where: { restaurantId: ctx.restaurantId } });
    return NextResponse.json({
      success: true,
      data: {
        cashEnabled: s ? s.counterEnabled : true,
        upiEnabled: !!s?.upiEnabled,
        upiId: s?.upiId ?? "",
        upiPayeeName: s?.upiPayeeName ?? "",
        razorpayEnabled: !!s?.razorpayEnabled,
        razorpayKeyId: s?.razorpayKeyId ?? "",
        // Secret kabhi wapas nahi bhejte — sirf "daala hua hai"
        razorpaySecretSaved: !!s?.razorpayKeySecretEnc,
        canEditRazorpay: ctx.role === "OWNER",
      },
    });
  } catch (error) {
    console.error("Get payment settings error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const schema = z.object({
  cashEnabled: z.boolean().optional(),
  upiEnabled: z.boolean().optional(),
  upiId: z.string().trim().max(80).optional(),
  upiPayeeName: z.string().trim().max(60).optional(),
  razorpayEnabled: z.boolean().optional(),
  razorpayKeyId: z.string().trim().max(60).optional(),
  // Khaali = purana secret hi rakho
  razorpayKeySecret: z.string().trim().max(100).optional(),
});

export async function PATCH(request: Request) {
  try {
    const auth = await requireAuth("settings");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError("Invalid details", 400);
    const d = parsed.data;

    if (d.upiId && !/^[a-zA-Z0-9._-]{2,256}@[a-zA-Z]{2,64}$/.test(d.upiId)) return jsonError("UPI ID looks wrong. Example: hotelname@okaxis", 400);

    const touchesRazorpay = d.razorpayEnabled !== undefined || d.razorpayKeyId !== undefined || !!d.razorpayKeySecret;
    // Paisa kis account mein jaaye — sirf owner badle
    if (touchesRazorpay && ctx.role !== "OWNER") return jsonError("Only the owner can change Razorpay keys", 403);
    if (d.razorpayKeyId && !/^rzp_(live|test)_[A-Za-z0-9]+$/.test(d.razorpayKeyId)) return jsonError("Razorpay Key ID should start with rzp_live_ or rzp_test_", 400);

    const current = await db.paymentSettings.findUnique({ where: { restaurantId: ctx.restaurantId } });
    // UPI ID = guest ka paisa kis account mein jaaye — Razorpay ki tarah sirf owner badle (manager apni UPI na daal sake).
    // Form har baar purani UPI bhi bhejta hai, isliye sirf badla hua dekho.
    const upiChanged =
      (d.upiId !== undefined && (d.upiId || null) !== (current?.upiId ?? null)) ||
      (d.upiPayeeName !== undefined && (d.upiPayeeName || null) !== (current?.upiPayeeName ?? null)) ||
      (d.upiEnabled !== undefined && d.upiEnabled !== !!current?.upiEnabled);
    if (upiChanged && ctx.role !== "OWNER") return jsonError("Only the owner can change the UPI details", 403);
    const upiId =d.upiId !== undefined ? d.upiId || null : current?.upiId ?? null;
    const keyId = d.razorpayKeyId !== undefined ? d.razorpayKeyId || null : current?.razorpayKeyId ?? null;
    const secretEnc = d.razorpayKeySecret ? encrypt(d.razorpayKeySecret) : current?.razorpayKeySecretEnc ?? null;
    if (d.upiEnabled && !upiId) return jsonError("Enter your UPI ID to turn on UPI", 400);
    if (d.razorpayEnabled && (!keyId || !secretEnc)) return jsonError("Enter both Razorpay Key ID and Key Secret to turn on Razorpay", 400);

    const data = {
      counterEnabled: d.cashEnabled,
      upiEnabled: d.upiEnabled,
      upiId,
      upiPayeeName: d.upiPayeeName !== undefined ? d.upiPayeeName || null : undefined,
      razorpayEnabled: d.razorpayEnabled,
      razorpayKeyId: keyId,
      razorpayKeySecretEnc: secretEnc,
    };
    await db.paymentSettings.upsert({
      where: { restaurantId: ctx.restaurantId },
      create: { restaurantId: ctx.restaurantId, ...data },
      update: data,
    });
    await db.auditLog.create({
      data: { userId: ctx.userId, restaurantId: ctx.restaurantId, action: "PAYMENT_SETTINGS", entity: "PaymentSettings", details: { razorpayChanged: touchesRazorpay } },
    });
    // Website par "pay karke book" isi par tika hai — site ka cache turant naya
    const site = await db.businessSite.findUnique({ where: { restaurantId: ctx.restaurantId }, select: { name: true } }).catch(() => null);
    if (site) refreshSite(site.name);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Save payment settings error:", error);
    return jsonError("Something went wrong", 500);
  }
}
