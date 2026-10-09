import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/api";

// Ek MMT / Goibibo email — pura text dekho; "ho gaya" / "chhodo" mark karo
type Params = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Params) {
  try {
    const auth = await requireAuth("rooms");
    if (auth.error) return auth.error;
    const { id } = await params;
    const e = await db.otaEmail.findFirst({
      where: { id, outletId: auth.ctx.outletId },
      select: { id: true, fromAddress: true, subject: true, text: true, status: true, receivedAt: true, bookingId: true, note: true },
    });
    if (!e) return jsonError("Email not found", 404);
    return NextResponse.json({ success: true, data: e });
  } catch (error) {
    console.error("OTA email open error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const schema = z.object({
  status: z.enum(["DONE", "IGNORED", "NEEDS_REVIEW"]),
  note: z.string().trim().max(200).optional(),
});

export async function PATCH(request: Request, { params }: Params) {
  try {
    const auth = await requireAuth("rooms");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const { id } = await params;
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError("Invalid details", 400);
    const { status, note } = parsed.data;
    const back = status === "NEEDS_REVIEW";
    const { count } = await db.otaEmail.updateMany({
      where: { id, outletId: ctx.outletId },
      data: { status, note: note ?? undefined, handledAt: back ? null : new Date(), handledById: back ? null : ctx.userId },
    });
    if (!count) return jsonError("Email not found", 404);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("OTA email update error:", error);
    return jsonError("Something went wrong", 500);
  }
}
