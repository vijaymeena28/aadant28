import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/api";
import { HotelError } from "@/lib/hotel";
import { createTicket, openBlockingTicket } from "@/lib/hotel/tickets";
import { otaCountsChanged } from "@/lib/hotel/ota-counts";

// Housekeeping — safai ho gayi (Ready), maintenance mein daalo / nikalo.
// OCCUPIED sirf check-in / check-out se badalta hai, yahan se nahi.
const schema = z.object({
  roomId: z.string().min(1),
  status: z.enum(["AVAILABLE", "CLEANING", "MAINTENANCE"]),
  note: z.string().trim().max(200).optional().nullable(),
});

export async function POST(request: Request) {
  try {
    const auth = await requireAuth("housekeeping");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError("Invalid details", 400);
    const { roomId, status, note } = parsed.data;

    const room = await db.room.findFirst({ where: { id: roomId, outletId: ctx.outletId, isActive: true } });
    if (!room) return jsonError("Room not found", 404);
    if (room.status === "OCCUPIED") return jsonError("A guest is staying in this room. Check them out first.", 400);

    const updated = await db.$transaction(async (tx) => {
      // Maintenance ticket ke saath tal-mel
      const blocking = await openBlockingTicket(tx, room.id);
      if (status === "AVAILABLE" && blocking) {
        if (room.status !== "MAINTENANCE") {
          throw new HotelError(`Ticket ${blocking.ticketNumber} (${blocking.title}) is still open for this room. Finish it in Maintenance first.`);
        }
        // "Fixed · ready" — khule ticket band
        await tx.maintenanceTicket.updateMany({
          where: { roomId: room.id, blocksRoom: true, status: { in: ["OPEN", "IN_PROGRESS"] } },
          data: { status: "DONE", doneAt: new Date(), resolution: "Marked ready from housekeeping" },
        });
      }
      // "Report a problem" — ticket bhi ban jaata hai (pehle se na ho toh)
      if (status === "MAINTENANCE" && !blocking) {
        await createTicket(tx, ctx, { roomId: room.id, title: note || "Room needs repair", blocksRoom: true });
      }
      return tx.room.update({
        where: { id: room.id },
        data: {
          status,
          statusUpdatedAt: new Date(),
          // Ready hua toh purana note hata do; warna naya note (diya ho toh)
          note: status === "AVAILABLE" ? null : note === undefined ? undefined : note || null,
        },
      });
    });

    await db.auditLog.create({
      data: {
        userId: ctx.userId,
        restaurantId: ctx.restaurantId,
        action: "ROOM_STATUS",
        entity: "Room",
        entityId: room.id,
        details: { number: room.number, from: room.status, to: status, note: note || null },
      },
    });

    // Room ki ginti badli — OTA par ginti (haath wali) dobara
    otaCountsChanged(ctx.outletId);
    return NextResponse.json({ success: true, data: updated });
  } catch (error) {
    if (error instanceof HotelError) return jsonError(error.message, error.status);
    console.error("Room status error:", error);
    return jsonError("Something went wrong", 500);
  }
}
