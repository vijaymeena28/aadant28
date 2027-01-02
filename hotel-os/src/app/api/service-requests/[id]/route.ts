import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/api";
import { HotelError } from "@/lib/hotel";
import { lineText, type ServiceLine } from "@/lib/hotel/services";
import { SAC_FOOD } from "@/lib/hotel/tax";

// Staff: Accept (kaam shuru) → Done (pahuncha diya / ho gaya), ya Cancel.
// Food order (ORDER) Done hote hi room ke bill mein charge judta hai.
const schema = z.object({ action: z.enum(["accept", "done", "cancel"]) });

const NEXT: Record<string, { from: ("NEW" | "ACCEPTED")[]; to: "ACCEPTED" | "DONE" | "CANCELLED" }> = {
  accept: { from: ["NEW"], to: "ACCEPTED" },
  done: { from: ["NEW", "ACCEPTED"], to: "DONE" },
  cancel: { from: ["NEW", "ACCEPTED"], to: "CANCELLED" },
};

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireAuth("roomservice");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const { id } = await params;
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError("Invalid action", 400);
    const step = NEXT[parsed.data.action];

    await db.$transaction(async (tx) => {
      const r = await tx.serviceRequest.findFirst({ where: { id, outletId: ctx.outletId } });
      if (!r) throw new HotelError("Request not found", 404);
      if (ctx.role === "RESTAURANT" && r.kind !== "ORDER") throw new HotelError("You do not have permission to do this", 403);

      let chargeId: string | undefined;
      if (step.to === "DONE" && r.kind === "ORDER" && Number(r.total) > 0) {
        const booking = await tx.booking.findUnique({ where: { id: r.bookingId }, select: { status: true } });
        if (booking?.status !== "CHECKED_IN") {
          throw new HotelError("The guest has already checked out. Add this amount to their bill by hand or collect it directly.");
        }
        const lines = (r.items as ServiceLine[] | null) ?? [];
        const what = lines.map(lineText).join(", ");
        const charge = await tx.bookingCharge.create({
          data: { bookingId: r.bookingId, description: `Room service: ${what}`.slice(0, 200), amount: r.total, sacCode: SAC_FOOD, createdById: ctx.userId },
        });
        chargeId = charge.id;
      }

      // Do log ek saath dabayein toh bhi ek hi baar (status check ke saath update)
      const { count } = await tx.serviceRequest.updateMany({
        where: { id, status: { in: step.from } },
        data: { status: step.to, handledById: ctx.userId, chargeId },
      });
      if (!count) throw new HotelError("This request was already updated. Refresh the list.", 409);

      // Free items diye — jo stock se jude hain unka stock ghatao
      if (step.to === "DONE" && r.kind === "ITEMS") {
        const lines = (r.items as ServiceLine[] | null) ?? [];
        const linked = await tx.serviceItem.findMany({
          where: { id: { in: lines.map((l) => l.itemId) }, stockId: { not: null } },
          select: { id: true, stockId: true, stockPerUnit: true },
        });
        for (const l of lines) {
          const it = linked.find((x) => x.id === l.itemId);
          if (!it?.stockId) continue;
          const used = Math.round(l.qty * Number(it.stockPerUnit) * 100) / 100;
          await tx.hotelStock.update({ where: { id: it.stockId }, data: { quantity: { decrement: used } } });
          await tx.hotelStockMove.create({ data: { stockId: it.stockId, change: -used, reason: "GUEST", note: `${l.qty} × ${l.name}`, refId: r.id, createdById: ctx.userId } });
        }
      }
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof HotelError) return jsonError(error.message, error.status);
    console.error("Update service request error:", error);
    return jsonError("Something went wrong", 500);
  }
}
