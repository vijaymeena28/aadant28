import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/api";
import { nextSeq } from "@/lib/counter";
import { createdIn, readRange } from "@/lib/hotel/date-range";

// Lost & found — view=kept (hotel ke paas) | closed (guest ko diya / hata diya)
export async function GET(request: Request) {
  try {
    const auth = await requireAuth("housekeeping");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const url = new URL(request.url);
    const closed = url.searchParams.get("view") === "closed";
    const [rows, rooms] = await Promise.all([
      db.lostItem.findMany({
        where: { outletId: ctx.outletId, ...createdIn(readRange(url)), status: closed ? { in: ["RETURNED", "DISPOSED"] } : "KEPT" },
        orderBy: { foundAt: "desc" },
        take: 200,
        // Photo list mein nahi (bhaari) — alag route se
        select: {
          id: true, itemNumber: true, roomId: true, bookingId: true, description: true, storedAt: true, photoMime: true,
          status: true, foundById: true, foundAt: true, returnedTo: true, returnedAt: true, note: true,
        },
      }),
      db.room.findMany({ where: { outletId: ctx.outletId, isActive: true }, select: { id: true, number: true } }),
    ]);
    const [bookings, users] = await Promise.all([
      db.booking.findMany({
        where: { id: { in: rows.map((r) => r.bookingId).filter((x): x is string => !!x) } },
        select: { id: true, bookingNumber: true, guest: { select: { name: true, phone: true } } },
      }),
      db.user.findMany({ where: { id: { in: rows.map((r) => r.foundById) } }, select: { id: true, name: true } }),
    ]);
    rooms.sort((a, b) => a.number.localeCompare(b.number, undefined, { numeric: true }));
    return NextResponse.json({
      success: true,
      data: {
        items: rows.map((r) => {
          const b = bookings.find((x) => x.id === r.bookingId);
          return {
            ...r,
            hasPhoto: !!r.photoMime,
            roomNumber: rooms.find((x) => x.id === r.roomId)?.number ?? null,
            guest: b ? { bookingId: b.id, bookingNumber: b.bookingNumber, name: b.guest.name, phone: b.guest.phone } : null,
            foundBy: users.find((u) => u.id === r.foundById)?.name ?? "",
          };
        }),
        rooms,
      },
    });
  } catch (error) {
    console.error("List lost items error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const schema = z.object({
  roomId: z.string().optional().nullable(),
  description: z.string().trim().min(2, "What was found?").max(200),
  storedAt: z.string().trim().max(80).optional(),
  note: z.string().trim().max(300).optional(),
  // Browser chhota karke bhejta hai — data:image/jpeg;base64,...
  photo: z.string().optional(),
});

export async function POST(request: Request) {
  try {
    const auth = await requireAuth("housekeeping");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Invalid details", 400);
    const d = parsed.data;

    let photo: { mime: string; bytes: Buffer } | null = null;
    if (d.photo) {
      const m = d.photo.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
      if (!m) return jsonError("Photo must be a JPG, PNG or WebP image", 400);
      const bytes = Buffer.from(m[2], "base64");
      if (bytes.length > 1.5 * 1024 * 1024) return jsonError("Photo is too large", 400);
      photo = { mime: m[1], bytes };
    }

    // Room ka aakhri guest (ruka hua ya abhi gaya) — pehchaan ke liye
    let bookingId: string | null = null;
    if (d.roomId) {
      const room = await db.room.findFirst({ where: { id: d.roomId, outletId: ctx.outletId }, select: { id: true } });
      if (!room) return jsonError("Room not found", 404);
      const last = await db.booking.findFirst({
        where: { roomId: room.id, status: { in: ["CHECKED_IN", "CHECKED_OUT"] } },
        orderBy: [{ checkedInAt: "desc" }],
        select: { id: true },
      });
      bookingId = last?.id ?? null;
    }

    const item = await db.$transaction(async (tx) => {
      const seq = await nextSeq(tx, `lost:${ctx.outletId}`);
      return tx.lostItem.create({
        data: {
          restaurantId: ctx.restaurantId,
          outletId: ctx.outletId,
          itemNumber: `LF-${String(seq).padStart(4, "0")}`,
          roomId: d.roomId || null,
          bookingId,
          description: d.description,
          storedAt: d.storedAt || null,
          note: d.note || null,
          photoMime: photo?.mime ?? null,
          photo: photo?.bytes ?? null,
          foundById: ctx.userId,
        },
        select: { itemNumber: true },
      });
    });
    return NextResponse.json({ success: true, data: item });
  } catch (error) {
    console.error("Add lost item error:", error);
    return jsonError("Something went wrong", 500);
  }
}
