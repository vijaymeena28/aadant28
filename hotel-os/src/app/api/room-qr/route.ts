import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/api";
import { appOrigin, newToken } from "@/lib/hotel/requests";

// "May I help you?" room QR — sirf jo HO banaye (apne aap nahi). Guest ruka ho toh Room page (services),
// khaali room mein "reception se baat karein". Link: /hotel/b/<token>

export async function GET(request: Request) {
  try {
    const auth = await requireAuth("rooms");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    const rooms = await db.room.findMany({
      where: { outletId: ctx.outletId, isActive: true },
      select: { id: true, number: true, floor: true, qrToken: true, roomType: { select: { name: true } } },
    });
    rooms.sort((a, b) => a.number.localeCompare(b.number, undefined, { numeric: true }));
    const origin = appOrigin(request);

    return NextResponse.json({
      success: true,
      data: rooms.map((r) => ({
        id: r.id,
        number: r.number,
        floor: r.floor,
        roomType: r.roomType.name,
        // null = is room ka QR abhi nahi banaya
        url: r.qrToken ? `${origin}/hotel/b/${r.qrToken}` : null,
      })),
    });
  } catch (error) {
    console.error("Room QR list error:", error);
    return jsonError("Something went wrong", 500);
  }
}

// Banao — ek room ({ roomId }) ya saare bina-QR wale rooms ({ all: true })
const createSchema = z.union([z.object({ roomId: z.string().min(1) }), z.object({ all: z.literal(true) })]);

export async function POST(request: Request) {
  try {
    const auth = await requireAuth("rooms");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const parsed = createSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError("Choose a room", 400);

    const targets = await db.room.findMany({
      where: { outletId: ctx.outletId, isActive: true, qrToken: null, ...("roomId" in parsed.data ? { id: parsed.data.roomId } : {}) },
      select: { id: true },
    });
    if (!targets.length) return jsonError("roomId" in parsed.data ? "This room already has a QR" : "Every room already has a QR", 400);
    // Ek transaction mein — 200 rooms pe bhi jaldi
    await db.$transaction(targets.map((r) => db.room.update({ where: { id: r.id }, data: { qrToken: newToken(9) } })));
    return NextResponse.json({ success: true, data: { created: targets.length } });
  } catch (error) {
    console.error("Room QR create error:", error);
    return jsonError("Something went wrong", 500);
  }
}

// Naya QR — purana chhapa hua turant band
export async function PATCH(request: Request) {
  try {
    const auth = await requireAuth("rooms");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const parsed = z.object({ roomId: z.string().min(1) }).safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError("Invalid details", 400);

    const { count } = await db.room.updateMany({
      where: { id: parsed.data.roomId, outletId: ctx.outletId, isActive: true, qrToken: { not: null } },
      data: { qrToken: newToken(9) },
    });
    if (!count) return jsonError("Room QR not found", 404);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Room QR regenerate error:", error);
    return jsonError("Something went wrong", 500);
  }
}

// Hatao — chhapa hua QR band
export async function DELETE(request: Request) {
  try {
    const auth = await requireAuth("rooms");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const roomId = new URL(request.url).searchParams.get("roomId") || "";
    const { count } = await db.room.updateMany({ where: { id: roomId, outletId: ctx.outletId }, data: { qrToken: null } });
    if (!count) return jsonError("Room not found", 404);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Room QR delete error:", error);
    return jsonError("Something went wrong", 500);
  }
}
