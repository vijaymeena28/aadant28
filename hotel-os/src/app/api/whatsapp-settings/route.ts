import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/api";
import { WA_TEMPLATES } from "@/lib/hotel/wa-messages";
import { waNumber, whatsappConfigured } from "@/lib/whatsapp";

// Auto WhatsApp ki setting — kaunse message jaayein, owner ka number; neeche aakhri bheje gaye messages.
// Dekh sakte hain owner / manager; badal sirf owner (paisa lagta hai)

const DEFAULTS = { enabled: false, bookingConfirm: true, arrivalReminder: true, checkoutBill: true, reviewRequest: true, ownerSummary: true, ownerPhone: null as string | null };

export async function GET() {
  try {
    const auth = await requireAuth("settings");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const [s, recent] = await Promise.all([
      db.hotelWhatsApp.findUnique({ where: { restaurantId: ctx.restaurantId } }),
      db.whatsAppMessage.findMany({ where: { restaurantId: ctx.restaurantId }, orderBy: { createdAt: "desc" }, take: 15, select: { id: true, kind: true, to: true, status: true, error: true, createdAt: true } }),
    ]);
    const { enabled, bookingConfirm, arrivalReminder, checkoutBill, reviewRequest, ownerSummary, ownerPhone } = s ?? DEFAULTS;
    return NextResponse.json({
      success: true,
      data: {
        configured: whatsappConfigured(),
        canEdit: ctx.role === "OWNER",
        settings: { enabled, bookingConfirm, arrivalReminder, checkoutBill, reviewRequest, ownerSummary, ownerPhone: ownerPhone ?? "" },
        recent: recent.map((m) => ({ ...m, label: WA_TEMPLATES[m.kind as keyof typeof WA_TEMPLATES]?.label ?? m.kind, to: `…${m.to.slice(-4)}` })),
      },
    });
  } catch (error) {
    console.error("WhatsApp settings load error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const schema = z.object({
  enabled: z.boolean(),
  bookingConfirm: z.boolean(),
  arrivalReminder: z.boolean(),
  checkoutBill: z.boolean(),
  reviewRequest: z.boolean(),
  ownerSummary: z.boolean(),
  ownerPhone: z.string().trim().max(20).refine((v) => v === "" || !!waNumber(v), "Enter a valid WhatsApp number"),
});

export async function PATCH(request: Request) {
  try {
    const auth = await requireAuth("settings");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    if (ctx.role !== "OWNER") return jsonError("Only the owner can change WhatsApp messages", 403);
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Invalid details", 400);
    const data = { ...parsed.data, ownerPhone: parsed.data.ownerPhone || null };
    await db.hotelWhatsApp.upsert({ where: { restaurantId: ctx.restaurantId }, create: { restaurantId: ctx.restaurantId, ...data }, update: data });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("WhatsApp settings save error:", error);
    return jsonError("Something went wrong", 500);
  }
}
