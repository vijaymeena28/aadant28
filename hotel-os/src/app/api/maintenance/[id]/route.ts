import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/api";
import { HotelError } from "@/lib/hotel";
import { releaseRoom } from "@/lib/hotel/tickets";
import { otaCountsChanged } from "@/lib/hotel/ota-counts";

// Ticket: start (kaam shuru) / done (theek, kharcha) / cancel / assign / update
const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("start") }),
  z.object({
    action: z.literal("done"),
    cost: z.coerce.number().min(0).max(10000000).optional(),
    resolution: z.string().trim().max(300).optional(),
  }),
  z.object({ action: z.literal("cancel"), resolution: z.string().trim().max(300).optional() }),
  z.object({ action: z.literal("assign"), assignedToId: z.string().nullable() }),
  z.object({ action: z.literal("priority"), priority: z.enum(["LOW", "NORMAL", "URGENT"]) }),
]);

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAuth("housekeeping");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const { id } = await params;
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Invalid details", 400);
    const body = parsed.data;

    await db.$transaction(async (tx) => {
      const t = await tx.maintenanceTicket.findFirst({ where: { id, outletId: ctx.outletId } });
      if (!t) throw new HotelError("Ticket not found", 404);
      const closed = t.status === "DONE" || t.status === "CANCELLED";

      if (body.action === "assign") {
        if (body.assignedToId && !(await tx.restaurantUser.findFirst({ where: { userId: body.assignedToId, restaurantId: ctx.restaurantId }, select: { id: true } }))) {
          throw new HotelError("Staff member not found", 404);
        }
        await tx.maintenanceTicket.update({ where: { id }, data: { assignedToId: body.assignedToId } });
        return;
      }
      if (body.action === "priority") {
        await tx.maintenanceTicket.update({ where: { id }, data: { priority: body.priority } });
        return;
      }
      if (closed) throw new HotelError("This ticket is already closed");
      if (body.action === "start") {
        await tx.maintenanceTicket.update({ where: { id }, data: { status: "IN_PROGRESS", assignedToId: t.assignedToId ?? ctx.userId } });
        return;
      }
      await tx.maintenanceTicket.update({
        where: { id },
        data: {
          status: body.action === "done" ? "DONE" : "CANCELLED",
          doneAt: new Date(),
          cost: body.action === "done" && body.cost !== undefined ? body.cost : undefined,
          resolution: body.resolution || null,
        },
      });
      // Room ab theek — aur koi ticket na ho toh Ready
      if (t.roomId && t.blocksRoom) await releaseRoom(tx, t.roomId, t.id);
    });

    // Room ki ginti badli — OTA par ginti (haath wali) dobara
    otaCountsChanged(ctx.outletId);
    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof HotelError) return jsonError(error.message, error.status);
    console.error("Update ticket error:", error);
    return jsonError("Something went wrong", 500);
  }
}
