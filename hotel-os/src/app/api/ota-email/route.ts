import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/api";
import { newToken } from "@/lib/hotel/requests";
import { inboundConfigured, inboxAddress } from "@/lib/hotel/ota-email";

// MMT / Goibibo email — is property ka forwarding address, room naam mapping, aaye hue email (bina pura text)

type MapRow = { name: string; roomTypeId: string };

export async function GET() {
  try {
    const auth = await requireAuth("rooms");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const [inbox, emails, waiting] = await Promise.all([
      db.otaEmailInbox.findUnique({ where: { outletId: ctx.outletId } }),
      db.otaEmail.findMany({
        where: { outletId: ctx.outletId },
        orderBy: { receivedAt: "desc" },
        take: 30,
        select: { id: true, fromAddress: true, subject: true, status: true, receivedAt: true, bookingId: true, note: true },
      }),
      db.otaEmail.count({ where: { outletId: ctx.outletId, status: { in: ["NEEDS_REVIEW", "FORWARD_CONFIRM"] } } }),
    ]);
    return NextResponse.json({
      success: true,
      data: {
        configured: inboundConfigured(),
        address: inbox ? inboxAddress(inbox.token) : null,
        roomTypeMap: (Array.isArray(inbox?.roomTypeMap) ? inbox.roomTypeMap : []) as MapRow[],
        emails,
        waiting,
      },
    });
  } catch (error) {
    console.error("OTA email load error:", error);
    return jsonError("Something went wrong", 500);
  }
}

// Address banao (pehli baar) ya naya do (purana band) — sirf owner / manager
export async function POST(request: Request) {
  try {
    const auth = await requireAuth("rooms");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    if (ctx.role !== "OWNER" && ctx.role !== "MANAGER") return jsonError("Only the owner or a manager can do this", 403);
    const body = (await request.json().catch(() => null)) as { renew?: boolean } | null;
    const token = newToken(9).toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 10).padEnd(10, "0");
    const existing = await db.otaEmailInbox.findUnique({ where: { outletId: ctx.outletId } });
    if (existing && !body?.renew) return NextResponse.json({ success: true, data: { address: inboxAddress(existing.token) } });
    await db.otaEmailInbox.upsert({
      where: { outletId: ctx.outletId },
      create: { outletId: ctx.outletId, restaurantId: ctx.restaurantId, token },
      update: { token },
    });
    return NextResponse.json({ success: true, data: { address: inboxAddress(token) } });
  } catch (error) {
    console.error("OTA email setup error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const mapSchema = z.object({
  roomTypeMap: z.array(z.object({ name: z.string().trim().min(1, "Enter the room name as on MakeMyTrip").max(100), roomTypeId: z.string().min(1) })).max(50),
});

// MMT ke room naam → hamara room type
export async function PATCH(request: Request) {
  try {
    const auth = await requireAuth("rooms");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    if (ctx.role !== "OWNER" && ctx.role !== "MANAGER") return jsonError("Only the owner or a manager can do this", 403);
    const parsed = mapSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Invalid details", 400);
    const rows = parsed.data.roomTypeMap;
    const types = await db.roomType.findMany({ where: { outletId: ctx.outletId, isActive: true, id: { in: rows.map((r) => r.roomTypeId) } }, select: { id: true } });
    const ok = new Set(types.map((t) => t.id));
    if (rows.some((r) => !ok.has(r.roomTypeId))) return jsonError("Pick a room type for every row", 400);
    const { count } = await db.otaEmailInbox.updateMany({ where: { outletId: ctx.outletId }, data: { roomTypeMap: rows } });
    if (!count) return jsonError("Create your forwarding address first", 400);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("OTA email map error:", error);
    return jsonError("Something went wrong", 500);
  }
}
