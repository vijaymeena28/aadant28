import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAuth, jsonError } from "@/lib/api";

const schema = z.object({ id: z.string().uuid() });

// PATCH — staff ne table ki call sambhal li ("Done") — customer ko "Staff aa raha hai ✓" dikhta hai
export async function PATCH(request: Request) {
  try {
    const auth = await requireAuth("orders");
    if (auth.error) return auth.error;
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError("Invalid request", 400);
    await db.tableCall.updateMany({
      where: { id: parsed.data.id, restaurantId: auth.ctx.restaurantId, status: "OPEN" },
      data: { status: "DONE", resolvedAt: new Date(), resolvedBy: auth.ctx.userId },
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Table call update error:", error);
    return jsonError("Something went wrong", 500);
  }
}
