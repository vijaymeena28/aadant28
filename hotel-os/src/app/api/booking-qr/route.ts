import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/api";
import { appOrigin, newToken } from "@/lib/hotel/requests";

// Booking QR — HO jitne chahe bana sakta hai (Reception 1, Reception 2, Gate...).
// Har ek alag band / naya ho sakta hai. Link: /hotel/b/<token>

export async function GET(request: Request) {
  try {
    const auth = await requireAuth("rooms");
    if (auth.error) return auth.error;
    const { ctx } = auth;

    // Pehle wala akela QR (outlet pe token) chhapa ho — list mein "Reception" bana do, wo chalta rahe.
    // Naye QR sirf HO khud banata hai (apne aap nahi)
    const outlet = await db.outlet.findUnique({
      where: { id: ctx.outletId },
      select: { name: true, bookingQrToken: true, restaurant: { select: { name: true } } },
    });
    let list = await db.bookingQr.findMany({ where: { outletId: ctx.outletId }, orderBy: { createdAt: "asc" } });
    if (outlet?.bookingQrToken) {
      await db.$transaction([
        db.outlet.update({ where: { id: ctx.outletId }, data: { bookingQrToken: null } }),
        db.bookingQr.create({ data: { restaurantId: ctx.restaurantId, outletId: ctx.outletId, label: "Reception", token: outlet.bookingQrToken } }),
      ]);
      list = await db.bookingQr.findMany({ where: { outletId: ctx.outletId }, orderBy: { createdAt: "asc" } });
    }

    const origin = appOrigin(request);
    return NextResponse.json({
      success: true,
      data: {
        hotelName: outlet?.restaurant.name ?? "",
        propertyName: outlet?.name ?? "",
        qrs: list.map((q) => ({ id: q.id, label: q.label, isActive: q.isActive, url: `${origin}/hotel/b/${q.token}` })),
      },
    });
  } catch (error) {
    console.error("Booking QR list error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const createSchema = z.object({ label: z.string().trim().min(1, "Please give this QR a name").max(40) });

export async function POST(request: Request) {
  try {
    const auth = await requireAuth("rooms");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const parsed = createSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError(parsed.error.issues[0]?.message || "Invalid name", 400);

    const count = await db.bookingQr.count({ where: { outletId: ctx.outletId } });
    if (count >= 50) return jsonError("You can have at most 50 booking QRs", 400);
    await db.bookingQr.create({
      data: { restaurantId: ctx.restaurantId, outletId: ctx.outletId, label: parsed.data.label, token: newToken(9) },
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Booking QR create error:", error);
    return jsonError("Something went wrong", 500);
  }
}

const patchSchema = z.object({
  id: z.string().min(1),
  label: z.string().trim().min(1).max(40).optional(),
  isActive: z.boolean().optional(),
  // Naya link — purana chhapa hua turant band
  regenerate: z.boolean().optional(),
});

export async function PATCH(request: Request) {
  try {
    const auth = await requireAuth("rooms");
    if (auth.error) return auth.error;
    const { ctx } = auth;
    const parsed = patchSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return jsonError("Invalid details", 400);
    const d = parsed.data;

    const { count } = await db.bookingQr.updateMany({
      where: { id: d.id, outletId: ctx.outletId },
      data: { label: d.label, isActive: d.isActive, token: d.regenerate ? newToken(9) : undefined },
    });
    if (!count) return jsonError("QR not found", 404);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Booking QR update error:", error);
    return jsonError("Something went wrong", 500);
  }
}
