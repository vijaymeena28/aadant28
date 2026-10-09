import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/api";

// Lost item: guest ko diya (kisko) / hata diya (daan, phenka) / wapas "hotel ke paas"
const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("return"), returnedTo: z.string().trim().min(2, "Who took it?").max(120), note: z.string().trim().max(300).optional() }),
  z.object({ action: z.literal("dispose"), note: z.string().trim().max(300).optional() }),
  z.object({ action: z.literal("reopen") }),
  z.object({ action: z.literal("update"), storedAt: z.string().trim().max(80).optional(), note: z.string().trim().max(300).optional() }),
]);

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAuth("housekeeping");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const { id } = await params;
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Invalid details", 400);
    const b = parsed.data;

    const data =
      b.action === "return"
        ? { status: "RETURNED" as const, returnedTo: b.returnedTo, returnedAt: new Date(), note: b.note || undefined }
        : b.action === "dispose"
          ? { status: "DISPOSED" as const, returnedAt: new Date(), note: b.note || undefined }
          : b.action === "reopen"
            ? { status: "KEPT" as const, returnedTo: null, returnedAt: null }
            : { storedAt: b.storedAt === undefined ? undefined : b.storedAt || null, note: b.note === undefined ? undefined : b.note || null };

    const { count } = await db.lostItem.updateMany({ where: { id, outletId: ctx.outletId }, data });
    if (!count) return jsonError("Item not found", 404);
    await db.auditLog.create({ data: { userId: ctx.userId, restaurantId: ctx.restaurantId, action: `LOST_${b.action.toUpperCase()}`, entity: "LostItem", entityId: id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Update lost item error:", error);
    return jsonError("Something went wrong", 500);
  }
}
